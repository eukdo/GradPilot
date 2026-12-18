// Server only: every computation behind app/api/pro (AI 수강 설계, 상담, PDF, 계획 비교).
import { z } from "zod";
import { normalize } from "../cloudData";
import { activePlan, estimate, planned } from "../academic";
import { evaluate } from "../engine";
import { asSections } from "../timetable";
import type { Data } from "../types";
import type { Options } from "../recommender";
import { advise } from "./advisor";
import { designDrafts } from "./design";
import { reviewSummaries } from "./reviews";
import { candidates } from "../program-courses";
import { programFor } from "../schools/yonsei/programs";
import sections from "../schools/yonsei/data/sections.json";
import { buildReport } from "./report";

const year = z.number().int().min(2000).max(2200);
const term = z.enum([
  "1학기",
  "여름학기",
  "2학기",
  "겨울학기",
]) as z.ZodType<string>;
const short = z.string().max(80);
const rows = z
  .array(z.unknown())
  .max(20000)
  .optional()
  .transform((r) => (r ? asSections(r) : undefined));

const options = z.object({
  start: z.object({ year, term }),
  count: z.number().int().min(1).max(12),
  limit: z.number().int().min(1).max(30),
  interests: z.array(short).max(20),
  liberalInterests: z.array(short).max(20).optional(),
  reviewPreference: z.enum(["none", "easy", "great", "both"]).optional(),
  useGrades: z.boolean(),
  extend: z.boolean(),
  liberalTarget: z.union([z.literal(3), z.literal(6), z.literal(9)]).optional(),
  fillLast: z.boolean().optional(),
  timetable: z
    .object({
      mode: z.enum(["auto", "only", "practice"]),
      campus: short.optional(),
      home: short.optional(),
      unavailable: z.string().max(2000).optional(),
      imported: rows,
      notices: rows,
      freeDays: z.array(short).max(7).optional(),
      startAfter: z.number().int().min(-1).max(23).optional(),
      endBefore: z.number().int().min(-1).max(23).optional(),
      weekend: z.boolean().optional(),
      style: z.enum(["compact", "balanced"]).optional(),
    })
    .optional(),
});

const request = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("advisor"),
    data: z.unknown(),
    question: z.string().max(300),
  }),
  z.object({ action: z.literal("design"), data: z.unknown(), options }),
  z.object({ action: z.literal("compare"), data: z.unknown() }),
  z.object({
    action: z.literal("report"),
    data: z.unknown(),
    project: z.boolean(),
  }),
]);
export type ProRequest = z.input<typeof request>;

export function compare(d: Data) {
  return d.plans.map((p) => {
    const results = evaluate(d.profile, d.courses, planned(p));
    const total = results.find((r) => r.id === "total");
    return {
      id: p.id,
      estimate: estimate(d, p),
      current: total?.current ?? 0,
      required: total?.required ?? 0,
      unmet: results.filter((r) => r.status === "미충족").length,
      review: results.filter((r) => !r.verified).length,
    };
  });
}
export type Comparison = ReturnType<typeof compare>;

/** Answers a parsed request body: JSON for most actions, PDF bytes for report. */
export async function runPro(
  body: unknown,
): Promise<{ json: unknown } | { pdf: Uint8Array }> {
  const r = request.parse(body);
  const data = normalize(r.data);
  switch (r.action) {
    case "advisor":
      return { json: { answer: advise(data, r.question) } };
    case "design": {
      const opt = r.options as Options;
      const program = programFor(data.profile);
      // Every course the planner may rank: the program's list plus 교양
      // that appears only in section tables.
      const codes = new Set(
        program ? candidates(program).map((c) => c.code) : [],
      );
      for (const row of [
        ...(sections as unknown[][]),
        ...(opt.timetable?.notices ?? []),
        ...(opt.timetable?.imported ?? []),
      ]) {
        const code = String(row[1]).split("-")[0];
        if (/^(YC|UC)/.test(code)) codes.add(code);
      }
      const reviews = await reviewSummaries(codes);
      return { json: { drafts: designDrafts(data, opt, { reviews }) } };
    }
    case "compare":
      return { json: compare(data) };
    case "report": {
      const rows = evaluate(
        data.profile,
        data.courses,
        r.project ? planned(activePlan(data)) : undefined,
      );
      return { pdf: await buildReport(data, rows, r.project) };
    }
  }
}
