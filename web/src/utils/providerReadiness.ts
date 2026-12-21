import type { CatalogLoadStatus } from '../components/canvas/nodeModelAvailability.ts';
import type { AccountStatus, CanvasNode, ModelDescriptor, ProviderConfig } from '../../../shared/types.ts';
import { compatibleVideoProtocol, permitsOpenAIVideo, isArkProvider, isManualCompatibleModel, missingArkKey, requiresCompatibleKey, stripProviderPrefix } from '../../../shared/compatible-provider.ts';
import { isLocalCodingAgentModel } from '../../../shared/local-agent-models.ts';

const LOCAL_ONLY_NODE_TYPES = new Set<CanvasNode['type']>([
  'editor',
  'stage3d',
]);

export function isOpenDesignAccountEnabled(
  accountStatus: AccountStatus | null | undefined,
  providers: readonly ProviderConfig[],
): boolean {
  if (!accountStatus?.signedIn) return false;
  const odProvider = providers.find((p) => p.kind === 'opendesign-account');
  return odProvider ? odProvider.enabled : true;
}

export function isLocalOnlyNode(node: CanvasNode): boolean {
  if (LOCAL_ONLY_NODE_TYPES.has(node.type)) return true;
  if (
    node.type === 'text' &&
    !node.data.model?.trim() &&
    (node.data.mode ?? '').trim().toLowerCase() !== 'llm'
  ) {
    return true;
  }
  if (
    node.type === 'script' &&
    (node.data.mode ?? '').trim().toLowerCase() === 'manual' &&
    (node.data.scriptShots?.length ?? 0) > 0
  ) {
    return true;
  }
  if (
    (node.type === 'text' || node.type === 'script' || node.type === 'director') &&
    isLocalCodingAgentModel(node.data.model, node.data.providerId)
  ) {
    return true;
  }
  return false;
}

function isRemoteByokReady(provider: ProviderConfig): boolean {
  if (!provider.enabled) return false;
  if (provider.kind === 'opendesign-account') return false;
  if (provider.kind === 'local-video' || provider.kind === 'local-agent') return false;
  if (provider.kind === 'openai-compatible' && !requiresCompatibleKey(provider.id, provider.baseUrl)) {
    return Boolean(provider.baseUrl?.trim());
  }
  return Boolean(provider.hasApiKey || provider.apiKey?.trim());
}

function isManualDisabled(model: ModelDescriptor) {
  return model.available === false || model.compatible?.declared?.available === false;
}

function manualVideoLiterals(node: CanvasNode, providers: readonly ProviderConfig[]) {
  const id = node.data.model?.trim();
  if (node.type !== 'video' || !id?.includes('/')) return [];
  const pin = node.data.providerId;
  return providers.flatMap(p => {
    if (p.kind !== 'openai-compatible' || (pin ? pin !== p.id : !p.enabled)) return [];
    const matches = p.customModels?.filter(m => isManualCompatibleModel(m) && m.id === id);
    const model = matches?.find(isManualDisabled) ?? matches?.at(-1);
    return model ? [{ provider: p, model }] : [];
  });
}

export function literalVideoModel(
  node: CanvasNode, providers: readonly ProviderConfig[], models: readonly ModelDescriptor[],
): ModelDescriptor | undefined {
  const id = node.data.model?.trim();
  if (node.type !== 'video' || !id?.includes('/')) return;
  const listed = models.find(m => m.id === id && m.modality === 'video' &&
    (!node.data.providerId || node.data.providerId === m.providerId));
  const literals = manualVideoLiterals(node, providers);
  const manual = listed ? literals.find(item => item.provider.id === listed.providerId)
    : literals.length === 1 ? literals[0] : undefined;
  if (manual?.model.modality !== 'video') return listed;
  const { model, provider } = manual;
  // An unpinned literal bypasses the pinned video credential check, even on a keyless text relay.
  const disabled = isManualDisabled(model) || (!node.data.providerId && (
    (!provider.hasApiKey && !provider.apiKey?.trim()) ||
    (!listed && compatibleVideoProtocol(provider.id, provider.baseUrl ?? '', id) === 'openai-videos' &&
      !permitsOpenAIVideo(id, model.compatible?.declared?.protocol))
  ));
  if (listed && !disabled) return listed;
  if (!disabled && model.providerId === provider.id && model.providerKind === provider.kind) return model;
  return { ...model, providerId: provider.id, providerKind: provider.kind, ...(disabled && { available: false }) };
}

