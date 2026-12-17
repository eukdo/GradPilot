import { createClient } from "@supabase/supabase-js";

export async function DELETE(request: Request) {
  if (process.env.NEXT_PUBLIC_ACCOUNT_IDS === "1")
    return new Response(null, { status: 404 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return new Response(null, { status: 503 });

  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return new Response(null, { status: 401 });
  const supabase = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return new Response(null, { status: 401 });
  // The client cannot choose which account to delete.
  if (request.headers.get("x-confirm-account") !== data.user.id)
    return new Response(null, { status: 409 });
  const deleted = await supabase.auth.admin.deleteUser(data.user.id);
  return new Response(null, { status: deleted.error ? 502 : 204 });
}
