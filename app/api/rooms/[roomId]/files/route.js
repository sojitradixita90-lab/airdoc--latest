import { jsonNoStore, optionsNoContent, resolveValidRoomKey } from "@/lib/apiHelpers";
import { addFilesToRoom } from "@/lib/storage";

export function OPTIONS() {
  return optionsNoContent();
}

export async function POST(request, { params }) {
  const roomKey = await resolveValidRoomKey(params);
  if (!roomKey) {
    return jsonNoStore({ error: "Invalid link keyword" }, 400);
  }

  try {
    const formData = await request.formData();
    const entries = formData.getAll("files");
    const uploadedFiles = entries.filter(
      (item) => item && typeof item === "object" && typeof item.arrayBuffer === "function"
    );

    if (uploadedFiles.length === 0) {
      return jsonNoStore({ error: "No valid files found in upload" }, 400);
    }

    const result = await addFilesToRoom(roomKey, uploadedFiles);
    return jsonNoStore(result, 201);
  } catch (err) {
    const status = err?.status || 500;
    if (status >= 500) {
      console.error("Upload error:", err);
    }
    return jsonNoStore(
      { error: err?.message || "Failed to upload file(s)" },
      status
    );
  }
}
