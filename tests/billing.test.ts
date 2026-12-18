import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  addMonths,
  cardLabel,
  isPass,
  orderId,
  passEnd,
  passes,
  tierOf,
  type Subscription,
} from "../supabase/functions/_shared/billing";
import { canUse } from "../lib/access";
import { legal } from "../lib/legal";

const now = new Date("2026-12-18T00:00:00Z");
const sub = (over: Partial<Subscription>): Subscription => ({
  plan: "semester",
  status: "active",
  current_period_end: "2027-01-18T00:00:00Z",
  cancel_at_period_end: false,
  ...over,
});

describe("pass rules", () => {
  it("grants Pro while a pass runs, forever for lifetime", () => {
    expect(tierOf(null, now)).toBe("free");
    expect(tierOf(sub({}), now)).toBe("pro");
    expect(tierOf(sub({ status: "canceled" }), now)).toBe("free");
    const ended = "2026-12-16T00:00:00Z";
    expect(tierOf(sub({ current_period_end: ended }), now)).toBe("free");
    expect(
      tierOf(sub({ plan: "lifetime", current_period_end: null }), now),
    ).toBe("pro");
    // Legacy monthly rows keep their past_due grace period.
    expect(
      tierOf(
        sub({ plan: "pro", status: "past_due", current_period_end: ended }),
        now,
      ),
    ).toBe("pro");
  });

  it("adds calendar months and clamps to the month end", () => {
    expect(
      addMonths(new Date("2026-08-31T09:00:00Z"), 6).toISOString(),
    ).toBe("2027-02-28T09:00:00.000Z");
    expect(addMonths(new Date("2026-12-18T00:00:00Z"), 1).toISOString()).toBe(
      "2027-01-18T00:00:00.000Z",
    );
  });

  it("starts a semester pass now, or after the running period", () => {
    expect(passEnd("semester", null, now)?.toISOString()).toBe(
      "2027-06-18T00:00:00.000Z",
    );
    expect(passEnd("semester", sub({}), now)?.toISOString()).toBe(
      "2027-07-18T00:00:00.000Z",
    );
    expect(
      passEnd(
        "semester",
        sub({ current_period_end: "2026-12-01T00:00:00Z" }),
        now,
      )?.toISOString(),
    ).toBe("2027-06-18T00:00:00.000Z");
    expect(passEnd("lifetime", sub({}), now)).toBeNull();
  });

  it("prices passes and builds Toss-compatible order ids", () => {
    expect(passes.semester.price).toBe(3900);
    expect(passes.lifetime.price).toBe(14900);
    expect(legal.passPrices).toEqual({ semester: 3900, lifetime: 14900 });
    expect(isPass("semester")).toBe(true);
    expect(isPass("pro")).toBe(false);
    const id = orderId("lifetime", "11ba0afe-d1da-4350-b0e0-7b452c42a000");
    expect(id).toBe("lifetime-11ba0afed1da4350b0e07b452c42a000");
    expect(id).toMatch(/^[A-Za-z0-9_=-]{10,64}$/);
  });

  it("labels cards without the full number", () => {
    expect(cardLabel({ issuerCode: "41", number: "51184500****864*" })).toBe(
      "신한카드 ••••864*",
    );
    expect(cardLabel(undefined)).toBe("카드");
  });

  it("keeps every feature open unless billing is enforced", () => {
    expect(canUse("compare", "free", false)).toBe(true);
    expect(canUse("compare", "free", true)).toBe(false);
    expect(canUse("compare", "pro", true)).toBe(true);
    expect(canUse("planner", "free", true)).toBe(true);
    expect(canUse("simulation", "free", true)).toBe(true);
  });
});

