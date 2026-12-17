import { en } from './en';
import { zh } from './zh';
import type { Locale } from './locale';
export type { Locale } from './locale';
export type TranslationDict = typeof zh;

const jaNavigation = {
  cloudBalanceLabel: 'クラウド残高', apiBalanceLabel: 'API 残高',
  home: 'ホーム', projects: 'プロジェクト', assets: '素材', plugins: 'プラグイン',
  community: 'コミュニティ', academy: 'アカデミー', featured: 'おすすめ', challenge: 'クリエイターチャレンジ',
  language: '言語', feedback: 'フィードバック', settings: '設定', signIn: 'OpenDesign でログイン',
  signOut: 'ログアウト', byokMode: 'ローカル API キー', help: 'ヘルプ', shortcuts: 'ショートカット',
  darkMode: 'ダークモード', lightMode: 'ライトモード', newProject: '新規プロジェクト', projectSwitcher: 'プロジェクトを切り替える',
} satisfies Partial<Record<keyof typeof en.app, string>>;
const koNavigation = {
  cloudBalanceLabel: '클라우드 잔액', apiBalanceLabel: 'API 잔액',
  home: '홈', projects: '프로젝트', assets: '에셋', plugins: '플러그인',
  community: '커뮤니티', academy: '아카데미', featured: '추천', challenge: '크리에이터 챌린지',
  language: '언어', feedback: '피드백', settings: '설정', signIn: 'OpenDesign으로 로그인',
  signOut: '로그아웃', byokMode: '로컬 API 키', help: '도움말', shortcuts: '단축키',
  darkMode: '다크 모드', lightMode: '라이트 모드', newProject: '새 프로젝트', projectSwitcher: '프로젝트 전환',
} satisfies Partial<Record<keyof typeof en.app, string>>;

export const navigationOverrides = { 'ja-JP': jaNavigation, 'ko-KR': koNavigation };
const ja = { ...en,
  connection: { offline: 'オフラインです。クラウド機能は利用できません。', slow: '通信速度が低下しています。アップロードや生成に時間がかかる場合があります。', service: 'ローカルサービスがオフラインです。{shortcut} で再試行してください。' },
  desktopControls: { projects: '開いているプロジェクト', model: 'モデル名', script: 'モデリングスクリプト' },
 app: { ...en.app, ...jaNavigation } };
const ko = { ...en,
  connection: { offline: '오프라인입니다. 클라우드 기능을 사용할 수 없습니다.', slow: '연결이 느립니다. 업로드와 생성에 시간이 더 걸릴 수 있습니다.', service: '로컬 서비스가 오프라인입니다. {shortcut} 키로 다시 시도하세요.' },
  desktopControls: { projects: '열린 프로젝트', model: '모델 이름', script: '모델링 스크립트' },
 app: { ...en.app, ...koNavigation } };
const dictionaries = { 'zh-CN': zh, 'en-US': en, 'ja-JP': ja, 'ko-KR': ko };
export function getTranslations(locale: Locale): TranslationDict {
  return dictionaries[locale] as unknown as TranslationDict;
}
export { zh, en };
