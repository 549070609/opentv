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
  // Match on the primary language subtag only, so e.g. `kok-IN` is not read as Korean.
  const primary = tag.trim().toLowerCase().split(/[-_]/)[0];
  switch (primary) {
    case 'zh':
      return 'zh-CN';
    case 'ja':
      return 'ja-JP';
    case 'ko':
      return 'ko-KR';
    case 'en':
      return 'en-US';
    default:
      return null;
  }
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

function lookup(locale: Locale, key: string): string | undefined {
  const dict = INLINE[locale];
  // Own keys only: user-provided names such as `__proto__` or `constructor`
  // must never resolve to Object.prototype members.
  return dict && Object.hasOwn(dict, key) ? dict[key] : undefined;
}

/**
 * @param key Optional dictionary key for ja / ko when the same English source
 *   string needs different translations in different places (e.g. "Back" as a
 *   navigation button vs. "Back" as a camera angle).
 */
export function tx(zh: string, en: string, args?: ReadonlyArray<unknown>, key?: string): string {
  let out: string;
  if (current === 'zh-CN') out = zh;
  else if (current === 'en-US') out = en;
  else out = lookup(current, key ?? en) ?? en;
  return args ? format(out, args) : out;
}

/**
 * Label for a preset-like item. Official items go through `tx()`; user-created
 * items (`source: 'user'`) keep the name the user typed and are never looked up
 * in the ja / ko dictionaries.
 */
export function txLabel(item: { name: string; nameEn?: string; source?: string }): string {
  const en = item.nameEn || item.name;
  if (item.source === 'user') return current === 'zh-CN' ? item.name : en;
  return tx(item.name, en);
}
