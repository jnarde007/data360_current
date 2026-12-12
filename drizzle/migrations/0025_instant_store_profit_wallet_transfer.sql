CREATE UNIQUE INDEX IF NOT EXISTS idx_wallet_transactions_unique_store_transfer
  ON public.wallet_transactions(reference)
  WHERE type='credit' AND reference LIKE 'STW-%';

CREATE OR REPLACE FUNCTION public.transfer_store_profit_to_wallet(
  p_amount numeric,
  p_idempotency_key text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE
  v_owner uuid := public.get_my_customer_id();
  v_available numeric;
  v_minimum numeric;
  v_wallet_balance numeric;
  v_reference text;
  v_transaction_id uuid;
  v_existing public.wallet_transactions%ROWTYPE;
BEGIN
  IF v_owner IS NULL THEN
    RETURN jsonb_build_object('success',false,'error','Please sign in to transfer store profit.');
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 OR p_amount <> round(p_amount,2) THEN
    RETURN jsonb_build_object('success',false,'error','Enter a valid amount.');
  END IF;

  IF p_idempotency_key IS NULL
    OR length(trim(p_idempotency_key))=0
    OR length(trim(p_idempotency_key))>128
  THEN
    RETURN jsonb_build_object('success',false,'error','Invalid transfer request. Please try again.');
  END IF;

  v_reference := 'STW-' || v_owner::text || '-' || md5(trim(p_idempotency_key));

  INSERT INTO public.store_wallets(owner_id)
  VALUES(v_owner)
  ON CONFLICT(owner_id) DO NOTHING;

  SELECT available_balance INTO v_available
  FROM public.store_wallets
  WHERE owner_id=v_owner
  FOR UPDATE;

  SELECT * INTO v_existing
  FROM public.wallet_transactions
  WHERE reference=v_reference AND type='credit';
  IF FOUND THEN
    IF v_existing.amount <> p_amount THEN
      RETURN jsonb_build_object('success',false,'error','This transfer request was already used for a different amount.');
    END IF;

    SELECT wallet_balance INTO v_wallet_balance
    FROM public.customers
    WHERE id=v_owner;

    RETURN jsonb_build_object(
      'success',true,
      'already_processed',true,
      'amount',v_existing.amount,
      'reference',v_reference,
      'wallet_balance',v_wallet_balance,
      'transaction_id',v_existing.id
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.stores
    WHERE owner_id=v_owner AND status='active' AND deleted_at IS NULL
  ) THEN
    RETURN jsonb_build_object('success',false,'error','Your store must be active to transfer profit.');
  END IF;

  SELECT value::numeric INTO v_minimum
  FROM public.platform_settings
  WHERE key='payout_min_store';
  v_minimum := COALESCE(v_minimum,20);
  IF p_amount < v_minimum THEN
    RETURN jsonb_build_object(
      'success',false,
      'error',format('Minimum transfer amount is GHS %s.',v_minimum)
    );
  END IF;

  IF COALESCE(v_available,0) < p_amount THEN
    RETURN jsonb_build_object('success',false,'error','Insufficient available profit.');
  END IF;

  UPDATE public.store_wallets
  SET available_balance=available_balance-p_amount,
      updated_at=now()
  WHERE owner_id=v_owner;

  UPDATE public.customers
  SET wallet_balance=COALESCE(wallet_balance,0)+p_amount
  WHERE id=v_owner
  RETURNING wallet_balance INTO v_wallet_balance;
  IF v_wallet_balance IS NULL THEN
    RAISE EXCEPTION 'Store owner wallet not found';
  END IF;

  INSERT INTO public.wallet_transactions(customer_id,type,amount,description,reference)
  VALUES(
    v_owner,
    'credit',
    p_amount,
    'Store profit transferred to main wallet',
    v_reference
  )
  RETURNING id INTO v_transaction_id;

  RETURN jsonb_build_object(
    'success',true,
    'amount',p_amount,
    'reference',v_reference,
    'wallet_balance',v_wallet_balance,
    'transaction_id',v_transaction_id
  );
END $$;

REVOKE ALL ON FUNCTION public.transfer_store_profit_to_wallet(numeric,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.transfer_store_profit_to_wallet(numeric,text) TO authenticated;

NOTIFY pgrst, 'reload schema';
