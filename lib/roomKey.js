const ROOM_KEY_REGEX = /^[A-Za-z0-9_-]{1,64}$/;

const KEY_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/**
 * Normalize a raw room keyword or URL hash into a valid key string, or return null if invalid.
 * Strips a leading '#' if present and trims whitespace.
 */
export function normalizeRoomKey(raw) {
  if (typeof raw !== "string") return null;
  let cleaned = raw.trim();
  if (cleaned.startsWith("#")) {
    cleaned = cleaned.slice(1).trim();
  }
  if (!ROOM_KEY_REGEX.test(cleaned)) {
    return null;
  }
  return cleaned;
}

/**
 * Generate a random shrib-style room keyword (e.g., "Cody9goYZxy" length 11).
 */
export function generateRoomKey(length = 11) {
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  }
  return result;
}

/**
 * Format byte size into a human-readable string.
 */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** index;
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}
