import { en } from './en';
import { ja } from './ja';
import { ko } from './ko';
import { zh } from './zh';
import type { Locale } from './runtime';

export type { Locale } from './runtime';
export type TranslationDict = typeof zh;

export function getTranslations(locale: Locale): TranslationDict {
  switch (locale) {
    case 'en-US':
      return en as unknown as TranslationDict;
    case 'ja-JP':
      return ja as unknown as TranslationDict;
    case 'ko-KR':
      return ko as unknown as TranslationDict;
    default:
      return zh;
  }
}

export { zh, en, ja, ko };
