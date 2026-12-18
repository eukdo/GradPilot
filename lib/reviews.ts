"use client";

import { useEffect, useState } from "react";
import { cloudClient } from "./storage";
import { normalCode } from "./import";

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

// ── Pro 7일 체험 for reviewing the two most recent semesters ──
export const trialDays = 7;
export const trialMinCourses = 3;
type TermCourse = { code: string; name: string; year: number; term: string };

/** Mirrors public.review_trial_courses(): regular semesters only. */
export function trialCourses<T extends TermCourse>(courses: T[]) {
  const regular = courses
    .map((c) => ({ ...c, code: normalCode(c.code) }))
    .filter((c) => (c.term === "1학기" || c.term === "2학기") && reviewCode.test(c.code));
  const terms = [...new Set(regular.map((c) => c.year * 10 + (c.term === "2학기" ? 2 : 1)))]
    .sort((a, b) => b - a)
    .slice(0, 2);
  const seen = new Set<string>();
  return regular
    .filter((c) => terms.includes(c.year * 10 + (c.term === "2학기" ? 2 : 1)))
    .filter((c) => !seen.has(c.code) && !!seen.add(c.code))
    .sort((a, b) => a.code.localeCompare(b.code));
}

export async function readTrialClaimed() {
  const client = await cloudClient();
  if (!client) return false;
  const { data } = await client
    .from("review_rewards")
    .select("period_end")
    .maybeSingle();
  return !!data;
}

const trialErrors: Record<string, string> = {
  CLAIMED: "이미 체험권을 받은 계정이에요.",
  FEW: `최근 두 학기 이수 과목이 ${trialMinCourses}개 이상이어야 받을 수 있어요.`,
  MISSING: "아직 평가하지 않은 과목이 있어요. 이수 과목이 저장된 뒤 다시 시도하세요.",
  LIFETIME: "평생 이용권이 있어서 체험권이 필요 없어요.",
};

/** Grants the pass on the server; returns when Pro now ends. */
export async function claimTrial(): Promise<string> {
  const client = await cloudClient();
  if (!client) throw new Error("로그인 설정을 확인해 주세요.");
  const { data, error } = await client.rpc("claim_review_trial");
  if (error)
    throw new Error(
      trialErrors[error.hint ?? ""] ??
        "체험권을 받지 못했어요. 잠시 후 다시 시도하세요.",
    );
  return String(data);
}
