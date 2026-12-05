const RAW_APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "");

/**
 * Return the centralized base URL from NEXT_PUBLIC_APP_URL in .env,
 * falling back to window.location.origin in the browser if unset.
 */
export function getAppBaseUrl(runtimeOrigin = "") {
  if (RAW_APP_URL) return RAW_APP_URL;
  return String(runtimeOrigin || "").replace(/\/+$/, "");
}

/**
 * Build an API URL using the centralized NEXT_PUBLIC_APP_URL when configured,
 * or a relative path if no env URL is set.
 */
export function getApiUrl(path) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return RAW_APP_URL ? `${RAW_APP_URL}${normalizedPath}` : normalizedPath;
}
