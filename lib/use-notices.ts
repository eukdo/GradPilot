"use client";
import { useCallback, useEffect, useState } from "react";
import type { Notice } from "./notices";

type State = {
  notices: Notice[];
  checked?: string;
  /** Department boards that could not be read this time. */
  failed?: string[];
  error?: string;
  loading: boolean;
};
type Feed = { notices: Notice[]; checked: string; failed?: string[] };
let memo: (Feed & { at: number }) | undefined;
let inflight: Promise<Feed> | undefined;

async function load(force: boolean) {
  if (!force && memo && Date.now() - memo.at < 10 * 60000) return memo;
  inflight ??= fetch("/api/notices")
    .then(async (r) => {
      const body = await r.json().catch(() => ({}));
      if (!r.ok || !Array.isArray(body.notices))
        throw Error(body.error || "학교 공지를 불러오지 못했어요.");
      return body as Feed;
    })
    .finally(() => (inflight = undefined));
  const data = await inflight;
  memo = { ...data, at: Date.now() };
  return memo;
}

/** Yonsei notices from /api/notices, shared across the app for 10 minutes. */
export function useNotices() {
  const [state, set] = useState<State>(() =>
    memo ? { ...memo, loading: false } : { notices: [], loading: true },
  );
  const refresh = useCallback((force = false) => {
    set((s) => ({ ...s, loading: true, error: undefined }));
    load(force).then(
      (d) =>
        set({
          notices: d.notices,
          checked: d.checked,
          failed: d.failed,
          loading: false,
        }),
      (e: unknown) =>
        set((s) => ({
          ...s,
          loading: false,
          error:
            e instanceof Error ? e.message : "학교 공지를 불러오지 못했어요.",
        })),
    );
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  return { ...state, refresh };
}
