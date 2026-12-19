-- live shots session: ends after 45 minutes or when the host closes it
alter table shot_tabs add column if not exists closed_at timestamptz;
