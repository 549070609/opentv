import { create } from 'zustand';
import { useEffect, useState } from 'react';
import { getHost } from '../../host';
import { useI18n } from '../../store/useI18n';
import './connection-status.css';

type Network = EventTarget & { effectiveType?: string };

export const useServiceOffline = create<boolean>(() => false);

function isSlow(network?: Network) {
  return ['slow-2g', '2g', '3g'].includes(network?.effectiveType ?? '');
}

export function ConnectionStatus() {
  const t = useI18n().connection;
  const network = (navigator as Navigator & { connection?: Network }).connection;
  const [slow, setSlow] = useState(() => isSlow(network));
  const [offline, setOffline] = useState(!navigator.onLine);
  const service = useServiceOffline();
  useEffect(() => {
    const update = () => setSlow(isSlow(network));
    const disconnected = () => setOffline(true);
    const connected = () => setOffline(false);
    const controller = new AbortController();
    const options = { signal: controller.signal };
    window.addEventListener('offline', disconnected, options);
    window.addEventListener('online', connected, options);
    network?.addEventListener('change', update, options);
    return () => controller.abort();
  }, [network]);

  const state = service ? 'service' : offline ? 'offline' : slow ? 'slow' : null;
  const shortcut = getHost().platform === 'darwin' ? '⌘R' : 'Ctrl+R';
  return (
    <div role="status" aria-atomic="true" className="otv-connection" data-connection={state}>
      {state && t[state].replace('{shortcut}', shortcut)}
    </div>
  );
}
