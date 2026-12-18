"use client";

import { useEffect, useState } from "react";
import { cloudClient } from "./storage";

/** Per-course totals from course_review_summaries(). */
export type ReviewSummary = {
  reviews: number;
  rating: number;
  easy: number;
  great: number;
};
export type MyReview = { rating: number; easy: boolean; great: boolean };
export type Badge = "꿀강" | "명강";

/** Fewer reviews than this show no average and no badge. */
export const minReviews = 3;
export const reviewCode = /^[A-Z]{2,5}\d{4}$/;

/**
 * 꿀강: at least half of the reviewers tagged it easy to do well.
 * 명강: at least half tagged it well taught and the average is 4.0 or more.
 */
export function badgesFor(s: ReviewSummary | undefined): Badge[] {
  if (!s || s.reviews < minReviews) return [];
  const out: Badge[] = [];
  if (s.easy * 2 >= s.reviews) out.push("꿀강");
  if (s.great * 2 >= s.reviews && s.rating >= 4) out.push("명강");
  return out;
}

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
    if (reviewCode.test(c) && !cache.has(c) && !inflight.has(c))
      waiting.add(c);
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
}
