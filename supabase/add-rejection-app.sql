-- Rejection & Scrap (rej): internal rejection entry on the shop floor (mobile) — part, defect, section, quantity, scrap or rework —
-- with dashboard, register (view / edit / delete), month summary (scrap PPM against input and dispatch, scrap cost), parts & defects setup and a permanent log.
-- Parts are set up in the app with their cost and their own defect list; machines and shifts come from the Operations Master.
-- The cost of an entry is the part cost on the day it was entered, so later price changes do not rewrite past months.
-- Licences and user access start with the same terms as Idle Machines (idl). Safe to re-run.

-- ---------- product, price list, listing ----------
insert into console.products (code, name, description, app_path, seat_label, current_version, sort_order) values
  ('rej', 'Rejection & Scrap', 'Internal rejection and scrap entry on mobile by part, defect and section, with scrap cost, PPM, Pareto, month summary and register', '/it/rejection.html', 'users', '1.0.0', 116)
on conflict (code) do update set name = excluded.name, description = excluded.description, app_path = excluded.app_path;
insert into console.releases (product_code, version, notes) values ('rej', '1.0.0', 'Rejection & Scrap: mobile entry, dashboard, register with edit and delete, month summary, parts & defects, log, standards alignment') on conflict do nothing;
insert into console.prices (product_code, period, currency, unit_amount, min_seats, active, note)
select 'rej', v.p, 'INR', v.a, 1, true, 'Starting price list — change in Console › Billing' from (values ('month', 1000), ('year', 10000)) v(p, a)
on conflict (product_code, period, currency) do nothing;
insert into public.app_listings (code, name, tagline, features, sort_order, is_active) values
  ('rej', 'Rejection & Scrap', 'Record every rejected part on the phone; see scrap cost, PPM and the top defects at once.', E'Enter rejections on the phone: part, defect, section and quantity\nScrap cost from the part cost, scrap PPM against input and dispatch\nPareto of parts, defects, customers and machines\nRegister to view, change and delete, with a permanent log', 116, true)
on conflict (code) do update set name = excluded.name;
insert into console.app_features (product_code, name, detail, is_core, price_month, price_year, setup_fee, sort_order) values
  ('rej', 'Rejection & scrap', 'Mobile entry, dashboard, register, month summary, parts & defects, log', true, 1000, 0, 3000, 10)
on conflict do nothing;
select console.sync_app_price('rej');

-- ---------- licences and access: same as Idle Machines ----------
insert into console.licences (customer_id, product_ref, product_code, status, starts_on, valid_until, seats, notes)
select l.customer_id, l.customer_id, 'rej', l.status, l.starts_on, l.valid_until, l.seats, 'Same terms as Idle Machines' from console.licences l
 where l.product_code = 'idl' and not exists (select 1 from console.licences x where x.customer_id = l.customer_id and x.product_code = 'rej');
update console.customer_members m set roles = m.roles || jsonb_build_object('rej', m.roles ->> 'idl')
 where coalesce(m.roles ->> 'idl', '') <> '' and not (m.roles ? 'rej');

-- ---------- tables ----------
create table if not exists console.rej_part (
  id uuid primary key default gen_random_uuid(), customer_id uuid not null references console.customers(id) on delete cascade,
  part_code text not null, part_name text not null, customer_name text, cost numeric(12,2) check (cost is null or cost >= 0),
  defects jsonb not null default '[]',            -- [{s: section, d: defect}] in the order shown on the entry screen
  active boolean not null default true, sort integer not null default 0,
  created_by text, created_at timestamptz not null default now(), updated_by text, updated_at timestamptz,
  unique (customer_id, part_code));
create table if not exists console.rej_entry (
  id uuid primary key default gen_random_uuid(), customer_id uuid not null references console.customers(id) on delete cascade,
  entry_date date not null, shift_code text not null, part_code text not null, part_name text, customer_name text,
  machine_code text not null default '', section text not null, defect text not null,
  kind text not null default 'Scrap' check (kind in ('Scrap', 'Rework')), qty integer not null check (qty > 0),
  unit_cost numeric(12,2), remarks text,
  created_by text, created_at timestamptz not null default now(), updated_by text, updated_at timestamptz,
  unique (customer_id, entry_date, shift_code, part_code, machine_code, section, defect, kind));
