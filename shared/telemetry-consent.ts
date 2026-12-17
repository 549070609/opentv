export interface TelemetryPreferences {
  telemetryEnabled?: boolean;
  diagnosticsEnabled?: boolean;
}

// Older clients saved one preference for both channels. Missing fields
// inherit that choice, while malformed data must never grant consent.
export function telemetryConsent(settings: unknown, unreadable = false) {
  if (unreadable || (settings !== undefined && (!settings || typeof settings !== 'object' || Array.isArray(settings)))) {
    return { telemetryEnabled: false, diagnosticsEnabled: false };
  }
  const prefs = settings as TelemetryPreferences | undefined;
  const telemetryEnabled = prefs?.telemetryEnabled === undefined || prefs.telemetryEnabled === true;
  return {
    telemetryEnabled,
    diagnosticsEnabled: prefs?.diagnosticsEnabled === undefined ? telemetryEnabled : prefs.diagnosticsEnabled === true,
  };
}
