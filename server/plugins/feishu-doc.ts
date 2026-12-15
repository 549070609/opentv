import { execFile as execFileCallback } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  FeishuApiBase,
  FeishuAuthMode,
  FeishuCheckResult,
  FeishuLarkCliStatus,
  FeishuOpenApiStatus,
  FetchedDocumentResult,
} from '../../shared/types.ts';
import { findExecutable, localPath, pathCandidates } from '../executables.ts';
import { redactSecrets } from '../mcp/doctor.ts';
import { PluginError } from './errors.ts';
import { extractTitleFromMarkdown, MAX_MARKDOWN_CHARS } from './markdown-import.ts';

const execFileAsync = promisify(execFileCallback);

const ALLOWED_FEISHU_DOMAINS = ['feishu.cn', 'larksuite.com', 'larkoffice.com'] as const;
const STRICT_HOSTNAME_RE = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
const STRICT_DOC_TOKEN_RE = /^[A-Za-z0-9]{12,64}$/;
const STRICT_MEDIA_TOKEN_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/;

const CLI_STATUS_TIMEOUT_MS = 10_000;
const CLI_FETCH_TIMEOUT_MS = 30_000;
const CLI_MEDIA_TIMEOUT_MS = 30_000;
const CLI_MAX_BUFFER_BYTES = 10 * 1024 * 1024;
const HTTP_TIMEOUT_MS = 20_000;
const MAX_OPENAPI_PAGES = 10;
export const MAX_FEISHU_DOWNLOAD_IMAGES = 8;
export const MAX_FEISHU_IMAGE_BYTES = 10 * 1024 * 1024;

export interface ParsedFeishuDoc {
  docType: 'docx' | 'wiki' | 'unknown';
  token: string;
  host?: string;
  brand: FeishuApiBase;
  canonicalUrl?: string;
  cliTarget: string;
}

export type ExecFileLike = (
  file: string,
  args: readonly string[],
  options?: {
    cwd?: string;
    timeout?: number;
    maxBuffer?: number;
    windowsHide?: boolean;
    env?: NodeJS.ProcessEnv;
  },
) => Promise<{ stdout: string; stderr: string }>;

export interface FeishuPluginDeps {
  execFile?: ExecFileLike;
  findLarkCli?: () => Promise<string | undefined>;
  fetch?: typeof fetch;
  env?: Readonly<Record<string, string | undefined>>;
  /** Test-only override; never wired from HTTP input. */
  openApiOriginOverride?: string;
}

export interface FeishuOpenApiCredentials {
  appId?: string;
  appSecret?: string;
  apiBase: FeishuApiBase;
  preferredMode: FeishuAuthMode;
  source: 'config' | 'env' | 'none';
  appSecretPreview?: string;
}

function isAllowedFeishuHostname(hostname: string): FeishuApiBase | null {
  const lower = hostname.trim().toLowerCase();
  if (!STRICT_HOSTNAME_RE.test(lower)) return null;
  for (const domain of ALLOWED_FEISHU_DOMAINS) {
    if (lower === domain || lower.endsWith(`.${domain}`)) {
      return domain === 'feishu.cn' ? 'feishu' : 'lark';
    }
  }
  return null;
}

export function parseFeishuDocInput(rawInput: string): ParsedFeishuDoc {
  if (typeof rawInput !== 'string') {
    throw new PluginError('FEISHU_INVALID_INPUT', 'Feishu document URL or token is required.', 400);
  }
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new PluginError('FEISHU_INVALID_INPUT', 'Feishu document URL or token cannot be empty.', 400);
  }
  if (trimmed.length > 2048) {
    throw new PluginError('FEISHU_INVALID_INPUT', 'Feishu document URL is too long.', 400);
  }
  if (/[\x00-\x1f\x7f\s\\]/.test(trimmed)) {
    throw new PluginError(
      'FEISHU_INVALID_INPUT',
      'Feishu document URL or token contains invalid whitespace or control characters.',
      400,
    );
  }

  // URL form
  if (trimmed.includes('://') || trimmed.includes('/')) {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new PluginError(
        'FEISHU_INVALID_URL',
        'Invalid Feishu document URL. Expected https://<tenant>.feishu.cn/docx/<token> or /wiki/<token>.',
        400,
      );
    }

    if (parsed.protocol !== 'https:') {
      throw new PluginError(
        'FEISHU_UNSAFE_URL',
        'Only HTTPS Feishu / Lark document URLs are allowed.',
        400,
      );
    }
    if (parsed.username || parsed.password || parsed.port) {
      throw new PluginError(
        'FEISHU_UNSAFE_URL',
        'Feishu URL must not include credentials or custom ports.',
        400,
      );
    }

    const brand = isAllowedFeishuHostname(parsed.hostname);
    if (!brand) {
      throw new PluginError(
        'FEISHU_UNTRUSTED_HOST',
        'Untrusted host. Only *.feishu.cn, *.larksuite.com, and *.larkoffice.com URLs are allowed.',
        400,
      );
    }

    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    const match = cleanPath.match(/^\/(docx|wiki)\/([A-Za-z0-9]{12,64})$/);
    if (!match) {
      const unsupported = cleanPath.match(/^\/(sheets|base|slides|mindnotes|docs|file|drive)\b/i);
      if (unsupported) {
        throw new PluginError(
          'FEISHU_UNSUPPORTED_DOC_TYPE',
          `Unsupported Feishu resource type "/${unsupported[1]}". Only cloud documents (/docx/... and /wiki/...) are supported.`,
          400,
        );
      }
      throw new PluginError(
        'FEISHU_INVALID_URL',
        'Invalid Feishu document path. Expected /docx/<token> or /wiki/<token>.',
        400,
      );
    }

    const docType = match[1] as 'docx' | 'wiki';
    const token = match[2];
    const host = parsed.hostname.toLowerCase();
    const canonicalUrl = `https://${host}/${docType}/${token}`;
    return {
      docType,
      token,
      host,
      brand,
      canonicalUrl,
      cliTarget: canonicalUrl,
    };
  }

  // Pure document token form
  if (!STRICT_DOC_TOKEN_RE.test(trimmed)) {
    throw new PluginError(
      'FEISHU_INVALID_TOKEN',
      'Invalid Feishu document token. Expected a 12-64 character alphanumeric token or a valid Feishu/Lark /docx/ or /wiki/ URL.',
      400,
    );
  }

  return {
    docType: 'unknown',
    token: trimmed,
    brand: 'feishu',
    cliTarget: trimmed,
  };
}