create index if not exists rej_entry_c on console.rej_entry (customer_id, entry_date desc);
create table if not exists console.rej_month (
  customer_id uuid not null references console.customers(id) on delete cascade, month date not null, part_code text not null,
  input_qty integer check (input_qty is null or input_qty >= 0), dispatch_qty integer check (dispatch_qty is null or dispatch_qty >= 0),
  updated_by text, updated_at timestamptz not null default now(), primary key (customer_id, month, part_code));
create table if not exists console.rej_log (
  id bigserial primary key, customer_id uuid not null references console.customers(id) on delete cascade, at timestamptz not null default now(),
  email text, action text not null, detail jsonb, reason text);
create index if not exists rej_log_c on console.rej_log (customer_id, at desc);
alter table console.rej_part enable row level security; alter table console.rej_entry enable row level security;
alter table console.rej_month enable row level security; alter table console.rej_log enable row level security;

create or replace function console.rej_sections() returns jsonb language sql immutable as $$
  select '["In-process", "Visual", "Setting", "Hold / customer return"]'::jsonb $$;

-- ---------- app functions ----------
create or replace function public.kmr_rej_load(p_slug text) returns jsonb language plpgsql stable security definer set search_path = console, public as $$
declare cid uuid := console.qp_cid(p_slug, 'rej'); td date := (now() at time zone 'Asia/Kolkata')::date;
begin
  return jsonb_build_object('unit', (select coalesce(plant_code, name) from console.customers where id = cid), 'today', td,
    'now', to_char(now() at time zone 'Asia/Kolkata', 'HH24:MI'),
    'role', console.qp_role(cid, 'rej'), 'can_edit', coalesce(console.qp_role(cid, 'rej'), '') in ('admin', 'editor'),
    'sections', console.rej_sections(), 'shifts', console.idl_shifts(cid),
    'machines', coalesce((select jsonb_agg(jsonb_build_object('code', code, 'name', name) order by code)
                            from console.ops_records where customer_id = cid and kind = 'machines' and active), '[]'),
    'parts', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'code', part_code, 'name', part_name, 'customer', customer_name, 'cost', cost, 'defects', defects, 'active', active) order by sort, part_code)
                         from console.rej_part where customer_id = cid), '[]'),
    'std_defects', coalesce((select jsonb_agg(jsonb_build_object('code', code, 'name', name, 'type', coalesce(data ->> 'type', '')) order by code)
                               from console.ops_records where customer_id = cid and kind = 'defect_codes' and active), '[]'));
end $$;

create or replace function public.kmr_rej_list(p_slug text, p_from date, p_to date) returns jsonb language plpgsql stable security definer set search_path = console, public as $$
declare cid uuid := console.qp_cid(p_slug, 'rej');
begin
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Choose the dates.'; end if;
  if p_to - p_from > 400 then raise exception 'Choose at most 400 days.'; end if;
  return coalesce((select jsonb_agg(to_jsonb(e) - 'customer_id' order by e.entry_date desc, e.shift_code, e.part_code, e.section, e.defect)
                     from console.rej_entry e where e.customer_id = cid and e.entry_date between p_from and p_to), '[]');
end $$;

-- one part, one shift: the quantities on the entry screen (a saved defect with a new quantity is changed, a new one is added)
create or replace function public.kmr_rej_save(p_slug text, p jsonb) returns jsonb language plpgsql security definer set search_path = console, public as $$
declare cid uuid := console.qp_edit(p_slug, 'rej'); me text := lower(coalesce(auth.jwt() ->> 'email', '')); td date := (now() at time zone 'Asia/Kolkata')::date;
        d date := nullif(p ->> 'date', '')::date; sc text := trim(coalesce(p ->> 'shift', '')); pc text := trim(coalesce(p ->> 'part', ''));
        mc text := trim(coalesce(p ->> 'machine', '')); kd text := coalesce(nullif(p ->> 'kind', ''), 'Scrap');
        pt console.rej_part%rowtype; it jsonb; sec text; df text; q int; rem text; old console.rej_entry%rowtype; v_id uuid; n int := 0; learn jsonb := '[]';
