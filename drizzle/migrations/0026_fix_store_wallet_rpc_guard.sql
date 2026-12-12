CREATE OR REPLACE FUNCTION public.guard_store_wallet_updates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user = 'authenticated' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Direct wallet updates are not allowed';
  END IF;
  RETURN NEW;
END;
$$;
