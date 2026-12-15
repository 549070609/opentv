import { en } from './en';
import { zh } from './zh';

export type Locale = 'zh-CN' | 'en-US';
export type TranslationDict = typeof zh;

export function getTranslations(locale: Locale): TranslationDict {
  return locale === 'en-US' ? (en as unknown as TranslationDict) : zh;
}

export { zh, en };