export function validateFeishuMediaToken(rawToken: string): string {
  const trimmed = String(rawToken ?? '').trim();
  if (!STRICT_MEDIA_TOKEN_RE.test(trimmed)) {
    throw new PluginError('FEISHU_INVALID_MEDIA_TOKEN', 'Invalid Feishu media token.', 400);
  }
  return trimmed;
}

export function resolveFeishuApiOrigin(
  apiBase: FeishuApiBase,
  deps?: FeishuPluginDeps,
): string {
  if (deps?.openApiOriginOverride) {
    return deps.openApiOriginOverride.replace(/\/+$/, '');
  }
  return apiBase === 'lark' ? 'https://open.larksuite.com' : 'https://open.feishu.cn';
}

async function defaultExecFile(
  file: string,
  args: readonly string[],
  options?: {
    cwd?: string;
    timeout?: number;
    maxBuffer?: number;
    windowsHide?: boolean;
    env?: NodeJS.ProcessEnv;
  },
): Promise<{ stdout: string; stderr: string }> {
  const res = await execFileAsync(file, [...args], {
    ...(options?.cwd ? { cwd: options.cwd } : {}),
    timeout: options?.timeout ?? CLI_FETCH_TIMEOUT_MS,
    maxBuffer: options?.maxBuffer ?? CLI_MAX_BUFFER_BYTES,
    windowsHide: options?.windowsHide ?? true,
    env: options?.env,
    encoding: 'utf8',
  });
  return {
    stdout: typeof res.stdout === 'string' ? res.stdout : String(res.stdout ?? ''),
    stderr: typeof res.stderr === 'string' ? res.stderr : String(res.stderr ?? ''),
  };
}

function buildLarkCliEnv(deps?: FeishuPluginDeps): NodeJS.ProcessEnv {
  return {
    ...(deps?.env ?? process.env),
    LARKSUITE_CLI_NO_UPDATE_NOTIFIER: '1',
    LARKSUITE_CLI_NO_SKILLS_NOTIFIER: '1',
  };
}

export function collectLarkCliCandidates(
  env: Readonly<Record<string, string | undefined>> = process.env,
  platform: NodeJS.Platform = process.platform,
): Array<string | undefined> {
  // On Windows, Node >= 22.18 rejects .cmd/.bat shims via shell-free execFile (EINVAL).
  // @larksuite/cli exposes `bin: { "lark-cli": "scripts/run.js" }` (producing lark-cli.cmd in PATH)
  // while bundling the native Go binary at `node_modules/@larksuite/cli/bin/lark-cli.exe`.
  const names = platform === 'win32' ? ['lark-cli.exe'] : ['lark-cli'];
  const explicitBin = env.OPENTV_LARK_CLI_BIN?.trim() || undefined;
  const safeExplicitBin =
    explicitBin && (platform !== 'win32' || explicitBin.toLowerCase().endsWith('.exe'))
      ? explicitBin
      : undefined;
  const candidates: Array<string | undefined> = [
    safeExplicitBin,
    ...pathCandidates(names, env.PATH ?? '', platform),
  ];

  if (platform === 'win32') {
    const seenWinDirs = new Set<string>();
    const addWinNpmRoot = (dir: string | undefined) => {
      const clean = dir && localPath(dir, 'win32');
      if (!clean || seenWinDirs.has(clean.toLowerCase())) return;
      seenWinDirs.add(clean.toLowerCase());
      candidates.push(
        path.win32.join(clean, 'node_modules', '@larksuite', 'cli', 'bin', 'lark-cli.exe'),
        path.win32.join(clean, '..', 'node_modules', '@larksuite', 'cli', 'bin', 'lark-cli.exe'),
      );
    };
    for (const entry of (env.PATH ?? '').split(path.win32.delimiter)) {
      addWinNpmRoot(entry);
    }
    if (env.APPDATA) {
      addWinNpmRoot(path.win32.join(env.APPDATA, 'npm'));
    }
  } else {
    const home = os.homedir();
    candidates.push(
      path.join(path.dirname(process.execPath), 'lark-cli'),
      '/opt/homebrew/bin/lark-cli',
      '/usr/local/bin/lark-cli',
      path.join(home, '.local', 'bin', 'lark-cli'),
      path.join(home, '.npm-global', 'bin', 'lark-cli'),
    );
  }
  return candidates;
}

export async function findLarkCliBinary(
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<string | undefined> {
  return findExecutable(collectLarkCliCandidates(env, process.platform));
}

function redactFeishuMessage(
  raw: string,
  extraSecrets: Record<string, string | undefined> = {},
): string {
  return redactSecrets(raw, { ...process.env, ...extraSecrets });
}

interface ParsedLarkCliError {
  message: string;
  isAuth: boolean;
  missingScopes?: string[];
}

function formatLarkCliErrorEnvelope(
  rawJsonText: string,
  extraSecrets: Record<string, string | undefined> = {},
): ParsedLarkCliError | null {
  const trimmed = rawJsonText.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed) as {
      ok?: unknown;
      error?: {
        type?: unknown;
        subtype?: unknown;
        message?: unknown;
        hint?: unknown;
        missing_scopes?: unknown;
      };
      message?: unknown;
    };
    if (!parsed || typeof parsed !== 'object' || parsed.ok !== false) return null;
    const errObj = parsed.error && typeof parsed.error === 'object' ? parsed.error : undefined;
    const baseMsg = String(errObj?.message || parsed.message || 'lark-cli returned an error').trim();
    const missingScopes = Array.isArray(errObj?.missing_scopes)
      ? errObj.missing_scopes.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      : [];
    const hint = typeof errObj?.hint === 'string' && errObj.hint.trim() ? errObj.hint.trim() : undefined;
    const subtype = typeof errObj?.subtype === 'string' ? errObj.subtype : '';
    const errType = typeof errObj?.type === 'string' ? errObj.type : '';

    const parts = [baseMsg];
    if (missingScopes.length > 0) {
      parts.push(`Missing scopes: ${missingScopes.join(', ')}`);
    }
    if (hint) {
      parts.push(hint);
    } else if (missingScopes.length > 0) {
      parts.push('Run `lark-cli auth login --domain docs` to grant document read permissions.');
    }

    const isAuth =
      errType === 'authorization' ||
      errType === 'authentication' ||
      subtype === 'missing_scope' ||
      missingScopes.length > 0 ||
      /login|unauth|token|permission|scope|401|403/i.test(baseMsg);

    return {
      message: redactFeishuMessage(parts.join(' · '), extraSecrets),
      isAuth,
      ...(missingScopes.length > 0 ? { missingScopes } : {}),
    };
  } catch {
    return null;
  }
}

