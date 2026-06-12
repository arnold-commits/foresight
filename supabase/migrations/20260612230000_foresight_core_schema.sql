-- Foresight: agentic financial decision simulator.
-- Apply to Foresight's OWN dedicated Supabase project — never to
-- PracticePilot's. The foresight_ table prefix is kept purely as a
-- namespacing convention.

-- ---------------------------------------------------------------------------
-- Profiles: plan + usage credits (entitlement plumbing for free/pro/practice)
-- ---------------------------------------------------------------------------
create table if not exists public.foresight_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  plan text not null default 'free' check (plan in ('free', 'pro', 'practice')),
  simulations_used integer not null default 0,
  -- Practice plan white-label fields ("Reviewed by [Firm]" on briefs)
  firm_name text,
  firm_logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.foresight_profiles enable row level security;

create policy "foresight_profiles_select_own"
  on public.foresight_profiles for select
  using (auth.uid() = id);

-- plan / simulations_used are only writable via the service role; users may
-- update their white-label branding fields (enforced via column grants).
create policy "foresight_profiles_update_own"
  on public.foresight_profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

revoke update on public.foresight_profiles from authenticated;
grant update (firm_name, firm_logo_url) on public.foresight_profiles to authenticated;

-- Auto-create a profile when a user signs up.
create or replace function public.foresight_handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.foresight_profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists foresight_on_auth_user_created on auth.users;
create trigger foresight_on_auth_user_created
  after insert on auth.users
  for each row execute function public.foresight_handle_new_user();

-- Backfill profiles for any users that predate this migration.
insert into public.foresight_profiles (id, email)
select id, email from auth.users
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Simulations: one row per decision. Persists the full provenance chain:
-- transcript -> extracted parameters -> engine output -> narration.
-- ---------------------------------------------------------------------------
create table if not exists public.foresight_simulations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  template_id text not null,
  title text,
  status text not null default 'intake'
    check (status in ('intake', 'parameterized', 'simulated', 'narrated')),
  -- Full intake conversation: [{ role, content }]
  transcript jsonb not null default '[]'::jsonb,
  -- Zod-validated parameter set extracted by the intake agent
  parameters jsonb,
  -- Deterministic engine output (the only source of numbers in the UI)
  engine_output jsonb,
  -- Narrator agent's plain-English explanation of the engine output
  narration text,
  -- Public shareable Decision Brief token
  share_token uuid not null unique default gen_random_uuid(),
  watermarked boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists foresight_simulations_user_idx
  on public.foresight_simulations (user_id, created_at desc);

alter table public.foresight_simulations enable row level security;

create policy "foresight_simulations_select_own"
  on public.foresight_simulations for select
  using (auth.uid() = user_id);

create policy "foresight_simulations_insert_own"
  on public.foresight_simulations for insert
  with check (auth.uid() = user_id);

create policy "foresight_simulations_update_own"
  on public.foresight_simulations for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "foresight_simulations_delete_own"
  on public.foresight_simulations for delete
  using (auth.uid() = user_id);

create or replace function public.foresight_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists foresight_simulations_touch on public.foresight_simulations;
create trigger foresight_simulations_touch
  before update on public.foresight_simulations
  for each row execute function public.foresight_touch_updated_at();

drop trigger if exists foresight_profiles_touch on public.foresight_profiles;
create trigger foresight_profiles_touch
  before update on public.foresight_profiles
  for each row execute function public.foresight_touch_updated_at();

-- ---------------------------------------------------------------------------
-- Public Decision Brief lookup by share token (no auth required).
-- Security definer so anonymous visitors can read exactly the fields a brief
-- needs and nothing else — RLS stays closed for direct table access.
-- ---------------------------------------------------------------------------
create or replace function public.get_foresight_brief(p_share_token uuid)
returns table (
  id uuid,
  template_id text,
  title text,
  parameters jsonb,
  engine_output jsonb,
  narration text,
  watermarked boolean,
  firm_name text,
  firm_logo_url text,
  created_at timestamptz
)
language sql
security definer set search_path = public
stable
as $$
  select
    s.id,
    s.template_id,
    s.title,
    s.parameters,
    s.engine_output,
    s.narration,
    s.watermarked,
    case when p.plan = 'practice' then p.firm_name else null end,
    case when p.plan = 'practice' then p.firm_logo_url else null end,
    s.created_at
  from public.foresight_simulations s
  join public.foresight_profiles p on p.id = s.user_id
  where s.share_token = p_share_token
    and s.status = 'narrated';
$$;

grant execute on function public.get_foresight_brief(uuid) to anon, authenticated;
