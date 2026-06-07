-- ───────────────────────────────────────────────────────────────────────────
--  Migration: reversibility taxonomy → I/R/K/X (+ pivot)
--
--  Adopts the reversibility taxonomy from "Revisable by Design" (Zhai et al.,
--  2026, arXiv:2604.23283), which proves an agent's adaptability is bounded by
--  the reversibility of its action space. We widen `classification` from
--  {compensable, pivot, irreversible} to:
--    idempotent   (I) — read-only / commutative; undo is a no-op
--    reversible   (R) — exact inverse restores prior state (create↔delete)
--    compensable  (K) — externally observable; a forward inverse exists (refund↔charge)
--    pivot            — point of no return; committed
--    irreversible (X) — no compensation possible
--
--  Idempotent + additive. Reclassifies the seeded 'default' rows and seeds the
--  new read-only (idempotent) action types.
-- ───────────────────────────────────────────────────────────────────────────

-- 1. Widen the allowed classifications.
alter table public.reversibility_rules
  drop constraint if exists reversibility_rules_classification_check;
alter table public.reversibility_rules
  add constraint reversibility_rules_classification_check
  check (classification in ('idempotent', 'reversible', 'compensable', 'pivot', 'irreversible'));

-- 2. Reclassify the seeded internal-CRUD rows from compensable → reversible
--    (their inverse restores internal state exactly). Financial actions stay
--    compensable (their undo is a new, externally observable forward action).
update public.reversibility_rules
  set classification = 'reversible', updated_at = now()
  where account_id = 'default'
    and classification = 'compensable'
    and action_type in ('create_record', 'delete_record', 'update_record', 'add_to_list', 'remove_from_list');

-- 3. Seed the new idempotent (read-only) action types.
insert into public.reversibility_rules (account_id, action_type, classification, inverse_action, note) values
  ('default', 'search',     'idempotent', null, 'Read-only query — no state changed, nothing to undo.'),
  ('default', 'lookup',     'idempotent', null, 'Read-only lookup — no state changed, nothing to undo.'),
  ('default', 'get_record', 'idempotent', null, 'Read-only fetch — no state changed, nothing to undo.')
on conflict (account_id, action_type) do nothing;
