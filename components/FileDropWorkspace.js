"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import AdSlot from "@/components/AdSlot";
import { getApiUrl, getAppBaseUrl } from "@/lib/config";
import { formatBytes, generateRoomKey, normalizeRoomKey } from "@/lib/roomKey";

const RECENT_STORAGE_KEY = "airdoc_recent_rooms_v1";
const ROOM_CHANGE_EVENT = "airdoc-room-change";
const RECENT_CHANGE_EVENT = "airdoc-recent-change";

function subscribeToRoomHash(callback) {
  window.addEventListener("hashchange", callback);
  window.addEventListener(ROOM_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("hashchange", callback);
    window.removeEventListener(ROOM_CHANGE_EVENT, callback);
  };
}

function getRoomHashSnapshot() {
  return normalizeRoomKey(window.location.hash) || "";
}

function subscribeToOrigin() {
  return () => {};
}

function getOriginSnapshot() {
  return window.location.origin;
}

function subscribeToRecent(callback) {
  window.addEventListener("storage", callback);
  window.addEventListener(RECENT_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(RECENT_CHANGE_EVENT, callback);
  };
}

let cachedRecentRaw = null;
let cachedRecentParsed = [];

function getRecentSnapshot() {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY) || "[]";
    if (raw === cachedRecentRaw) {
      return cachedRecentParsed;
    }
    const parsed = JSON.parse(raw);
    cachedRecentRaw = raw;
    cachedRecentParsed = Array.isArray(parsed) ? parsed : [];
    return cachedRecentParsed;
  } catch {
    return cachedRecentParsed;
  }
}

const EMPTY_LIST = [];

function getFileBadge(mimeType, name) {
  const lower = (name || "").toLowerCase();
  if ((mimeType && mimeType.startsWith("image/")) || /\.(png|jpe?g|gif|webp|svg|avif)$/.test(lower)) {
    return { label: "IMG", classes: "bg-cyan-50 text-cyan-700 border-cyan-200" };
  }
  if (mimeType === "application/pdf" || lower.endsWith(".pdf")) {
    return { label: "PDF", classes: "bg-rose-50 text-rose-700 border-rose-200" };
  }
  if ((mimeType && mimeType.startsWith("video/")) || /\.(mp4|mov|webm|mkv|avi)$/.test(lower)) {
    return { label: "VID", classes: "bg-indigo-50 text-indigo-700 border-indigo-200" };
  }
  if ((mimeType && mimeType.startsWith("audio/")) || /\.(mp3|wav|ogg|flac|m4a)$/.test(lower)) {
    return { label: "AUD", classes: "bg-amber-50 text-amber-700 border-amber-200" };
  }
  if (/\.(zip|rar|7z|tar|gz|tgz)$/.test(lower)) {
    return { label: "ZIP", classes: "bg-blue-50 text-blue-700 border-blue-200" };
  }
  if (/\.(js|jsx|ts|tsx|json|md|txt|csv|py|html|css)$/.test(lower)) {
    return { label: "DOC", classes: "bg-sky-50 text-sky-700 border-sky-200" };
  }
  return { label: "FILE", classes: "bg-slate-100 text-slate-600 border-slate-200" };
}

function formatRelativeTime(isoString) {
  if (!isoString) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (diffSec < 10) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(isoString).toLocaleDateString();
}

