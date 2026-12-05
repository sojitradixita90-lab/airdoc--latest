import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { normalizeRoomKey } from "./roomKey";

const STORAGE_ROOT = path.join(process.cwd(), ".airdoc-storage");

const MAX_FILE_SIZE_MB = Number(process.env.MAX_FILE_SIZE_MB) || 100;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
export const MAX_FILES_PER_ROOM = Number(process.env.MAX_FILES_PER_ROOM) || 50;

// In-memory per-room mutex map to serialize metadata reads/writes safely
const roomLocks = new Map();

/**
 * Serialize async operations for a given room hash so concurrent uploads/deletes never corrupt meta.json.
 */
async function withRoomLock(roomHash, fn) {
  const prev = roomLocks.get(roomHash) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => current);
  roomLocks.set(roomHash, chained);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (roomLocks.get(roomHash) === chained) {
      roomLocks.delete(roomHash);
    }
  }
}

/**
 * Derive a fixed-length case-sensitive directory hash from a validated roomKey.
 * Hashing guarantees case-sensitivity on Windows NTFS and prevents path traversal.
 */
function getRoomPaths(roomKey) {
  const validKey = normalizeRoomKey(roomKey);
  if (!validKey) {
    throw new Error("Invalid room key");
  }
  const roomHash = crypto.createHash("sha256").update(validKey).digest("hex").slice(0, 32);
  const roomDir = path.join(STORAGE_ROOT, roomHash);
  const filesDir = path.join(roomDir, "files");
  const metaPath = path.join(roomDir, "meta.json");
  return { validKey, roomHash, roomDir, filesDir, metaPath };
}

/**
 * Sanitize an uploaded filename to a safe basename without control characters.
 */
