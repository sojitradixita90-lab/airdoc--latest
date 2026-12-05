import os from "node:os";

function getLocalNetworkHosts() {
  const hosts = new Set(["192.168.*.*", "10.*.*.*", "172.16.*.*", "*.local"]);
  const envUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim();
  if (envUrl) {
    try {
      const parsed = new URL(envUrl);
      if (parsed.hostname) {
        hosts.add(parsed.hostname);
      }
    } catch {
      // Ignore malformed NEXT_PUBLIC_APP_URL
    }
  }

  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === "IPv4" && !entry.internal && entry.address) {
        hosts.add(entry.address);
      }
    }
  }
  return Array.from(hosts);
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: getLocalNetworkHosts(),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
