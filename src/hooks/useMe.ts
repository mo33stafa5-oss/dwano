"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

export interface Me {
  user: { id: string; username: string; role: "admin" | "pharmacy"; displayName: string } | null;
  pharmacy?: { id: string; name: string; status: string; subscription: string; endDate: string | null } | null;
}

let inflight: Promise<Me> | null = null;
let cached: { at: number; me: Me } | null = null;
/** One shared /api/auth/me request for every component on the page (was one request per component). */
function fetchMe(force: boolean): Promise<Me> {
  if (!force && cached && Date.now() - cached.at < 5000) return Promise.resolve(cached.me);
  if (!force && inflight) return inflight;
  inflight = api<Me>("/api/auth/me")
    .then((r) => {
      const me: Me = r.ok ? r.data : { user: null };
      cached = { at: Date.now(), me };
      return me;
    })
    .finally(() => { inflight = null; });
  return inflight;
}

/** Current server session (cookie). `loading` until the first answer. */
export function useMe() {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    setMe(await fetchMe(true));
    setLoading(false);
  }, []);
  useEffect(() => {
    let live = true;
    fetchMe(false).then((m) => { if (live) { setMe(m); setLoading(false); } });
    return () => { live = false; };
  }, []);
  return { me, loading, refresh };
}