// A literal catalog ID such as vendor/model takes precedence over provider/model shorthand.
export function bindVideoPrefix(node: CanvasNode, providers: readonly ProviderConfig[], models?: readonly ModelDescriptor[]) {
  const id = node.data.model?.trim();
  if (node.type !== 'video' || !id?.includes('/')) return node;
  const prefix = id.slice(0, id.indexOf('/'));
  const bare = stripProviderPrefix(id, prefix, 'video');
  if (!bare) return node;
  const provider = providers.find(p => p.id === prefix && p.kind === 'openai-compatible');
  const pin = node.data.providerId;
  if (!provider || (pin ? pin !== provider.id : !provider.enabled)) return node;
  if (models?.some(m => m.id === id && (!pin || m.providerId === pin)) || manualVideoLiterals(node, providers).length) return node;
  return { ...node, data: { ...node.data, providerId: prefix, model: bare } };
}

export function awaitsVideoCatalog(
  node: CanvasNode, providers: readonly ProviderConfig[], modelsLoaded: boolean, modelsStatus?: CatalogLoadStatus,
) {
  // A provider save keeps the previous catalog until the refresh succeeds.
  if (modelsLoaded && (modelsStatus === undefined || modelsStatus === 'ready')) return false;
  const id = node.data.model?.trim();
  if (node.type !== 'video' || !id || !node.data.providerId) return false;
  const p = providers.find(provider => provider.id === node.data.providerId);
  if (p?.kind !== 'openai-compatible' || !p.enabled || !p.baseUrl?.trim() || !(p.hasApiKey || p.apiKey?.trim())) return false;
  if (id === p.id + '/') return false;
  return compatibleVideoProtocol(p.id, p.baseUrl, id) === 'openai-videos' && !p.customModels?.some(model =>
    isManualCompatibleModel(model) && (model.id === id || model.aliases?.some(a => a.toLowerCase() === id.toLowerCase())));
}

function isCompatibleVideoReady(
  provider: ProviderConfig,
  node?: CanvasNode,
  models?: readonly ModelDescriptor[],
): boolean {
  const baseUrl = provider.baseUrl?.trim();
  if (!baseUrl || (!provider.hasApiKey && !provider.apiKey?.trim())) return false;
  const nodeModel = node?.data.model?.trim();
  if (node?.data.providerId && node.data.providerId !== provider.id) return false;
  const matches = (model: ModelDescriptor) => !nodeModel || nodeModel === model.id ||
    model.aliases?.some(alias => alias.toLowerCase() === nodeModel.toLowerCase());
  const available = (model: ModelDescriptor) => {
    const protocol = compatibleVideoProtocol(provider.id, baseUrl, model.id);
    const info = model.compatible;
    // Older automatic overrides stored 'unsupported' before the catalog was resolved.
    const expected = info?.source === 'manual' ? info.declared?.protocol : info?.protocol;
    if (protocol === 'openai-videos' && !permitsOpenAIVideo(model.id, info?.declared?.protocol)) return false;
    return model.modality === 'video' && !isManualDisabled(model) && protocol !== 'unsupported' &&
      (!expected || expected === protocol);
  };
  const manual = provider.customModels?.filter(model => isManualCompatibleModel(model) && matches(model)) ?? [];
  const catalog = models?.filter(model => model.providerId === provider.id);
  if (nodeModel) {
    const exact = manual.filter(model => model.id === nodeModel);
    if (exact.some(isManualDisabled)) return false;
    const literal = exact.at(-1);
    if (literal && !available(literal)) return false;
    const listed = catalog?.find(model => model.id === nodeModel);
    if (listed) return available(listed);
    if (literal) return true;
    if (manual.length && !manual.some(available)) return false;
  }
  if (catalog?.length) return catalog.some(model => matches(model) && available(model));
  if (manual.some(available)) return true;
  if (!nodeModel) return false;
  const protocol = compatibleVideoProtocol(provider.id, baseUrl, nodeModel);
  return protocol === 'ark-video' || protocol === 'agnes-video';
}

