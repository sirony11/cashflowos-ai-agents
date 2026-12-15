-- Reserved parking: bays with owners; owners free a date, others book it. Run once; safe to re-run.
create table if not exists parking_bays (
  id         bigserial primary key,
  label      text not null unique,
  owner_id   bigint references app_users(id) on delete set null,
  created_at timestamptz not null default now()
);
-- a row here = the owner is NOT using the bay that day (it is free to book)
create table if not exists parking_releases (
  id          bigserial primary key,
  bay_id      bigint not null references parking_bays(id) on delete cascade,
  day         date not null,
  released_by bigint references app_users(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (bay_id, day)
);
-- one booking per bay per day, and one bay per person per day
create table if not exists parking_bookings (
  id         bigserial primary key,
  bay_id     bigint not null references parking_bays(id) on delete cascade,
  day        date not null,
  booked_by  bigint not null references app_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (bay_id, day),
  unique (booked_by, day)
);
alter table parking_bays enable row level security;
alter table parking_releases enable row level security;
alter table parking_bookings enable row level security;
grant all on parking_bays, parking_releases, parking_bookings to service_role;
grant usage, select on all sequences in schema public to service_role;
