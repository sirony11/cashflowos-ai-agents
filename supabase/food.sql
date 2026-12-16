create table if not exists food_places (
  id bigserial primary key, name text not null, area text, note text, photo text,
  added_by bigint references app_users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
-- one vote per person per place: 1 = like, -1 = dislike
create table if not exists food_votes (
  place_id bigint not null references food_places(id) on delete cascade,
  user_id bigint not null references app_users(id) on delete cascade,
  vote smallint not null check (vote in (1, -1)),
  primary key (place_id, user_id));
alter table food_places enable row level security;
alter table food_votes enable row level security;
grant all on food_places, food_votes to service_role;
grant usage, select on all sequences in schema public to service_role;
-- Google Maps location + up to 3 pictures per place
alter table food_places add column if not exists maps text, add column if not exists photo2 text, add column if not exists photo3 text;