function providerCoversNodeType(
  nodeType: CanvasNode['type'],
  provider: ProviderConfig,
  node?: CanvasNode,
  models?: readonly ModelDescriptor[],
): boolean {
  if (!isRemoteByokReady(provider)) return false;
  if (nodeType === 'video' && provider.kind === 'openai-compatible') {
    return isCompatibleVideoReady(provider, node, models);
  }
  // Media-only providers (fal / wavespeed) do not support text/script/director LLM runs.
  if (
    (nodeType === 'text' || nodeType === 'script' || nodeType === 'director') &&
    (provider.kind === 'fal' || provider.kind === 'wavespeed')
  ) {
    return false;
  }
  return true;
}

export function hasConfiguredRemoteProvider(
  accountStatus: AccountStatus | null | undefined,
  providers: readonly ProviderConfig[],
): boolean {
  if (isOpenDesignAccountEnabled(accountStatus, providers)) return true;
  return providers.some(isRemoteByokReady);
}

export function setupProvider(node: CanvasNode | undefined, providers: readonly ProviderConfig[]) {
  if (!node) return;
  const model = node.data.model?.trim() ?? '';
  const prefix = model.split('/')[0];
  const providerId = node.data.providerId?.trim() || (model.includes('/') && isArkProvider(prefix, '') ? prefix : undefined);
  if (missingArkKey(providers, node.type, model, providerId)) return 'Volcengine Ark';
  if (model.startsWith('fal:')) return 'fal.ai';
  if (model.startsWith('wavespeed:')) return 'WaveSpeed';
  if (node.type === 'video' && /^minimax\/h3/.test(model) && (!providerId || providerId === 'atlascloud')) return 'AtlasCloud';
}

function isCoveredByRemoteProviderForNode(
  node: CanvasNode,
  accountStatus: AccountStatus | null | undefined,
  providers: readonly ProviderConfig[],
  models?: readonly ModelDescriptor[],
  modelsLoaded = models?.length !== 0,
  modelsStatus?: CatalogLoadStatus,
): boolean {
  node = bindVideoPrefix(node, providers, models);
  if (awaitsVideoCatalog(node, providers, modelsLoaded, modelsStatus)) return true;
  const pinned = node.type === 'video' && providers.find(p => p.id === node.data.providerId);
  if (pinned && pinned.kind === 'openai-compatible') return providerCoversNodeType(node.type, pinned, node, models);
  const literal = literalVideoModel(node, providers, models ?? []);
  if (literal?.providerKind === 'openai-compatible' && isManualDisabled(literal)) return false;
  const signedIn = isOpenDesignAccountEnabled(accountStatus, providers);
  if (setupProvider(node, providers) === 'Volcengine Ark') {
    const { model, providerId } = node.data;
    const useAccount = signedIn && !providerId && !providers.some(provider => provider.kind === 'atlascloud' && isRemoteByokReady(provider));
    return Boolean(models?.some(entry => entry.modality === node.type && entry.available !== false &&
      (!providerId || entry.providerId === providerId) &&
      (entry.providerKind === 'opendesign-account' ? useAccount && entry.id === `opendesign:${model}` :
        entry.id === model && providers.some(provider => provider.id === entry.providerId && isRemoteByokReady(provider)))));
  }
  if (signedIn) return true;
  return providers.some((provider) => providerCoversNodeType(node.type, provider, node, models));
}

