create table if not exists driver_link (
  id integer primary key,
  token_hash text not null,
  updated_at timestamptz not null default now()
);

create table if not exists preview_driver_link (
  id integer primary key,
  token_hash text not null,
  updated_at timestamptz not null default now()
);

create table if not exists site_photos (
  site_id text primary key,
  image bytea not null,
  circle jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists preview_site_photos (
  site_id text primary key,
  image bytea not null,
  circle jsonb,
  updated_at timestamptz not null default now()
);