export default function FileDropWorkspace() {
  const roomKey = useSyncExternalStore(
    subscribeToRoomHash,
    getRoomHashSnapshot,
    () => ""
  );
  const originUrl = useSyncExternalStore(
    subscribeToOrigin,
    getOriginSnapshot,
    () => ""
  );
  const recentRooms = useSyncExternalStore(
    subscribeToRecent,
    getRecentSnapshot,
    () => EMPTY_LIST
  );

  const [draftKeyword, setDraftKeyword] = useState(null);
  const [files, setFiles] = useState([]);
  const [loadedRoomKey, setLoadedRoomKey] = useState("");
  const [maxFileSizeBytes, setMaxFileSizeBytes] = useState(100 * 1024 * 1024);
  const [syncing, setSyncing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadLabel, setUploadLabel] = useState("");
  const [deletingId, setDeletingId] = useState(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const fileInputRef = useRef(null);
  const roomKeyRef = useRef("");
  const skipAutoFetchKeyRef = useRef("");

  useEffect(() => {
    roomKeyRef.current = roomKey;
  }, [roomKey]);

  const saveRecentRoom = useCallback((key) => {
    try {
      const existing = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || "[]");
      const next = [key, ...existing.filter((item) => item !== key)].slice(0, 6);
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(RECENT_CHANGE_EVENT));
    } catch {
      // Ignore storage errors in private browsing modes
    }
  }, []);

  const activateRoom = useCallback(
    (nextKey) => {
      const normalized = normalizeRoomKey(nextKey);
      if (!normalized) {
        setErrorMsg(
          "Keyword can only use letters, numbers, hyphens (-), and underscores (_), up to 64 characters."
        );
        return false;
      }

      setErrorMsg("");
      setConfirmClearAll(false);
      setDraftKeyword(null);
      saveRecentRoom(normalized);

      const targetHash = `#${normalized}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, "", `${window.location.pathname}${targetHash}`);
        window.dispatchEvent(new Event(ROOM_CHANGE_EVENT));
      }
      return true;
    },
    [saveRecentRoom]
  );

  // If landed on "/" with no hash (or an invalid hash), auto-generate a unique key without calling the API
  useEffect(() => {
    const currentFromUrl = normalizeRoomKey(window.location.hash);
    if (!currentFromUrl) {
      const fresh = generateRoomKey(11);
      skipAutoFetchKeyRef.current = fresh;
      window.history.replaceState(null, "", `${window.location.pathname}#${fresh}`);
      saveRecentRoom(fresh);
      window.dispatchEvent(new Event(ROOM_CHANGE_EVENT));
    } else {
      saveRecentRoom(currentFromUrl);
    }
  }, [roomKey, saveRecentRoom]);

  const fetchRoomFiles = useCallback(async (targetKey, { showSpinner = false } = {}) => {
    if (!targetKey) return;
    if (showSpinner) {
      setSyncing(true);
    }

    try {
      const res = await fetch(getApiUrl(`/api/rooms/${encodeURIComponent(targetKey)}`), {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to load files for this link");
      }
      if (roomKeyRef.current === targetKey) {
        setFiles(Array.isArray(data.files) ? data.files : []);
        setLoadedRoomKey(targetKey);
        if (typeof data.maxFileSizeBytes === "number") {
          setMaxFileSizeBytes(data.maxFileSizeBytes);
        }
      }
    } catch (err) {
      if (roomKeyRef.current === targetKey) {
        setLoadedRoomKey(targetKey);
        setErrorMsg(err?.message || "Failed to connect to room");
      }
    } finally {
      if (showSpinner && roomKeyRef.current === targetKey) {
        setSyncing(false);
      }
    }
  }, []);

  // Load files once when opening/switching to a shared room (no automatic background polling)
  useEffect(() => {
    if (!roomKey) return;

    if (skipAutoFetchKeyRef.current === roomKey) {
      skipAutoFetchKeyRef.current = "";
      Promise.resolve().then(() => {
        if (roomKeyRef.current === roomKey) {
          setFiles([]);
          setLoadedRoomKey(roomKey);
        }
      });
      return;
    }

    Promise.resolve().then(() => {
      if (roomKeyRef.current === roomKey) {
        fetchRoomFiles(roomKey, { showSpinner: false });
      }
    });
  }, [roomKey, fetchRoomFiles]);

  const loadingRoom = !roomKey || loadedRoomKey !== roomKey;
  const keywordValue = draftKeyword !== null ? draftKeyword : roomKey;

  const handleKeywordSubmit = (e) => {
    e.preventDefault();
    const ok = activateRoom(keywordValue);
    if (ok) {
      setStatusMsg(`Switched to #${normalizeRoomKey(keywordValue)}`);
      setTimeout(() => setStatusMsg(""), 2500);
    }
  };

  const handleGenerateNewRoom = () => {
    const fresh = generateRoomKey(11);
    skipAutoFetchKeyRef.current = fresh;
    activateRoom(fresh);
    setStatusMsg(`Created fresh link #${fresh}`);
    setTimeout(() => setStatusMsg(""), 2500);
  };

  const baseUrl = getAppBaseUrl(originUrl);
  const fullShareUrl = roomKey ? `${baseUrl}/#${roomKey}` : "";

  const handleCopyLink = async () => {
    if (!fullShareUrl) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(fullShareUrl);
      } else {
        // Fallback for non-HTTPS LAN origins like http://192.168.1.68:3000
        const helper = document.createElement("textarea");
        helper.value = fullShareUrl;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        const ok = document.execCommand("copy");
        helper.remove();
        if (!ok) throw new Error("Copy command failed");
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg("Could not copy automatically. Copy the link from the address bar.");
    }
  };

  const uploadFiles = (fileList) => {
    const selected = Array.from(fileList || []);
    if (selected.length === 0 || !roomKey || uploading) return;

    const oversized = selected.find((f) => f.size > maxFileSizeBytes);
    if (oversized) {
      setErrorMsg(
        `"${oversized.name}" (${formatBytes(oversized.size)}) exceeds the ${formatBytes(maxFileSizeBytes)} per-file limit.`
      );
      return;
    }

    setErrorMsg("");
    setUploading(true);
    setUploadProgress(0);
    setUploadLabel(
      selected.length === 1
        ? `Uploading ${selected[0].name}...`
        : `Uploading ${selected.length} files...`
    );

    const formData = new FormData();
    for (const file of selected) {
      formData.append("files", file);
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", getApiUrl(`/api/rooms/${encodeURIComponent(roomKey)}/files`));

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        setUploadProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      setUploading(false);
      setUploadProgress(0);
      setUploadLabel("");
      try {
        const data = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300) {
          if (Array.isArray(data.files)) {
            setFiles(data.files);
          } else {
            fetchRoomFiles(roomKey, { showSpinner: true });
          }
          setStatusMsg(
            selected.length === 1
              ? `Uploaded "${selected[0].name}"`
              : `Uploaded ${selected.length} files`
          );
          setTimeout(() => setStatusMsg(""), 3000);
        } else {
          setErrorMsg(data.error || "Upload failed");
        }
      } catch {
        setErrorMsg("Upload failed due to unexpected server response");
      }
    };

    xhr.onerror = () => {
      setUploading(false);
      setUploadProgress(0);
      setUploadLabel("");
      setErrorMsg("Network error while uploading file(s)");
    };

    xhr.send(formData);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      uploadFiles(e.dataTransfer.files);
    }
  };

  const handleDeleteFile = async (fileId, fileName) => {
    if (!roomKey || deletingId) return;
    setDeletingId(fileId);
    setErrorMsg("");

    try {
      const res = await fetch(
        getApiUrl(`/api/rooms/${encodeURIComponent(roomKey)}/files/${encodeURIComponent(fileId)}`),
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete file");
      }
      setFiles(Array.isArray(data.files) ? data.files : []);
      setStatusMsg(`Deleted "${fileName}"`);
      setTimeout(() => setStatusMsg(""), 2500);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to delete file");
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearRoom = async () => {
    if (!roomKey || clearingAll) return;
    setClearingAll(true);
    setErrorMsg("");

    try {
      const res = await fetch(getApiUrl(`/api/rooms/${encodeURIComponent(roomKey)}`), {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to clear link");
      }
      setFiles([]);
      setConfirmClearAll(false);
      setStatusMsg(`Cleared all files from #${roomKey}`);
      setTimeout(() => setStatusMsg(""), 3000);
    } catch (err) {
      setErrorMsg(err?.message || "Failed to clear link");
    } finally {
      setClearingAll(false);
    }
  };

  const handleDownload = (file) => {
    const url = getApiUrl(
      `/api/rooms/${encodeURIComponent(roomKey)}/files/${encodeURIComponent(file.id)}/download`
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = file.name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setFiles((prev) =>
      prev.map((item) =>
        item.id === file.id ? { ...item, downloads: (item.downloads || 0) + 1 } : item
      )
    );
  };

  const totalSize = files.reduce((sum, f) => sum + (f.size || 0), 0);

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-sky-50/60 via-slate-50 to-slate-50 text-slate-900">
      {/* Top Navigation & Brand Header */}
      <header className="border-b border-slate-200/80 bg-white sticky top-0 z-20 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {/* Uploaded Logo from /public/logo.png */}
              <div className="h-12 w-28 overflow-hidden flex items-center justify-center shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt="AirDoc logo"
                  className="h-full w-full object-contain scale-[1.55]"
                />
              </div>
              <div className="hidden sm:block border-l border-slate-200 pl-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                    Public · No Login
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Instant file sharing by <span className="font-mono text-sky-700">/#keyword</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerateNewRoom}
              className="md:hidden px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition cursor-pointer"
            >
              New Link
            </button>
          </div>

          {/* Shrib-style #keyword bar */}
          <form
            onSubmit={handleKeywordSubmit}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full md:w-auto"
          >
            <div className="flex items-center flex-1 min-w-0 rounded-xl bg-slate-50 border border-slate-200 focus-within:bg-white focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/15 px-3 py-2 transition">
              <span className="text-xs sm:text-sm font-mono text-slate-400 select-none shrink-0">
                <span className="hidden sm:inline">
                  {baseUrl ? baseUrl.replace(/^https?:\/\//, "") : ""}
                </span>
                /#
              </span>
              <input
                type="text"
                value={keywordValue}
                onChange={(e) => setDraftKeyword(e.target.value)}
                placeholder="custom-keyword"
                aria-label="Custom room keyword"
                className="flex-1 min-w-[90px] bg-transparent text-sm font-mono font-medium text-sky-700 placeholder:text-slate-400 focus:outline-none ml-0.5"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-gradient-to-r from-cyan-500 via-sky-600 to-blue-700 hover:from-cyan-600 hover:via-sky-700 hover:to-blue-800 text-white shadow-xs transition cursor-pointer"
              >
                Open
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                disabled={!roomKey}
                className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition cursor-pointer disabled:opacity-50"
              >
                {copied ? "Copied!" : "Copy Link"}
              </button>
              <button
                type="button"
                onClick={handleGenerateNewRoom}
                className="hidden md:inline-flex px-3.5 py-2 rounded-xl text-sm font-medium bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-slate-200 transition cursor-pointer"
                title="Generate a fresh random unique keyword"
              >
                Random
              </button>
            </div>
          </form>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        {/* Top Leaderboard Ad Section */}
        <AdSlot
          variant="banner"
          slotId={process.env.NEXT_PUBLIC_ADSENSE_SLOT_TOP || ""}
          adsterraKey={process.env.NEXT_PUBLIC_ADSTERRA_KEY_TOP || ""}
          label="Sponsored"
        />

        {/* Active Share Link Card */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Active Share Link
              </div>
              <div className="mt-1 flex items-center gap-2.5 flex-wrap">
                <code className="text-sm sm:text-base font-mono font-medium text-sky-700 break-all bg-sky-50/80 px-3 py-1 rounded-lg border border-sky-200/80">
                  {fullShareUrl || "/#..."}
                </code>
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      syncing ? "bg-sky-500 animate-pulse" : "bg-cyan-500"
                    }`}
                  />
                  Manual refresh
                </span>
              </div>
            </div>

            <div className="text-xs text-slate-500 sm:text-right">
              Anyone with this link can view, upload, download, or delete files.
            </div>
          </div>

          {recentRooms.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap pt-2.5 border-t border-slate-100">
              <span className="text-xs text-slate-400 font-medium">Recent:</span>
              {recentRooms.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => activateRoom(key)}
                  className={`text-xs font-mono px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                    key === roomKey
                      ? "bg-sky-50 border-sky-300 text-sky-700 font-medium"
                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  #{key}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Alerts */}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 flex items-center justify-between gap-3"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg("")}
              className="text-xs font-medium text-rose-600 hover:text-rose-900 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {statusMsg && !errorMsg && (
          <div className="rounded-xl border border-cyan-200 bg-cyan-50/80 px-4 py-2.5 text-sm text-cyan-800">
            {statusMsg}
          </div>
        )}

        {/* Workspace + Right Ad Rail */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 items-start">
          <div className="flex flex-col gap-6 min-w-0">
            {/* Dropzone */}
            <section
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDragging(false);
              }}
              onDrop={handleDrop}
              className={`rounded-2xl border-2 border-dashed p-7 sm:p-10 text-center transition bg-white shadow-xs ${
                isDragging
                  ? "border-sky-500 bg-sky-50/60"
                  : "border-slate-200 hover:border-sky-300"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    uploadFiles(e.target.files);
                  }
                  e.target.value = "";
                }}
              />

              <div className="max-w-md mx-auto flex flex-col items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-cyan-50 to-sky-100 border border-sky-200/80 flex items-center justify-center text-sky-600">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-6 w-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={1.8}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M12 4v12m0-12l-4 4m4-4l4 4"
                    />
                  </svg>
                </div>

                <div>
                  <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                    {uploading ? uploadLabel : "Drop files here to upload"}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    Up to {formatBytes(maxFileSizeBytes)} per file · Multiple files supported
                  </p>
                </div>

                {uploading ? (
                  <div className="w-full mt-2">
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-600 transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    <div className="text-xs text-sky-700 font-mono font-medium mt-1.5">
                      {uploadProgress}% uploaded
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-1 px-5 py-2.5 rounded-xl text-sm font-medium bg-gradient-to-r from-cyan-500 via-sky-600 to-blue-700 hover:from-cyan-600 hover:via-sky-700 hover:to-blue-800 text-white shadow-sm transition cursor-pointer"
                  >
                    Select Files
                  </button>
                )}
              </div>
            </section>

            {/* Shared Files List */}
            <section className="rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden">
              <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                    Files on <span className="font-mono text-sky-700">#{roomKey || "..."}</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    {files.length === 0
                      ? "No files uploaded to this link yet"
                      : `${files.length} file${files.length === 1 ? "" : "s"} · ${formatBytes(totalSize)} total`}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fetchRoomFiles(roomKey, { showSpinner: true })}
                    disabled={!roomKey || syncing}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 transition cursor-pointer disabled:opacity-50"
                  >
                    {syncing ? "Refreshing..." : "Refresh"}
                  </button>

                  {files.length > 0 &&
                    (confirmClearAll ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleClearRoom}
                          disabled={clearingAll}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer disabled:opacity-50"
                        >
                          {clearingAll ? "Deleting..." : "Confirm Delete All"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearAll(false)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(true)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition cursor-pointer"
                      >
                        Delete All
                      </button>
                    ))}
                </div>
              </div>

              {loadingRoom ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Loading room files...
                </div>
              ) : files.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Share{" "}
                  <span className="font-mono text-sky-700 break-all">{fullShareUrl}</span> —
                  anyone opening this link can view, upload, download, or delete files (click{" "}
                  <span className="text-slate-700 font-medium">Refresh</span> to check for new
                  uploads).
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {files.map((file) => {
                    const badge = getFileBadge(file.mimeType, file.name);
                    return (
                      <li
                        key={file.id}
                        className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/80 transition"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span
                            className={`shrink-0 w-11 h-11 rounded-xl border text-xs font-mono font-semibold flex items-center justify-center ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 truncate">
                              {file.name}
                            </div>
                            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                              <span>{formatBytes(file.size)}</span>
                              <span>·</span>
                              <span>{formatRelativeTime(file.uploadedAt)}</span>
                              <span>·</span>
                              <span>
                                {file.downloads || 0} download{file.downloads === 1 ? "" : "s"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => handleDownload(file)}
                            className="px-3.5 py-2 rounded-xl text-xs font-medium bg-sky-600 hover:bg-sky-700 text-white transition cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              className="h-3.5 w-3.5"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V3"
                              />
                            </svg>
                            Download
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFile(file.id, file.name)}
                            disabled={deletingId === file.id}
                            className="px-3.5 py-2 rounded-xl text-xs font-medium bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 hover:border-rose-200 transition cursor-pointer disabled:opacity-50"
                          >
                            {deletingId === file.id ? "Deleting..." : "Delete"}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Right Sidebar Ads Column */}
          <div className="flex flex-col gap-6 lg:sticky lg:top-24">
            <AdSlot
              variant="sidebar"
              slotId={process.env.NEXT_PUBLIC_ADSENSE_SLOT_SIDEBAR || ""}
              adsterraKey={process.env.NEXT_PUBLIC_ADSTERRA_KEY_SIDEBAR || ""}
              label="Advertisement"
            />
            <AdSlot
              variant="tall"
              slotId={process.env.NEXT_PUBLIC_ADSENSE_SLOT_TALL || ""}
              adsterraKey={process.env.NEXT_PUBLIC_ADSTERRA_KEY_TALL || ""}
              label="Sponsored"
            />
          </div>
        </div>

        {/* How It Works (helps users & satisfies ad network content quality review) */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900">How AirDoc Works</h3>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-slate-600">
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5">
              <div className="font-semibold text-sky-700">1. Pick or Generate a Link</div>
              <p className="mt-1">
                Use the auto-generated <span className="font-mono">/#keyword</span> or type your
                own custom keyword in the bar above.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5">
              <div className="font-semibold text-sky-700">2. Upload Any Files</div>
              <p className="mt-1">
                Drag and drop or select multiple files up to {formatBytes(maxFileSizeBytes)} each —
                no account or login needed.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3.5">
              <div className="font-semibold text-sky-700">3. Share, Download &amp; Delete</div>
              <p className="mt-1">
                Open the same <span className="font-mono">/#keyword</span> link on any device to
                download complete files or delete them when done.
              </p>
            </div>
          </div>
        </section>

        {/* Bottom Leaderboard Ad Section */}
        <AdSlot
          variant="banner"
          slotId={process.env.NEXT_PUBLIC_ADSENSE_SLOT_BOTTOM || ""}
          adsterraKey={process.env.NEXT_PUBLIC_ADSTERRA_KEY_BOTTOM || ""}
          label="Advertisement"
        />
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white py-4 px-4 sm:px-6 text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>AirDoc — Public Instant File Transfer</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-sky-700 transition">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-sky-700 transition">
              Terms of Use
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
