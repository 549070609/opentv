import { apiFetch } from './transport';
import type { FreefallModelOption } from '../components/voice/freefallClient';

export interface VoiceStatus {
  streamingAsrReady?: boolean;
  streamingAsrWsUrl?: string;
  sensevoiceReady?: boolean;
  whisperReady: boolean;
  livekitEouReady?: boolean;
  dexterReady?: boolean;
  localSttName?: string;
  localMlxReady?: boolean;
  localMlxModel?: string;
  amrReady?: boolean;
  model?: string;
  visionModels?: FreefallModelOption[];
  defaultVisionModel?: string;
}

export function getVoiceStatus(locale: string, signal: AbortSignal, speechOnly = false): Promise<VoiceStatus | null> {
  return apiFetch(`/voice-companion/status?locale=${encodeURIComponent(locale)}${speechOnly ? '&speech=1' : ''}`, { signal })
    .then(r => r.ok ? r.json() : null)
    .catch(() => null); // fail-open: Keep text controls available when speech is offline.
}

export function transcribeVoice(wav: Blob | ArrayBuffer) {
  return apiFetch('/voice-companion/transcribe', {
    method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav,
  });
}
