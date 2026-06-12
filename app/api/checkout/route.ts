/**
 * Stripe checkout stub. Plumbing (plan column, entitlements, credit checks,
 * watermarking) is live; this route activates when NEXT_PUBLIC_STRIPE_ENABLED
 * is flipped and Stripe keys/price IDs are configured.
 */

import { createClient } from "@/lib/supabase/server";
import { STRIPE_ENABLED } from "@/lib/plans";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  if (!STRIPE_ENABLED) {
    return Response.json(
      { error: "Payments are not enabled yet" },
      { status: 503 }
    );
  }

  const { plan } = await request.json();
  if (plan !== "pro" && plan !== "practice") {
    return Response.json({ error: "Unknown plan" }, { status: 400 });
  }

  // TODO(stripe): create a Checkout Session for the plan's price ID and
  // return { url }. A webhook then sets foresight_profiles.plan.
  return Response.json(
    { error: "Stripe integration pending" },
    { status: 501 }
  );
}
