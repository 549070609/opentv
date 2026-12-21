import { createHash } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { readBoundedResponse } from '../projects/prism-templates.ts';
import { lookupVideoJob } from './video-lookup.ts';
import { isSubmissionRejected, submitVideoOnce, videoForm, type VideoSubmissions } from './video-submission.ts';
import { compatibleVideoProtocol, compatibleVideoResolution } from '../../shared/compatible-provider.ts';
import type { ModelDescriptor } from '../../shared/types.ts';
import { canonicalizeVideoMode } from '../../shared/model-capabilities.ts';
import { resolveMediaBinaries, validateMp4Buffer, validateMp4File } from '../media/ffmpeg.ts';
import { compatibleErrorDetail, compatibleFetch, compatHeaders, generateArkVideo, readCompatibleImage } from './compatible.ts';
import { MissingProviderCredentialsError } from './errors.ts';
import { readErrorBody } from './error-body.ts';
import type { VideoGenerationRequest } from './store.ts';

type Options = VideoGenerationRequest & { baseUrl: string; model: string; apiKey?: string; descriptor?: ModelDescriptor };
type Job = { id?: string; status?: string; progress?: number; error?: unknown };

function videoSize(ratio = '16:9', resolution = '720p') {
  const side = /^(480|720|1080|1440|2160)p$/i.exec(resolution)?.[1];
  const dimensions = /^(\d{1,2}):(\d{1,2})$/.exec(ratio === 'auto' ? '16:9' : ratio);
  if (!side || !dimensions || !Number(dimensions[1]) || !Number(dimensions[2])) {
    throw new Error('Unsupported compatible video size.');
  }
  const w = Number(dimensions[1]), h = Number(dimensions[2]);
  const scale = Number(side) / Math.min(w, h);
  return Math.round(w * scale / 2) * 2 + 'x' + Math.round(h * scale / 2) * 2;
}

export function checkVideoEdit(model: ModelDescriptor, inputs: { videos: number; audio: boolean; styles: number }) {
  if (model.available === false || model.compatible?.protocol !== 'openai-videos' ||
      !model.supportedModes?.includes('video-to-video') || model.capabilities?.maxInputVideos !== 1) {
    throw new Error('Compatible video model does not support video-to-video.');
  }
  if (inputs.videos !== 1 || inputs.audio) {
    throw new Error('Video editing requires one source video without an audio track input.');
  }
  if (inputs.styles && (!model.compatible.declared.supportsVideoEditImages || !model.supportsReferenceImages ||
      inputs.styles > (model.capabilities.maxInputImages ?? 0))) {
    throw new Error('Compatible video model does not support these style images.');
  }
}

function checkSourceHeader(bytes: Buffer, size: number) {
  if (size > 256 * 1024 * 1024 || bytes.toString('latin1', 4, 8) !== 'ftyp' ||
      !/^(iso.|mp4.|avc1|M4V |dash)$/.test(bytes.toString('latin1', 8, 12))) {
    throw new Error('Select a source MP4 up to 256 MiB.');
  }
}

async function sourceVideo(input: string | Buffer, ffmpeg: string, signal: AbortSignal) {
  if (typeof input !== 'string') {
    checkSourceHeader(input, input.length);
    await validateMp4Buffer(input, ffmpeg, signal, true);
    return input;
  }
  if (/^(?:https?:|data:)/i.test(input.trim())) throw new Error('Video editing requires a local MP4.');
  const file = resolve(input);
  const info = await stat(file).catch(() => { throw new Error('Cannot read source video.'); });
  if (!info.isFile()) throw new Error('Select a source MP4 up to 256 MiB.');
  // A file-backed Blob checks for changes on each read, including during multipart upload.
  const blob = await openAsBlob(file, { type: 'video/mp4' });
  checkSourceHeader(Buffer.from(await blob.slice(0, 12).arrayBuffer()), blob.size);
  await validateMp4File(file, ffmpeg, signal, true);
  return blob;
}

