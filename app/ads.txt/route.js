import { NextResponse } from "next/server";

export function GET() {
  const customLines = (process.env.ADS_TXT_CONTENT || "").trim();
  const client = (process.env.NEXT_PUBLIC_ADSENSE_CLIENT || "").trim();

  const lines = [];
  if (client) {
    // Convert "ca-pub-1234567890123456" -> "pub-1234567890123456"
    const pubId = client.replace(/^ca-/i, "");
    lines.push(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0`);
  }
  if (customLines) {
    lines.push(customLines);
  }

  const body =
    lines.length > 0
      ? `${lines.join("\n")}\n`
      : "# Configure NEXT_PUBLIC_ADSENSE_CLIENT or ADS_TXT_CONTENT in .env\n";

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
