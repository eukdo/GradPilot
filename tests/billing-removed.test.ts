import { it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// Every migration in order, ending with 20261218000600_remove_billing.sql:
// pass tables and functions go, payment records and their purge stay.
it("removes passes but keeps payment records until they expire", async () => {
  const db = new PGlite();
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const user = "11ba0afe-d1da-4350-b0e0-7b452c42a000";
  try {
    await db.exec(`
      create role authenticated;
      create role anon;
      create role service_role;
      create schema auth;
      grant usage on schema auth to authenticated, anon;
      create function auth.uid() returns uuid language sql stable as
       $$ select nullif(current_setting('test.sub', true), '')::uuid $$;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${user}');
      grant usage on schema public to authenticated, anon;
    `);
    // Migrations up to the billing removal; later ones are unrelated.
    const files = readdirSync(dir)
      .filter((f) => f.endsWith(".sql") && f <= "20261218000600_remove_billing.sql")
      .sort();
    const last = files.pop()!;
    expect(last).toBe("20261218000600_remove_billing.sql");
    for (const f of files) await db.exec(readFileSync(new URL(f, dir), "utf8"));
    await db.exec(`
      insert into public.billing_payments(order_id, user_id, period_end, amount, status, plan, retain_until)
      values ('keep-order-1', '${user}', now(), 3900, 'done', 'semester', now() + interval '1 year'),
             ('old-order-1', null, now(), 3900, 'done', 'semester', now() - interval '1 day');
    `);
    await db.exec(readFileSync(new URL(last, dir), "utf8"));
    const left = await db.query<{ name: string }>(`
      select tablename as name from pg_tables where schemaname = 'public'
      union all select proname from pg_proc
        where pronamespace = 'public'::regnamespace`);
    const names = left.rows.map((r) => r.name);
    for (const gone of [
      "subscriptions",
      "billing_customers",
      "review_rewards",
      "has_pro",
      "claim_review_trial",
      "review_trial_courses",
    ])
      expect(names).not.toContain(gone);
    expect(names).toContain("billing_payments");
    expect(names).toContain("purge_billing_records");
    await expect(
      db.exec(`select set_config('test.sub', '${user}', false);
        set role authenticated; select order_id from public.billing_payments;`),
    ).rejects.toThrow(/permission/);
    await db.exec("reset role; select public.purge_billing_records()");
    const kept = await db.query<{ order_id: string }>(
      "select order_id from public.billing_payments",
    );
    expect(kept.rows.map((r) => r.order_id)).toEqual(["keep-order-1"]);
  } finally {
    await db.close();
  }
});
