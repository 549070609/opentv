import { createHash } from 'node:crypto';

type Submission = { fingerprint: string; id?: Promise<string> | string };
const maxSubmissions = 10_000;
export type VideoSubmissions = Map<string, Submission>;

export function isSubmissionRejected(status: number) {
  return status >= 400 && status < 500 && status !== 408 && status !== 409;
}

// Hash the original bytes while building the form. Multipart boundaries vary across retries.
export function videoForm() {
  const body = new FormData();
  const parts: string[][] = [];
  function append(field: string, value: string | Buffer, filename?: string, type?: string) {
    if (typeof value === 'string') {
      body.append(field, value);
      parts.push([field, 'text', value]);
    } else {
      const view = value.buffer instanceof ArrayBuffer
        ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength) : new Uint8Array(value);
      body.append(field, new Blob([view], { type }), filename);
      parts.push([field, 'file', createHash('sha256').update(view).digest('hex')]);
    }
  }
  async function appendFile(field: string, file: Blob, filename: string, signal: AbortSignal) {
    const hash = createHash('sha256');
    for await (const chunk of file.stream()) {
      signal.throwIfAborted();
      hash.update(chunk);
    }
    body.append(field, file, filename);
    parts.push([field, 'file', hash.digest('hex')]);
  }
  return { append, appendFile, payload: () => ({ body, identity: JSON.stringify(parts) }) };
}

// Keep accepted IDs and uncertain submissions for the lifetime of this ProviderService.
// Only a definite rejection permits another POST. A changed payload cannot reuse a key.
export async function submitVideoOnce(
  tasks: VideoSubmissions,
  opts: { baseUrl: string; apiKey?: string; idempotencyKey?: string; signal?: AbortSignal; onDispatchRejected?: () => void },
  protocol: 'ark-video' | 'agnes-video' | 'openai-videos',
  payload: string,
  submit: (rejected: () => void) => Promise<string>,
): Promise<string> {
  if (!opts.idempotencyKey) return submit(() => opts.onDispatchRejected?.());
  const key = createHash('sha256').update(JSON.stringify([
    opts.baseUrl.trim().replace(/\/+$/, ''), opts.apiKey?.trim(), opts.idempotencyKey,
  ])).digest('hex');
  const signature = protocol + ':' + createHash('sha256').update(payload).digest('hex');
  opts.signal?.throwIfAborted();
  const previous = tasks.get(key);
  if (previous) {
    if (!previous.id) throw new Error('Video submission outcome unknown. Check the provider before starting a new order.');
    if (previous.fingerprint !== signature) throw new Error('Video idempotency key already used for a different request.');
    return previous.id;
  }
  // Never evict a receipt or unknown outcome to make room for another paid order.
  if (tasks.size >= maxSubmissions) {
    opts.onDispatchRejected?.();
    throw new Error('Video submission history is full. Check outstanding orders before restarting the server.');
  }
  const entry: Submission = { fingerprint: signature };
  tasks.set(key, entry);
  entry.id = submit(() => {
    tasks.delete(key);
    opts.onDispatchRejected?.();
  });
  try {
    entry.id = await entry.id;
    return entry.id;
  } catch (error) {
    // Do not retain raw errors, request bodies or references to a cancelled run.
    delete entry.id;
    throw error;
  }
}
