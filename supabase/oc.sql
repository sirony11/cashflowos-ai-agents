-- Organisation Committee date per task (optional). Run once; safe to re-run.
alter table team_tasks add column if not exists oc_date date;
