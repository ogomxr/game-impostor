"use client";

import { useEffect } from "react";

// Keeps the screen on while `active`, so phones don't lock (and drop offline) during a game.
// Browsers release the lock when the page is hidden, so it is asked for again when the page comes back.
// Needs HTTPS (or localhost); elsewhere it quietly does nothing.
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const l = await navigator.wakeLock.request("screen");
        if (done) l.release();
        else lock = l;
      } catch {}
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", request);
      lock?.release().catch(() => {});
    };
  }, [active]);
}
