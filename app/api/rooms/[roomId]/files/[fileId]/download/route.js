import { Readable } from "node:stream";
import { jsonNoStore, NO_STORE_HEADERS, optionsNoContent, resolveValidRoomKey } from "@/lib/apiHelpers";
import { openFileForDownload } from "@/lib/storage";

export function OPTIONS() {
  return optionsNoContent();
}

function encodeContentDisposition(filename) {
  const asciiFallback = filename.replace(/[^\x20-\x7e]|["\\]/g, "_") || "download";
  const encoded = encodeURIComponent(filename).replace(
    /['()*!]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export async function GET(_request, { params }) {
  const roomKey = await resolveValidRoomKey(params);
  if (!roomKey) {
    return jsonNoStore({ error: "Invalid link keyword" }, 400);
  }

  const { fileId } = await params;
  if (!fileId) {
    return jsonNoStore({ error: "Missing file ID" }, 400);
  }

  try {
    const result = await openFileForDownload(roomKey, fileId);
    if (!result) {
      return jsonNoStore({ error: "File not found" }, 404);
    }

    const webStream = Readable.toWeb(result.stream);
    return new Response(webStream, {
      status: 200,
      headers: {
        ...NO_STORE_HEADERS,
        "Content-Type": result.file.mimeType || "application/octet-stream",
        "Content-Length": String(result.size),
        "Content-Disposition": encodeContentDisposition(result.file.name),
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("Download error:", err);
    return jsonNoStore({ error: "Failed to download file" }, 500);
  }
}
