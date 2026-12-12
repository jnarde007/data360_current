DO $$
DECLARE
  v_function regprocedure;
BEGIN
  FOR v_function IN
    SELECT p.oid::regprocedure
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public'
      AND p.proname='admin_switch_mtn_provider'
      AND p.oid <> 'public.admin_switch_mtn_provider(text,text,text)'::regprocedure
  LOOP
    EXECUTE format('DROP FUNCTION %s',v_function);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