begin
  if d is null then raise exception 'Choose the date.'; end if;
  if d > td then raise exception 'The date cannot be in the future.'; end if;
  if not exists (select 1 from jsonb_array_elements(console.idl_shifts(cid)) x where x ->> 'code' = sc) then raise exception 'Choose the shift.'; end if;
  select * into pt from console.rej_part where customer_id = cid and part_code = pc and active;
  if not found then raise exception 'Choose the part.'; end if;
  if mc <> '' and not exists (select 1 from console.ops_records where customer_id = cid and kind = 'machines' and active and code = mc) then raise exception 'Machine % is not in the machine master.', mc; end if;
  if kd not in ('Scrap', 'Rework') then raise exception 'Choose scrap or rework.'; end if;
  if jsonb_typeof(p -> 'items') is distinct from 'array' or jsonb_array_length(p -> 'items') = 0 then raise exception 'Enter the quantity of at least one defect.'; end if;
  for it in select * from jsonb_array_elements(p -> 'items') loop
    sec := trim(coalesce(it ->> 'section', '')); df := regexp_replace(trim(coalesce(it ->> 'defect', '')), '\s+', ' ', 'g');
    if not (console.rej_sections() ? sec) then raise exception 'Choose the section for %.', df; end if;
    if length(df) < 2 then raise exception 'Write the defect.'; end if;
    q := nullif(it ->> 'qty', '')::numeric::int;
    if q is null or q < 1 or q > 100000 then raise exception 'Quantity for % must be between 1 and 100000.', df; end if;
    rem := nullif(trim(coalesce(it ->> 'remarks', '')), '');
    select * into old from console.rej_entry where customer_id = cid and entry_date = d and shift_code = sc and part_code = pc and machine_code = mc and section = sec and lower(defect) = lower(df) and kind = kd;
    if found then
      if old.qty = q and old.remarks is not distinct from rem then continue; end if;
      update console.rej_entry set qty = q, remarks = rem, updated_by = me, updated_at = now() where id = old.id returning id into v_id;
      insert into console.rej_log (customer_id, email, action, detail) values (cid, me, 'update', jsonb_build_object('id', v_id, 'date', d, 'shift', sc, 'part', pc, 'machine', mc,
        'section', sec, 'defect', old.defect, 'kind', kd, 'qty', q, 'remarks', rem, 'was', jsonb_build_object('qty', old.qty, 'remarks', old.remarks)));
    else
      insert into console.rej_entry (customer_id, entry_date, shift_code, part_code, part_name, customer_name, machine_code, section, defect, kind, qty, unit_cost, remarks, created_by)
      values (cid, d, sc, pc, pt.part_name, pt.customer_name, mc, sec, df, kd, q, pt.cost, rem, me) returning id into v_id;
      insert into console.rej_log (customer_id, email, action, detail) values (cid, me, 'save', jsonb_build_object('id', v_id, 'date', d, 'shift', sc, 'part', pc, 'machine', mc,
        'section', sec, 'defect', df, 'kind', kd, 'qty', q, 'remarks', rem));
      -- a defect written for the first time joins the part's list, so it is there to pick next time
      if not exists (select 1 from jsonb_array_elements(pt.defects || learn) x where x ->> 's' = sec and lower(x ->> 'd') = lower(df)) then
        learn := learn || jsonb_build_array(jsonb_build_object('s', sec, 'd', df));
      end if;
    end if;
    n := n + 1;
  end loop;
  if jsonb_array_length(learn) > 0 then update console.rej_part set defects = defects || learn where id = pt.id; end if;
  return jsonb_build_object('ok', true, 'saved', n);
end $$;

-- register: change one entry (any field); a reason is required and the old values are kept in the log
create or replace function public.kmr_rej_update(p_slug text, p_id uuid, p jsonb, p_reason text) returns jsonb language plpgsql security definer set search_path = console, public as $$
declare cid uuid := console.qp_edit(p_slug, 'rej'); me text := lower(coalesce(auth.jwt() ->> 'email', '')); td date := (now() at time zone 'Asia/Kolkata')::date;
        o console.rej_entry%rowtype; pt console.rej_part%rowtype; d date; sc text; pc text; mc text; sec text; df text; kd text; q int; rem text;
