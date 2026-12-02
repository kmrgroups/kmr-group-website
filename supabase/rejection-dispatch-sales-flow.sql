-- Rejection & Scrap: dispatch quantity from Sales Flow, so the scrap PPM is worked out by itself.
-- Each rejection part can list the Sales Flow part codes it is sold under (Sales Flow and the rejection sheet write part numbers differently).
-- A Sales Flow code with the same letters and digits as the part number is taken without listing it.
-- Where Sales Flow has no dispatch for a part and month (the months before Sales Flow was used), the quantity typed in Month summary is used.
-- Additive and safe to re-run.

alter table console.rej_part add column if not exists sales_codes text[] not null default '{}';

create or replace function console.rej_norm(t text) returns text language sql immutable as $$
  select upper(regexp_replace(coalesce(t, ''), '[^A-Za-z0-9]', '', 'g')) $$;

-- Sales Flow part code -> rejection part (a code listed on a part wins over a part number that only looks the same)
create or replace function console.rej_sf_map(cid uuid) returns table (sf_code text, part_code text) language sql stable as $$
  with ex as (select distinct on (console.rej_norm(c)) console.rej_norm(c) k, p.part_code
                from console.rej_part p, unnest(p.sales_codes) c where p.customer_id = cid order by console.rej_norm(c), p.sort, p.part_code),
       sf as (select distinct l.part_code sc from console.sf_lines l where l.customer_id = cid and not coalesce(l.sample, false))
  select sf.sc, coalesce(ex.part_code, (select p.part_code from console.rej_part p where p.customer_id = cid and console.rej_norm(p.part_code) = console.rej_norm(sf.sc) order by p.sort limit 1))
    from sf left join ex on ex.k = console.rej_norm(sf.sc) $$;

-- Sales Flow dispatch per rejection part and day
create or replace function console.rej_sf_disp(cid uuid, d0 date, d1 date) returns table (part_code text, day date, qty numeric) language sql stable as $$
  select m.part_code, d.day, sum(d.qty)
    from console.sf_despatch d join console.sf_lines l on l.id = d.line_id join console.rej_sf_map(cid) m on m.sf_code = l.part_code
   where l.customer_id = cid and not coalesce(l.sample, false) and d.day between d0 and d1 and m.part_code is not null and d.qty > 0
   group by 1, 2 $$;

-- dispatch for the dashboard and the analysis: per part and month (Sales Flow, else typed) and per day (Sales Flow)
create or replace function public.kmr_rej_dispatch(p_slug text, p_from date, p_to date) returns jsonb language plpgsql stable security definer set search_path = console, public as $$
declare cid uuid := console.qp_cid(p_slug, 'rej'); m0 date := date_trunc('month', p_from)::date; m1 date := (date_trunc('month', p_to) + interval '1 month - 1 day')::date;
begin
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Choose the dates.'; end if;
  if p_to - p_from > 800 then raise exception 'Choose at most two years.'; end if;
  return jsonb_build_object(
    'months', coalesce((select jsonb_agg(jsonb_build_object('p', k.part_code, 'm', k.m, 'sf', s.q, 'typed', t.dispatch_qty)) from
        (select part_code, date_trunc('month', day)::date m from console.rej_sf_disp(cid, m0, m1)
          union select part_code, month from console.rej_month where customer_id = cid and month between m0 and m1 and dispatch_qty > 0) k
        left join (select part_code, date_trunc('month', day)::date m, sum(qty) q from console.rej_sf_disp(cid, m0, m1) group by 1, 2) s on s.part_code = k.part_code and s.m = k.m
        left join console.rej_month t on t.customer_id = cid and t.month = k.m and t.part_code = k.part_code), '[]'),
    'days', coalesce((select jsonb_agg(jsonb_build_object('p', part_code, 'd', day, 'q', qty)) from console.rej_sf_disp(cid, p_from, p_to)), '[]'));
end $$;