function extractErrorOutput(
  error: unknown,
  extraSecrets: Record<string, string | undefined> = {},
): ParsedLarkCliError {
  if (error && typeof error === 'object') {
    const err = error as Error & { stderr?: string; stdout?: string; code?: string | number; killed?: boolean };
    if (err.killed) return { message: 'Command timed out', isAuth: false };
    for (const candidate of [err.stderr, err.stdout]) {
      if (typeof candidate === 'string' && candidate.trim()) {
        const envelope = formatLarkCliErrorEnvelope(candidate, extraSecrets);
        if (envelope) return envelope;
      }
    }
    const pieces = [err.stderr?.trim(), err.stdout?.trim(), err.message?.trim()].filter(Boolean);
    const message = redactFeishuMessage(pieces.join(' | ') || 'Unknown CLI error', extraSecrets);
    return {
      message,
      isAuth: /login|unauth|token|permission|scope|401|403/i.test(message),
    };
  }
  const message = redactFeishuMessage(String(error ?? 'Unknown error'), extraSecrets);
  return {
    message,
    isAuth: /login|unauth|token|permission|scope|401|403/i.test(message),
  };
}

export async function checkLarkCliStatus(
  deps: FeishuPluginDeps = {},
): Promise<FeishuLarkCliStatus> {
  const env = deps.env ?? process.env;
  const bin = deps.findLarkCli ? await deps.findLarkCli() : await findLarkCliBinary(env);
  if (!bin) {
    return {
      installed: false,
      loggedIn: false,
      identity: 'none',
      message: 'lark-cli not found in PATH',
    };
  }

  const runExec = deps.execFile ?? defaultExecFile;
  const childEnv = buildLarkCliEnv(deps);
  let version: string | undefined;
  try {
    const verRes = await runExec(bin, ['--version'], {
      timeout: 5_000,
      maxBuffer: 64 * 1024,
      windowsHide: true,
      env: childEnv,
    });
    const m = (verRes.stdout || verRes.stderr).match(/(\d+\.\d+\.\d+[^\s]*)/);
    version = m?.[1] || verRes.stdout.trim().slice(0, 64) || undefined;
  } catch {
    // Non-fatal; continue to auth status check
  }

  try {
    const authRes = await runExec(bin, ['auth', 'status', '--json'], {
      timeout: CLI_STATUS_TIMEOUT_MS,
      maxBuffer: 1024 * 1024,
      windowsHide: true,
      env: childEnv,
    });
    const rawParsed = JSON.parse(authRes.stdout) as {
      data?: Record<string, unknown>;
      brand?: string;
      identity?: string;
      identities?: {
        user?: {
          status?: string;
          available?: boolean;
          userName?: string;
          tokenStatus?: string;
          scope?: string;
          message?: string;
        };
        bot?: {
          status?: string;
          available?: boolean;
          message?: string;
        };
      };
    };
    const parsed = (
      rawParsed && typeof rawParsed.data === 'object' && rawParsed.data !== null && 'identities' in rawParsed.data
        ? rawParsed.data
        : rawParsed
    ) as typeof rawParsed;

    const user = parsed.identities?.user;
    const bot = parsed.identities?.bot;
    const userReady = Boolean(
      user &&
        (user.available === true || user.status === 'ready') &&
        user.tokenStatus !== 'expired' &&
        user.tokenStatus !== 'invalid',
    );
    const botReady = Boolean(bot && (bot.available === true || bot.status === 'ready'));
    const identity: 'user' | 'bot' | 'none' = userReady ? 'user' : botReady ? 'bot' : 'none';
    const loggedIn = identity !== 'none';
    const scopeStr = typeof user?.scope === 'string' ? user.scope : '';
    const hasDocReadScope = scopeStr
      ? /docx:document:readonly|docs:document\.content:read/i.test(scopeStr)
      : undefined;

    return {
      installed: true,
      ...(version ? { version } : {}),
      loggedIn,
      identity,
      ...(parsed.brand ? { brand: String(parsed.brand) } : {}),
      ...(userReady && user?.userName ? { userName: String(user.userName) } : {}),
      ...(hasDocReadScope !== undefined ? { hasDocReadScope } : {}),
      message: loggedIn
        ? userReady
          ? `User identity ready${user?.userName ? ` (${user.userName})` : ''}`
          : 'Bot identity ready'
        : user?.message || bot?.message || 'Not signed in. Run `lark-cli auth login --recommend`.',
    };
  } catch (error) {
    return {
      installed: true,
      ...(version ? { version } : {}),
      loggedIn: false,
      identity: 'none',
      message: extractErrorOutput(error).message.slice(0, 240),
    };
  }
}

