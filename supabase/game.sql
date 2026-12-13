-- ============================================================
-- 43 OFFICE — team game (points, rewards, redemptions).
-- Paste this whole block into the Supabase SQL Editor and click Run once.
-- Safe to re-run: create-if-not-exists, seeds only when empty.
-- ============================================================

-- Every point ever earned. `ref` makes each award happen once only
-- (e.g. 'task:123' — finishing the same task twice never pays twice).
create table if not exists game_points (
  id          bigint generated always as identity primary key,
  user_id     bigint not null references app_users(id) on delete cascade,
  points      int not null,
  kind        text not null,            -- task | invoice | bill | receipt | bot | milestone
  reason      text,
  ref         text unique,
  record_id   bigint,
  created_at  timestamptz not null default now()
);
create index if not exists game_points_user_idx on game_points (user_id);
create index if not exists game_points_created_idx on game_points (created_at);

-- The rewards shop (admins edit it in Admin).
create table if not exists game_rewards (
  id          bigint generated always as identity primary key,
  name        text not null,
  cost        int not null check (cost > 0),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- A redemption holds its points while pending; rejected gives them back.
create table if not exists game_redemptions (
  id           bigint generated always as identity primary key,
  user_id      bigint not null references app_users(id) on delete cascade,
  reward_id    bigint references game_rewards(id) on delete set null,
  reward_name  text not null,
  cost         int not null,
  status       text not null default 'pending',   -- pending | approved | rejected
  created_at   timestamptz not null default now(),
  decided_at   timestamptz,
  decided_by   bigint
);
create index if not exists game_redemptions_user_idx on game_redemptions (user_id);

-- One row of settings: points per action + points per level.
create table if not exists game_settings (
  id          int primary key default 1 check (id = 1),
  points      jsonb not null default '{}'::jsonb,
  level_size  int not null default 200
);
insert into game_settings (id, points, level_size)
values (1, '{"task_on_time":20,"task_late":5,"invoice_paid":30,"bill_paid":15,"receipt":5,"bot_action":2,"bot_daily_cap":10,"milestone":50}'::jsonb, 200)
on conflict (id) do nothing;

insert into game_rewards (name, cost)
select * from (values ('Team lunch', 300), ('Half day off', 800), ('RM100 voucher', 1500)) v(name, cost)
where not exists (select 1 from game_rewards);

alter table game_points      enable row level security;
alter table game_rewards     enable row level security;
alter table game_redemptions enable row level security;
alter table game_settings    enable row level security;

grant all on game_points, game_rewards, game_redemptions, game_settings to service_role;
grant usage, select on all sequences in schema public to service_role;
