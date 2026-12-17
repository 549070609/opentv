import { useSyncExternalStore } from 'react';
import { getHost, titleBar } from '../../host';

type Overlay = EventTarget & { visible: boolean; getTitlebarAreaRect(): DOMRect };

function overlay() {
  return (navigator as Navigator & { windowControlsOverlay?: Overlay }).windowControlsOverlay;
}

function subscribe(listener: () => void) {
  const controls = overlay();
  controls?.addEventListener('geometrychange', listener);
  window.addEventListener('resize', listener);
  return () => {
    controls?.removeEventListener('geometrychange', listener);
    window.removeEventListener('resize', listener);
  };
}

function measure() {
  const host = getHost();
  if (!host.available(titleBar)) return;
  const insets = host.insets;
  const controls = overlay();
  if (insets?.paddingRight && controls?.visible) {
    const rect = controls.getTitlebarAreaRect();
    if (rect.width > 0) return Math.max(0, Math.ceil(window.innerWidth - rect.right));
  }
  return insets?.paddingRight ?? insets?.paddingLeft;
}

export function useWindowInsets() {
  const inset = useSyncExternalStore(subscribe, measure, () => undefined);
  if (inset === undefined) return;
  return getHost().platform === 'win32' ? { paddingRight: inset } : { paddingLeft: inset };
}
