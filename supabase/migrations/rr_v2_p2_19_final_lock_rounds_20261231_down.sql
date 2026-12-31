-- Undo of script 19. Deploy the earlier rr-notify first only if you want its old wording back; it works without these functions.
DROP FUNCTION IF EXISTS public.rr_earlier_rounds(uuid);
DROP FUNCTION IF EXISTS public.rr_email_previous(uuid);

CREATE OR REPLACE FUNCTION public.fn_inspections_review_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE v_rpc boolean := coalesce(current_setting('dalos.review_rpc', true), '') = 'on';
BEGIN
  IF v_rpc THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.review_state IS NOT NULL THEN
      RAISE EXCEPTION 'review_state can only be set by the rejection flow' USING ERRCODE = 'PT409';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.review_state IS DISTINCT FROM OLD.review_state THEN
    RAISE EXCEPTION 'review_state can only be changed by the rejection flow' USING ERRCODE = 'PT409';
  END IF;
  IF OLD.review_state IN ('awaiting','confirmed')
     AND (NEW.decision IS DISTINCT FROM OLD.decision OR NEW.status IS DISTINCT FROM OLD.status) THEN
    RAISE EXCEPTION 'Inspection % is in QC review (%): decide on the review page first', OLD.id, OLD.review_state
      USING ERRCODE = 'PT409';
  END IF;
  RETURN NEW;
END $function$;

NOTIFY pgrst, 'reload schema';
