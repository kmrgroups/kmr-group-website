-- Rejection & Scrap: a third entry type "Hold" (suspected parts kept aside), next to Scrap and Rework.
-- Hold is not scrap: it is not counted in scrap quantity, cost or PPM. The month summary shows it in its own column.

alter table console.rej_entry drop constraint if exists rej_entry_kind_check;
alter table console.rej_entry add constraint rej_entry_kind_check check (kind = any (array['Scrap', 'Rework', 'Hold']));

do $$
declare d text;
begin
  -- save and change accept Hold
  foreach d in array array[pg_get_functiondef('public.kmr_rej_save(text,jsonb)'::regprocedure),
                           pg_get_functiondef('public.kmr_rej_update(text,uuid,jsonb,text)'::regprocedure)] loop
    if position($q$if kd not in ('Scrap', 'Rework') then raise exception 'Choose scrap or rework.'$q$ in d) = 0 then
      raise exception 'kind check not found';
    end if;
    execute replace(d, $q$if kd not in ('Scrap', 'Rework') then raise exception 'Choose scrap or rework.'$q$,
                       $q$if kd not in ('Scrap', 'Rework', 'Hold') then raise exception 'Choose scrap, rework or hold.'$q$);
  end loop;

  -- month summary: hold quantity per part
  d := pg_get_functiondef('public.kmr_rej_month(text,date)'::regprocedure);
  if position($q$'rework', coalesce(e.rq, 0),$q$ in d) = 0 or position($q$sum(qty) filter (where kind = 'Rework') rq$q$ in d) = 0 then
    raise exception 'month text not found';
  end if;
  d := replace(d, $q$'rework', coalesce(e.rq, 0),$q$, $q$'rework', coalesce(e.rq, 0), 'hold', coalesce(e.hq, 0),$q$);
  d := replace(d, $q$sum(qty) filter (where kind = 'Rework') rq$q$, $q$sum(qty) filter (where kind = 'Rework') rq, sum(qty) filter (where kind = 'Hold') hq$q$);
  execute d;
end $$;