begin
  if coalesce(length(trim(p_reason)), 0) < 3 then raise exception 'A reason is required. Nothing was changed.'; end if;
  select * into o from console.rej_entry where id = p_id and customer_id = cid;
  if not found then raise exception 'This entry is not there any more.'; end if;
  d := coalesce(nullif(p ->> 'date', '')::date, o.entry_date); sc := coalesce(nullif(trim(p ->> 'shift'), ''), o.shift_code);
  pc := coalesce(nullif(trim(p ->> 'part'), ''), o.part_code); mc := trim(coalesce(p ->> 'machine', o.machine_code));
  sec := coalesce(nullif(trim(p ->> 'section'), ''), o.section); df := regexp_replace(trim(coalesce(nullif(p ->> 'defect', ''), o.defect)), '\s+', ' ', 'g');
  kd := coalesce(nullif(p ->> 'kind', ''), o.kind); q := coalesce(nullif(p ->> 'qty', '')::numeric::int, o.qty);
  rem := case when p ? 'remarks' then nullif(trim(coalesce(p ->> 'remarks', '')), '') else o.remarks end;
  if d > td then raise exception 'The date cannot be in the future.'; end if;
  if not exists (select 1 from jsonb_array_elements(console.idl_shifts(cid)) x where x ->> 'code' = sc) then raise exception 'Choose the shift.'; end if;
  select * into pt from console.rej_part where customer_id = cid and part_code = pc;
  if not found then raise exception 'Choose the part.'; end if;
  if mc <> '' and not exists (select 1 from console.ops_records where customer_id = cid and kind = 'machines' and active and code = mc) then raise exception 'Machine % is not in the machine master.', mc; end if;
  if not (console.rej_sections() ? sec) then raise exception 'Choose the section.'; end if;
  if length(df) < 2 then raise exception 'Write the defect.'; end if;
  if kd not in ('Scrap', 'Rework') then raise exception 'Choose scrap or rework.'; end if;
  if q is null or q < 1 or q > 100000 then raise exception 'Quantity must be between 1 and 100000.'; end if;
  if exists (select 1 from console.rej_entry where customer_id = cid and id <> o.id and entry_date = d and shift_code = sc and part_code = pc and machine_code = mc and section = sec and lower(defect) = lower(df) and kind = kd) then
    raise exception 'There is already an entry for this part, shift, machine and defect on that day. Change that entry instead.'; end if;
  update console.rej_entry set entry_date = d, shift_code = sc, part_code = pc, part_name = pt.part_name, customer_name = pt.customer_name, machine_code = mc,
    section = sec, defect = df, kind = kd, qty = q, remarks = rem, unit_cost = case when pc = o.part_code then o.unit_cost else pt.cost end, updated_by = me, updated_at = now()
   where id = o.id;
  insert into console.rej_log (customer_id, email, action, detail, reason) values (cid, me, 'update', jsonb_build_object('id', o.id, 'date', d, 'shift', sc, 'part', pc, 'machine', mc,
    'section', sec, 'defect', df, 'kind', kd, 'qty', q, 'remarks', rem,
    'was', jsonb_build_object('date', o.entry_date, 'shift', o.shift_code, 'part', o.part_code, 'machine', o.machine_code, 'section', o.section, 'defect', o.defect, 'kind', o.kind, 'qty', o.qty, 'remarks', o.remarks)), trim(p_reason));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.kmr_rej_delete(p_slug text, p_id uuid, p_reason text) returns jsonb language plpgsql security definer set search_path = console, public as $$
declare cid uuid := console.qp_edit(p_slug, 'rej'); me text := lower(coalesce(auth.jwt() ->> 'email', '')); t console.rej_entry%rowtype;
begin
  if coalesce(length(trim(p_reason)), 0) < 3 then raise exception 'A reason is required. Nothing was deleted.'; end if;
  select * into t from console.rej_entry where id = p_id and customer_id = cid;
  if not found then raise exception 'This entry is not there any more.'; end if;
  insert into console.rej_log (customer_id, email, action, detail, reason) values (cid, me, 'delete', jsonb_build_object('id', t.id, 'date', t.entry_date, 'shift', t.shift_code,
    'part', t.part_code, 'machine', t.machine_code, 'section', t.section, 'defect', t.defect, 'kind', t.kind, 'qty', t.qty, 'unit_cost', t.unit_cost, 'remarks', t.remarks), trim(p_reason));
  delete from console.rej_entry where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- parts & defects: add a part or change it (cost, customer, defect list, active); parts are never deleted, only made inactive
