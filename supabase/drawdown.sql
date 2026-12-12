-- Loan drawdowns: a third task kind with a checklist. Run once after team.sql. Safe to re-run.

alter table task_types drop constraint if exists task_types_kind_check;
alter table task_types add constraint task_types_kind_check check (kind in ('paper','side','drawdown'));

insert into task_types (key, label, kind, default_days, sort)
values ('drawdown', 'Loan drawdown', 'drawdown', 30, 7)
on conflict (key) do nothing;

-- Checklist items: [{ "key": "solicitor", "label": "Solicitor appointed", "state": "pending" | "done" | "na" }, ...]
alter table team_tasks add column if not exists checklist jsonb;
