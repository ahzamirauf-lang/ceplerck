"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicOverviewDTO } from "@/lib/public";

export function useLiveOverview(initial: PublicOverviewDTO) {
  const [data, setData] = useState(initial);
  const [stale, setStale] = useState(false);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/public/overview", { cache: "no-store" });
      if (!res.ok) throw new Error("offline");
      const json = (await res.json()) as PublicOverviewDTO;
      if (mounted.current) {
        setData(json);
        setStale(false);
      }
    } catch {
      if (mounted.current) setStale(true);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 12_000);

    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);

    let cleanupRealtime: (() => void) | undefined;
    const setupRealtime = async () => {
      const { getBrowserSupabase } = await import("@/lib/supabase/browser");
      const supabase = getBrowserSupabase();
      if (!supabase) return;
      const channel = supabase
        .channel("ceplerck-public-live")
        .on("postgres_changes", { event: "*", schema: "public", table: "order_sessions" }, () => void refresh())
        .on("postgres_changes", { event: "*", schema: "public", table: "products" }, () => void refresh())
        .on("postgres_changes", { event: "*", schema: "public", table: "payment_config" }, () => void refresh())
        .subscribe();
      cleanupRealtime = () => {
        void supabase.removeChannel(channel);
      };
    };
    void setupRealtime();

    return () => {
      mounted.current = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      cleanupRealtime?.();
    };
  }, [refresh]);

  return { data, stale, refresh };
}
