import Link from "next/link";

export const metadata = {
  title: "Terms of Use — AirDoc",
  description: "Terms of Use for AirDoc public link file transfer.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-xs space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <h1 className="text-2xl font-bold text-slate-900">Terms of Use</h1>
          <Link
            href="/"
            className="text-sm font-medium text-sky-600 hover:text-sky-700"
          >
            ← Back to AirDoc
          </Link>
        </div>

        <section className="space-y-2 text-sm leading-6 text-slate-600">
          <h2 className="text-base font-semibold text-slate-900">1. Public Shared Links</h2>
          <p>
            AirDoc rooms are public to anyone holding the exact{" "}
            <code className="font-mono text-sky-700">/#keyword</code> URL. Users on the same
            link may download or delete uploaded files.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-6 text-slate-600">
          <h2 className="text-base font-semibold text-slate-900">2. Acceptable Use</h2>
          <p>
            You are responsible for the files you upload and share. Uploading malware, illegal
            content, or copyrighted material without authorization is prohibited.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-6 text-slate-600">
          <h2 className="text-base font-semibold text-slate-900">3. No Storage Guarantee</h2>
          <p>
            AirDoc is designed for fast temporary file transfers between devices and browsers.
            Do not rely on it as permanent backup storage.
          </p>
        </section>
      </div>
    </div>
  );
}