function videoInputs(opts: Options) {
  const refs = opts.referenceImages ?? [];
  const mode = opts.mode ? canonicalizeVideoMode(opts.mode)
    : opts.image ? 'image-to-video' : refs.length ? 'reference-to-video' : 'text-to-video';
  if (mode === 'video-to-video') {
    if (!opts.descriptor || !opts.video || opts.image || opts.lastImage || opts.generateAudio ||
        (opts.nodeMode && canonicalizeVideoMode(opts.nodeMode) !== mode)) {
      throw new Error('Video editing requires a source video without frame or audio controls.');
    }
    checkVideoEdit(opts.descriptor, { videos: 1, audio: !!opts.audio, styles: refs.length });
    return { video: opts.video, field: 'reference_images', images: refs };
  }
  if (opts.lastImage || opts.audio || opts.video) {
    throw new Error('Compatible text-to-video and image inputs cannot include end frames, video or audio inputs.');
  }
  const model = opts.descriptor;
  if (!mode || (model && !model.supportedModes?.includes(mode))) {
    throw new Error(`Compatible video model does not support ${mode}.`);
  }
  if (mode === 'text-to-video' && !opts.image && !refs.length) return;
  if (!model) throw new Error('Missing compatible video model.');
  // The workflow includes the direct first frame in the merged reference list.
  if (mode === 'image-to-video' && opts.image && refs.every(ref => ref === opts.image)) {
    return { field: 'input_reference', images: [opts.image] };
  }
  if (mode === 'reference-to-video' && !opts.image && refs.length) {
    const max = model.capabilities?.maxInputImages ?? 1;
    if (refs.length > max) throw new Error(`Compatible video accepts at most ${max} reference images.`);
    return { field: 'reference_images', images: refs };
  }
  throw new Error('Check video inputs. Supply one first frame or a separate set of reference images.');
}

async function videoPayload(opts: Options, ffmpeg: string, signal: AbortSignal) {
  const inputs = videoInputs(opts);
  if (Object.values(opts.extraParams ?? {}).some(value => value !== undefined)) {
    throw new Error('Compatible video does not support extra parameters such as seed or negative prompt.');
  }
  if (!opts.prompt.trim() || (!inputs?.video && opts.duration !== undefined && (!Number.isInteger(opts.duration) || opts.duration <= 0))) {
    throw new Error('Compatible video requires a prompt and a positive whole number of seconds.');
  }
  // Edits inherit the clip's timing and dimensions. Creation-only controls do not belong on this route.
  const fields = inputs?.video ? { model: opts.model, prompt: opts.prompt } : {
    model: opts.model, prompt: opts.prompt,
    seconds: opts.duration === undefined ? undefined : String(opts.duration),
    size: videoSize(opts.aspectRatio, opts.resolution),
    generate_audio: opts.descriptor?.compatible?.audioControl === 'toggle' ? opts.generateAudio : undefined,
  };
  if (!inputs) {
    const body = JSON.stringify(fields);
    return { body, identity: body };
  }
  const form = videoForm();
  for (const [name, value] of Object.entries(fields)) if (value !== undefined) form.append(name, String(value));
  if (inputs.video) {
    const source = await sourceVideo(inputs.video, ffmpeg, signal);
    if (Buffer.isBuffer(source)) form.append('video', source, 'source.mp4', 'video/mp4');
    else await form.appendFile('video', source, 'source.mp4', signal);
  }
  let total = 0;
  for (const [index, input] of inputs.images.entries()) {
    signal.throwIfAborted();
    const source = await readCompatibleImage(input);
    if (typeof source === 'string') {
      const url = new URL(source);
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Use an HTTPS image URL without credentials.');
      form.append(inputs.field, source);
      continue;
    }
    const { bytes, format } = source;
    if (!['jpeg', 'png', 'webp'].includes(format)) throw new Error('Use JPEG, PNG or WebP video inputs.');
    total += bytes.length;
    if (total > 64 * 1024 * 1024) throw new Error('Compatible video inputs exceed 64 MiB.');
    form.append(inputs.field, bytes, `input-${index + 1}.${format}`, `image/${format}`);
  }
  return form.payload();
}

async function readJob(response: Response, opts: Options, rejected?: () => void): Promise<Job> {
  if (!response.ok) {
    const detail = compatibleErrorDetail(await readErrorBody(response), opts.apiKey);
    if (isSubmissionRejected(response.status)) rejected?.();
    throw new Error(`Compatible video failed (HTTP ${response.status}) ${detail}`);
  }
  const job = await response.json().catch(error => {
    opts.signal?.throwIfAborted();
    if (error instanceof TypeError && error.cause) throw error;
    throw new Error('Invalid compatible video response.');
  }) as Job;
  if (!job || typeof job !== 'object') throw new Error('Invalid compatible video response.');
  if (job.error || ['failed', 'cancelled', 'canceled', 'expired'].includes(job.status ?? '')) {
    const error = new Error(`Compatible video failed. ${compatibleErrorDetail(job, opts.apiKey)}`);
    opts.onTerminalError?.(error);
    throw error;
  }
  return job;
}

async function download(url: string, apiKey: string | undefined, signal: AbortSignal) {
  // Fetch strips Authorization on cross-origin redirects to signed media URLs.
  const response = await compatibleFetch(url, {
    headers: compatHeaders(apiKey), signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`Compatible video download failed (HTTP ${response.status}).`);
  }
  return readBoundedResponse(response, 256 * 1024 * 1024);
}

