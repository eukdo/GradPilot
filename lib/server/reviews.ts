// Server only: course review totals for AI 수강 설계.
import { createClient } from "@supabase/supabase-js";
import { reviewCode, type ReviewSummary } from "../review-badges";

/**
 * Totals from the public course_review_summaries() RPC, 500 codes per call.
 * Without Supabase settings, or if the call fails, returns what it has: a
 * plan is still designed, just without review preferences.
 */
export async function reviewSummaries(
  codes: Iterable<string>,
): Promise<Record<string, ReviewSummary>> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const list = [...new Set(codes)].filter((c) => reviewCode.test(c));
  const out: Record<string, ReviewSummary> = {};
  if (!url || !key || !list.length) return out;
  const db = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    // Reviews only refine the ranking; never hold a plan up for them.
    global: {
      fetch: (input, init) =>
        fetch(input, { ...init, signal: AbortSignal.timeout(2500) }),
    },
  });
  const batches: string[][] = [];
  for (let i = 0; i < list.length && i < 5000; i += 500)
    batches.push(list.slice(i, i + 500));
  await Promise.all(
    batches.map(async (codes) => {
      try {
        const { data, error } = await db.rpc("course_review_summaries", {
          codes,
        });
        if (error || !Array.isArray(data)) return;
        for (const r of data)
          out[r.course_code] = {
            reviews: Number(r.reviews),
            rating: Number(r.rating),
            easy: Number(r.easy),
            great: Number(r.great),
          };
      } catch {
        // Leave this batch out.
      }
    }),
  );
  return out;
}