function extractImageTokensFromContent(
  content: string,
  referenceMap?: Record<string, unknown>,
): string[] {
  const found = new Set<string>();

  const addCandidate = (raw: unknown) => {
    if (typeof raw !== 'string') return;
    const trimmed = raw.trim();
    if (STRICT_MEDIA_TOKEN_RE.test(trimmed)) {
      found.add(trimmed);
    }
  };

  // Check structured reference_map from lark-cli docs +fetch
  if (referenceMap && typeof referenceMap === 'object') {
    for (const [groupKey, groupVal] of Object.entries(referenceMap)) {
      if (!/image|media|img/i.test(groupKey) || !groupVal || typeof groupVal !== 'object') continue;
      for (const entry of Object.values(groupVal as Record<string, unknown>)) {
        if (entry && typeof entry === 'object') {
          const rec = entry as Record<string, unknown>;
          addCandidate(rec.token);
          addCandidate(rec.file_token);
          addCandidate(rec.src);
        }
      }
    }
  }

  // Match residual DocxXML <img token="..."/> or <img src="..."/>
  const imgTagRe = /<img\b[^>]*\b(?:token|src)=["']([A-Za-z0-9][A-Za-z0-9_-]{7,79})["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = imgTagRe.exec(content)) !== null) {
    if (!/^https?:\/\//i.test(match[1])) {
      addCandidate(match[1]);
    }
  }

  return [...found].slice(0, MAX_FEISHU_DOWNLOAD_IMAGES);
}

function normalizeLarkCliMarkdown(rawContent: string): { titleFromTag?: string; markdown: string } {
  let text = rawContent.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  let titleFromTag: string | undefined;

  const titleMatch = text.match(/^\s*<title>([\s\S]*?)<\/title>\s*/i);
  if (titleMatch) {
    titleFromTag = titleMatch[1].replace(/<[^>]+>/g, '').trim() || undefined;
    text = text.slice(titleMatch[0].length);
  }

  return {
    titleFromTag,
    markdown: text.trim(),
  };
}

export async function fetchFeishuDocViaCli(
  parsed: ParsedFeishuDoc,
  deps: FeishuPluginDeps = {},
  opts?: { asIdentity?: 'user' | 'bot' },
): Promise<FetchedDocumentResult> {
  const env = deps.env ?? process.env;
  const bin = deps.findLarkCli ? await deps.findLarkCli() : await findLarkCliBinary(env);
  if (!bin) {
    throw new PluginError(
      'FEISHU_CLI_NOT_INSTALLED',
      'lark-cli is not installed on this machine. Run `npx @larksuite/cli@latest install` or configure Feishu OpenAPI credentials.',
      400,
    );
  }

  const runExec = deps.execFile ?? defaultExecFile;
  const childEnv = buildLarkCliEnv(deps);
  const fetchArgs = [
    'docs',
    '+fetch',
    ...(opts?.asIdentity ? ['--as', opts.asIdentity] : []),
    '--doc',
    parsed.cliTarget,
    '--doc-format',
    'markdown',
    '--detail',
    'simple',
  ];
  let stdout = '';
  try {
    const res = await runExec(bin, fetchArgs, {
      timeout: CLI_FETCH_TIMEOUT_MS,
      maxBuffer: CLI_MAX_BUFFER_BYTES,
      windowsHide: true,
      env: childEnv,
    });
    stdout = res.stdout;
  } catch (error) {
    const parsedErr = extractErrorOutput(error);
    const isTimeout = /timed out|timeout/i.test(parsedErr.message);
    throw new PluginError(
      isTimeout
        ? 'FEISHU_CLI_TIMEOUT'
        : parsedErr.missingScopes?.length
          ? 'FEISHU_CLI_MISSING_SCOPE'
          : parsedErr.isAuth
            ? 'FEISHU_CLI_AUTH_ERROR'
            : 'FEISHU_CLI_FETCH_FAILED',
      `lark-cli failed to fetch document: ${parsedErr.message}`,
      isTimeout ? 504 : parsedErr.isAuth ? 401 : 502,
    );
  }

  let payload: Record<string, any>;
  try {
    payload = JSON.parse(stdout) as Record<string, any>;
  } catch {
    throw new PluginError(
      'FEISHU_CLI_INVALID_RESPONSE',
      'lark-cli returned non-JSON output while reading the document.',
      502,
    );
  }

  if (payload.ok === false) {
    const parsedEnvelope = formatLarkCliErrorEnvelope(stdout);
    const errMsg =
      parsedEnvelope?.message ||
      redactFeishuMessage(
        String(payload.error?.message || payload.message || payload.error || 'lark-cli returned an error'),
      );
    throw new PluginError(
      parsedEnvelope?.missingScopes?.length
        ? 'FEISHU_CLI_MISSING_SCOPE'
        : parsedEnvelope?.isAuth
          ? 'FEISHU_CLI_AUTH_ERROR'
          : 'FEISHU_CLI_FETCH_FAILED',
      `lark-cli error: ${errMsg}`,
      parsedEnvelope?.isAuth ? 401 : 502,
    );
  }

  const doc = (payload.data?.document ?? payload.data ?? payload) as Record<string, unknown>;
  const rawContent =
    typeof doc.content === 'string'
      ? doc.content
      : typeof doc.markdown === 'string'
        ? doc.markdown
        : '';

  const { titleFromTag, markdown } = normalizeLarkCliMarkdown(rawContent);
  if (!markdown) {
    throw new PluginError(
      'FEISHU_EMPTY_DOCUMENT',
      'The Feishu document returned empty content.',
      422,
    );
  }
  if (markdown.length > MAX_MARKDOWN_CHARS) {
    throw new PluginError(
      'PLUGIN_CONTENT_TOO_LARGE',
      `Feishu document exceeds maximum supported length (${MAX_MARKDOWN_CHARS.toLocaleString()} characters).`,
      413,
    );
  }

  const explicitTitle =
    (typeof doc.title === 'string' && doc.title.trim()) ||
    titleFromTag ||
    undefined;
  const title = extractTitleFromMarkdown(markdown, {
    explicitTitle,
    fallback: `飞书文档 ${parsed.token.slice(0, 8)}`,
  });

  const referenceMap =
    doc.reference_map && typeof doc.reference_map === 'object'
      ? (doc.reference_map as Record<string, unknown>)
      : undefined;
  const imageTokens = extractImageTokensFromContent(rawContent, referenceMap);
  const warnings: string[] = [];
  if (typeof doc.tips === 'string' && doc.tips.trim()) {
    warnings.push(doc.tips.trim().slice(0, 300));
  }

  return {
    source: 'feishu',
    mode: 'lark-cli',
    apiBase: parsed.brand,
    docType: parsed.docType,
    docToken: typeof doc.document_id === 'string' && doc.document_id.trim() ? doc.document_id.trim() : parsed.token,
    ...(parsed.canonicalUrl ? { sourceUrl: parsed.canonicalUrl } : {}),
    title,
    markdown,
    ...(typeof doc.revision_id === 'number' ? { revisionId: doc.revision_id } : {}),
    charCount: markdown.length,
    lineCount: markdown.split('\n').length,
    ...(imageTokens.length > 0 ? { imageTokens } : {}),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

// ==================== MODE B: FEISHU OPENAPI ====================

async function fetchJsonStrict(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  extraSecrets: Record<string, string | undefined>,
): Promise<Record<string, any>> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const isTimeout = /timeout|abort/i.test(msg);
    throw new PluginError(
      isTimeout ? 'FEISHU_OPENAPI_TIMEOUT' : 'FEISHU_OPENAPI_NETWORK_ERROR',
      redactFeishuMessage(`Feishu OpenAPI request failed: ${msg}`, extraSecrets),
      isTimeout ? 504 : 502,
    );
  }

  const rawText = await res.text();
  let parsed: Record<string, any>;
  try {
    parsed = rawText ? (JSON.parse(rawText) as Record<string, any>) : {};
  } catch {
    throw new PluginError(
      'FEISHU_OPENAPI_INVALID_RESPONSE',
      redactFeishuMessage(`Feishu OpenAPI returned HTTP ${res.status} with non-JSON body.`, extraSecrets),
      502,
    );
  }

  if (!res.ok || (typeof parsed.code === 'number' && parsed.code !== 0)) {
    const apiMsg = redactFeishuMessage(
      String(parsed.msg || parsed.message || `HTTP ${res.status}`),
      extraSecrets,
    );
    const status = res.status === 401 || res.status === 403 ? res.status : 502;
    throw new PluginError(
      res.status === 401 || res.status === 403 ? 'FEISHU_OPENAPI_AUTH_ERROR' : 'FEISHU_OPENAPI_ERROR',
      `Feishu OpenAPI error${parsed.code ? ` (${parsed.code})` : ''}: ${apiMsg}`,
      status,
    );
  }

  return parsed;
}

