// Local-only mode: disable OpenDesign cloud account, cloud model providers and
// promotional surfaces. Enabled via OPENTV_LOCAL_ONLY=1 (set in .env.local and s6).
import type { ProviderConfig, ProviderKind } from '../shared/types.ts';

export const LOCAL_ONLY_PROVIDER_IDS = new Set([
  'local-ollama',
  'local-openai',
  'comfyui',
  'local-minimax-h3',
]);

export function isLocalOnlyMode(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = (env.OPENTV_LOCAL_ONLY ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

// A user-added custom provider is allowed only if it is a local OpenAI-compatible
// or local-video endpoint. Known cloud provider kinds/ids stay hidden.
const CLOUD_KINDS = new Set<ProviderKind>([
  'opendesign-account',
  'atlascloud',
  'runway',
  'fal',
  'wavespeed',
  'imagineart',
]);

const CLOUD_IDS = new Set([
  'opendesign-account',
  'atlascloud',
  'runway',
  'fal',
  'wavespeed',
  'imagineart',
  'openrouter',
  'openai',
  'gemini',
  'deepseek',
  'new-api',
]);

export function isLocalProvider(p: ProviderConfig): boolean {
  if (CLOUD_KINDS.has(p.kind) || CLOUD_IDS.has(p.id)) return false;
  if (p.kind === 'local-video') return true;
  if (p.kind !== 'openai-compatible') return false;
  return isLocalBaseUrl(p.baseUrl ?? '');
}

export function isLocalBaseUrl(baseUrl: string): boolean {
  const value = baseUrl.trim();
  if (!value) return true;
  // MyLorecrate's dedicated image gateway (configured from MyLorecrate service_settings).
  try { if (new URL(value).hostname.toLowerCase() === 'www.boomfirst.xyz') return true; } catch { /* fall through */ } // Unconfigured custom endpoint the user will fill in.
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (host === 'localhost' || host === '::1' || host.startsWith('127.')) return true;
    // Private LAN ranges (192.168.x.x, 10.x.x.x, 172.16-31.x.x) and .local hosts.
    if (host.endsWith('.local')) return true;
    if (/^192\.168\./.test(host) || /^10\./.test(host)) return true;
    const m = /^172\.(\d+)\./.exec(host);
    if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return true;
    return false;
  } catch {
    return true; // Let endpoint validation report malformed URLs later.
  }
}

export function defaultLocalProviders(now = new Date().toISOString()): ProviderConfig[] {
  return [
    {
      id: 'local-ollama',
      kind: 'openai-compatible',
      name: '本地 Ollama / OpenAI 兼容接口',
      enabled: true,
      baseUrl: 'http://127.0.0.1:11435/v1',
      notes: '本地或局域网 OpenAI 兼容文本/多模态接口（默认本机 Ollama 11435 端口，可在设置里修改并同步模型）。',
      updatedAt: now,
    },
    {
      id: 'comfyui',
      kind: 'openai-compatible',
      name: '本地 ComfyUI',
      enabled: false,
      baseUrl: 'http://127.0.0.1:8188',
      notes: '本地 ComfyUI 工作流服务（用于本地生图/视频）。',
      updatedAt: now,
    },
  ];
}

// Default model + provider binding per modality for local-only mode.
export const LOCAL_ONLY_DEFAULT_BINDINGS: Record<string, { model: string; providerId: string }> = {
  text: { model: 'workbuddy-deepseek-v4.1-flash', providerId: 'mylorecrate-text' },
  image: { model: 'gpt-image-2.6', providerId: 'mylorecrate-image' },
  video: { model: 'local/minimax-h3-fl2va', providerId: 'local-minimax-h3' },
  audio: { model: '', providerId: '' },
};

export function isLocalOnlyDefaultBinding(modality: string, model?: string): boolean {
  const target = LOCAL_ONLY_DEFAULT_BINDINGS[modality];
  if (!target?.model || !model) return false;
  return model === target.model || model.endsWith('/' + target.model) || model === 'deepseek-ai/deepseek-v4.1-flash' || model === 'local-h3';
}

// Map a legacy or template official model id (e.g. openai/gpt-image-2.6-flare/text-to-image)
// to the configured custom provider in local-only mode.
export function remapLocalOnlyModel(
  modality: string,
  model: string | undefined,
  providerId?: string,
): { model: string | undefined; providerId: string | undefined; remapped: boolean } {
  if (!isLocalOnlyMode()) return { model, providerId, remapped: false };
  const binding = LOCAL_ONLY_DEFAULT_BINDINGS[modality];
  const official = !model?.trim() || /^(opendesign:|openai\/|google\/|minimax\/h3-developer|alibaba\/|deepseek-ai\/|anthropic\/|xiaomi\/|runway:|fal:|wavespeed:)/i.test(model);
  const officialProvider = providerId === 'opendesign-account' || providerId === 'atlascloud';
  if (binding?.model && (official || officialProvider)) {
    return { model: binding.model, providerId: binding.providerId, remapped: true };
  }
  return { model, providerId, remapped: false };
}
