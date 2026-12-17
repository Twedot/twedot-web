const DEVICE_ID_KEY = "twedot_device_id";
const DEVICE_ID_COOKIE = "twedot_did";

function readFromCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((r) => r.startsWith(`${DEVICE_ID_COOKIE}=`));
  return match ? decodeURIComponent(match.split("=")[1]) : null;
}

function saveToAll(id: string): void {
  window.localStorage.setItem(DEVICE_ID_KEY, id);
  const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toUTCString();
  document.cookie = `${DEVICE_ID_COOKIE}=${encodeURIComponent(id)}; expires=${expires}; path=/; SameSite=Lax`;
}

// Returns the stored device ID, or null if nothing is stored.
// Does NOT generate a new one — if null, the caller should omit x-device-id
// and let the backend fall back to its own HttpOnly device_id cookie.
export function getDeviceId(): string | null {
  if (typeof window === "undefined") return null;
  const id = window.localStorage.getItem(DEVICE_ID_KEY) || readFromCookie();
  if (id) saveToAll(id);
  return id || null;
}

// Always returns an ID. Generates a fresh one if nothing is stored.
// Use ONLY at login time, so the generated ID gets registered with the backend.
export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return `web-${crypto.randomUUID()}`;
  const id = window.localStorage.getItem(DEVICE_ID_KEY) || readFromCookie() || `web-${crypto.randomUUID()}`;
  saveToAll(id);
  return id;
}
