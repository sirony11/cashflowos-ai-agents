-- 555 bill splitter. Amounts are stored in cents (integers) so shares always add up exactly.
create table if not exists bills (
  id bigserial primary key, title text not null, bill_date date not null,
  created_by bigint references app_users(id) on delete set null,
  food_cents integer not null default 0, created_at timestamptz not null default now());
create table if not exists bill_people (
  id bigserial primary key, bill_id bigint not null references bills(id) on delete cascade,
  user_id bigint references app_users(id) on delete set null,   -- null = guest (no Telegram)
  name text not null, food_cents integer not null default 0, extra_cents integer not null default 0,
  is_payer boolean not null default false, paid_at timestamptz);
create table if not exists bill_extras (
  id bigserial primary key, bill_id bigint not null references bills(id) on delete cascade,
  label text not null, amount_cents integer not null);
create table if not exists bill_extra_people (
  extra_id bigint not null references bill_extras(id) on delete cascade,
  person_id bigint not null references bill_people(id) on delete cascade,
  primary key (extra_id, person_id));
alter table bills enable row level security;
alter table bill_people enable row level security;
alter table bill_extras enable row level security;
alter table bill_extra_people enable row level security;
grant all on bills, bill_people, bill_extras, bill_extra_people to service_role;
grant usage, select on all sequences in schema public to service_role;
-- where the people at the meal should send their share
alter table bills add column if not exists pay_to text;
