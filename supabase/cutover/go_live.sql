-- Go live. Run only with Tarek's explicit go-ahead. Way back: SELECT public.fn_rr_set_mode('test', 'why');
SET LOCAL lock_timeout = '3s';
DO $d$ BEGIN
  -- the lists must be the ones approved: change these counts if the setup changed
  IF (SELECT count(*) FROM public.rr_step_assignments WHERE step = 'review') <> 5 OR (SELECT count(*) FROM public.rr_step_assignments WHERE step = 'board') <> 1 THEN
    RAISE EXCEPTION 'The lists are not the approved ones: check them first';
  END IF;
  IF (SELECT count(DISTINCT step) FROM public.rr_step_assignments WHERE step IN ('decide','notify')) <> 2 THEN
    RAISE EXCEPTION 'Add the Product Manager and Commercial lists first';
  END IF;
END $d$;
UPDATE public.rr_step_assignments SET active = true WHERE NOT active;
SELECT public.fn_rr_set_mode('live', 'cutover');
