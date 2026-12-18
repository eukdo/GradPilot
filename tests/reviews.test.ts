import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { badgesFor } from "../lib/reviews";

describe("꿀강·명강 badges", () => {
  const s = (reviews: number, rating: number, easy: number, great: number) => ({
    reviews,
    rating,
    easy,
    great,
  });
  it("waits for three reviews", () => {
    expect(badgesFor(undefined)).toEqual([]);
    expect(badgesFor(s(2, 5, 2, 2))).toEqual([]);
    expect(badgesFor(s(3, 5, 3, 3))).toEqual(["꿀강", "명강"]);
  });
  it("needs half the reviewers, and a 4.0 average for 명강", () => {
    expect(badgesFor(s(4, 3.5, 2, 4))).toEqual(["꿀강"]);
    expect(badgesFor(s(5, 4.2, 2, 3))).toEqual(["명강"]);
    expect(badgesFor(s(5, 4.8, 2, 2))).toEqual([]);
  });
});

it("stores one review per completed course and shares only totals", async () => {
  const db = new PGlite();
  const a = "11ba0afe-d1da-4350-b0e0-7b452c42a000";
  const b = "11ba0afe-d1da-4350-b0e0-7b452c42b111";
  const c = "11ba0afe-d1da-4350-b0e0-7b452c42c222";
  const read = (f: string) =>
    readFileSync(
      new URL("../supabase/migrations/" + f, import.meta.url),
      "utf8",
    );
  const payload = (codes: string[]) =>
    JSON.stringify({
      profile: {},
      courses: codes.map((code) => ({ code })),
      plans: [],
      active: "",
      target: 4,
    });
  const as = (user: string | null, role = "authenticated") =>
    `reset role; select set_config('test.sub', '${user ?? ""}', false); set role ${role};`;
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create schema auth;
      grant usage on schema auth to authenticated, anon;
      create function auth.uid() returns uuid language sql stable as
       $$ select nullif(current_setting('test.sub', true), '')::uuid $$;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${a}'), ('${b}'), ('${c}');
      grant usage on schema public to authenticated, anon;
      ${read("20261216000100_workspaces.sql")}
      ${read("20261218000400_course_reviews.sql")}
      insert into public.workspaces(user_id,payload) values
        ('${a}', '${payload(["CSI2100", "MAT1011-01-00"])}'),
        ('${b}', '${payload(["csi 2100"])}'),
        ('${c}', '${payload(["CSI2100"])}');
    `);

    await db.exec(
      as(a) +
        `
      select public.save_course_review('CSI2100', 5::smallint, true, true);
      select public.save_course_review('MAT1011', 2::smallint, false, false);
      select public.save_course_review('CSI2100', 4::smallint, true, false);`,
    );
    await db.exec(
      as(b) +
        `select public.save_course_review('CSI2100', 3::smallint, false, true);`,
    );
    await db.exec(
      as(c) +
        `select public.save_course_review('CSI2100', 5::smallint, true, true);`,
    );

    // Not completed → refused.
    await db.exec(as(b));
    await expect(
      db.exec(
        `select public.save_course_review('MAT1011', 5::smallint, true, true);`,
      ),
    ).rejects.toThrow(/course not completed/);
    await expect(
      db.exec(
        `insert into public.course_reviews(user_id,course_code,rating) values ('${b}','MAT1011',5)`,
      ),
    ).rejects.toThrow(/permission denied/);

    // Each member sees only their own rows; the update replaced A's first review.
    const own = await db.query<{ course_code: string; rating: number }>(
      "select course_code, rating from public.course_reviews order by 1",
    );
    expect(own.rows).toEqual([{ course_code: "CSI2100", rating: 3 }]);
    await db.exec(as(a));
    expect(
      (
        await db.query(
          "select course_code, rating from public.course_reviews order by 1",
        )
      ).rows,
    ).toEqual([
      { course_code: "CSI2100", rating: 4 },
      { course_code: "MAT1011", rating: 2 },
    ]);

    // Guests read totals only.
    await db.exec(as(null, "anon"));
    await expect(
      db.query("select * from public.course_reviews"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.exec(
        `select public.save_course_review('CSI2100', 5::smallint, true, true);`,
      ),
    ).rejects.toThrow(/permission denied/);
    const totals = await db.query(
      "select * from public.course_review_summaries(array['CSI2100','MAT1011','ENG1001']) order by 1",
    );
    expect(totals.rows).toEqual([
      { course_code: "CSI2100", reviews: 3, rating: "4.00", easy: 2, great: 2 },
      { course_code: "MAT1011", reviews: 1, rating: "2.00", easy: 0, great: 0 },
    ]);

    // Deleting removes only the caller's review.
    await db.exec(as(a) + `select public.delete_course_review('CSI2100');`);
    await db.exec(as(null, "anon"));
    const after = await db.query<{ reviews: number }>(
      "select reviews from public.course_review_summaries(array['CSI2100'])",
    );
    expect(after.rows[0].reviews).toBe(2);
  } finally {
    await db.close();
  }
});

import { reviewBonus } from "../lib/review-badges";
import { designDrafts } from "../lib/server/design";
import { emptyData, sample } from "./transcript";
import { planned } from "../lib/academic";

describe("강의평 선호와 계획 시안", () => {
  const s = (reviews: number, rating: number, easy: number, great: number) => ({
    reviews,
    rating,
    easy,
    great,
  });
  it("평가가 3개 미만이거나 선호를 고르지 않으면 순서를 바꾸지 않는다", () => {
    expect(reviewBonus(s(2, 5, 2, 2), "both")).toBe(0);
    expect(reviewBonus(s(10, 5, 10, 10), "none")).toBe(0);
    expect(reviewBonus(undefined, "easy")).toBe(0);
  });
  it("꿀강·명강 선호에 맞는 과목에 가산점을 주고 평가 수가 많을수록 더 믿는다", () => {
    const easy = s(10, 3.5, 9, 1);
    const great = s(10, 4.6, 1, 9);
    expect(reviewBonus(easy, "easy")).toBeGreaterThan(
      reviewBonus(great, "easy"),
    );
    expect(reviewBonus(great, "great")).toBeGreaterThan(
      reviewBonus(easy, "great"),
    );
    expect(reviewBonus(s(30, 4, 30, 0), "easy")).toBeGreaterThan(
      reviewBonus(s(3, 4, 3, 0), "easy"),
    );
  });
  const options = {
    start: { year: 2027, term: "1학기" },
    count: 2,
    limit: 18,
    interests: [],
    useGrades: false,
    extend: false,
    timetable: { mode: "practice" as const, campus: "auto" },
  };
  it("필수 과목은 유지하고 나머지를 바꾼 시안을 최대 3개 만든다", () => {
    const d = { ...emptyData, courses: sample.courses };
    const drafts = designDrafts(d, options);
    expect(drafts.length).toBeGreaterThan(1);
    expect(drafts.length).toBeLessThanOrEqual(3);
    const sets = drafts.map(
      (x) =>
        new Set(planned({ ...x.plan, semesters: x.chosen }).map((c) => c.code)),
    );
    for (const code of ["EEE3313", "EEE4610"])
      expect(sets.every((set) => set.has(code))).toBe(true);
    for (let n = 1; n < drafts.length; n++)
      expect(drafts[n].changed).toBeGreaterThan(0);
    expect(drafts[0].optional.some((c) => !sets[1].has(c))).toBe(true);
  });
  it("꿀강 선호를 고르면 평가가 좋은 교양을 같은 조건의 다른 교양보다 먼저 고른다", () => {
    const d = { ...emptyData, courses: sample.courses };
    const drafts = designDrafts(d, { ...options, count: 1 });
    const first = drafts[0].chosen[0].courses.map((c) => c.code);
    // A 교양 the default draft did not pick, from the next draft.
    const alt = drafts[1].chosen[0].courses.find(
      (c) => c.category.includes("교양") && !first.includes(c.code),
    )!;
    expect(alt).toBeDefined();
    const [easy] = designDrafts(
      d,
      { ...options, count: 1, reviewPreference: "easy" },
      { reviews: { [alt.code]: s(20, 4.2, 18, 5) } },
    );
    const codes = easy.chosen[0].courses.map((c) => c.code);
    expect(codes).toContain(alt.code);
    expect(
      easy.reasons[easy.chosen[0].courses.find((c) => c.code === alt.code)!.id],
    ).toContain("꿀강");
  });
});
describe("체험권 대상 과목", () => {
  it("takes every course of the two latest regular semesters", async () => {
    const { trialCourses } = await import("../lib/reviews");
    const c = (code: string, year: number, term: string) => ({
      code,
      name: code,
      year,
      term,
    });
    const picked = trialCourses([
      c("CSI1001", 2024, "2학기"),
      c("CSI2100", 2025, "1학기"),
      c("MAT1011-01-00", 2025, "1학기"),
      c("EEE2020", 2025, "2학기"),
      c("UCE1105", 2025, "겨울학기"),
      c("CSI2100", 2025, "2학기"),
      c("자유입력", 2025, "2학기"),
    ]);
    expect(picked.map((x) => x.code)).toEqual(["CSI2100", "EEE2020", "MAT1011"]);
  });
});

it("grants Pro for 7 days once, after every recent course is reviewed", async () => {
  const db = new PGlite();
  const free = "11ba0afe-d1da-4350-b0e0-7b452c42a000";
  const paid = "11ba0afe-d1da-4350-b0e0-7b452c42b111";
  const life = "11ba0afe-d1da-4350-b0e0-7b452c42c222";
  const few = "11ba0afe-d1da-4350-b0e0-7b452c42d333";
  const read = (f: string) =>
    readFileSync(new URL("../supabase/migrations/" + f, import.meta.url), "utf8");
  const course = (code: string, year: number, term: string) => ({ code, year, term });
  const recent = [
    course("CSI1001", 2024, "2학기"),
    course("CSI2100", 2025, "1학기"),
    course("MAT1011", 2025, "1학기"),
    course("EEE2020", 2025, "2학기"),
    course("UCE1105", 2025, "여름학기"),
  ];
  const payload = (courses: object[]) =>
    JSON.stringify({ profile: {}, courses, plans: [], active: "", target: 4 });
  const as = (user: string) =>
    `reset role; select set_config('test.sub', '${user}', false); set role authenticated;`;
  const review = (code: string) =>
    `select public.save_course_review('${code}', 4::smallint, false, true);`;
  const sub = async (user: string) =>
    (
      await db.exec("reset role"),
      await db.query<{ plan: string; end: string | null }>(
        `select plan, current_period_end::text as end from public.subscriptions where user_id = '${user}'`,
      )
    ).rows[0];
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create role service_role bypassrls;
      create schema auth;
      grant usage on schema auth to authenticated, anon, service_role;
      create function auth.uid() returns uuid language sql stable as
       $$ select nullif(current_setting('test.sub', true), '')::uuid $$;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${free}'), ('${paid}'), ('${life}'), ('${few}');
      grant usage on schema public to authenticated, anon;
      ${read("20261216000100_workspaces.sql")}
      ${read("20261218000100_subscriptions.sql")}
      ${read("20261218000200_billing_consent_records.sql")}
      ${read("20261218000300_one_time_passes.sql")}
      ${read("20261218000400_course_reviews.sql")}
      ${read("20261218000500_review_trial.sql")}
      insert into public.workspaces(user_id,payload) values
        ('${free}', '${payload(recent)}'),
        ('${paid}', '${payload(recent)}'),
        ('${life}', '${payload(recent)}'),
        ('${few}', '${payload(recent.slice(0, 2))}');
      insert into public.subscriptions(user_id,plan,status,current_period_end) values
        ('${paid}','semester','active','2027-03-01T00:00:00Z'),
        ('${life}','lifetime','active',null);
    `);

    // Two of three recent courses reviewed: refused, nothing granted.
    await db.exec(as(free) + review("CSI2100") + review("EEE2020"));
    await expect(db.exec("select public.claim_review_trial()")).rejects.toThrow(
      /reviews missing/,
    );
    expect(await sub(free)).toBeUndefined();

    // The older semester and the summer course are not needed.
    await db.exec(as(free) + review("MAT1011"));
    const granted = await db.query<{ end: string }>(
      "select public.claim_review_trial()::text as end",
    );
    const days =
      (Date.parse(granted.rows[0].end) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThan(7.01);
    expect((await sub(free)).plan).toBe("trial");
    await db.exec(as(free));
    expect(
      (await db.query("select has_pro() as pro")).rows[0],
    ).toEqual({ pro: true });

    // Once per account.
    await expect(db.exec("select public.claim_review_trial()")).rejects.toThrow(
      /already claimed/,
    );

    // A running semester pass is extended by 7 days and stays a semester pass.
    await db.exec(as(paid) + review("CSI2100") + review("EEE2020") + review("MAT1011"));
    await db.exec("select public.claim_review_trial()");
    expect(await sub(paid)).toEqual({
      plan: "semester",
      end: "2027-03-08 00:00:00+00",
    });

    // Lifetime members cannot claim and keep their chance.
    await db.exec(as(life) + review("CSI2100") + review("EEE2020") + review("MAT1011"));
    await expect(db.exec("select public.claim_review_trial()")).rejects.toThrow(
      /lifetime/,
    );
    await db.exec("reset role");
    expect(
      (await db.query(`select count(*)::int as n from public.review_rewards where user_id = '${life}'`)).rows[0],
    ).toEqual({ n: 0 });

    // Fewer than three recent courses: refused.
    await db.exec(as(few) + review("CSI1001") + review("CSI2100"));
    await expect(db.exec("select public.claim_review_trial()")).rejects.toThrow(
      /too few courses/,
    );

    // Members cannot write rewards or plans themselves.
    await db.exec(as(few));
    await expect(
      db.exec(`insert into public.review_rewards(user_id,courses,period_end) values ('${few}',3,now())`),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.exec(`select public.review_trial_courses('${few}')`),
    ).rejects.toThrow(/permission denied/);
  } finally {
    await db.close();
  }
});
