"""Two real PostgreSQL sessions, only inside the disposable GitHub Actions service."""
import os
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CID = os.environ["H1_POSTGRES_CONTAINER"]
assert os.environ.get("GITHUB_ACTIONS") == "true", "CI fixture only"
P = "00000000-0000-4000-8000-000000000001"
Q = "00000000-0000-4000-8000-000000000002"

def cmd(app):
    return ["docker", "exec", "-i", "-e", "PGAPPNAME="+app, CID,
            "psql", "-X", "-qAt", "-U", "postgres", "-d", "timeless_h1",
            "-v", "ON_ERROR_STOP=1"]

def sql(statement, expected=0):
    r = subprocess.run(cmd("h1_controller"), input=statement, text=True,
                       capture_output=True, timeout=20)
    assert r.returncode == expected, (r.returncode, r.stdout, r.stderr)
    return r.stdout.strip()

def movement(product, delta, kind="unavailable"):
    return f"INSERT INTO public.inventory_movements(product_id,movement_type,quantity_delta) VALUES ('{product}','{kind}',{delta});"

def seed():
    sql("TRUNCATE public.inventory_movements,public.products;"+
        f"INSERT INTO public.products(id) VALUES ('{P}'),('{Q}');"+
        movement(P,5,"opening_balance")+movement(Q,5,"opening_balance"))

def state(product=P):
    return sql(f"SELECT stock||':'||coalesce(sum(quantity_delta),0)||':'||count(m.id) FROM public.products p LEFT JOIN public.inventory_movements m ON m.product_id=p.id WHERE p.id='{product}' GROUP BY p.stock;")

def until(query):
    end = time.monotonic()+12
    while time.monotonic()<end:
        if sql(query)=="t":
            return
        time.sleep(.15)
    raise AssertionError("No se observó condición: "+query)

def start(app):
    return subprocess.Popen(cmd(app), stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, text=True)

def send(proc, statement):
    proc.stdin.write(statement+"\n")
    proc.stdin.flush()

def finish(proc):
    proc.stdin.close()
    proc.stdin=None
    out,err=proc.communicate(timeout=20)
    return proc.returncode,out,err

def cleanup(proc):
    if proc is not None and proc.poll() is None:
        proc.kill()
        proc.communicate(timeout=5)

def concurrent(first,second,expected_state,second_rejected=False):
    seed()
    a=b=None
    try:
        a=start("h1_a")
        send(a,"BEGIN ISOLATION LEVEL READ COMMITTED; SET LOCAL statement_timeout='18s';"+first)
        until("SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='h1_a' AND state='idle in transaction');")
        b=start("h1_b")
        send(b,"BEGIN ISOLATION LEVEL READ COMMITTED; SET LOCAL statement_timeout='18s';"+second+"COMMIT;")
        until("SELECT EXISTS(SELECT 1 FROM pg_stat_activity b JOIN pg_stat_activity a ON a.application_name='h1_a' WHERE b.application_name='h1_b' AND a.pid=ANY(pg_blocking_pids(b.pid)));")
        print("Lock real observado: sesión B espera a sesión A",flush=True)
        send(a,"COMMIT;")
        ar=finish(a)
        br=finish(b)
        assert ar[0]==0,ar
        if second_rejected:
            assert br[0]!=0 and "stock bajo cero" in br[2],br
        else:
            assert br[0]==0,br
        assert state()==expected_state,(state(),expected_state)
        print("Resultado stock:suma:movimientos",state(),flush=True)
    finally:
        cleanup(a)
        cleanup(b)

sql((ROOT/"qa/h1-inventory-fixture.sql").read_text())
# The baseline should reproduce the actual race: both negative movements
# commit, but stored stock differs from the ledger.
concurrent(movement(P,-3),movement(P,-3),"2:-1:3")
print("BASELINE: carrera reproducida",flush=True)
sql((ROOT/"docs/H1_INVENTARIO_CANDIDATO.sql").read_text())
concurrent(movement(P,-3),movement(P,-3),"2:2:2",True)
concurrent(movement(P,-4),movement(P,-2),"1:1:2",True)
concurrent(movement(P,-2),movement(P,-3),"0:0:3")
concurrent(movement(P,2,"entry"),movement(P,4,"entry"),"11:11:3")
seed()
sql(movement(P,2,"entry"))
sql(f"UPDATE public.inventory_movements SET product_id='{Q}' WHERE product_id='{P}' AND movement_type='entry';")
assert state()=="5:5:1" and state(Q)=="7:7:2",(state(),state(Q))
sql(f"DELETE FROM public.inventory_movements WHERE product_id='{Q}' AND movement_type='entry';")
assert state(Q)=="5:5:1",state(Q)
sql(f"DELETE FROM public.products WHERE id='{Q}';")
assert state(Q)==""
assert sql("SELECT NOT has_function_privilege('anon','private.recalculate_product_stock(uuid)','EXECUTE') AND NOT has_function_privilege('authenticated','private.inventory_movement_sync_stock()','EXECUTE');")=="t"
print("H1: 4 concurrencias corregidas, traslado, borrado, cascada y ACL verificados",flush=True)
