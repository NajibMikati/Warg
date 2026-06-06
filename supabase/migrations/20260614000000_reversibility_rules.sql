-- ───────────────────────────────────────────────────────────────────────────
--  Migration: reversibility_rules (Reversibility engine — saga taxonomy)
--
--  Classifies each action_type into the saga taxonomy:
--    compensable  — has a defined logical inverse (the compensating action)
--    pivot        — point of no return; committed, undo no longer meaningful
--    irreversible — cannot be undone (external email delivered, payment settled)
--
--  `inverse_action` is the compensating action name for compensable rules
--  (e.g. create_record -> delete_record). Undo never does a DB rollback; it runs
--  the inverse as a fresh, accountable, intercepted event (saga compensation).
--
--  Account-scoped via text account_id (slug), RLS mirrors policies. Seeded with
--  sensible defaults for the demo action types; editable in Settings.
--  Idempotent + additive.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.reversibility_rules (
  id             uuid        primary key default gen_random_uuid(),
  account_id     text        not null default 'default',
  action_type    text        not null,
  classification text        not null check (classification in ('compensable', 'pivot', 'irreversible')),
  inverse_action text,
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (account_id, action_type)
);

create index if not exists reversibility_rules_account_idx
  on public.reversibility_rules (account_id);

-- Sensible defaults for the demo action types (account 'default').
insert into public.reversibility_rules (account_id, action_type, classification, inverse_action, note) values
  ('default', 'create_record',    'compensable',  'delete_record',    'Delete the record that was created.'),
  ('default', 'delete_record',    'compensable',  'create_record',    'Recreate the deleted record from captured fields.'),
  ('default', 'update_record',    'compensable',  'update_record',    'Restore the previous field values when captured.'),
  ('default', 'issue_refund',     'compensable',  'charge',           'Re-charge the customer to reverse the refund.'),
  ('default', 'charge',           'compensable',  'issue_refund',     'Refund the charge.'),
  ('default', 'add_to_list',      'compensable',  'remove_from_list', 'Remove the item that was added.'),
  ('default', 'remove_from_list', 'compensable',  'add_to_list',      'Re-add the item that was removed.'),
  ('default', 'place_order',      'pivot',        null,               'Order placement is the point of no return.'),
  ('default', 'send_email',       'irreversible', null,               'External email already delivered; cannot be unsent.'),
  ('default', 'settle_payment',   'irreversible', null,               'Settled payment cannot be reversed automatically.')
on conflict (account_id, action_type) do nothing;

alter table public.reversibility_rules enable row level security;
do $$
begin
  create policy "anon reads default account reversibility rules"
    on public.reversibility_rules for select
    to anon, authenticated
    using (account_id = 'default');
exception when duplicate_object then null;
end $$;