it("lets users read only their own plan and moves monthly plans to passes", async () => {
  const db = new PGlite();
  const a = "11ba0afe-d1da-4350-b0e0-7b452c42a000";
  const b = "11ba0afe-d1da-4350-b0e0-7b452c42b111";
  const read = (f: string) =>
    readFileSync(new URL("../supabase/migrations/" + f, import.meta.url), "utf8");
  const sql = [
    "20261218000100_subscriptions.sql",
    "20261218000200_billing_consent_records.sql",
  ]
    .map(read)
    .join("\n");
  const passesSql = read("20261218000300_one_time_passes.sql");
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create role service_role bypassrls;
      create schema auth;
      grant usage on schema auth to authenticated, service_role;
      create function auth.uid() returns uuid language sql stable as
       $$ select nullif(current_setting('test.sub', true), '')::uuid $$;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${a}'), ('${b}');
      ${sql}
      set role service_role;
      insert into public.subscriptions(user_id,status,current_period_end)
        values ('${a}','active',now() + interval '10 days'),
               ('${b}','active',now() - interval '1 day');
      insert into public.billing_customers(user_id,billing_key) values ('${a}','bk_secret');
      insert into public.billing_payments(order_id,user_id,period_end,amount,status,payment_key,account_id)
        values ('pro-a-1','${a}',now(),4900,'done','pk_secret','alice');
      insert into public.billing_payments(order_id,user_id,period_end,amount,status,account_id,retain_until)
        values ('pro-old-1',null,now(),4900,'done','gone',now() - interval '1 day');
      reset role;
      ${passesSql}
    `);

    // Legacy monthly members keep their period but never renew; card keys
    // are gone.
    expect(
      (
        await db.query(
          "select plan, cancel_at_period_end from public.subscriptions order by user_id",
        )
      ).rows,
    ).toEqual([
      { plan: "pro", cancel_at_period_end: true },
      { plan: "pro", cancel_at_period_end: true },
    ]);
    await expect(
      db.query("select billing_key from public.billing_customers"),
    ).rejects.toThrow(/billing_key/);
    // A lifetime pass has no end; a semester pass must have one.
    await expect(
      db.query(
        `update public.subscriptions set plan='semester', current_period_end=null where user_id='${b}'`,
      ),
    ).rejects.toThrow(/subscriptions_lifetime_end/);
    await db.exec(`
      update public.subscriptions set plan='lifetime', current_period_end=null where user_id='${b}';
      insert into public.billing_payments(order_id,user_id,plan,amount,status,agreed_at)
        values ('lifetime-b-0001','${b}','lifetime',14900,'processing',now());
    `);

    await db.exec(`set role anon`);
    await expect(
      db.query("select * from public.subscriptions"),
    ).rejects.toThrow(/permission denied/);
    await expect(db.query("select public.has_pro()")).rejects.toThrow(
      /permission denied/,
    );

    await db.exec(`reset role; set role authenticated; set test.sub='${a}'`);
    expect(
      (await db.query("select user_id from public.subscriptions")).rows,
    ).toEqual([{ user_id: a }]);
    expect((await db.query("select public.has_pro() as pro")).rows).toEqual([
      { pro: true },
    ]);
    // Users cannot grant themselves Pro or read card keys.
    await expect(
      db.query(
        "update public.subscriptions set current_period_end = now() + interval '1 year'",
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.query(
        `insert into public.subscriptions(user_id,status,current_period_end) values ('${a}','active',now())`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.query("select * from public.billing_customers"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.query("select payment_key from public.billing_payments"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.query("select account_id from public.billing_payments"),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.query("select public.purge_billing_records()"),
    ).rejects.toThrow(/permission denied/);
    expect(
      (await db.query("select order_id, amount from public.billing_payments"))
        .rows,
    ).toEqual([{ order_id: "pro-a-1", amount: 4900 }]);

    await db.exec(`set test.sub='${b}'`);
    // b's monthly plan had lapsed; the lifetime pass grants Pro with no end.
    expect((await db.query("select public.has_pro() as pro")).rows).toEqual([
      { pro: true },
    ]);
    expect(
      (await db.query("select order_id, plan from public.billing_payments"))
        .rows,
    ).toEqual([{ order_id: "lifetime-b-0001", plan: "lifetime" }]);

    // Payment records outlive the account and still say whose they were;
    // expired records are purged.
    await db.exec(`reset role; delete from auth.users where id='${a}'`);
    await db.exec("set role service_role");
    expect(
      (await db.query("select public.purge_billing_records() as n")).rows,
    ).toEqual([{ n: 1 }]);
    expect(
      (
        await db.query(
          "select user_id, account_id from public.billing_payments order by order_id desc",
        )
      ).rows,
    ).toEqual([
      { user_id: null, account_id: "alice" },
      { user_id: b, account_id: null },
    ]);
    await db.exec("reset role");
    expect(
      (await db.query("select * from public.subscriptions")).rows,
    ).toHaveLength(1);
  } finally {
    await db.close();
  }
}, 30000);