function sanitizeFilename(rawName) {
  const base = path.basename(String(rawName || "file"));
  const cleaned = base.replace(/[\x00-\x1f\x7f<>:"/\\|?*]/g, "_").trim();
  return cleaned || "file";
}

async function readMetaOrNull(metaPath) {
  try {
    const raw = await fsp.readFile(metaPath, "utf8");
    return JSON.parse(raw);
  } catch (err) {
    if (err && err.code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

async function writeMetaAtomic(roomDir, metaPath, meta) {
  await fsp.mkdir(roomDir, { recursive: true });
  const tmpPath = `${metaPath}.${crypto.randomUUID()}.tmp`;
  await fsp.writeFile(tmpPath, JSON.stringify(meta, null, 2), "utf8");
  await fsp.rename(tmpPath, metaPath);
}

function toPublicFileRecord(entry) {
  return {
    id: entry.id,
    name: entry.name,
    size: entry.size,
    mimeType: entry.mimeType,
    uploadedAt: entry.uploadedAt,
    downloads: entry.downloads || 0,
  };
}

/**
 * Fetch the room metadata and file list without creating an empty directory on disk.
 */
export async function getRoomInfo(roomKey) {
  const { validKey, roomHash, metaPath } = getRoomPaths(roomKey);
  return withRoomLock(roomHash, async () => {
    const meta = await readMetaOrNull(metaPath);
    if (!meta) {
      return {
        roomKey: validKey,
        files: [],
        updatedAt: null,
        maxFileSizeBytes: MAX_FILE_SIZE_BYTES,
        maxFilesPerRoom: MAX_FILES_PER_ROOM,
      };
    }
    return {
      roomKey: meta.roomKey || validKey,
      files: (meta.files || []).map(toPublicFileRecord),
      updatedAt: meta.updatedAt || null,
      maxFileSizeBytes: MAX_FILE_SIZE_BYTES,
      maxFilesPerRoom: MAX_FILES_PER_ROOM,
    };
  });
}

/**
 * Save one or more uploaded Web File objects into the room directory.
 */
export async function addFilesToRoom(roomKey, webFiles) {
  const { validKey, roomHash, roomDir, filesDir, metaPath } = getRoomPaths(roomKey);

  if (!Array.isArray(webFiles) || webFiles.length === 0) {
    const error = new Error("No files provided");
    error.status = 400;
    throw error;
  }

  for (const file of webFiles) {
    if (typeof file.size === "number" && file.size > MAX_FILE_SIZE_BYTES) {
      const error = new Error(
        `File "${file.name}" exceeds the ${MAX_FILE_SIZE_MB} MB limit`
      );
      error.status = 413;
      throw error;
    }
  }

  return withRoomLock(roomHash, async () => {
    const now = new Date().toISOString();
    const existing = (await readMetaOrNull(metaPath)) || {
      roomKey: validKey,
      createdAt: now,
      updatedAt: now,
      files: [],
    };

    if (existing.files.length + webFiles.length > MAX_FILES_PER_ROOM) {
      const error = new Error(
        `Room limit reached (max ${MAX_FILES_PER_ROOM} files per link)`
      );
      error.status = 400;
      throw error;
    }

    await fsp.mkdir(filesDir, { recursive: true });
    const added = [];
    const writtenPaths = [];

    try {
      for (const file of webFiles) {
        const id = crypto.randomUUID();
        const storedName = `${id}.bin`;
        const destPath = path.join(filesDir, storedName);
        const safeName = sanitizeFilename(file.name);

        // Stream incoming Web File to disk to avoid holding multiple large buffers simultaneously
        const webStream = file.stream();
        const nodeStream = Readable.fromWeb(webStream);
        await pipeline(nodeStream, fs.createWriteStream(destPath));
        writtenPaths.push(destPath);

        const stat = await fsp.stat(destPath);
        if (stat.size > MAX_FILE_SIZE_BYTES) {
          const error = new Error(
            `File "${safeName}" exceeds the ${MAX_FILE_SIZE_MB} MB limit`
          );
          error.status = 413;
          throw error;
        }

        const record = {
          id,
          name: safeName,
          size: stat.size,
          mimeType: file.type || "application/octet-stream",
          uploadedAt: now,
          downloads: 0,
          storedName,
        };
        existing.files.unshift(record);
        added.push(toPublicFileRecord(record));
      }

      existing.updatedAt = now;
      await writeMetaAtomic(roomDir, metaPath, existing);
      return {
        roomKey: existing.roomKey,
        added,
        files: existing.files.map(toPublicFileRecord),
        updatedAt: now,
      };
    } catch (err) {
      // Clean up any partially written files if one file in the batch fails
      await Promise.allSettled(writtenPaths.map((p) => fsp.unlink(p)));
      throw err;
    }
  });
}

/**
 * Locate a file in the room, increment its download count, and return a Node ReadStream + metadata.
 */
export async function openFileForDownload(roomKey, fileId) {
  const { roomHash, roomDir, filesDir, metaPath } = getRoomPaths(roomKey);

  return withRoomLock(roomHash, async () => {
    const meta = await readMetaOrNull(metaPath);
    if (!meta) return null;

    const entry = (meta.files || []).find((f) => f.id === fileId);
    if (!entry) return null;

    const filePath = path.join(filesDir, path.basename(entry.storedName));
    let stat;
    try {
      stat = await fsp.stat(filePath);
    } catch (err) {
      if (err && err.code === "ENOENT") return null;
      throw err;
    }

    entry.downloads = (entry.downloads || 0) + 1;
    meta.updatedAt = new Date().toISOString();
    await writeMetaAtomic(roomDir, metaPath, meta);

    return {
      file: toPublicFileRecord(entry),
      size: stat.size,
      stream: fs.createReadStream(filePath),
    };
  });
}

/**
 * Delete a single file from the room. Removes the room folder if no files remain.
 */
export async function deleteFileFromRoom(roomKey, fileId) {
  const { roomHash, roomDir, filesDir, metaPath } = getRoomPaths(roomKey);

  return withRoomLock(roomHash, async () => {
    const meta = await readMetaOrNull(metaPath);
    if (!meta) return { deleted: false, files: [] };

    const index = (meta.files || []).findIndex((f) => f.id === fileId);
    if (index === -1) return { deleted: false, files: meta.files.map(toPublicFileRecord) };

    const [removed] = meta.files.splice(index, 1);
    const filePath = path.join(filesDir, path.basename(removed.storedName));

    await fsp.unlink(filePath).catch((err) => {
      if (err && err.code !== "ENOENT") throw err;
    });

    if (meta.files.length === 0) {
      await fsp.rm(roomDir, { recursive: true, force: true });
      return { deleted: true, files: [], updatedAt: new Date().toISOString() };
    }

    meta.updatedAt = new Date().toISOString();
    await writeMetaAtomic(roomDir, metaPath, meta);
    return {
      deleted: true,
      files: meta.files.map(toPublicFileRecord),
      updatedAt: meta.updatedAt,
    };
  });
}

/**
 * Delete an entire room and all of its files.
 */
export async function deleteRoom(roomKey) {
  const { roomHash, roomDir } = getRoomPaths(roomKey);
  return withRoomLock(roomHash, async () => {
    await fsp.rm(roomDir, { recursive: true, force: true });
    return { deleted: true, files: [], updatedAt: new Date().toISOString() };
  });
}
