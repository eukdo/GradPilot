import { createClient } from "npm:@supabase/supabase-js@2.120.1";

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const headers = {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers":
      "authorization,apikey,content-type,x-client-info",
    "Access-Control-Allow-Methods": "POST,OPTIONS",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  const reply = (status: number) =>
    Response.json({ ok: status === 200 }, { status, headers });
  // ALLOWED_ORIGINS adds exact origins (comma separated), e.g. a test preview.
  const extra = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter((o) => /^https:\/\/[a-z0-9.-]+$/.test(o));
  if (
    ![
      "https://makhakgi.vercel.app",
      // Old address, kept while it redirects to the new one.
      "https://gradpilot-yonsei.vercel.app",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      ...extra,
    ].includes(origin)
  )
    return new Response(null, { status: 403 });
  if (req.method === "OPTIONS") return reply(200);
  if (
    req.method !== "POST" ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply(400);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const key =
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
      JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
    const options = {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    };
    const admin = createClient(url, key, options);
    const { action, id, password } = await req.json();
    if (
      typeof password !== "string" ||
      new TextEncoder().encode(password).length > 72
    )
      return reply(400);
    if (action === "register") {
      if (
        typeof id !== "string" ||
        !/^[a-z][a-z0-9_]{3,23}$/.test(id) ||
        password.trim().length < 12
      )
        return reply(400);
      const ip =
        req.headers.get("cf-connecting-ip") ||
        req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ||
        "unknown";
      const bytes = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(key + ":" + ip),
      );
      const { data, error } = await admin.rpc("allow_registration", {
        client: Array.from(new Uint8Array(bytes)).join("."),
      });
      if (error) return reply(503);
      if (!data) return reply(429);
      const created = await admin.auth.admin.createUser({
        email: id + "@accounts.gradpilot.invalid",
        password,
        email_confirm: true,
        app_metadata: { gradpilot: true },
      });
      return reply(
        created.error ? (created.error.status === 422 ? 409 : 400) : 200,
      );
    }
    if (action !== "delete") return reply(400);
    const token = req.headers
      .get("authorization")
      ?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return reply(401);
    const {
      data: { user },
    } = await admin.auth.getUser(token);
    if (!user?.email || user.id !== id || !user.app_metadata.gradpilot)
      return reply(401);
    const check = createClient(url, key, options);
    const auth = await check.auth.signInWithPassword({
      email: user.email,
      password,
    });
    if (auth.data.user?.id !== user.id) return reply(401);
    const result = await admin.auth.admin.deleteUser(user.id);
    return reply(result.error ? 503 : 200);
  } catch {
    return reply(500);
  }
});
