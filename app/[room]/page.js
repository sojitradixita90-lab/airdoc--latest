"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { normalizeRoomKey } from "@/lib/roomKey";

export default function RoomPathRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    const rawSegment = window.location.pathname.replace(/^\/+|\/+$/g, "");
    const valid = normalizeRoomKey(decodeURIComponent(rawSegment));
    if (valid) {
      window.location.replace(`/#${valid}`);
    } else {
      router.replace("/");
    }
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
      Opening shared link...
    </div>
  );
}
