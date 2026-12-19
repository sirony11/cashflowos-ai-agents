-- shots tab becomes a pure shot tally: no price, counts may go negative (host owes them)
alter table shot_tabs alter column price_cents drop not null;
alter table shot_people drop constraint if exists shot_people_shots_check;
alter table shot_people add constraint shot_people_shots_check check (shots between -99 and 99);
