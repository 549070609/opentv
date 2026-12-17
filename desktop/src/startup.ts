import { nativeStrings, type NativeLocale } from './i18n.ts';
import type { OpenTvTracker } from '../../server/tracking.ts';

export type DesktopTracker = Pick<OpenTvTracker, 'capture' | 'isActive'>;
type Phase = 'electron_ready' | 'sidecar_spawn' | 'sidecar_ready' | 'window_shown' | 'home_interactive';

export function startupTiming(now = () => performance.now()) {
  const offsets: Record<string, number> = { process_entry_ms: 0 };
  let completed = false;
  function mark(phase: Phase) {
    offsets[phase + '_ms'] ??= Math.round(now());
  }
  return {
    mark,
    home(tracker: DesktopTracker, warm: boolean) {
      if (completed) return;
      completed = true;
      mark('home_interactive');
      tracker.capture('desktop_startup', {
        ...offsets, platform: process.platform, arch: process.arch, startup_type: warm ? 'warm' : 'cold',
      }, { surface: 'desktop' });
      return offsets.home_interactive_ms;
    },
  };
}

export function splashUrl(light: boolean, locale: NativeLocale) {
  const html = `<!doctype html><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
    <title>OpenDesign TV</title><style>
      body{margin:0;display:grid;place-content:center;min-height:100vh;text-align:center;
        font:14px system-ui;background:${light ? '#f7f7f8;color:#111' : '#080808;color:#eee'};-webkit-app-region:drag}
      strong{font-size:24px;letter-spacing:-.7px}span{margin:12px 0;opacity:.72}
      progress{margin:auto;width:144px;height:4px;accent-color:currentColor}
    </style><strong>OpenDesign TV</strong><span>${nativeStrings[locale].starting}</span><progress></progress>`;
  return 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
}

// did-finish-load can precede React's lazy route commit. Observe only the
// first visible home or canvas frame, with no renderer-controlled metric payload.
export async function observeHome(
  win: { webContents: { executeJavaScript(code: string): Promise<boolean> }; isDestroyed?(): boolean },
  activation?: Promise<void>, now = () => performance.now(),
) {
  const deadline = now() + 30_000;
  await activation;
  const remaining = Math.ceil(deadline - now());
  if (remaining <= 0 || win.isDestroyed?.()) return false;
  const visible = await win.webContents.executeJavaScript(`new Promise(resolve => {
    const view = () => document.querySelector('[data-testid="home-view"], .react-flow');
    const observer = new MutationObserver(check);
    const timer = setTimeout(() => { observer.disconnect(); resolve(false); }, ${remaining});
    let checking = false;
    function check() {
      if (checking || !view()) return;
      checking = true;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        checking = false;
        if (!view()?.getClientRects().length) return;
        observer.disconnect();
        clearTimeout(timer);
        resolve(true);
      }));
    }
    observer.observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'hidden', 'class']
    });
    check();
  })`).catch(() => false);
  return visible && now() <= deadline;
}
