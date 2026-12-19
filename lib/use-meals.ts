"use client";
import { useEffect, useState } from "react";
import type { WeeklyMenu } from "./meals";

let memo: { menu: WeeklyMenu; at: number } | undefined;

/** This week's 무악학사 menu from /api/meals, kept for 30 minutes. */
export function useWeeklyMenu() {
  const [state, set] = useState<{
    menu?: WeeklyMenu;
    error?: string;
    loading: boolean;
  }>(() => (memo ? { menu: memo.menu, loading: false } : { loading: true }));
  useEffect(() => {
    if (memo && Date.now() - memo.at < 30 * 60000) return;
    let live = true;
    fetch("/api/meals")
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok || !Array.isArray(body.images))
          throw Error(body.error || "식단을 불러오지 못했어요.");
        memo = { menu: body, at: Date.now() };
        if (live) set({ menu: body, loading: false });
      })
      .catch((e: unknown) => {
        if (live)
          set({
            loading: false,
            error: e instanceof Error ? e.message : "식단을 불러오지 못했어요.",
          });
      });
    return () => {
      live = false;
    };
  }, []);
  return state;
}
