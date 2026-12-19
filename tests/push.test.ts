import { describe, expect, it } from "vitest";
import { deadlineDigest, ownerIds } from "@/lib/server/push";
import type { Notice } from "@/lib/notices";

const notice = (id: string, date: string, title = "공지 " + id): Notice => ({
  id,
  title,
  url: "https://www.yonsei.ac.kr/x/" + id,
  published: "2026-12-10 09:00",
  publisher: "장학취업팀",
  excerpt: "",
  topics: [],
  dates: [{ date, kind: "마감", context: "신청 기간" }],
});

describe("deadlineDigest", () => {
  it("only reminds at D-7, D-3, D-1 and the day itself", () => {
    const today = "2026-12-19";
    expect(deadlineDigest([notice("a", "2026-12-21")], today)).toBeNull();
    const one = deadlineDigest([notice("a", "2026-12-22", "대학배정장학금")], today);
    expect(one).toMatchObject({
      title: "D-3 · 장학취업팀",
      body: "대학배정장학금",
      url: "/#notices",
      tag: "deadlines-2026-12-19",
    });
  });
  it("bundles several deadlines into one notification, soonest first", () => {
    const many = deadlineDigest(
      [
        notice("a", "2026-12-26", "일주일"),
        notice("b", "2026-12-19", "오늘"),
        notice("c", "2026-12-20", "내일"),
      ],
      "2026-12-19",
    );
    expect(many?.title).toBe("마감 알림 3건");
    expect(many?.body.split("\n")).toEqual([
      "오늘 마감 · 오늘",
      "D-1 · 내일",
      "D-7 · 일주일",
    ]);
  });
});

describe("ownerIds", () => {
  it("keeps only account UUIDs from MAKHAKGI_OWNER", () => {
    expect(
      ownerIds("rlaansghd123, 097A9874-7bac-4ee3-a380-8f27735045b6"),
    ).toEqual(["097a9874-7bac-4ee3-a380-8f27735045b6"]);
    expect(ownerIds(undefined)).toEqual([]);
  });
});

it("lets each account manage only its own push devices", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { readFileSync } = await import("node:fs");
  const db = new PGlite();
  const a = "11ba0afe-d1da-4350-b0e0-7b452c42a000";
  const b = "11ba0afe-d1da-4350-b0e0-7b452c42b111";
  const sql = ["20261219000100_push_subscriptions", "20261219000200_push_server_grants"]
    .map((name) =>
      readFileSync(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), "utf8"),
    )
    .join("\n");
  try {
    await db.exec(`
      create role authenticated; create role anon;
      create role service_role bypassrls; create schema auth;
      grant usage on schema auth to authenticated;
      create function auth.uid() returns uuid language sql stable as
       $$ select nullif(current_setting('test.sub', true), '')::uuid $$;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${a}'), ('${b}');
      ${sql}
      set role anon;
    `);
    await expect(db.query("select * from public.push_subscriptions")).rejects.toThrow(/permission denied/);
    await db.exec(`set role authenticated; set test.sub='${a}'`);
    await db.query(
      "insert into public.push_subscriptions(endpoint,p256dh,auth,device) values ('https://web.push.apple.com/x','k','s','iPhone')",
    );
    await expect(
      db.query(`insert into public.push_subscriptions(endpoint,user_id,p256dh,auth) values ('https://p/y','${b}','k','s')`),
    ).rejects.toThrow(/row-level security/);
    await expect(
      db.query("insert into public.push_subscriptions(endpoint,p256dh,auth) values ('http://p/z','k','s')"),
    ).rejects.toThrow(/check/);
    await db.exec(`set test.sub='${b}'`);
    expect((await db.query("select * from public.push_subscriptions")).rows).toEqual([]);
    await db.query("delete from public.push_subscriptions");
    await db.exec(`set test.sub='${a}'`);
    expect((await db.query("select * from public.push_subscriptions")).rows).toHaveLength(1);
    // The daily job reads every device and removes expired ones, nothing else.
    await db.exec("set role service_role; set test.sub=''");
    expect((await db.query("select endpoint from public.push_subscriptions")).rows).toHaveLength(1);
    await expect(
      db.query("update public.push_subscriptions set device='x'"),
    ).rejects.toThrow(/permission denied/);
    await db.query("delete from public.push_subscriptions where endpoint='https://web.push.apple.com/x'");
    expect((await db.query("select * from public.push_subscriptions")).rows).toEqual([]);
  } finally {
    await db.close();
  }
});
