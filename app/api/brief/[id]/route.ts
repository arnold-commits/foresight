/**
 * Public JSON API for a shared Decision Brief, by share token.
 * Backs integrations/exports; the human-readable page lives at /brief/[token].
 */

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) {
    return Response.json({ error: "Invalid token" }, { status: 400 });
  }
  const supabase = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
  const { data, error } = await supabase.rpc("get_foresight_brief", {
    p_share_token: params.id,
  });
  if (error || !data || data.length === 0) {
    return Response.json({ error: "Brief not found" }, { status: 404 });
  }
  return Response.json(data[0], {
    headers: { "Cache-Control": "public, max-age=60" },
  });
}
