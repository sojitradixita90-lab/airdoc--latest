import Link from "next/link";

export const metadata = {
  title: "Privacy Policy — AirDoc",
  description: "Privacy Policy and cookie/advertising disclosures for AirDoc.",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-xs space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <h1 className="text-2xl font-bold text-slate-900">Privacy Policy</h1>
          <Link
            href="/"
            className="text-sm font-medium text-sky-600 hover:text-sky-700"
          >
            ← Back to AirDoc
          </Link>
        </div>

        <section className="space-y-2 text-sm leading-6 text-slate-600">
          <h2 className="text-base font-semibold text-slate-900">1. No Account Required</h2>
          <p>
            AirDoc provides public file sharing using unique or custom{" "}
            <code className="font-mono text-sky-700">/#keyword</code> links without user
            registration, passwords, or personal profiles.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-6 text-slate-600">
          <h2 className="text-base font-semibold text-slate-900">2. Uploaded Files</h2>
          <p>
            Anyone who knows a room keyword link can view, upload, download, or delete files
            stored on that link. Do not upload sensitive, confidential, or private documents
            using easily guessed keywords. Files can be deleted at any time from the link page.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-6 text-slate-600">
          <h2 className="text-base font-semibold text-slate-900">3. Local Browser Storage</h2>
          <p>
            AirDoc stores your recently visited room keywords locally in your browser&apos;s{" "}
            <code className="font-mono">localStorage</code> for convenience. This data stays on
            your device.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-6 text-slate-600">
          <h2 className="text-base font-semibold text-slate-900">
            4. Advertising &amp; Third-Party Cookies
          </h2>
          <p>
            This site may display advertisements served by third-party ad networks such as
            Google AdSense. Third-party vendors, including Google, use cookies to serve ads
            based on prior visits to this or other websites. You can manage or opt out of
            personalized advertising in your browser or Google Ad Settings.
          </p>
        </section>
      </div>
    </div>
  );
}
