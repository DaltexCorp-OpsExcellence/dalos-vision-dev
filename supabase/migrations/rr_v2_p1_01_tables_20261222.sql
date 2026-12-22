-- rr_v2_p1_01_tables_20261222 — APPLIED 2026-12-22 (version 20261222191712; shared DB = prod)
-- Rejection review v2, Part 1, script 1 of the build: the separate test tables only.
--
-- Adds:    rr_step_assignments (config), rr_cases (one per rejection round), rr_tasks, rr_events (history + notes),
--          and 2 trigger functions that run only on these tables.
-- Changes: nothing that exists today; edits to rr_step_assignments add rows to the audit log, like other config tables.
--          No foreign key to a live table, so v2 can never block an edit, a rename or a delete on inspections / users.
--          No app, email or cron uses these tables yet.
-- People:  the starting setup is NOT in this file (this repo is public). It is a separate script kept outside the repo.
-- Access:  nobody can read or write them through the API. The step functions (script 2) will be the only way in.
-- Undo:    rr_v2_p1_01_tables_20261222_down.sql   Proof nothing live changed: rr_v2_live_fingerprint.sql before + after.
-- Run as one migration (one transaction): any error undoes everything.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

-- ---------- 0. stop early if anything is not as expected ----------
DO $$
DECLARE v text;
BEGIN
  SELECT string_agg(relname, ', ') INTO v FROM pg_class
   WHERE relnamespace = 'public'::regnamespace
     AND relname IN ('rr_step_assignments','rr_cases','rr_tasks','rr_events');
  IF v IS NOT NULL THEN RAISE EXCEPTION 'Already there: %. Nothing was changed.', v; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.seasons
                  WHERE id = 'e07c8879-dd77-413b-8d11-f6065fafc070' AND name = 'Dummy') THEN
    RAISE EXCEPTION 'The Dummy season was not found. Nothing was changed.';
  END IF;
END $$;

-- ---------- 1. config: who acts on each step ----------
CREATE TABLE public.rr_step_assignments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  step          text NOT NULL CHECK (step IN ('review','board')),   -- Part 2 adds notify, decide, signoff
  kind          text NOT NULL CHECK (kind IN ('user','role')),
  user_id       uuid,
  role          text,
  product_ids   text[],                                              -- NULL = all products
  packhouse_ids text[],                                              -- NULL = all packhouses
  active        boolean NOT NULL DEFAULT true,
  created_by    uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_by    uuid,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT rr_sa_who_chk CHECK ((kind = 'user' AND user_id IS NOT NULL AND role IS NULL)
                               OR (kind = 'role' AND role IS NOT NULL AND user_id IS NULL)),
  CONSTRAINT rr_sa_products_chk   CHECK (product_ids   IS NULL OR cardinality(product_ids)   > 0),
  CONSTRAINT rr_sa_packhouses_chk CHECK (packhouse_ids IS NULL OR cardinality(packhouse_ids) > 0)
);

