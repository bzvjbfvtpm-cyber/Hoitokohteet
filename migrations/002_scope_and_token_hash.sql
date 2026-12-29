create table if not exists preview_app_meta (
  key text primary key,
  value text not null
);

create table if not exists preview_employees (
  id text primary key,
  name text not null,
  first_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists preview_access_links (
  employee_id text primary key references preview_employees (id),
  token_hash text not null unique,
  token text not null default '',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists preview_sites (
  id text primary key,
  data jsonb not null
);

create table if not exists preview_entries (
  id text primary key,
  site_id text not null,
  worker_id text not null,
  data jsonb not null
);

create index if not exists preview_entries_site_id_idx on preview_entries (site_id);
create index if not exists preview_entries_worker_id_idx on preview_entries (worker_id);

update access_links set token = '' where token <> '';
