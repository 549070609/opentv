import * as sdk from '@powerformer/tracert';
import { OPENTV_PRODUCT, sanitizeTrackingProperties, type BrowserTrackingRuntimeConfig } from '@shared/tracking-config';
import type { ClientSurface } from './tracert';

// Keep the SDK and its plugins behind the same consent-gated import.
export function createTrackingClient(
  targetTracert: NonNullable<BrowserTrackingRuntimeConfig['tracert']>,
  surface: ClientSurface,
  getLocale: () => string,
) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const plugins = [
    sdk.pageViews({
      mode: 'history',
      engagement: { enabled: true, heartbeatMs: 15_000 },
    }),
    sdk.webPerformance({
      softNavigation: true,
      reportMode: 'load+final',
      longTasks: true,
      resources: false,
    }),
    ...(origin
      ? [
          sdk.httpPropagation({
            targets: [origin],
            exclude: ['/api/events', '/api/tracking/config'],
          }),
        ]
      : []),
  ];

  return new sdk.Tracert().init({
    spmA: targetTracert.spmA,
    endpoint: targetTracert.endpoint,
    environment: targetTracert.environment,
    appVersion: targetTracert.appVersion,
    consent: { initial: 'granted' },
    identity: {
      storage: 'localStorage',
      sessionScope: 'browser',
    },
    queueStorage: surface === 'desktop' ? 'localStorage' : 'sessionStorage',
    plugins,
    beforeSend(draft) {
      const cleaned = sanitizeTrackingProperties({
        product: OPENTV_PRODUCT,
        surface,
        ...(draft.properties ?? {}),
      });
      return {
        ...draft,
        properties: cleaned,
      };
    },
    onReady(readyClient) {
      readyClient.setContext('runtime', {
        product: OPENTV_PRODUCT,
        surface,
      });
      readyClient.setContext('browser', {
        locale: getLocale(),
      });
    },
  });
}
