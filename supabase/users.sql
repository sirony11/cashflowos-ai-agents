-- Personal logins + roles for the Admin tab.
-- Run once in the Supabase SQL editor (after schema.sql). Safe to re-run.

create table if not exists app_users (
  id                bigserial primary key,
  email             text not null unique,
  name              text not null,
  role              text not null default 'viewer' check (role in ('admin','staff','viewer')),
  status            text not null default 'invited' check (status in ('invited','active','disabled')),
  password_hash     text,                 -- scrypt; null until they accept the invite
  token_hash        text,                 -- sha256 of the current invite/reset link token
  token_expires_at  timestamptz,
  telegram_id       text unique,
  photo             text,                 -- small data: URL (resized in the browser)
  created_at        timestamptz not null default now(),
  last_login_at     timestamptz
);

create table if not exists app_sessions (
  token_hash  text primary key,           -- sha256 of the cookie value
  user_id     bigint not null references app_users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);
create index if not exists app_sessions_user_idx on app_sessions(user_id);

create table if not exists user_activity (
  id          bigserial primary key,
  user_id     bigint references app_users(id) on delete set null,
  user_name   text,
  action      text not null,
  detail      text,
  created_at  timestamptz not null default now()
);
create index if not exists user_activity_created_idx on user_activity(created_at desc);

alter table app_users     enable row level security;
alter table app_sessions  enable row level security;
alter table user_activity enable row level security;

grant all on app_users, app_sessions, user_activity to service_role;
grant usage, select on all sequences in schema public to service_role;
