create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
alter table public.workspaces enable row level security;
alter table public.projects enable row level security;
create policy own_workspaces on public.workspaces for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy own_projects on public.projects for all
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and w.owner_id = auth.uid()))
  with check (exists (select 1 from public.workspaces w where w.id = workspace_id and w.owner_id = auth.uid()));
