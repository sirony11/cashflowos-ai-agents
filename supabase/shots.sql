-- 555 shots tab: the host pays; each person taps their own shots; host approves; they pay.
create table if not exists shot_tabs (
  id bigint generated always as identity primary key,
  title text not null,
  tab_date date not null default current_date,
  price_cents integer not null check (price_cents > 0),
  pay_to text,
  created_by bigint references app_users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists shot_people (
  id bigint generated always as identity primary key,
  tab_id bigint not null references shot_tabs(id) on delete cascade,
  user_id bigint not null references app_users(id) on delete cascade,
  shots integer not null default 0 check (shots between 0 and 99),
  approved boolean not null default false,
  paid_at timestamptz,
  unique (tab_id, user_id)
);
alter table shot_tabs enable row level security;
alter table shot_people enable row level security;
grant all on shot_tabs, shot_people to service_role;
grant usage, select on all sequences in schema public to service_role;
