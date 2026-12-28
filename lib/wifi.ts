// Only simulated network services use this connection. The desktop itself
// still needs to load its code and bundled assets while Wi-Fi is off.
export const WIFI_KEY = "settings-wifi-enabled";
let connection = new AbortController();

export function isWifiEnabled() {
  return typeof window === "undefined" || window.localStorage.getItem(WIFI_KEY) !== "false";
}

export function disconnectWifi() {
  connection.abort();
  connection = new AbortController();
}

export async function wifiFetch(input: RequestInfo | URL, init?: RequestInit) {
  if (!isWifiEnabled()) throw new Error("Wi-Fi is off");
  const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  if (!signal) return fetch(input, { ...init, signal: connection.signal });

  // Older browsers lack AbortSignal.any. Preserve caller cancellation there.
  const signals = AbortSignal as typeof AbortSignal & {
    any?: (signals: AbortSignal[]) => AbortSignal;
  };
  return fetch(input, { ...init, signal: signals.any?.([signal, connection.signal]) ?? signal });
}
