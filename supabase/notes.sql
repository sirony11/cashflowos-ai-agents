-- Sticky notes on the home dashboard. Private to each user. Run once; safe to re-run.
create table if not exists sticky_notes (
  id          bigserial primary key,
  user_id     bigint not null references app_users(id) on delete cascade,
  text        text not null default '',
  color       text not null default 'yellow',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists sticky_notes_user on sticky_notes(user_id);
alter table sticky_notes enable row level security;
grant all on sticky_notes to service_role;
grant usage, select on all sequences in schema public to service_role;
