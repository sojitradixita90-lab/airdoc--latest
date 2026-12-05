"use client";

import { useEffect, useMemo, useRef } from "react";

const AD_PROVIDER = (process.env.NEXT_PUBLIC_AD_PROVIDER || "auto").trim().toLowerCase();
const ADSENSE_CLIENT = (process.env.NEXT_PUBLIC_ADSENSE_CLIENT || "").trim();
const ADSTERRA_HOST = (
  process.env.NEXT_PUBLIC_ADSTERRA_HOST || "www.highperformanceformat.com"
).trim();

const VARIANT_CONFIG = {
  banner: {
    width: 728,
    height: 90,
    container: "min-h-[90px]",
    badge: "728 × 90 · Leaderboard",
    title: "Test Ad · Top / Bottom Banner (728 × 90)",
    subtitle: "Ready for Adsterra or Google AdSense once your site is deployed to a public domain.",
    cta: "Preview Placement",
  },
  sidebar: {
    width: 300,
    height: 250,
    container: "min-h-[250px]",
    badge: "300 × 250 · Rectangle",
    title: "Test Ad · Sidebar Rectangle (300 × 250)",
    subtitle: "High-converting desktop rail & mobile card placement.",
    cta: "Preview Placement",
  },
  tall: {
    width: 160,
    height: 600,
    container: "min-h-[260px]",
    badge: "160 × 600 · Skyscraper",
    title: "Test Ad · Tall Sidebar (160 × 600 / 300 × 600)",
    subtitle: "Ideal for Adsterra 160×600 banner or Native Banner unit.",
    cta: "Preview Placement",
  },
};

/**
 * Isolate Adsterra's global window.atOptions inside a sandboxed srcDoc iframe
 * so multiple Adsterra banners on the same page never overwrite each other.
 */
function buildAdsterraSrcDoc(key, width, height, host) {
  const safeKey = JSON.stringify(key);
  const safeHost = encodeURIComponent(host).replace(/%2F/g, "/");
  return `<!doctype html>
<html>
  <head>
    <style>
      html, body { margin: 0; padding: 0; display: flex; align-items: center; justify-content: center; background: transparent; overflow: hidden; }
    </style>
  </head>
  <body>
    <script type="text/javascript">
      atOptions = {
        'key' : ${safeKey},
        'format' : 'iframe',
        'height' : ${Number(height)},
        'width' : ${Number(width)},
        'params' : {}
      };
    </script>
    <script type="text/javascript" src="https://${safeHost}/${encodeURIComponent(key)}/invoke.js"></script>
  </body>
</html>`;
}

export default function AdSlot({
  variant = "banner",
  slotId = "",
  adsterraKey = "",
  label = "Advertisement",
  className = "",
}) {
  const pushedRef = useRef(false);
  const meta = VARIANT_CONFIG[variant] || VARIANT_CONFIG.banner;
  const resolvedAdsenseSlot = (slotId || "").trim();
  const resolvedAdsterraKey = (adsterraKey || "").trim();

  const activeMode = useMemo(() => {
    if (
      (AD_PROVIDER === "adsterra" || AD_PROVIDER === "auto") &&
      resolvedAdsterraKey
    ) {
      return "adsterra";
    }
    if (
      (AD_PROVIDER === "adsense" || AD_PROVIDER === "auto") &&
      ADSENSE_CLIENT &&
      resolvedAdsenseSlot
    ) {
      return "adsense";
    }
    return "preview";
  }, [resolvedAdsenseSlot, resolvedAdsterraKey]);

  useEffect(() => {
    if (activeMode !== "adsense" || pushedRef.current) return;
    try {
      pushedRef.current = true;
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // Ignore AdSense push errors when adblockers are active
    }
  }, [activeMode]);

  return (
    <aside
      aria-label={label}
      className={`rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xs flex flex-col gap-2 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
          {label}
        </span>
        <span className="text-[10px] font-mono text-slate-400">{meta.badge}</span>
      </div>

      {activeMode === "adsterra" ? (
        <div className={`w-full overflow-hidden rounded-xl flex items-center justify-center ${meta.container}`}>
          <iframe
            title={`${label} (${meta.badge})`}
            srcDoc={buildAdsterraSrcDoc(
              resolvedAdsterraKey,
              meta.width,
              meta.height,
              ADSTERRA_HOST
            )}
            width={meta.width}
            height={meta.height}
            className="border-0 max-w-full"
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation allow-same-origin"
          />
        </div>
      ) : activeMode === "adsense" ? (
        <div className={`w-full overflow-hidden rounded-xl ${meta.container}`}>
          <ins
            className="adsbygoogle block w-full h-full"
            style={{ display: "block" }}
            data-ad-client={ADSENSE_CLIENT}
            data-ad-slot={resolvedAdsenseSlot}
            data-ad-format="auto"
            data-full-width-responsive="true"
          />
        </div>
      ) : (
        <div
          className={`w-full rounded-xl border border-dashed border-sky-200 bg-gradient-to-br from-slate-50 via-sky-50/40 to-cyan-50/40 px-4 py-5 flex flex-col items-center justify-center text-center ${meta.container}`}
        >
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-100/80 text-sky-700 mb-1.5">
            Local Test Mode
          </span>
          <span className="text-xs font-semibold text-slate-800">{meta.title}</span>
          <p className="mt-1 text-[11px] text-slate-500 max-w-md">{meta.subtitle}</p>
        </div>
      )}
    </aside>
  );
}
