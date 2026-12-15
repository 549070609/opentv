/**
 * Runtime locale + inline-string translation.
 *
 * Most UI copy in OpenTV is written inline as `isZh ? '中文' : 'English'`.
 * Those sites are routed through `tx(zh, en, args?)`:
 *   - zh-CN → the Chinese source string
 *   - en-US → the English source string
 *   - ja-JP / ko-KR → looked up by the English source string in the
 *     inline dictionaries; falls back to English when a key is missing.
 *
 * Placeholders `{0}`, `{1}`… are only substituted when `args` is passed, so
 * literal braces in plain strings (JSON snippets etc.) are left untouched.
 */
import { jaInline } from './inline/ja';
import { koInline } from './inline/ko';

export type Locale = 'zh-CN' | 'en-US' | 'ja-JP' | 'ko-KR';

export const SUPPORTED_LOCALES: ReadonlyArray<{ value: Locale; label: string; short: string }> = [
  { value: 'zh-CN', label: '简体中文', short: '中文' },
  { value: 'en-US', label: 'English', short: 'EN' },
  { value: 'ja-JP', label: '日本語', short: '日本語' },
  { value: 'ko-KR', label: '한국어', short: '한국어' },
];

export function isLocale(value: unknown): value is Locale {
  return value === 'zh-CN' || value === 'en-US' || value === 'ja-JP' || value === 'ko-KR';
}

/** Map a BCP-47 tag (navigator.language, ?lang=, etc.) to a supported locale. */
export function normalizeLocale(tag: string | null | undefined): Locale | null {
  if (!tag) return null;
  const v = tag.trim().toLowerCase();
  if (!v) return null;
  if (v.startsWith('zh')) return 'zh-CN';
  if (v.startsWith('ja')) return 'ja-JP';
  if (v.startsWith('ko')) return 'ko-KR';
  if (v.startsWith('en')) return 'en-US';
  return null;
}

const INLINE: Partial<Record<Locale, Record<string, string>>> = {
  'ja-JP': jaInline,
  'ko-KR': koInline,
};

let current: Locale = 'zh-CN';

export function setRuntimeLocale(locale: Locale): void {
  current = locale;
}

export function getRuntimeLocale(): Locale {
  return current;
}

function format(template: string, args: ReadonlyArray<unknown>): string {
  return template.replace(/\{(\d+)\}/g, (match, index: string) => {
    const i = Number(index);
    return i < args.length ? String(args[i] ?? '') : match;
  });
}

export function tx(zh: string, en: string, args?: ReadonlyArray<unknown>): string {
  let out: string;
  if (current === 'zh-CN') out = zh;
  else if (current === 'en-US') out = en;
  else out = INLINE[current]?.[en] ?? en;
  return args ? format(out, args) : out;
}
