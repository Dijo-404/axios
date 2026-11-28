-- Market Watch run log (spec § Market Watch step 5) and the public evidence bucket.
-- Hard rule 14: this table and this bucket are all Supabase holds. No money state.
-- Idempotent: safe to apply twice.

create table if not exists public.agent_runs (
  id            uuid primary key default gen_random_uuid(),
  product       text not null,                       -- Product PDA, base58
  url           text not null,
  kind          text not null check (kind in ('own_channel', 'competitor')),
  extracted     jsonb,                               -- Listing, null if the scrape failed
  decision      jsonb not null,                      -- Decision (incl. match and proposal)
  action        text not null check (action in ('attest', 'propose', 'skip')),
  evidence_hash text check (evidence_hash ~ '^[0-9a-f]{64}$'),
  tx_sig        text,
  created_at    timestamptz not null default now()
);
create index if not exists agent_runs_created_at_idx on public.agent_runs (created_at desc);
alter table public.agent_runs enable row level security;   -- no policies: only the service role reads and writes
insert into storage.buckets (id, name, public) values ('evidence', 'evidence', true)
  on conflict (id) do nothing;
