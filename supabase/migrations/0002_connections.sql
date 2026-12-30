create table public.connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  connector_id text not null,
  account text not null,
  secret text not null,
  created_at timestamptz not null default now(),
  unique (user_id, connector_id, account)
);
create table public.connection_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  connector_id text not null,
  event text not null,
  created_at timestamptz not null default now()
);
alter table public.connections enable row level security;
alter table public.connection_logs enable row level security;
create policy own_connections on public.connections for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy read_logs on public.connection_logs for select using (user_id = auth.uid());
create policy add_logs on public.connection_logs for insert with check (user_id = auth.uid());