-- ---------- 2. one row per rejection round of a lot ----------
CREATE TABLE public.rr_cases (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id      text NOT NULL,                                  -- no FK on purpose (see header)
  round              int  NOT NULL DEFAULT 1 CHECK (round > 0),
  rejection_log_id   uuid NOT NULL UNIQUE,                           -- the live 'rejected' entry that started it
  product_id         text NOT NULL,                                  -- copied when the case opens
  packhouse_id       text NOT NULL,
  current_step       text NOT NULL DEFAULT 'review' CHECK (current_step IN ('review','board','closed')),
  expected_claim_pct numeric(5,2) CHECK (expected_claim_pct BETWEEN 0 AND 100),
  final_claim_pct    numeric(5,2) CHECK (final_claim_pct    BETWEEN 0 AND 100),
  escalated_by       uuid,
  escalated_at       timestamptz,
  outcome            text CHECK (outcome IN ('approved','exception','board_exception','board_rejected')),
  opened_by          uuid,
  opened_at          timestamptz NOT NULL DEFAULT now(),
  closed_by          uuid,
  closed_at          timestamptz,
  CONSTRAINT rr_cases_round_key UNIQUE (inspection_id, round),
  -- a case is closed exactly when it has an outcome, a time and a person
  CONSTRAINT rr_cases_closed_chk CHECK (
    (current_step =  'closed' AND outcome IS NOT NULL AND closed_at IS NOT NULL AND closed_by IS NOT NULL) OR
    (current_step <> 'closed' AND outcome IS NULL     AND closed_at IS NULL     AND closed_by IS NULL)),
  -- reaching the board always needs a claim % and who escalated
  CONSTRAINT rr_cases_board_chk CHECK (
    (current_step <> 'board' AND coalesce(outcome, '') NOT IN ('board_exception','board_rejected'))
    OR (expected_claim_pct IS NOT NULL AND escalated_by IS NOT NULL AND escalated_at IS NOT NULL)),
  -- whoever escalated can't decide the same case at the board. This holds for Admins too: the admin override covers
  -- every other case, never your own escalation. Script 2 must leave the escalator out when it opens the board tasks,
  -- and fall back to the other active Admins when that leaves nobody.
  CONSTRAINT rr_cases_self_decide_chk CHECK (
    coalesce(outcome, '') NOT IN ('board_exception','board_rejected') OR closed_by <> escalated_by)
);
CREATE UNIQUE INDEX rr_cases_one_open_uq ON public.rr_cases (inspection_id) WHERE current_step <> 'closed';

-- ---------- 3. one row per person asked to act; saved when a step opens ----------
CREATE TABLE public.rr_tasks (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id          uuid NOT NULL REFERENCES public.rr_cases(id),
  step             text NOT NULL CHECK (step IN ('review','board')),
  user_id          uuid NOT NULL,
  via              text NOT NULL CHECK (via IN ('user','role','admin_fallback')),
  opened_at        timestamptz NOT NULL DEFAULT now(),
  closed_at        timestamptz,
  closed_by        uuid,
  action           text CHECK (action IN ('approved','exception','escalated','board_exception','board_rejected',
                                          'decided_by_other')),
  last_reminded_at timestamptz,
  reminder_count   int NOT NULL DEFAULT 0 CHECK (reminder_count >= 0),
  admins_alerted_at timestamptz,
  CONSTRAINT rr_tasks_closed_chk CHECK (
    (closed_at IS NULL AND closed_by IS NULL AND action IS NULL) OR
    (closed_at IS NOT NULL AND closed_by IS NOT NULL AND action IS NOT NULL))
);
CREATE UNIQUE INDEX rr_tasks_one_open_uq ON public.rr_tasks (case_id, step, user_id) WHERE closed_at IS NULL;
CREATE INDEX rr_tasks_case_idx ON public.rr_tasks (case_id);
CREATE INDEX rr_tasks_mine_idx ON public.rr_tasks (user_id, opened_at) WHERE closed_at IS NULL;

-- ---------- 4. history + notes, append-only ----------
CREATE TABLE public.rr_events (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq              bigint GENERATED ALWAYS AS IDENTITY,
  case_id          uuid NOT NULL REFERENCES public.rr_cases(id),
  event            text NOT NULL CHECK (event IN ('rr_opened','rr_approved','rr_exception','rr_escalated',
                                                  'rr_board_decided','rr_reminder','rr_emailed','note')),
  step             text CHECK (step IN ('trigger','review','board')),
  actor_id         uuid,                                             -- NULL = the system
  actor_role       text,
  exception_reason text CHECK (exception_reason IN ('client','resorted','minor','other')),
  note             text,
  admin_override   boolean NOT NULL DEFAULT false,
  meta             jsonb,
  created_at       timestamptz NOT NULL DEFAULT now(),
  -- the plan's required notes, enforced here as well as in the app
  CONSTRAINT rr_events_note_chk CHECK (
    event NOT IN ('rr_exception','rr_escalated','rr_board_decided','note') OR coalesce(btrim(note), '') <> ''),
  -- who was emailed, same shape as today's log: {for_event_id, count, delivered, recipients: [{user_id, name, via}]}
  CONSTRAINT rr_events_emailed_chk CHECK (
    event <> 'rr_emailed' OR coalesce(meta ? 'for_event_id' AND jsonb_typeof(meta->'recipients') = 'array', false)),
  CONSTRAINT rr_events_reason_chk CHECK ((event = 'rr_exception') = (exception_reason IS NOT NULL))
);
CREATE INDEX rr_events_case_idx ON public.rr_events (case_id, seq);