export async function acquireFeishuTenantToken(
  creds: { appId: string; appSecret: string; apiBase: FeishuApiBase },
  deps: FeishuPluginDeps = {},
): Promise<string> {
  const fetchImpl = deps.fetch ?? fetch;
  const origin = resolveFeishuApiOrigin(creds.apiBase, deps);
  const secrets = { FEISHU_APP_SECRET: creds.appSecret };

  const json = await fetchJsonStrict(
    fetchImpl,
    `${origin}/open-apis/auth/v3/tenant_access_token/internal`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        app_id: creds.appId,
        app_secret: creds.appSecret,
      }),
    },
    secrets,
  );

  const token = typeof json.tenant_access_token === 'string' ? json.tenant_access_token.trim() : '';
  if (!token) {
    throw new PluginError(
      'FEISHU_OPENAPI_AUTH_ERROR',
      'Feishu OpenAPI did not return a tenant_access_token.',
      401,
    );
  }
  return token;
}

export async function verifyFeishuOpenApiCredentials(
  creds: FeishuOpenApiCredentials,
  deps: FeishuPluginDeps = {},
): Promise<FeishuOpenApiStatus> {
  const baseStatus: FeishuOpenApiStatus = {
    configured: Boolean(creds.appId && creds.appSecret),
    ...(creds.appId ? { appId: creds.appId } : {}),
    hasAppSecret: Boolean(creds.appSecret),
    ...(creds.appSecretPreview ? { appSecretPreview: creds.appSecretPreview } : {}),
    apiBase: creds.apiBase,
    source: creds.source,
  };

  if (!creds.appId || !creds.appSecret) {
    return baseStatus;
  }

  try {
    await acquireFeishuTenantToken(
      { appId: creds.appId, appSecret: creds.appSecret, apiBase: creds.apiBase },
      deps,
    );
    return {
      ...baseStatus,
      verified: true,
    };
  } catch (error) {
    return {
      ...baseStatus,
      verified: false,
      error: redactFeishuMessage(
        error instanceof Error ? error.message : String(error),
        { FEISHU_APP_SECRET: creds.appSecret },
      ),
    };
  }
}

interface DocxTextElement {
  text_run?: {
    content?: string;
    text_element_style?: {
      bold?: boolean;
      italic?: boolean;
      inline_code?: boolean;
      strikethrough?: boolean;
      link?: { url?: string };
    };
  };
  mention_doc?: { title?: string };
  equation?: { content?: string };
}

function renderTextElements(elements: DocxTextElement[] | undefined): string {
  if (!Array.isArray(elements)) return '';
  return elements
    .map((el) => {
      if (el.text_run) {
        let text = String(el.text_run.content ?? '');
        const style = el.text_run.text_element_style;
        if (text && style?.inline_code) text = `\`${text}\``;
        if (text && style?.bold) text = `**${text}**`;
        if (text && style?.italic) text = `*${text}*`;
        if (text && style?.strikethrough) text = `~~${text}~~`;
        return text;
      }
      if (el.mention_doc?.title) return el.mention_doc.title;
      if (el.equation?.content) return el.equation.content;
      return '';
    })
    .join('');
}