function isCoveredByLocalVideoProvider(
  node: CanvasNode,
  providers: readonly ProviderConfig[],
): boolean {
  if (node.type !== 'video' && node.type !== 'image') return false;
  const modelId = node.data.model?.trim().toLowerCase();
  const providerId = node.data.providerId?.trim().toLowerCase();
  return providers.some((provider) => {
    if (!provider.enabled || provider.kind !== 'local-video') return false;
    if (providerId === provider.id.toLowerCase()) return true;
    if (!modelId) return false;
    // Local H3 accepts local/* IDs as well as short aliases from listLocalVideoModels.
    if (modelId.startsWith('local/') || modelId.startsWith('local-') || modelId === 'minimax-h3-local') {
      return true;
    }
    return provider.customModels?.some((model) =>
      model.id.toLowerCase() === modelId || model.aliases?.some((alias) => alias.toLowerCase() === modelId),
    );
  });
}

export function needsProviderSetupForNode(
  node: CanvasNode | undefined,
  accountStatus: AccountStatus | null | undefined,
  providers: readonly ProviderConfig[],
  bootstrapped: boolean,
  models?: readonly ModelDescriptor[],
  modelsLoaded?: boolean,
  modelsStatus?: CatalogLoadStatus,
): boolean {
  if (!bootstrapped || !node) return false;
  if (isLocalOnlyNode(node)) return false;
  if (providers.length === 0 || !accountStatus) return false;
  if (isCoveredByRemoteProviderForNode(node, accountStatus, providers, models, modelsLoaded, modelsStatus)) return false;
  if (isCoveredByLocalVideoProvider(node, providers)) return false;
  return true;
}

export function needsProviderSetupForWorkflow(
  nodes: readonly CanvasNode[],
  nodeIds: readonly string[] | undefined,
  accountStatus: AccountStatus | null | undefined,
  providers: readonly ProviderConfig[],
  bootstrapped: boolean,
  models?: readonly ModelDescriptor[],
  onBlocked?: (node: CanvasNode) => void,
  modelsLoaded?: boolean,
  modelsStatus?: CatalogLoadStatus,
): boolean {
  if (!bootstrapped) return false;
  if (providers.length === 0 || !accountStatus) return false;

  const targetSet = nodeIds && nodeIds.length > 0 ? new Set(nodeIds) : null;
  const targetNodes = targetSet ? nodes.filter((node) => targetSet.has(node.id)) : nodes;
  const aiNodes = targetNodes.filter((node) => !isLocalOnlyNode(node));
  if (aiNodes.length === 0) return false;

  const blocked = aiNodes.find(
    (node) =>
      !isCoveredByRemoteProviderForNode(node, accountStatus, providers, models, modelsLoaded, modelsStatus) &&
      !isCoveredByLocalVideoProvider(node, providers),
  );
  if (blocked) onBlocked?.(blocked);
  return Boolean(blocked);
}

export function needsProviderSetupForAgent(
  agentId: string | undefined,
  accountStatus: AccountStatus | null | undefined,
  providers: readonly ProviderConfig[],
  bootstrapped: boolean,
): boolean {
  if (!bootstrapped) return false;
  if (providers.length === 0 || !accountStatus) return false;
  const normalized = (agentId ?? '').trim().toLowerCase();
  const isBuiltInAgent =
    !normalized ||
    normalized === 'opentv-native' ||
    normalized === 'builtin' ||
    normalized === 'native';
  if (!isBuiltInAgent) return false;
  if (isOpenDesignAccountEnabled(accountStatus, providers)) return false;
  return !providers.some((provider) => providerCoversNodeType('text', provider));
}
