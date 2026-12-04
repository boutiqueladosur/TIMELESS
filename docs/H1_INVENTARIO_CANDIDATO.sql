-- H1 candidate: REVIEW ONLY. Do not run against hosted projects yet.
-- Preserve existing trigger, ledger semantics, function ownership and ACLs.
-- NO KEY UPDATE serializes balance changes without conflicting with FK KEY SHARE.
CREATE OR REPLACE FUNCTION private.recalculate_product_stock(p_product_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_stock bigint;
BEGIN
  PERFORM 1 FROM public.products WHERE id=p_product_id FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Producto no encontrado: %',p_product_id USING ERRCODE='23503';
  END IF;
  SELECT coalesce(sum(quantity_delta),0) INTO v_stock
    FROM public.inventory_movements WHERE product_id=p_product_id;
  IF v_stock<0 THEN
    RAISE EXCEPTION 'El movimiento dejaría el stock bajo cero' USING ERRCODE='P0001';
  END IF;
  IF v_stock>2147483647 THEN
    RAISE EXCEPTION 'Stock excede rango entero' USING ERRCODE='22003';
  END IF;
  UPDATE public.products SET stock=v_stock::integer,updated_at=now() WHERE id=p_product_id;
  RETURN v_stock::integer;
END;
$function$;

CREATE OR REPLACE FUNCTION private.inventory_movement_sync_stock()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  IF TG_OP='DELETE' THEN
    -- A parent DELETE cascades to the ledger; the parent no longer exists.
    IF EXISTS (SELECT 1 FROM public.products WHERE id=OLD.product_id) THEN
      PERFORM private.recalculate_product_stock(OLD.product_id);
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP='UPDATE' AND OLD.product_id IS DISTINCT FROM NEW.product_id THEN
    -- Same order for both directions of a cross-product edit.
    PERFORM 1 FROM public.products
      WHERE id IN (OLD.product_id,NEW.product_id)
      ORDER BY id FOR NO KEY UPDATE;
    PERFORM private.recalculate_product_stock(OLD.product_id);
  END IF;
  PERFORM private.recalculate_product_stock(NEW.product_id);
  RETURN NEW;
END;
$function$;
-- Preserve private-only execution, even in a fresh test database.
REVOKE ALL ON FUNCTION private.recalculate_product_stock(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.inventory_movement_sync_stock() FROM PUBLIC,anon,authenticated;
