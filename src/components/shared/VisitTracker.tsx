"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const SKIP = /^\/(admin|pharmacy|login|register|forgot-password|reset-password)/;

function visitorId() {
  try {
    let v = localStorage.getItem("dwano_vid");
    if (!v) {
      v = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`).slice(0, 60);
      localStorage.setItem("dwano_vid", v);
    }
    return v;
  } catch {
    return `anon-${Math.random().toString(36).slice(2, 12)}`;
  }
}

/** Anonymous visit counter: one event per page view; the first one in a browser session is flagged as a new visit. */
export default function VisitTracker() {
  const path = usePathname();
  useEffect(() => {
    if (!path || SKIP.test(path)) return;
    let newSession = false;
    try {
      if (!sessionStorage.getItem("dwano_sess")) {
        sessionStorage.setItem("dwano_sess", "1");
        newSession = true;
      }
    } catch {}
    const send = () => {
    const body = JSON.stringify({ vid: visitorId(), path, newSession, referrer: document.referrer ? new URL(document.referrer).hostname : undefined });
    fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true, priority: "low" } as RequestInit).catch(() => {});
    };
    // never compete with the page's own loading: send when the browser is idle
    const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void, o?: { timeout: number }) => number);
    const id = ric ? ric(send, { timeout: 4000 }) : window.setTimeout(send, 1500);
    return () => (ric ? (window as any).cancelIdleCallback?.(id) : window.clearTimeout(id));
  }, [path]);
  return null;
}
