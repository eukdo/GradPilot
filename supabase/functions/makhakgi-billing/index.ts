import {
  createClient,
  type SupabaseClient,
} from "npm:@supabase/supabase-js@2.120.1";
import {
  addMonth,
  cardLabel,
  orderId,
  price,
  renewal,
  tierOf,
  type Subscription,
} from "../_shared/billing.ts";

// Toss Payments card auto-billing (빌링키). Secrets:
//   TOSS_SECRET_KEY      test_sk_… / live_sk_… (server only)
//   PRO_PRICE_KRW        monthly price, e.g. 4900
//   BILLING_CRON_SECRET  shared secret for the daily renewal call
const toss = "https://api.tosspayments.com/v1";
const orderName = "막학기 Pro 1개월";
// ALLOWED_ORIGINS adds exact origins (comma separated), e.g. a test preview.
const origins = [
  "https://makhakgi.vercel.app",
  // Old address, kept while it redirects to the new one.
  "https://gradpilot-yonsei.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  ...(Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter((o) => /^https:\/\/[a-z0-9.-]+$/.test(o)),
];

// deno-lint-ignore no-explicit-any
type Admin = SupabaseClient<any>;

function tossHeaders(secret: string, idempotency?: string) {
  return {
    Authorization: "Basic " + btoa(secret.replace(/^\uFEFF/, "") + ":"),
    "Content-Type": "application/json",
    ...(idempotency ? { "Idempotency-Key": idempotency } : {}),
  };
}

