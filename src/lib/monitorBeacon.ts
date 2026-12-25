const DEFAULT_MONITOR_URL = 'https://syn-labs-monitor.ai.studio';
const MONITOR_PATH = '/api/hit';
const SERVICE_ID = 'pulsar';
const SESSION_KEY = 'syn_monitor_wake_sent';

function resolveEndpoint(): string | null {
  const rawBase = (import.meta.env.VITE_MONITOR_URL || DEFAULT_MONITOR_URL).trim();
  if (!rawBase) return null;

  const base = rawBase.replace(/\/+$/, '');
  if (base.endsWith('/api/hit') || base.endsWith('/api/report')) {
    return base;
  }
  return `${base}${MONITOR_PATH}`;
}

export function sendMonitorWakeBeacon(): void {
  if (typeof window === 'undefined') return;

  try {
    if (window.sessionStorage.getItem(SESSION_KEY) === '1') {
      return;
    }
    window.sessionStorage.setItem(SESSION_KEY, '1');
  } catch {
    // Restricted iframe/private mode: still attempt non-blocking send once per page load.
  }

  const endpoint = resolveEndpoint();
  if (!endpoint) return;

  const payload = JSON.stringify({ id: SERVICE_ID, event: 'wake' });

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'text/plain' });
      const queued = navigator.sendBeacon(endpoint, blob);
      if (queued) return;
    }
  } catch {
    // Fall through to keepalive fetch fallback.
  }

  try {
    void fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: payload,
      keepalive: true,
      mode: 'cors',
    }).catch(() => {});
  } catch {
    // Ignore network or environment errors for passive telemetry.
  }
}
