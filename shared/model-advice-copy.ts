import type { ModelAdvice, ModelFailure } from './model-alternatives.ts';

import modelAdviceCopy from './model-advice.json' with { type: 'json' };
export { modelAdviceCopy };

type Copy = typeof modelAdviceCopy['en-US'];

function reason(copy: Copy, failure: ModelFailure, name: string) {
  switch (failure.code) {
    case 'image_limit': return copy.image_limit.replace('{limit}', String(failure.limit));
    case 'unsupported_scale': return copy.unsupported_scale.replace('{scale}', String(failure.scale));
    case 'missing_key': return copy.missing_key.replace('{name}', () => name);
    default: return copy[failure.code];
  }
}

export function formatModelAdvice(copy: Copy, { failure, alternatives }: ModelAdvice, provider: { id: string; name: string }) {
  const parts = [reason(copy, failure, provider.name || provider.id)];
  const target = alternatives?.[0];
  if (target) {
    parts.push(copy.suggestion.replace(/\{(name|model)\}/g, (_, key) => key === 'model' ? target.displayName : target.providerName));
    if (provider.id !== target.providerId) parts.push(copy[target.billing].replace('{name}', () => target.providerName));
  } else if (alternatives) parts.push(copy.none);
  return parts.join(' ');
}

export function bilingualModelAdvice(advice: ModelAdvice, provider: { id: string; name: string }) {
  return Object.values(modelAdviceCopy).map(copy => formatModelAdvice(copy, advice, provider)).join(' ');
}