async function tossPost(path: string, body: unknown, idempotency?: string) {
  const secret = Deno.env.get("TOSS_SECRET_KEY");
  if (!secret) throw new Error("billing disabled");
  const response = await fetch(toss + path, {
    method: "POST",
    headers: tossHeaders(secret, idempotency),
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  return { ok: response.ok, json };
}

/** Charge one month and record the result. Returns true when paid. */
async function charge(
  admin: Admin,
  userId: string,
  customerKey: string,
  billingKey: string,
  periodEnd: Date,
  amount: number,
  accountId: string | null,
) {
  const { count } = await admin
    .from("billing_payments")
    .select("order_id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("period_end", periodEnd.toISOString());
  const id = orderId(userId, periodEnd, (count ?? 0) + 1);
  // The primary key stops two concurrent runs from charging the same attempt.
  const claim = await admin.from("billing_payments").insert({
    order_id: id,
    user_id: userId,
    period_end: periodEnd.toISOString(),
    amount,
    account_id: accountId,
  });
  if (claim.error) return false;
  const paid = await tossPost(
    "/billing/" + encodeURIComponent(billingKey),
    { customerKey, amount, orderId: id, orderName },
    id,
  );
  const done = paid.ok && paid.json.status === "DONE";
  await admin
    .from("billing_payments")
    .update(
      done
        ? { status: "done", payment_key: paid.json.paymentKey }
        : { status: "failed", failure: String(paid.json.code ?? "UNKNOWN") },
    )
    .eq("order_id", id);
  if (done)
    await admin.from("subscriptions").upsert({
      user_id: userId,
      status: "active",
      current_period_end: periodEnd.toISOString(),
      cancel_at_period_end: false,
      updated_at: new Date().toISOString(),
    });
  return done;
}

async function renewAll(admin: Admin, amount: number) {
  const { data, error } = await admin
    .from("subscriptions")
    .select("user_id,status,current_period_end,cancel_at_period_end")
    .neq("status", "canceled");
  if (error) throw error;
  const result = {
    charged: 0,
    failed: 0,
    expired: 0,
    needsConsent: 0,
    purged: 0,
  };
  for (const sub of data ?? []) {
    const action = renewal(sub as Subscription);
    if (action === "skip") continue;
    if (action === "expire") {
      await admin
        .from("subscriptions")
        .update({ status: "canceled", updated_at: new Date().toISOString() })
        .eq("user_id", sub.user_id);
      result.expired++;
      continue;
    }
    const { data: customer } = await admin
      .from("billing_customers")
      .select("customer_key,billing_key,account_id,consented_amount")
      .eq("user_id", sub.user_id)
      .maybeSingle();
    if (customer && customer.consented_amount !== amount) {
      // Price changed since the member agreed: never charge without fresh
      // consent. The plan ends with the paid period unless they re-agree.
      await admin
        .from("subscriptions")
        .update({
          cancel_at_period_end: true,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", sub.user_id);
      result.needsConsent++;
      continue;
    }
    const next = addMonth(new Date(sub.current_period_end));
    const ok =
      !!customer?.billing_key &&
      (await charge(
        admin,
        sub.user_id,
        customer.customer_key,
        customer.billing_key,
        next,
        amount,
        customer?.account_id ?? null,
      ));
    if (ok) result.charged++;
    else {
      result.failed++;
      await admin
        .from("subscriptions")
        .update({ status: "past_due", updated_at: new Date().toISOString() })
        .eq("user_id", sub.user_id);
    }
  }
  const { data: purged } = await admin.rpc("purge_billing_records");
  result.purged = typeof purged === "number" ? purged : 0;
  return result;
}

Deno.serve(async (req) => {
  const url = Deno.env.get("SUPABASE_URL")!;
  const key =
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
    JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
  const admin = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const amount = price(Deno.env.get("PRO_PRICE_KRW"));
  const enabled = !!Deno.env.get("TOSS_SECRET_KEY") && amount !== null;

  // Daily renewal, called by pg_cron/pg_net or any scheduler (no browser).
  const cron = Deno.env.get("BILLING_CRON_SECRET");
  const sent = req.headers.get("x-cron-secret");
  if (sent !== null) {
    if (!cron || sent !== cron || req.method !== "POST")
      return new Response(null, { status: 401 });
    if (!enabled) return new Response(null, { status: 503 });
    return Response.json(await renewAll(admin, amount!));
  }

  const origin = req.headers.get("origin") || "";
  if (!origins.includes(origin)) return new Response(null, { status: 403 });
  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers":
      "authorization,apikey,content-type,x-client-info",
    "Access-Control-Allow-Methods": "POST,OPTIONS",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  const reply = (status: number, body: Record<string, unknown> = {}) =>
    Response.json({ ok: status === 200, ...body }, { status, headers });
  if (req.method === "OPTIONS") return reply(200);
  if (
    req.method !== "POST" ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply(400);
  if (!enabled) return reply(503);

  try {
    const token = req.headers
      .get("authorization")
      ?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return reply(401);
    const {
      data: { user },
    } = await admin.auth.getUser(token);
    if (!user) return reply(401);
    const body = await req.json();
    const { data: sub } = await admin
      .from("subscriptions")
      .select("status,current_period_end,cancel_at_period_end")
      .eq("user_id", user.id)
      .maybeSingle();
    const pro = tierOf(sub as Subscription | null) === "pro";

    // Also used by Pro members to switch to another card.
    if (body.action === "checkout") {
      const { data: existing } = await admin
        .from("billing_customers")
        .select("consented_amount")
        .eq("user_id", user.id)
        .maybeSingle();
      const agreed = body.agreed === true && body.amount === amount;
      // A card change by a member who already agreed to this price needs no
      // new consent; anything else must carry an explicit agreement.
      if (!agreed && !(pro && existing?.consented_amount === amount))
        return reply(412, { code: "CONSENT_REQUIRED", amount });
      const accountId =
        (user.email ?? "").replace(/@accounts\.gradpilot\.invalid$/, "") ||
        null;
      await admin.from("billing_customers").upsert(
        {
          user_id: user.id,
          account_id: accountId,
          ...(agreed
            ? {
                consented_at: new Date().toISOString(),
                consented_amount: amount,
              }
            : {}),
        },
        { onConflict: "user_id" },
      );
      const { data: customer } = await admin
        .from("billing_customers")
        .select("customer_key")
        .eq("user_id", user.id)
        .single();
      return reply(200, {
        customerKey: customer?.customer_key,
        amount,
        orderName,
      });
    }

    if (body.action === "confirm") {
      if (
        typeof body.authKey !== "string" ||
        typeof body.customerKey !== "string"
      )
        return reply(400);
      const { data: customer } = await admin
        .from("billing_customers")
        .select("customer_key,account_id")
        .eq("user_id", user.id)
        .maybeSingle();
      // The customerKey in the redirect must be this user's own.
      if (customer?.customer_key !== body.customerKey) return reply(403);
      const issued = await tossPost("/billing/authorizations/issue", {
        authKey: body.authKey,
        customerKey: body.customerKey,
      });
      if (!issued.ok || typeof issued.json.billingKey !== "string")
        return reply(402, { code: issued.json.code });
      const card = cardLabel(issued.json.card);
      await admin
        .from("billing_customers")
        .update({
          billing_key: issued.json.billingKey,
          card_label: card || null,
        })
        .eq("user_id", user.id);
      if (pro && sub?.status === "past_due") {
        // Retry the missed renewal right away with the new card.
        const paid = await charge(
          admin,
          user.id,
          body.customerKey,
          issued.json.billingKey,
          addMonth(new Date(sub.current_period_end)),
          amount!,
          customer?.account_id ?? null,
        );
        return paid ? reply(200, { mode: "card" }) : reply(402);
      }
      if (pro) {
        // Already paid through this period: new card, keep auto-renewal on.
        await admin
          .from("subscriptions")
          .update({ cancel_at_period_end: false, status: "active" })
          .eq("user_id", user.id);
        return reply(200, { mode: "card" });
      }
      const paid = await charge(
        admin,
        user.id,
        body.customerKey,
        issued.json.billingKey,
        addMonth(new Date()),
        amount!,
        customer?.account_id ?? null,
      );
      return paid ? reply(200) : reply(402);
    }

    if (body.action === "cancel" || body.action === "resume") {
      if (!sub || !pro) return reply(409);
      const resume = body.action === "resume";
      // Turning renewal back on is consent to the amount shown on screen.
      if (resume && !(body.agreed === true && body.amount === amount))
        return reply(412, { code: "CONSENT_REQUIRED", amount });
      if (resume)
        await admin
          .from("billing_customers")
          .update({
            consented_at: new Date().toISOString(),
            consented_amount: amount,
          })
          .eq("user_id", user.id);
      await admin
        .from("subscriptions")
        .update({
          cancel_at_period_end: !resume,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id);
      return reply(200);
    }

    if (body.action === "card") {
      const { data: customer } = await admin
        .from("billing_customers")
        .select("card_label")
        .eq("user_id", user.id)
        .maybeSingle();
      return reply(200, { card: customer?.card_label ?? null });
    }

    return reply(400);
  } catch {
    return reply(500);
  }
});
