import { jsonNoStore, optionsNoContent, resolveValidRoomKey } from "@/lib/apiHelpers";
import { deleteRoom, getRoomInfo } from "@/lib/storage";

export function OPTIONS() {
  return optionsNoContent();
}

export async function GET(_request, { params }) {
  const roomKey = await resolveValidRoomKey(params);
  if (!roomKey) {
    return jsonNoStore({ error: "Invalid link keyword" }, 400);
  }

  try {
    const info = await getRoomInfo(roomKey);
    return jsonNoStore(info);
  } catch (err) {
    console.error("Failed to read room:", err);
    return jsonNoStore({ error: "Failed to load room files" }, 500);
  }
}

export async function DELETE(_request, { params }) {
  const roomKey = await resolveValidRoomKey(params);
  if (!roomKey) {
    return jsonNoStore({ error: "Invalid link keyword" }, 400);
  }

  try {
    const result = await deleteRoom(roomKey);
    return jsonNoStore(result);
  } catch (err) {
    console.error("Failed to delete room:", err);
    return jsonNoStore({ error: "Failed to clear room" }, 500);
  }
}