export async function generateCompatibleVideo(opts: Options & { providerId: string; descriptor: ModelDescriptor }, tasks: VideoSubmissions) {
  const protocol = compatibleVideoProtocol(opts.providerId, opts.baseUrl, opts.model);
  const model = opts.descriptor;
  if (!opts.apiKey?.trim()) throw new MissingProviderCredentialsError('Compatible video API key is missing.');
  if (model.available === false || model.modality !== 'video' || protocol === 'unsupported' || model.compatible?.protocol !== protocol) {
    throw new Error('Unsupported compatible video protocol or model.');
  }
  if (opts.generateAudio !== undefined && typeof opts.generateAudio !== 'boolean') {
    throw new Error('Video generateAudio must be a boolean.');
  }
  await opts.onQueueState?.({ status: 'running', reason: 'direct' });
  const caps = model.capabilities;
  const resolution = opts.useModelResolution ? compatibleVideoResolution(model) ?? opts.resolution : opts.resolution;
  // Record the selected specification at the same boundary as the actual POST.
  const request = {
    ...opts, resolution, apiKey: opts.apiKey,
    // Older canvases can retain the audio toggle after switching to a silent model.
    generateAudio: model.supportsAudioOutput ? opts.generateAudio : undefined,
    beforeDispatch: async () => opts.beforeDispatch?.(undefined, { durationSec: opts.duration, resolution }),
  };
  if (protocol === 'ark-video') {
    const mode = opts.mode ? canonicalizeVideoMode(opts.mode) : opts.lastImage ? 'first-last-frame' :
      opts.image ? 'image-to-video' : opts.referenceImages?.length ? 'reference-to-video' : 'text-to-video';
    if (!mode || !model.supportedModes?.includes(mode) ||
        (mode === 'reference-to-video' && (opts.referenceImages?.length ?? 0) > (caps?.maxInputImages ?? Infinity))) {
      throw new Error('Ark model does not support these video inputs.');
    }
    return generateArkVideo(request, tasks);
  }
  if (protocol === 'agnes-video') {
    const { generateAgnesVideo } = await import('./agnes-video.ts');
    return generateAgnesVideo(request, tasks);
  }
  return generateOpenAIVideo(request, tasks);
}

export async function generateOpenAIVideo(opts: Options, tasks: VideoSubmissions = new Map()) {
  const timeout = AbortSignal.timeout(90 * 60_000);
  const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
  signal.throwIfAborted();
  const { ffmpeg } = await resolveMediaBinaries();
  if (!ffmpeg) throw new Error('Install FFmpeg before generating compatible videos.');
  const { body, identity } = await videoPayload(opts, ffmpeg, signal);
  const url = opts.baseUrl.trim().replace(/\/+$/, '') + '/videos';
  const headers = compatHeaders(opts.apiKey, typeof body === 'string' ? { 'Content-Type': 'application/json' } : {});
  if (opts.idempotencyKey) headers['Idempotency-Key'] = createHash('sha256').update(opts.idempotencyKey).digest('hex');
  signal.throwIfAborted();
  await opts.beforeDispatch?.();
  signal.throwIfAborted();
  let job: Job | undefined;
  const id = await submitVideoOnce(tasks, opts, 'openai-videos', identity, async rejected => {
    const edit = canonicalizeVideoMode(opts.mode) === 'video-to-video';
    job = await readJob(await compatibleFetch(edit ? url + '/edits' : url, {
      method: 'POST', headers, body, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(edit ? 300_000 : 60_000)]),
    }), opts, rejected);
    const id = job.id;
    if (typeof id !== 'string' || !id.trim() || id === '.' || id === '..') throw new Error('Missing or invalid video job ID.');
    return id;
  });
  const statusUrl = url + '/' + encodeURIComponent(id);
  while (job?.status !== 'completed') {
    if (job) {
      if (job.status !== 'queued' && job.status !== 'in_progress') throw new Error('Unknown compatible video job status.');
      await opts.onProgress?.(job.status);
      if (typeof job.progress === 'number' && Number.isFinite(job.progress)) {
        opts.onProgressUpdate?.(Math.max(0, Math.min(99, job.progress)));
      }
      await delay(3000, undefined, { signal });
    }
    job = await lookupVideoJob(statusUrl, opts.apiKey, signal, 3000, 60_000, response => readJob(response, opts));
    if (job.id !== undefined && job.id !== id) throw new Error('Mismatched compatible video job ID.');
  }
  const buffer = await download(statusUrl + '/content', opts.apiKey, signal);
  await validateMp4Buffer(buffer, ffmpeg, signal);
  return { predictionId: id, outputs: [{ buffer, mimeType: 'video/mp4' }] };
}
