import {
  createClient,
  type SupabaseClient,
} from "npm:@supabase/supabase-js@2.120.1";
import {
  isPass,
  orderId,
  passEnd,
  passes,
  tierOf,
  type Subscription,
} from "../_shared/billing.ts";

// One-time Toss Payments card payments for 학기 이용권 and 평생 이용권.
// Secret: TOSS_SECRET_KEY (test_sk_… / live_sk_…, server only). Prices live in
// _shared/billing.ts so the page and this function always agree.
const toss = "https://api.tosspayments.com/v1";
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

async function tossConfirm(
  body: { paymentKey: string; orderId: string; amount: number },
) {
  const secret = Deno.env.get("TOSS_SECRET_KEY")!;
  const response = await fetch(toss + "/payments/confirm", {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(secret.replace(/^\uFEFF/, "") + ":"),
      "Content-Type": "application/json",
      "Idempotency-Key": body.orderId,
    },
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  return { ok: response.ok && json.status === "DONE", json };
}

async function current(admin: Admin, userId: string) {
  const { data } = await admin
    .from("subscriptions")
    .select("plan,status,current_period_end,cancel_at_period_end")
    .eq("user_id", userId)
    .maybeSingle();
  return data as Subscription | null;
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
  if (!Deno.env.get("TOSS_SECRET_KEY")) return reply(503);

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

    // Opens an order for one pass at the server's price. The buyer must have
    // agreed to the terms and withdrawal limits for exactly that price.
    if (body.action === "checkout") {
      const plan: unknown = body.plan;
      if (!isPass(plan)) return reply(400);
      const pass = passes[plan];
      if (body.agreed !== true || body.amount !== pass.price)
        return reply(412, { code: "CONSENT_REQUIRED", amount: pass.price });
      const sub = await current(admin, user.id);
      if (sub?.plan === "lifetime" && tierOf(sub) === "pro")
        return reply(409, { code: "ALREADY_LIFETIME" });
      const accountId =
        (user.email ?? "").replace(/@accounts\.gradpilot\.invalid$/, "") ||
        null;
      await admin
        .from("billing_customers")
        .upsert(
          { user_id: user.id, account_id: accountId },
          { onConflict: "user_id" },
        );
      const { data: customer } = await admin
        .from("billing_customers")
        .select("customer_key")
        .eq("user_id", user.id)
        .single();
      const id = orderId(plan, crypto.randomUUID());
      const opened = await admin.from("billing_payments").insert({
        order_id: id,
        user_id: user.id,
        account_id: accountId,
        plan,
        amount: pass.price,
        agreed_at: new Date().toISOString(),
      });
      if (opened.error || !customer) return reply(500);
      return reply(200, {
        orderId: id,
        amount: pass.price,
        orderName: "막학기 Pro " + pass.name,
        customerKey: customer.customer_key,
      });
    }

    // Toss sends the buyer back with paymentKey, orderId and amount. The order
    // must be this user's, still open, and for the amount we set at checkout.
    if (body.action === "confirm") {
      const { paymentKey, orderId: id, amount } = body;
      if (
        typeof paymentKey !== "string" ||
        typeof id !== "string" ||
        typeof amount !== "number"
      )
        return reply(400);
      const { data: claimed } = await admin
        .from("billing_payments")
        .update({ status: "processing" })
        .eq("order_id", id)
        .eq("user_id", user.id)
        .eq("status", "pending")
        .select("plan,amount")
        .maybeSingle();
      if (!claimed || !isPass(claimed.plan)) return reply(409);
      if (claimed.amount !== amount) {
        await admin
          .from("billing_payments")
          .update({ status: "failed", failure: "AMOUNT_MISMATCH" })
          .eq("order_id", id);
        return reply(403);
      }
      let paid;
      try {
        paid = await tossConfirm({ paymentKey, orderId: id, amount });
      } catch (error) {
        // Unknown outcome: let the same redirect be confirmed again.
        await admin
          .from("billing_payments")
          .update({ status: "pending" })
          .eq("order_id", id);
        throw error;
      }
      if (!paid.ok) {
        const code = String(paid.json.code ?? "UNKNOWN").slice(0, 60);
        await admin
          .from("billing_payments")
          .update({ status: "failed", failure: code })
          .eq("order_id", id);
        return reply(402, { code });
      }
      const end = passEnd(claimed.plan, await current(admin, user.id));
      await admin
        .from("billing_payments")
        .update({
          status: "done",
          payment_key: paid.json.paymentKey ?? paymentKey,
          period_end: end?.toISOString() ?? null,
        })
        .eq("order_id", id);
      await admin.from("subscriptions").upsert({
        user_id: user.id,
        plan: claimed.plan,
        status: "active",
        current_period_end: end?.toISOString() ?? null,
        cancel_at_period_end: false,
        updated_at: new Date().toISOString(),
      });
      return reply(200, { plan: claimed.plan, end: end?.toISOString() ?? null });
    }

    return reply(400);
  } catch {
    return reply(500);
  }
});
