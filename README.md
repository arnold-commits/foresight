# Foresight

Agentic financial decision simulator for small business owners. Describe a
money decision in plain English; an AI intake agent asks 3–6 clarifying
questions, extracts a validated parameter set, and a **deterministic
TypeScript engine** (never the LLM) runs conservative / expected / optimistic
scenarios over 36 months — 2026 federal taxes included — rendered as an
interactive branching timeline with a plain-English narration and a shareable
one-page Decision Brief.

**Architectural rule #1:** Claude interviews, extracts, and narrates.
TypeScript does 100% of the arithmetic. No number in the UI is ever
LLM-generated.

## Layout

- `lib/engine/` — pure, dependency-free calculators (one file per template) +
  `taxConstants2026.ts` (the single annual-update file, every figure
  source-commented). Unit-tested with Vitest (`npm test`).
- `lib/agents/` — Zod parameter schemas, intake system prompts, narrator
  prompt, template registry. Adding template #6 = one engine module + one
  schema + one registry entry.
- `app/api/chat` — streaming intake (tool-use extraction, Zod-validated,
  validation errors fed back so the agent asks again).
- `app/api/simulate` — runs the engine, persists, enforces plan credits.
- `app/api/narrate` — streams the narrator (engine output in, prose out).
- `app/brief/[token]` + `app/api/brief/[id]` — public shareable brief.

## Setup

1. `npm install`
2. Copy `.env.example` → `.env.local` and fill in Supabase + Anthropic keys.
   `ANTHROPIC_MODEL` defaults to `claude-sonnet-4-6`; swap models via env only.
3. Apply `supabase/migrations/20260612230000_foresight_core_schema.sql`
   (repo root) to the Supabase project. All Foresight tables are
   `foresight_`-prefixed and coexist with PracticePilot tables; auth.users is
   shared. **Not yet applied to the live project.**
4. Enable the Google OAuth provider in Supabase Auth for "Continue with
   Google" (magic links work out of the box).
5. `npm run dev`

## Deploying on Vercel

Create a separate Vercel project pointed at this repo with **Root Directory
= `foresight/`**. The PracticePilot Vite app at the repo root is untouched
and keeps its existing project. Add the env vars from `.env.example`
(`NEXT_PUBLIC_STRIPE_ENABLED=false` until Stripe ships).

## Plans

- Free: 2 simulations, watermarked briefs.
- Pro ($29/mo): unlimited, re-runs with edited assumptions, clean briefs.
- Practice ($99/mo): white-label briefs (firm name/logo via
  `foresight_profiles.firm_name` / `firm_logo_url`), "Reviewed by [Firm]".

Stripe checkout is stubbed behind `NEXT_PUBLIC_STRIPE_ENABLED`; entitlement
plumbing (plan column, credit checks, watermarking) is live.

## Annual tax update

Edit `lib/engine/taxConstants2026.ts` only (rename to the new year), update
the source comments, run `npm test`, and fix the handful of test constants
that pin specific bracket figures.
