"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Only a change signal is persisted: no names, account IDs, tokens or passwords.
export const SESSION_SIGNAL = "aquiles-session-changed";
export function SessionNotifier() {
  const path = usePathname();
  useEffect(() => {
    if (path === "/" || path === "/acceder" || path === "/registro" || path === "/restablecer" ||
        path === "/app" || path.startsWith("/app/")) {
      try { window.localStorage.setItem(SESSION_SIGNAL, String(Date.now()) + ":" + Math.random()); } catch {}
    }
  }, [path]);
  return null;
}
