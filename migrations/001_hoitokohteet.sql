create table if not exists schema_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);

create table if not exists app_meta (
  key text primary key,
  value text not null
);

create table if not exists employees (
  id text primary key,
  name text not null,
  first_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists access_links (
  employee_id text primary key references employees (id),
  token_hash text not null unique,
  token text not null,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists sites (
  id text primary key,
  data jsonb not null
);

create table if not exists entries (
  id text primary key,
  site_id text not null,
  worker_id text not null,
  data jsonb not null
);

create index if not exists entries_site_id_idx on entries (site_id);
create index if not exists entries_worker_id_idx on entries (worker_id);