-- load: parts carry their Sales Flow codes; the Sales Flow part list is there to pick from
create or replace function public.kmr_rej_load(p_slug text) returns jsonb language plpgsql stable security definer set search_path = console, public as $$
declare cid uuid := console.qp_cid(p_slug, 'rej'); td date := (now() at time zone 'Asia/Kolkata')::date;
begin
  return jsonb_build_object('unit', (select coalesce(plant_code, name) from console.customers where id = cid), 'today', td,
    'now', to_char(now() at time zone 'Asia/Kolkata', 'HH24:MI'),
    'role', console.qp_role(cid, 'rej'), 'can_edit', coalesce(console.qp_role(cid, 'rej'), '') in ('admin', 'editor'),
    'sections', console.rej_sections(), 'shifts', console.idl_shifts(cid),
    'machines', coalesce((select jsonb_agg(jsonb_build_object('code', code, 'name', name) order by code)
                            from console.ops_records where customer_id = cid and kind = 'machines' and active), '[]'),
    'parts', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'code', part_code, 'name', part_name, 'customer', customer_name, 'cost', cost, 'defects', defects, 'active', active,
                                 'sales_codes', to_jsonb(sales_codes)) order by sort, part_code)
                         from console.rej_part where customer_id = cid), '[]'),
    'sf_parts', coalesce((select jsonb_agg(jsonb_build_object('code', x.part_code, 'name', x.nm, 'part', m.part_code) order by x.part_code)
                            from (select part_code, max(part_name) nm from console.sf_lines where customer_id = cid and not coalesce(sample, false) group by part_code) x
                            left join console.rej_sf_map(cid) m on m.sf_code = x.part_code), '[]'),
    'std_defects', coalesce((select jsonb_agg(jsonb_build_object('code', code, 'name', name, 'type', coalesce(data ->> 'type', '')) order by code)
                               from console.ops_records where customer_id = cid and kind = 'defect_codes' and active), '[]'));
end $$;

-- month summary: dispatch from Sales Flow where it has the month, else the typed quantity
create or replace function public.kmr_rej_month(p_slug text, p_month date) returns jsonb language plpgsql stable security definer set search_path = console, public as $$
declare cid uuid := console.qp_cid(p_slug, 'rej'); m0 date := date_trunc('month', p_month)::date; m1 date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
begin
  return coalesce((select jsonb_agg(jsonb_build_object('part', p.part_code, 'name', p.part_name, 'customer', p.customer_name, 'cost', p.cost, 'active', p.active,
      'scrap', coalesce(e.sq, 0), 'scrap_cost', coalesce(e.sc, 0), 'rework', coalesce(e.rq, 0), 'input', mo.input_qty, 'dispatch', mo.dispatch_qty, 'sf_dispatch', sf.q) order by p.sort, p.part_code)
    from console.rej_part p
    left join (select part_code, sum(qty) filter (where kind = 'Scrap') sq, sum(qty * coalesce(unit_cost, 0)) filter (where kind = 'Scrap') sc, sum(qty) filter (where kind = 'Rework') rq
                 from console.rej_entry where customer_id = cid and entry_date between m0 and m1 group by part_code) e on e.part_code = p.part_code
    left join console.rej_month mo on mo.customer_id = cid and mo.month = m0 and mo.part_code = p.part_code
    left join (select part_code, sum(qty) q from console.rej_sf_disp(cid, m0, m1) group by 1) sf on sf.part_code = p.part_code
   where p.customer_id = cid and (p.active or e.part_code is not null or mo.part_code is not null or sf.part_code is not null)), '[]');
end $$;

-- parts & defects: also the Sales Flow codes of the part (kept as they are when the screen does not send them)
create or replace function public.kmr_rej_part_save(p_slug text, p jsonb, p_reason text default null) returns jsonb language plpgsql security definer set search_path = console, public as $$
declare cid uuid := console.qp_edit(p_slug, 'rej'); me text := lower(coalesce(auth.jwt() ->> 'email', '')); o console.rej_part%rowtype; v_id uuid := nullif(p ->> 'id', '')::uuid;
        pc text := regexp_replace(trim(coalesce(p ->> 'code', '')), '\s+', ' ', 'g'); nm text := trim(coalesce(p ->> 'name', '')); cu text := nullif(trim(coalesce(p ->> 'customer', '')), '');
        co numeric := nullif(p ->> 'cost', '')::numeric; ac boolean := coalesce((p ->> 'active')::boolean, true); dfs jsonb := '[]'; x jsonb;
        scs text[]; c text; other text;