-- ---------- 5. safety triggers, on the new tables only ----------
-- Refuses any lot outside the Dummy season, whoever asks. Removed only at the approved cutover.
CREATE FUNCTION public.fn_rr_cases_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $f$
DECLARE v_rename boolean := false;
BEGIN
  -- A renumbered inspection: same switch as inspection_decision_log, and only the ID may change. Works on closed cases too.
  IF TG_OP = 'UPDATE' THEN
    v_rename := coalesce(current_setting('dalos.log_maintenance', true), '') = 'on'
            AND (to_jsonb(NEW) - 'inspection_id') = (to_jsonb(OLD) - 'inspection_id');
  END IF;
  IF TG_OP = 'UPDATE' AND NOT v_rename AND (NEW.inspection_id, NEW.round, NEW.rejection_log_id)
                          IS DISTINCT FROM (OLD.inspection_id, OLD.round, OLD.rejection_log_id) THEN
    RAISE EXCEPTION 'A case cannot be moved to another lot' USING ERRCODE = 'PT409';
  END IF;
  IF TG_OP = 'UPDATE' AND NOT v_rename AND OLD.current_step = 'closed' THEN
    RAISE EXCEPTION 'This case is already closed' USING ERRCODE = 'PT409';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.inspections i
                  WHERE i.id = NEW.inspection_id
                    AND i.season_id = 'e07c8879-dd77-413b-8d11-f6065fafc070') THEN
    RAISE EXCEPTION 'Rejection review v2 is in testing: only Dummy season lots are allowed (%)', NEW.inspection_id
      USING ERRCODE = 'PT409';
  END IF;
  RETURN NEW;
END $f$;
CREATE TRIGGER trg_rr_cases_guard BEFORE INSERT OR UPDATE ON public.rr_cases
  FOR EACH ROW EXECUTE FUNCTION public.fn_rr_cases_guard();

CREATE FUNCTION public.fn_rr_events_append_only() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $f$
BEGIN
  RAISE EXCEPTION 'rr_events is append-only (% blocked)', TG_OP USING ERRCODE = 'PT409';
END $f$;
CREATE TRIGGER trg_rr_events_append_only BEFORE UPDATE OR DELETE ON public.rr_events
  FOR EACH ROW EXECUTE FUNCTION public.fn_rr_events_append_only();
CREATE TRIGGER trg_rr_events_no_truncate BEFORE TRUNCATE ON public.rr_events
  FOR EACH STATEMENT EXECUTE FUNCTION public.fn_rr_events_append_only();

-- every config change is audited, like rejection_notify_list
CREATE TRIGGER audit_rr_step_assignments AFTER INSERT OR UPDATE OR DELETE ON public.rr_step_assignments
  FOR EACH ROW EXECUTE FUNCTION public.fn_audit_log();

-- ---------- 6. locked from the start: RLS on, no policies, no grants ----------
ALTER TABLE public.rr_step_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rr_cases            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rr_tasks            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rr_events           ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rr_step_assignments, public.rr_cases, public.rr_tasks, public.rr_events
  FROM PUBLIC, anon, authenticated, service_role, dalos_readonly;
REVOKE ALL ON SEQUENCE public.rr_events_seq_seq FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.fn_rr_cases_guard(), public.fn_rr_events_append_only()
  FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON TABLE public.rr_step_assignments IS 'Rejection review v2 (TESTING): who acts on each step';
COMMENT ON TABLE public.rr_cases  IS 'Rejection review v2 (TESTING): one row per rejection round. Dummy season only';
COMMENT ON TABLE public.rr_tasks  IS 'Rejection review v2 (TESTING): one row per person asked to act on a step';
COMMENT ON TABLE public.rr_events IS 'Rejection review v2 (TESTING): history and notes, append-only';
