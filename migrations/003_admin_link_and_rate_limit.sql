create table if not exists admin_link (
  id integer primary key,
  token_hash text not null,
  updated_at timestamptz not null default now()
);

create table if not exists link_attempts (
  ip_hash text primary key,
  failures integer not null default 0,
  window_start timestamptz not null default now()
);

create table if not exists preview_admin_link (
  id integer primary key,
  token_hash text not null,
  updated_at timestamptz not null default now()
);

create table if not exists preview_link_attempts (
  ip_hash text primary key,
  failures integer not null default 0,
  window_start timestamptz not null default now()
);
