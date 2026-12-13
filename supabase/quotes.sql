-- 43 Office — Quotation Agent. Run once in the Supabase SQL editor.
-- One row per client enquiry: the form link, the client's answers, the drafted
-- quote lines and where it is in its life (open → submitted → draft → pending →
-- approved → sent → accepted / lost). Server-side only (service_role), RLS on.

create table if not exists quotes (
  id                bigserial primary key,
  token_hash        text unique,                       -- sha256 of the form-link token; raw token never stored
  status            text not null default 'open',
  company           text not null default '',          -- who it's for (filled by PM, then by the client)
  answers           jsonb not null default '{}'::jsonb, -- the client form, as submitted
  lines             jsonb not null default '[]'::jsonb, -- the drafted / edited quote lines
  fee_rate          numeric not null default 12,       -- Operation Handling Fee %
  total_local       numeric not null default 0,        -- Total Local Expenses incl. tax (the approval number)
  quote_no          text,                              -- V<DDMMYY>_V<n>
  version           int not null default 0,
  created_by_user   bigint,                            -- app_users.id of the PM / Happy who made the link
  created_by_chat   bigint,                            -- their Telegram chat (where drafts + buttons go)
  submitted_at      timestamptz,
  approved_at       timestamptz,
  sent_at           timestamptz,
  last_followup_at  timestamptz,
  closed_at         timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists quotes_status_idx on quotes (status);

alter table quotes enable row level security;
grant all on quotes to service_role;
grant usage, select on all sequences in schema public to service_role;

-- The price book (learned from your past quotations) — kept here, NOT in the code,
-- so the public repo never shows client names or prices. One row, id = 'main'.
create table if not exists quote_price_book (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table quote_price_book enable row level security;
grant all on quote_price_book to service_role;
