import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const adsenseClient = (process.env.NEXT_PUBLIC_ADSENSE_CLIENT || "").trim();
const customAdScriptUrl = (process.env.NEXT_PUBLIC_CUSTOM_AD_SCRIPT_URL || "").trim();

export const metadata = {
  title: "AirDoc — Instant File Transfer by Link",
  description:
    "Share files publicly across devices without login using a unique or custom #keyword link.",
  icons: {
    icon: "/logo.png",
  },
  ...(adsenseClient
    ? {
        other: {
          "google-adsense-account": adsenseClient,
        },
      }
    : {}),
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-slate-50 text-slate-900 font-sans selection:bg-sky-100 selection:text-sky-900"
      >
        {adsenseClient && (
          <Script
            id="adsense-script"
            async
            strategy="afterInteractive"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
              adsenseClient
            )}`}
            crossOrigin="anonymous"
          />
        )}
        {customAdScriptUrl && (
          <Script
            id="custom-ad-network-script"
            strategy="afterInteractive"
            src={customAdScriptUrl}
          />
        )}
        {children}
      </body>
    </html>
  );
}
