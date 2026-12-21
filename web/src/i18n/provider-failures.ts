import { isArkProvider } from '../../../shared/compatible-provider.ts';
import { compatibleFailureMessage, type CompatibleFailure } from '../../../shared/compatible-failure.ts';
import { getTranslations } from './index.ts';
import type { ProviderConfig } from '../../../shared/types.ts';

export function resolveProviderDisplayName(
  providerId: string,
  provider: ProviderConfig | undefined,
  isZh: boolean,
): string {
  const rawName = provider?.name?.trim();
  if (isArkProvider(providerId, provider?.baseUrl ?? '')) {
    if (!rawName || rawName === 'Volcengine Ark') {
      return isZh ? '火山方舟（Volcengine Ark）' : 'Volcengine Ark';
    }
    return rawName;
  }
  if (rawName) return rawName;
  if (providerId === 'atlascloud') return 'AtlasCloud';
  if (providerId === 'fal') return 'fal.ai';
  if (providerId === 'wavespeed') return 'WaveSpeedAI';
  if (providerId === 'openai') return 'OpenAI';
  if (providerId === 'openrouter') return 'OpenRouter';
  if (providerId === 'gemini') return 'Gemini';
  if (providerId === 'deepseek') return 'DeepSeek';
  if (providerId === 'new-api') return 'New API';
  return providerId;
}

export function describeCompatibleFailure(failure: CompatibleFailure, provider: ProviderConfig, isZh: boolean) {
  const messages = getTranslations(isZh ? 'zh-CN' : 'en-US').compatibleFailure;
  return compatibleFailureMessage(failure, messages, resolveProviderDisplayName(provider.id, provider, isZh));
}
