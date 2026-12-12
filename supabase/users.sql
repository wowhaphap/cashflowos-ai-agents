-- 43 Office — user logins + invites. Run once in the Supabase SQL editor.
-- The app reads these with the service_role key only. RLS is on with no
-- policies, so the public anon key can never read them.

create table if not exists app_users (
  id            bigserial primary key,
  email         text not null unique,
  name          text not null default '',
  password_hash text,                                  -- null until the invite is accepted
  is_admin      boolean not null default false,
  active        boolean not null default true,
  perms         jsonb not null default '{}'::jsonb,    -- { "cash-in": "view" | "edit", ... }
  telegram_id   text unique,
  created_at    timestamptz not null default now(),
  last_login_at timestamptz
);

create table if not exists app_invites (
  id          bigserial primary key,
  user_id     bigint not null references app_users(id) on delete cascade,
  token_hash  text not null unique,                    -- sha256 of the link token; the raw token is never stored
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

alter table app_users   enable row level security;
alter table app_invites enable row level security;

grant all on app_users, app_invites to service_role;
grant usage, select on all sequences in schema public to service_role;