create or replace function public.kmr_rej_part_save(p_slug text, p jsonb, p_reason text default null) returns jsonb language plpgsql security definer set search_path = console, public as $$
declare cid uuid := console.qp_edit(p_slug, 'rej'); me text := lower(coalesce(auth.jwt() ->> 'email', '')); o console.rej_part%rowtype; v_id uuid := nullif(p ->> 'id', '')::uuid;
        pc text := regexp_replace(trim(coalesce(p ->> 'code', '')), '\s+', ' ', 'g'); nm text := trim(coalesce(p ->> 'name', '')); cu text := nullif(trim(coalesce(p ->> 'customer', '')), '');
        co numeric := nullif(p ->> 'cost', '')::numeric; ac boolean := coalesce((p ->> 'active')::boolean, true); dfs jsonb := '[]'; x jsonb;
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
  if v_id is null then
    if exists (select 1 from console.rej_part where customer_id = cid and lower(part_code) = lower(pc)) then raise exception 'Part % is already in the list.', pc; end if;
    insert into console.rej_part (customer_id, part_code, part_name, customer_name, cost, defects, active, sort, created_by)
    values (cid, pc, nm, cu, co, dfs, ac, coalesce((select max(sort) from console.rej_part where customer_id = cid), 0) + 1, me) returning id into v_id;
    insert into console.rej_log (customer_id, email, action, detail) values (cid, me, 'part_add', jsonb_build_object('part', pc, 'name', nm, 'customer', cu, 'cost', co, 'defects', jsonb_array_length(dfs)));
  else
    select * into o from console.rej_part where id = v_id and customer_id = cid;
    if not found then raise exception 'This part is not there any more.'; end if;
    if pc <> o.part_code and exists (select 1 from console.rej_entry where customer_id = cid and part_code = o.part_code) then raise exception 'The part number cannot be changed once rejections are entered for it.'; end if;
    if (o.cost is distinct from co or o.active <> ac) and coalesce(length(trim(p_reason)), 0) < 3 then raise exception 'Write why the cost or active state is changed.'; end if;
    update console.rej_part set part_code = pc, part_name = nm, customer_name = cu, cost = co, defects = dfs, active = ac, updated_by = me, updated_at = now() where id = v_id;
    insert into console.rej_log (customer_id, email, action, detail, reason) values (cid, me, 'part_update', jsonb_build_object('part', pc, 'name', nm, 'customer', cu, 'cost', co, 'active', ac, 'defects', jsonb_array_length(dfs),
      'was', jsonb_build_object('part', o.part_code, 'name', o.part_name, 'customer', o.customer_name, 'cost', o.cost, 'active', o.active, 'defects', jsonb_array_length(o.defects))), nullif(trim(coalesce(p_reason, '')), ''));
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- part numbers of the Operations Master, to pick from when a part is added
create or replace function public.kmr_rej_master_parts(p_slug text) returns jsonb language plpgsql stable security definer set search_path = console, public as $$
declare cid uuid := console.qp_cid(p_slug, 'rej');
begin
  return coalesce((select jsonb_agg(jsonb_build_object('code', code, 'name', name, 'customer', split_part(coalesce(data ->> 'customer', ''), ',', 1)) order by code)
                     from console.ops_records where customer_id = cid and kind = 'parts' and active), '[]');
end $$;

-- month summary: one row per part (scrap and rework from the entries, input and dispatch quantities typed in)
create or replace function public.kmr_rej_month(p_slug text, p_month date) returns jsonb language plpgsql stable security definer set search_path = console, public as $$
declare cid uuid := console.qp_cid(p_slug, 'rej'); m0 date := date_trunc('month', p_month)::date; m1 date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date;
begin
  return coalesce((select jsonb_agg(jsonb_build_object('part', p.part_code, 'name', p.part_name, 'customer', p.customer_name, 'cost', p.cost, 'active', p.active,
      'scrap', coalesce(e.sq, 0), 'scrap_cost', coalesce(e.sc, 0), 'rework', coalesce(e.rq, 0), 'input', mo.input_qty, 'dispatch', mo.dispatch_qty) order by p.sort, p.part_code)
    from console.rej_part p
    left join (select part_code, sum(qty) filter (where kind = 'Scrap') sq, sum(qty * coalesce(unit_cost, 0)) filter (where kind = 'Scrap') sc, sum(qty) filter (where kind = 'Rework') rq
                 from console.rej_entry where customer_id = cid and entry_date between m0 and m1 group by part_code) e on e.part_code = p.part_code
    left join console.rej_month mo on mo.customer_id = cid and mo.month = m0 and mo.part_code = p.part_code
   where p.customer_id = cid and (p.active or e.part_code is not null or mo.part_code is not null)), '[]');
