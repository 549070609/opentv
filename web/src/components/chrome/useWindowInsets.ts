import { useSyncExternalStore } from 'react';
import { getHost, titleBar } from '../../host';

type Overlay = EventTarget & { visible: boolean; getTitlebarAreaRect(): DOMRect };

function overlay() {
  return (navigator as Navigator & { windowControlsOverlay?: Overlay }).windowControlsOverlay;
}

function subscribe(listener: () => void) {
  const controls = overlay();
  if (!controls) return () => {};
  controls.addEventListener('geometrychange', listener);
  window.addEventListener('resize', listener);
  return () => {
    controls.removeEventListener('geometrychange', listener);
    window.removeEventListener('resize', listener);
  };
}

function measure() {
  const controls = overlay();
  if (!controls?.visible) return;
  const rect = controls.getTitlebarAreaRect();
  if (rect.width > 0) return Math.max(0, Math.ceil(window.innerWidth - rect.right));
}

export function useWindowInsets() {
  const host = getHost();
  const fallback = host.available(titleBar) ? host.insets : undefined;
  const right = useSyncExternalStore(subscribe, measure, () => undefined);
  return fallback?.paddingRight && right !== undefined ? { ...fallback, paddingRight: right } : fallback;
}
