"use client";

import { useEffect, useState } from "react";
import { cloudClient } from "./storage";
import { normalCode } from "./import";

import type { ReviewSummary } from "./review-badges";
export {
  badgesFor,
  minReviews,
  reviewCode,
  type Badge,
  type ReviewSummary,
} from "./review-badges";
import { reviewCode } from "./review-badges";
export type MyReview = { rating: number; easy: boolean; great: boolean };

// Totals change slowly; keep them for the page's lifetime, refetch on save.
const cache = new Map<string, ReviewSummary | null>();
const waiting = new Set<string>();
const inflight = new Set<string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
const notify = () => listeners.forEach((f) => f());

function schedule() {
  if (timer || !waiting.size) return;
  // Batch every row that mounts in the same tick into one request.
  timer = setTimeout(() => {
    timer = undefined;
    void load([...waiting].slice(0, 500));
  }, 30);
}

function request(codes: string[]) {
  for (const c of codes)
    if (reviewCode.test(c) && !cache.has(c) && !inflight.has(c)) waiting.add(c);
  schedule();
}

async function load(batch: string[]) {
  for (const c of batch) {
    waiting.delete(c);
    inflight.add(c);
  }
  const client = await cloudClient()?.catch(() => null);
  let rows: (ReviewSummary & { course_code: string })[] = [];
  if (client) {
    const { data, error } = await client.rpc("course_review_summaries", {
      codes: batch,
    });
    if (!error && Array.isArray(data)) rows = data;
  }
  for (const c of batch) {
    inflight.delete(c);
    cache.set(c, null);
  }
  for (const r of rows)
    cache.set(r.course_code, {
      reviews: Number(r.reviews),
      rating: Number(r.rating),
      easy: Number(r.easy),
      great: Number(r.great),
    });
  notify();
  schedule();
}

/** Totals for the given course codes, fetched in batches and cached. */
export function useReviewSummaries(codes: string[]) {
  const [, tick] = useState(0);
  const key = codes.join(",");
  useEffect(() => {
    const update = () => tick((n) => n + 1);
    listeners.add(update);
    request(key ? key.split(",") : []);
    return () => {
      listeners.delete(update);
    };
  }, [key]);
  return (code: string) => cache.get(code) ?? undefined;
}

export async function readMyReview(code: string): Promise<MyReview | null> {
  const client = await cloudClient();
  if (!client) return null;
  const { data } = await client
    .from("course_reviews")
    .select("rating,easy,great")
    .eq("course_code", code)
    .maybeSingle();
  return (data as MyReview | null) ?? null;
}

const failure = (message: string, code?: string) =>
  new Error(
    code === "42501"
      ? "이수한 과목만 평가할 수 있어요. 방금 추가했다면 저장이 끝난 뒤 다시 시도하세요."
      : code === "28000"
        ? "로그인한 뒤 평가할 수 있어요."
        : message || "저장하지 못했습니다. 잠시 후 다시 시도하세요.",
  );

export async function saveMyReview(code: string, review: MyReview | null) {
  const client = await cloudClient();
  if (!client) throw failure("");
  const { error } = review
    ? await client.rpc("save_course_review", { code, ...review })
    : await client.rpc("delete_course_review", { code });
  if (error) throw failure("", error.code);
  cache.delete(code);
  request([code]);
  if (mine) {
    if (review) mine.add(code);
    else mine.delete(code);
    mineListeners.forEach((f) => f());
  }
}

// ── The member's own reviewed codes, shared by every open view ──
let mine: Set<string> | null = null;
let mineLoading: Promise<void> | null = null;
const mineListeners = new Set<() => void>();

let watching = false;
async function loadMine() {
  const client = await cloudClient()?.catch(() => null);
  if (client && !watching) {
    watching = true;
    // Another account signs in: drop the old member's codes.
    let user: string | undefined | null;
    client.auth.onAuthStateChange((_event, session) => {
      const id = session?.user.id ?? null;
      if (user !== undefined && id !== user) mine = null;
      user = id;
    });
  }
  const { data } = client
    ? await client.from("course_reviews").select("course_code")
    : { data: null };
  mine = new Set(
    ((data as { course_code: string }[] | null) ?? []).map((r) => r.course_code),
  );
  mineListeners.forEach((f) => f());
}

/** Codes the signed-in member has reviewed; null until loaded. */
export function useMyReviewCodes(enabled: boolean) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const update = () => tick((n) => n + 1);
    mineListeners.add(update);
    if (!mine && !mineLoading)
      mineLoading = loadMine().finally(() => (mineLoading = null));
    return () => {
      mineListeners.delete(update);
    };
  }, [enabled]);
  return enabled ? mine : null;
}
