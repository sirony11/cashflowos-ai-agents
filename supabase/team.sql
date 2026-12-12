-- Team task tracker: teams, officers' team membership, task types, tasks, stage history.
-- Run once in the Supabase SQL editor (after users.sql). Safe to re-run.

create table if not exists teams (
  id          bigserial primary key,
  name        text not null unique,
  sort        int not null default 0,
  created_at  timestamptz not null default now()
);

alter table app_users add column if not exists team_id bigint references teams(id) on delete set null;
alter table app_users add column if not exists is_lead boolean not null default false;

create table if not exists task_types (
  key           text primary key,
  label         text not null,
  kind          text not null check (kind in ('paper','side')),
  default_days  int  not null default 7,
  sort          int  not null default 0
);

insert into task_types (key, label, kind, default_days, sort) values
  ('new_proposal',    'New proposal',     'paper', 21, 1),
  ('annual_review',   'Annual review',    'paper', 14, 2),
  ('memo',            'Memo',             'paper',  7, 3),
  ('account_opening', 'Current account opening', 'side', 5, 4),
  ('report',          'Report submission','side',   3, 5),
  ('other',           'Other',            'side',   7, 6)
on conflict (key) do nothing;

create table if not exists team_tasks (
  id                bigserial primary key,
  assignee_id       bigint not null references app_users(id) on delete cascade,
  type              text   not null references task_types(key),
  client            text   not null,          -- client CODE / nickname only, never full name or account no.
  notes             text,
  stage             text   not null,
  stage_started_at  timestamptz not null default now(),
  start_date        date   not null default current_date,
  due_date          date   not null,
  done_at           timestamptz,
  created_by        bigint references app_users(id) on delete set null,
  created_at        timestamptz not null default now()
);
create index if not exists team_tasks_assignee_idx on team_tasks(assignee_id);
create index if not exists team_tasks_open_idx on team_tasks(due_date) where done_at is null;

create table if not exists task_events (
  id          bigserial primary key,
  task_id     bigint not null references team_tasks(id) on delete cascade,
  from_stage  text,
  to_stage    text not null,
  by_user_id  bigint references app_users(id) on delete set null,
  by_name     text,
  at          timestamptz not null default now()
);
create index if not exists task_events_task_idx on task_events(task_id);

alter table teams       enable row level security;
alter table task_types  enable row level security;
alter table team_tasks  enable row level security;
alter table task_events enable row level security;

grant all on teams, task_types, team_tasks, task_events to service_role;
grant usage, select on all sequences in schema public to service_role;
