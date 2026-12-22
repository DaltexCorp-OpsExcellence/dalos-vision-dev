-- Undo of rr_v2_p1_02_functions_20261222. Removes the v2 functions and the badge column; cases, history and config stay.
-- Run before the script 1 undo. One transaction: any error undoes everything.
SET LOCAL lock_timeout = '3s';
DROP FUNCTION IF EXISTS public.rr_config_delete(uuid), public.rr_config_save(uuid, text, text, uuid, text, text[], text[], boolean),
  public.rr_preview(text, text), public.rr_admin_config(), public.rr_case(uuid, text), public.rr_queue(text),
  public.rr_mark_seen(uuid, bigint), public.rr_add_note(uuid, text), public.rr_board_decide(uuid, text, text, numeric),
  public.rr_review(uuid, text, text, text, numeric), public.rr_open_case(text), public.fn_rr_can_see(uuid),
  public.fn_rr_open_tasks(uuid, text, uuid), public.rr_resolve(text, text, text, uuid), public.fn_rr_named(text, text, text),
  public.fn_rr_name(uuid);
ALTER TABLE public.rr_tasks DROP COLUMN IF EXISTS last_seen_seq;
NOTIFY pgrst, 'reload schema';
