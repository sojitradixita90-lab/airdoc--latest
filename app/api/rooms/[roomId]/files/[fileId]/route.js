import { jsonNoStore, optionsNoContent, resolveValidRoomKey } from "@/lib/apiHelpers";
import { deleteFileFromRoom } from "@/lib/storage";

export function OPTIONS() {
  return optionsNoContent();
}

export async function DELETE(_request, { params }) {
  const roomKey = await resolveValidRoomKey(params);
  if (!roomKey) {
    return jsonNoStore({ error: "Invalid link keyword" }, 400);
  }

  const { fileId } = await params;
  if (!fileId) {
    return jsonNoStore({ error: "Missing file ID" }, 400);
  }

  try {
    const result = await deleteFileFromRoom(roomKey, fileId);
    if (!result.deleted) {
      return jsonNoStore({ error: "File not found" }, 404);
    }
    return jsonNoStore(result);
  } catch (err) {
    console.error("Delete file error:", err);
    return jsonNoStore({ error: "Failed to delete file" }, 500);
  }
}
