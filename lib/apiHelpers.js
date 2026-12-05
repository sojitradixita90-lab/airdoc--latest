import { NextResponse } from "next/server";
import { normalizeRoomKey } from "./roomKey";

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export const NO_STORE_HEADERS = {
  ...CORS_HEADERS,
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

export function jsonNoStore(data, status = 200) {
  return NextResponse.json(data, { status, headers: NO_STORE_HEADERS });
}

export function optionsNoContent() {
  return new Response(null, { status: 204, headers: NO_STORE_HEADERS });
}

export async function resolveValidRoomKey(paramsPromise) {
  const { roomId } = await paramsPromise;
  const decoded = decodeURIComponent(String(roomId || ""));
  return normalizeRoomKey(decoded);
}