function renderDocxBlocksToMarkdown(blocks: Array<Record<string, any>>): {
  title?: string;
  markdown: string;
  imageTokens: string[];
} {
  let pageTitle: string | undefined;
  const lines: string[] = [];
  const imageTokens: string[] = [];

  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    const type = Number(block.block_type);

    if (type === 1 && block.page) {
      const t = renderTextElements(block.page.elements).trim();
      if (t) pageTitle = t;
      continue;
    }
    if (type === 2 && block.text) {
      const txt = renderTextElements(block.text.elements).trim();
      if (txt) lines.push(txt, '');
      continue;
    }
    if (type >= 3 && type <= 11) {
      const level = Math.min(6, type - 2);
      const key = `heading${type - 2}`;
      const heading = block[key];
      const txt = renderTextElements(heading?.elements).trim();
      if (txt) lines.push(`${'#'.repeat(level)} ${txt}`, '');
      continue;
    }
    if (type === 12 && block.bullet) {
      const txt = renderTextElements(block.bullet.elements).trim();
      if (txt) lines.push(`- ${txt}`);
      continue;
    }
    if (type === 13 && block.ordered) {
      const txt = renderTextElements(block.ordered.elements).trim();
      if (txt) lines.push(`1. ${txt}`);
      continue;
    }
    if (type === 14 && block.code) {
      const txt = renderTextElements(block.code.elements);
      if (txt.trim()) {
        lines.push('```', txt, '```', '');
      }
      continue;
    }
    if (type === 15 && block.quote) {
      const txt = renderTextElements(block.quote.elements).trim();
      if (txt) lines.push(`> ${txt}`, '');
      continue;
    }
    if (type === 17 && block.todo) {
      const checked = block.todo.style?.done ? 'x' : ' ';
      const txt = renderTextElements(block.todo.elements).trim();
      if (txt) lines.push(`- [${checked}] ${txt}`);
      continue;
    }
    if (type === 22) {
      lines.push('---', '');
      continue;
    }
    if (type === 27 && block.image?.token) {
      const token = String(block.image.token).trim();
      if (STRICT_MEDIA_TOKEN_RE.test(token) && imageTokens.length < MAX_FEISHU_DOWNLOAD_IMAGES) {
        imageTokens.push(token);
      }
      continue;
    }
  }

  return {
    title: pageTitle,
    markdown: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
    imageTokens,
  };
}