end $$;

create or replace function public.kmr_rej_month_save(p_slug text, p_month date, p_rows jsonb) returns jsonb language plpgsql security definer set search_path = console, public as $$
declare cid uuid := console.qp_edit(p_slug, 'rej'); me text := lower(coalesce(auth.jwt() ->> 'email', '')); m0 date := date_trunc('month', p_month)::date; x jsonb; iq int; dq int; o console.rej_month%rowtype; n int := 0;
begin
  if m0 > date_trunc('month', now() at time zone 'Asia/Kolkata')::date then raise exception 'The month cannot be in the future.'; end if;
  for x in select * from jsonb_array_elements(coalesce(p_rows, '[]')) loop
    if not exists (select 1 from console.rej_part where customer_id = cid and part_code = x ->> 'part') then raise exception 'Part % is not in the list.', x ->> 'part'; end if;
    iq := nullif(x ->> 'input', '')::numeric::int; dq := nullif(x ->> 'dispatch', '')::numeric::int;
    if coalesce(iq, 0) < 0 or coalesce(dq, 0) < 0 then raise exception 'Quantities must be 0 or more.'; end if;
    select * into o from console.rej_month where customer_id = cid and month = m0 and part_code = x ->> 'part';
    if found and o.input_qty is not distinct from iq and o.dispatch_qty is not distinct from dq then continue; end if;
    if not found and iq is null and dq is null then continue; end if;
    insert into console.rej_month (customer_id, month, part_code, input_qty, dispatch_qty, updated_by) values (cid, m0, x ->> 'part', iq, dq, me)
    on conflict (customer_id, month, part_code) do update set input_qty = excluded.input_qty, dispatch_qty = excluded.dispatch_qty, updated_by = me, updated_at = now();
    insert into console.rej_log (customer_id, email, action, detail) values (cid, me, 'month', jsonb_build_object('month', m0, 'part', x ->> 'part', 'input', iq, 'dispatch', dq,
      'was', case when o.part_code is null then null else jsonb_build_object('input', o.input_qty, 'dispatch', o.dispatch_qty) end));
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'saved', n);
end $$;

create or replace function public.kmr_rej_log(p_slug text) returns jsonb language plpgsql stable security definer set search_path = console, public as $$
declare cid uuid := console.qp_cid(p_slug, 'rej');
begin
  return coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'email', l.email, 'action', l.action, 'detail', l.detail, 'reason', l.reason) order by l.at desc)
                     from (select * from console.rej_log where customer_id = cid order by at desc limit 1000) l), '[]');
end $$;

-- ---------- sign-in context knows the new app ----------
do $$ declare d text; begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'kmr_qp_context';
  if position('''rej''' in d) = 0 then
    if position('''idl'')' in d) = 0 then raise exception 'kmr_qp_context: patch text not found'; end if;
    execute replace(d, '''idl'')', '''idl'', ''rej'')');
  end if;
end $$;

-- ---------- KMR Apps card figures ----------
do $$ declare d text; begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'kmr_portal_stats';
  if d is not null and position('''rej''' in d) = 0 then
    d := regexp_replace(d, 'return out;\s*end\s*\$function\$\s*$',
      $r$if exists (select 1 from console.licences where customer_id = c and product_code = 'rej') then
    out := out || jsonb_build_object('rej', (select jsonb_build_object('Scrap pcs today', coalesce(sum(qty) filter (where entry_date = today and kind = 'Scrap'), 0),
        'Scrap cost this month (Rs)', round(coalesce(sum(qty * coalesce(unit_cost, 0)) filter (where kind = 'Scrap'), 0)))
      from console.rej_entry where customer_id = c and entry_date >= date_trunc('month', today)::date));
  end if;
  return out; end $function$
$r$);
    execute d;
  end if;
end $$;