begin
  if length(pc) < 2 then raise exception 'Write the part number.'; end if;
  if length(nm) < 2 then raise exception 'Write the part name.'; end if;
  if co is not null and (co < 0 or co > 10000000) then raise exception 'Part cost must be 0 or more.'; end if;
  for x in select * from jsonb_array_elements(coalesce(p -> 'defects', '[]')) loop
    if console.rej_sections() ? (x ->> 's') and length(trim(coalesce(x ->> 'd', ''))) >= 2
       and not exists (select 1 from jsonb_array_elements(dfs) y where y ->> 's' = x ->> 's' and lower(y ->> 'd') = lower(trim(x ->> 'd'))) then
      dfs := dfs || jsonb_build_array(jsonb_build_object('s', x ->> 's', 'd', regexp_replace(trim(x ->> 'd'), '\s+', ' ', 'g')));
    end if;
  end loop;
  if v_id is not null then
    select * into o from console.rej_part where id = v_id and customer_id = cid;
    if not found then raise exception 'This part is not there any more.'; end if;
  end if;
  if jsonb_typeof(p -> 'sales_codes') = 'array' then
    select coalesce(array_agg(distinct regexp_replace(trim(v), '\s+', ' ', 'g')), '{}') into scs from jsonb_array_elements_text(p -> 'sales_codes') v where length(trim(v)) >= 2;
  else scs := coalesce(o.sales_codes, '{}'); end if;
  foreach c in array scs loop
    select r.part_code into other from console.rej_part r, unnest(r.sales_codes) s where r.customer_id = cid and r.id is distinct from v_id and console.rej_norm(s) = console.rej_norm(c) limit 1;
    if other is not null then raise exception 'Sales Flow code % is already linked to part %.', c, other; end if;
  end loop;
  if v_id is null then
    if exists (select 1 from console.rej_part where customer_id = cid and lower(part_code) = lower(pc)) then raise exception 'Part % is already in the list.', pc; end if;
    insert into console.rej_part (customer_id, part_code, part_name, customer_name, cost, defects, active, sort, sales_codes, created_by)
    values (cid, pc, nm, cu, co, dfs, ac, coalesce((select max(sort) from console.rej_part where customer_id = cid), 0) + 1, scs, me) returning id into v_id;
    insert into console.rej_log (customer_id, email, action, detail) values (cid, me, 'part_add', jsonb_build_object('part', pc, 'name', nm, 'customer', cu, 'cost', co, 'defects', jsonb_array_length(dfs), 'sales_codes', array_to_string(scs, ', ')));
  else
    if pc <> o.part_code and exists (select 1 from console.rej_entry where customer_id = cid and part_code = o.part_code) then raise exception 'The part number cannot be changed once rejections are entered for it.'; end if;
    if (o.cost is distinct from co or o.active <> ac) and coalesce(length(trim(p_reason)), 0) < 3 then raise exception 'Write why the cost or active state is changed.'; end if;
    update console.rej_part set part_code = pc, part_name = nm, customer_name = cu, cost = co, defects = dfs, active = ac, sales_codes = scs, updated_by = me, updated_at = now() where id = v_id;
    insert into console.rej_log (customer_id, email, action, detail, reason) values (cid, me, 'part_update', jsonb_build_object('part', pc, 'name', nm, 'customer', cu, 'cost', co, 'active', ac, 'defects', jsonb_array_length(dfs),
      'sales_codes', array_to_string(scs, ', '),
      'was', jsonb_build_object('part', o.part_code, 'name', o.part_name, 'customer', o.customer_name, 'cost', o.cost, 'active', o.active, 'defects', jsonb_array_length(o.defects), 'sales_codes', array_to_string(o.sales_codes, ', '))), nullif(trim(coalesce(p_reason, '')), ''));
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Unit-2: the Sales Flow codes of the parts whose numbers are written differently there (change them in Parts & defects)
update console.rej_part p set sales_codes = v.codes from (values
  ('1 413 344 001', '{1413344001}'::text[]), ('1003 835 842', '{2005 835 842}'), ('943 033 379', '{9431 033 379}'),
  ('B496 01 00 00', '{B49600010000}'), ('B496 02 00 00', '{B49600020000}'), ('B496 03 00 00', '{B49600030000}'), ('B646 00 97 00 00', '{B64600970000}'),
  ('5019574', '{B70700020000}'), ('5019581', '{B70700140000}'), ('F002 BL2 098', '{F000 BL2 098}'),
  ('F002 G90 042/191/192/193', '{F002 G90 042,F002 G90 191,F002 G90 192,F002 G90 193}'),
  ('F002 G90 411/412/413/414/416', '{F002 G90 411,F002 G90 412,F002 G90 413,F002 G90 414,F002 G90 416}'),
  ('PARKER -22MM', '{RSD5HO-22MM}'), ('PARKER -22MM-01', '{RSD5HO-22MM-01}'), ('PARKER -22MM-03', '{RSD5HO-22MM-03}'), ('PARKER RS-27MM-SSD-03', '{RSD5HO-27MM-SSD-03}'),
  ('PARKER 8MS', '{RSD5HO-8MS-JDI}'), ('PARKER PB-02', '{RSD5PB-02}'), ('PARKER RSDSPI-02', '{RSD5PI-02}'), ('PARKER RSD5SE-02', '{RSD5SE-02}'), ('PARKER RSD5SE-04', '{RSD5SE-04}')
) v(code, codes)
where p.customer_id = 'eeab3ab2-47c2-4117-b79b-27d240b26e54' and p.part_code = v.code and p.sales_codes = '{}';