export async function fetchFeishuDocViaOpenApi(
  parsed: ParsedFeishuDoc,
  creds: FeishuOpenApiCredentials,
  deps: FeishuPluginDeps = {},
): Promise<FetchedDocumentResult> {
  if (!creds.appId || !creds.appSecret) {
    throw new PluginError(
      'FEISHU_OPENAPI_NOT_CONFIGURED',
      'Feishu OpenAPI App ID and App Secret are not configured.',
      400,
    );
  }

  const fetchImpl = deps.fetch ?? fetch;
  const apiBase: FeishuApiBase = parsed.host ? parsed.brand : creds.apiBase;
  const origin = resolveFeishuApiOrigin(apiBase, deps);
  const tenantToken = await acquireFeishuTenantToken(
    { appId: creds.appId, appSecret: creds.appSecret, apiBase },
    deps,
  );
  const secrets = {
    FEISHU_APP_SECRET: creds.appSecret,
    FEISHU_TENANT_TOKEN: tenantToken,
  };
  const authHeaders = {
    Authorization: `Bearer ${tenantToken}`,
    Accept: 'application/json',
  };

  let documentId = parsed.token;
  let wikiTitle: string | undefined;

  if (parsed.docType === 'wiki') {
    const nodeJson = await fetchJsonStrict(
      fetchImpl,
      `${origin}/open-apis/wiki/v2/spaces/get_node?token=${encodeURIComponent(parsed.token)}`,
      { method: 'GET', headers: authHeaders },
      secrets,
    );
    const node = nodeJson.data?.node as Record<string, unknown> | undefined;
    const objType = typeof node?.obj_type === 'string' ? node.obj_type : '';
    const objToken = typeof node?.obj_token === 'string' ? node.obj_token.trim() : '';
    if (objType !== 'docx') {
      throw new PluginError(
        'FEISHU_UNSUPPORTED_WIKI_NODE',
        `Wiki node "${parsed.token}" points to "${objType || 'unknown'}", not a docx cloud document.`,
        400,
      );
    }
    if (!STRICT_DOC_TOKEN_RE.test(objToken)) {
      throw new PluginError(
        'FEISHU_OPENAPI_INVALID_RESPONSE',
        'Wiki node returned an invalid document token.',
        502,
      );
    }
    documentId = objToken;
    if (typeof node?.title === 'string' && node.title.trim()) {
      wikiTitle = node.title.trim();
    }
  }

  // Fetch document metadata (title & revision)
  let docTitle: string | undefined = wikiTitle;
  let revisionId: number | undefined;
  try {
    const metaJson = await fetchJsonStrict(
      fetchImpl,
      `${origin}/open-apis/docx/v1/documents/${encodeURIComponent(documentId)}`,
      { method: 'GET', headers: authHeaders },
      secrets,
    );
    const metaDoc = metaJson.data?.document as Record<string, unknown> | undefined;
    if (typeof metaDoc?.title === 'string' && metaDoc.title.trim()) {
      docTitle = metaDoc.title.trim();
    }
    if (typeof metaDoc?.revision_id === 'number') {
      revisionId = metaDoc.revision_id;
    }
  } catch {
    // Metadata fetch is best-effort; continue to content fetch
  }

  let markdown = '';
  let imageTokens: string[] = [];
  const warnings: string[] = [];

  // Prefer structured blocks endpoint for clean Markdown & image token discovery
  try {
    const allBlocks: Array<Record<string, any>> = [];
    let pageToken: string | undefined;
    for (let page = 0; page < MAX_OPENAPI_PAGES; page += 1) {
      const qs = new URLSearchParams({ page_size: '500' });
      if (pageToken) qs.set('page_token', pageToken);
      const blocksJson = await fetchJsonStrict(
        fetchImpl,
        `${origin}/open-apis/docx/v1/documents/${encodeURIComponent(documentId)}/blocks?${qs.toString()}`,
        { method: 'GET', headers: authHeaders },
        secrets,
      );
      const items = Array.isArray(blocksJson.data?.items)
        ? (blocksJson.data.items as Array<Record<string, any>>)
        : [];
      allBlocks.push(...items);
      if (blocksJson.data?.has_more && typeof blocksJson.data?.page_token === 'string') {
        pageToken = blocksJson.data.page_token;
      } else {
        break;
      }
    }
    const rendered = renderDocxBlocksToMarkdown(allBlocks);
    if (!docTitle && rendered.title) docTitle = rendered.title;
    markdown = rendered.markdown;
    imageTokens = rendered.imageTokens;
  } catch {
    // Fall back to raw_content endpoint below
  }

  if (!markdown) {
    const rawJson = await fetchJsonStrict(
      fetchImpl,
      `${origin}/open-apis/docx/v1/documents/${encodeURIComponent(documentId)}/raw_content`,
      { method: 'GET', headers: authHeaders },
      secrets,
    );
    markdown = typeof rawJson.data?.content === 'string' ? rawJson.data.content.trim() : '';
  }

  if (!markdown) {
    throw new PluginError(
      'FEISHU_EMPTY_DOCUMENT',
      'The Feishu document returned empty content.',
      422,
    );
  }
  if (markdown.length > MAX_MARKDOWN_CHARS) {
    throw new PluginError(
      'PLUGIN_CONTENT_TOO_LARGE',
      `Feishu document exceeds maximum supported length (${MAX_MARKDOWN_CHARS.toLocaleString()} characters).`,
      413,
    );
  }

  const title = extractTitleFromMarkdown(markdown, {
    explicitTitle: docTitle,
    fallback: `飞书文档 ${documentId.slice(0, 8)}`,
  });

  return {
    source: 'feishu',
    mode: 'openapi',
    apiBase,
    docType: parsed.docType === 'unknown' ? 'docx' : parsed.docType,
    docToken: documentId,
    ...(parsed.canonicalUrl ? { sourceUrl: parsed.canonicalUrl } : {}),
    title,
    markdown,
    ...(revisionId !== undefined ? { revisionId } : {}),
    charCount: markdown.length,
    lineCount: markdown.split('\n').length,
    ...(imageTokens.length > 0 ? { imageTokens } : {}),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

// ==================== DUAL-MODE ORCHESTRATOR ====================

export async function checkFeishuReadiness(
  creds: FeishuOpenApiCredentials,
  opts: { verifyOpenApi?: boolean } = {},
  deps: FeishuPluginDeps = {},
): Promise<FeishuCheckResult> {
  const larkCli = await checkLarkCliStatus(deps);
  const openApi = opts.verifyOpenApi
    ? await verifyFeishuOpenApiCredentials(creds, deps)
    : {
        configured: Boolean(creds.appId && creds.appSecret),
        ...(creds.appId ? { appId: creds.appId } : {}),
        hasAppSecret: Boolean(creds.appSecret),
        ...(creds.appSecretPreview ? { appSecretPreview: creds.appSecretPreview } : {}),
        apiBase: creds.apiBase,
        source: creds.source,
      };

  const cliReady = larkCli.installed && larkCli.loggedIn;
  const openApiReady = openApi.configured && openApi.verified !== false;
  let recommendedMode: 'lark-cli' | 'openapi' | 'none' = 'none';
  if (creds.preferredMode === 'openapi') {
    recommendedMode = openApiReady ? 'openapi' : cliReady ? 'lark-cli' : 'none';
  } else if (creds.preferredMode === 'lark-cli') {
    recommendedMode = cliReady ? 'lark-cli' : openApiReady ? 'openapi' : 'none';
  } else {
    recommendedMode = cliReady ? 'lark-cli' : openApiReady ? 'openapi' : 'none';
  }

  return {
    ok: cliReady || openApiReady,
    recommendedMode,
    preferredMode: creds.preferredMode,
    larkCli,
    openApi,
    checkedAt: new Date().toISOString(),
  };
}

export async function fetchFeishuDocument(
  rawDocUrl: string,
  creds: FeishuOpenApiCredentials,
  opts: { mode?: FeishuAuthMode } = {},
  deps: FeishuPluginDeps = {},
): Promise<FetchedDocumentResult> {
  const parsed = parseFeishuDocInput(rawDocUrl);
  const mode = opts.mode ?? creds.preferredMode ?? 'auto';

  if (mode === 'lark-cli') {
    const cliStatus = await checkLarkCliStatus(deps);
    const asIdentity =
      cliStatus.identity === 'user' || cliStatus.identity === 'bot' ? cliStatus.identity : undefined;
    return fetchFeishuDocViaCli(parsed, deps, { asIdentity });
  }
  if (mode === 'openapi') {
    return fetchFeishuDocViaOpenApi(parsed, creds, deps);
  }

  // Auto mode: prefer local lark-cli when installed & logged in; fall back to OpenAPI if configured
  const cliStatus = await checkLarkCliStatus(deps);
  const hasOpenApi = Boolean(creds.appId && creds.appSecret);

  if (cliStatus.installed && cliStatus.loggedIn) {
    const asIdentity =
      cliStatus.identity === 'user' || cliStatus.identity === 'bot' ? cliStatus.identity : undefined;
    try {
      return await fetchFeishuDocViaCli(parsed, deps, { asIdentity });
    } catch (cliError) {
      if (hasOpenApi) {
        const res = await fetchFeishuDocViaOpenApi(parsed, creds, deps);
        const cliReason = cliError instanceof Error ? cliError.message : String(cliError);
        return {
          ...res,
          warnings: [
            ...(res.warnings ?? []),
            `lark-cli failed and automatically fell back to OpenAPI: ${redactFeishuMessage(cliReason, { FEISHU_APP_SECRET: creds.appSecret }).slice(0, 180)}`,
          ],
        };
      }
      throw cliError;
    }
  }

  if (hasOpenApi) {
    return fetchFeishuDocViaOpenApi(parsed, creds, deps);
  }

  throw new PluginError(
    'FEISHU_NOT_READY',
    cliStatus.installed
      ? 'Local lark-cli is not signed in and Feishu OpenAPI credentials are not configured. Run `lark-cli auth login --recommend`, configure App ID/Secret, or paste Markdown directly.'
      : 'Neither local lark-cli nor Feishu OpenAPI credentials are available. Run `npx @larksuite/cli@latest install`, configure App ID/Secret, or paste Markdown directly.',
    400,
  );
}

// ==================== OPTIONAL BOUNDED IMAGE DOWNLOAD ====================

function detectImageExtension(buffer: Buffer): { ext: string; mimeType: string } | null {
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { ext: '.png', mimeType: 'image/png' };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mimeType: 'image/jpeg' };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mimeType: 'image/webp' };
  }
  if (
    buffer.length >= 6 &&
    (buffer.subarray(0, 6).toString('ascii') === 'GIF87a' ||
      buffer.subarray(0, 6).toString('ascii') === 'GIF89a')
  ) {
    return { ext: '.gif', mimeType: 'image/gif' };
  }
  return null;
}

