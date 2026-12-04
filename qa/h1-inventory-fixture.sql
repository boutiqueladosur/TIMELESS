-- Disposable PostgreSQL 17 mirror; never a hosted connection.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA private;
CREATE TABLE public.products (
  id uuid PRIMARY KEY, stock integer NOT NULL DEFAULT 0 CHECK (stock>=0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  movement_type text NOT NULL CHECK (movement_type IN ('opening_balance','entry','return_to_stock','delivery','unavailable','damaged','lost','adjustment')),
  quantity_delta integer NOT NULL CHECK (quantity_delta<>0)
);
CREATE INDEX ON public.inventory_movements(product_id);
-- Production baseline retrieved 2026-12-04. Sum happens before UPDATE lock.
CREATE OR REPLACE FUNCTION private.recalculate_product_stock(p_product_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
AS $function$
declare v_stock integer;
begin
  select coalesce(sum(quantity_delta),0)::integer into v_stock
  from public.inventory_movements where product_id=p_product_id;
  if v_stock<0 then
    raise exception 'El movimiento dejaría el stock bajo cero para el producto %',p_product_id using errcode='P0001';
  end if;
  update public.products set stock=v_stock,updated_at=now() where id=p_product_id;
  return v_stock;
end;
$function$;
CREATE OR REPLACE FUNCTION private.inventory_movement_sync_stock()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp'
AS $function$
begin
  if tg_op='DELETE' then
    perform private.recalculate_product_stock(old.product_id);
    return old;
  end if;
  perform private.recalculate_product_stock(new.product_id);
  if tg_op='UPDATE' and old.product_id is distinct from new.product_id then
    perform private.recalculate_product_stock(old.product_id);
  end if;
  return new;
end;
$function$;
CREATE TRIGGER trg_inventory_movement_sync_stock
AFTER INSERT OR DELETE OR UPDATE ON public.inventory_movements
FOR EACH ROW EXECUTE FUNCTION private.inventory_movement_sync_stock();