async function readResponseBufferBounded(res: Response, maxBytes: number): Promise<Buffer> {
  const contentLengthHeader = res.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new PluginError('FEISHU_MEDIA_TOO_LARGE', 'Downloaded image exceeds size bounds.', 413);
    }
  }
  if (!res.body) {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > maxBytes) {
      throw new PluginError('FEISHU_MEDIA_TOO_LARGE', 'Downloaded image exceeds size bounds.', 413);
    }
    return buf;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new PluginError('FEISHU_MEDIA_TOO_LARGE', 'Downloaded image exceeds size bounds.', 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (total === 0) {
    throw new PluginError('FEISHU_MEDIA_TOO_LARGE', 'Downloaded image is empty.', 413);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength)), total);
}

export async function downloadFeishuMediaImage(
  rawToken: string,
  mode: 'lark-cli' | 'openapi',
  creds: FeishuOpenApiCredentials,
  deps: FeishuPluginDeps = {},
  opts?: { apiBase?: FeishuApiBase; tenantToken?: string; asIdentity?: 'user' | 'bot' },
): Promise<{ buffer: Buffer; ext: string; mimeType: string }> {
  const token = validateFeishuMediaToken(rawToken);

  if (mode === 'lark-cli') {
    const env = deps.env ?? process.env;
    const bin = deps.findLarkCli ? await deps.findLarkCli() : await findLarkCliBinary(env);
    if (!bin) {
      throw new PluginError('FEISHU_CLI_NOT_INSTALLED', 'lark-cli not found for media download.', 400);
    }
    const runExec = deps.execFile ?? defaultExecFile;
    const childEnv = buildLarkCliEnv(deps);
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'opentv-feishu-media-'));
    const downloadArgs = [
      'docs',
      '+media-download',
      ...(opts?.asIdentity ? ['--as', opts.asIdentity] : []),
      '--token',
      token,
      '--type',
      'media',
      '--output',
      './media',
      '--overwrite',
    ];
    try {
      try {
        await runExec(bin, downloadArgs, {
          cwd: tmpDir,
          timeout: CLI_MEDIA_TIMEOUT_MS,
          maxBuffer: 1024 * 1024,
          windowsHide: true,
          env: childEnv,
        });
      } catch (error) {
        const parsedErr = extractErrorOutput(error, { FEISHU_APP_SECRET: creds.appSecret });
        throw new PluginError(
          'FEISHU_MEDIA_DOWNLOAD_FAILED',
          `lark-cli failed to download media: ${parsedErr.message}`,
          502,
        );
      }
      const files = await readdir(tmpDir);
      const firstFile = files.find((f) => f.startsWith('media'));
      if (!firstFile) {
        throw new PluginError('FEISHU_MEDIA_DOWNLOAD_FAILED', 'lark-cli did not write a downloaded image file.', 502);
      }
      const fullPath = path.join(tmpDir, firstFile);
      const info = await stat(fullPath);
      if (!info.isFile()) {
        throw new PluginError('FEISHU_MEDIA_DOWNLOAD_FAILED', 'Downloaded media path is not a regular file.', 502);
      }
      if (info.size <= 0 || info.size > MAX_FEISHU_IMAGE_BYTES) {
        throw new PluginError('FEISHU_MEDIA_TOO_LARGE', 'Downloaded image exceeds size bounds.', 413);
      }
      const buffer = await readFile(fullPath);
      const detected = detectImageExtension(buffer);
      if (!detected) {
        throw new PluginError('FEISHU_MEDIA_UNSUPPORTED', 'Downloaded media is not a supported image format.', 415);
      }
      return { buffer, ...detected };
    } finally {
      await rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  // OpenAPI mode
  if (!creds.appId || !creds.appSecret) {
    throw new PluginError('FEISHU_OPENAPI_NOT_CONFIGURED', 'Feishu OpenAPI credentials not configured.', 400);
  }
  const fetchImpl = deps.fetch ?? fetch;
  const effectiveApiBase: FeishuApiBase = opts?.apiBase ?? creds.apiBase;
  const origin = resolveFeishuApiOrigin(effectiveApiBase, deps);
  const tenantToken =
    opts?.tenantToken ||
    (await acquireFeishuTenantToken(
      { appId: creds.appId, appSecret: creds.appSecret, apiBase: effectiveApiBase },
      deps,
    ));
  const secrets = {
    FEISHU_APP_SECRET: creds.appSecret,
    FEISHU_TENANT_TOKEN: tenantToken,
  };

  let res: Response;
  try {
    res = await fetchImpl(
      `${origin}/open-apis/drive/v1/medias/${encodeURIComponent(token)}/download`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${tenantToken}` },
        redirect: 'error',
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      },
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    throw new PluginError(
      'FEISHU_MEDIA_DOWNLOAD_FAILED',
      redactFeishuMessage(`Failed to download Feishu media: ${msg}`, secrets),
      502,
    );
  }

  if (!res.ok) {
    throw new PluginError('FEISHU_MEDIA_DOWNLOAD_FAILED', `Failed to download Feishu media (HTTP ${res.status}).`, 502);
  }
  const buffer = await readResponseBufferBounded(res, MAX_FEISHU_IMAGE_BYTES);
  const detected = detectImageExtension(buffer);
  if (!detected) {
    throw new PluginError('FEISHU_MEDIA_UNSUPPORTED', 'Downloaded media is not a supported image format.', 415);
  }
  return { buffer, ...detected };
}
