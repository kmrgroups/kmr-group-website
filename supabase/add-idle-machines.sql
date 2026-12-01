-- Idle Machines (idl): shift-wise record of machines that stood idle and why.
-- Machines, shifts and reasons come from the Operations Master (kinds machines, shifts, loss_codes).
-- Reasons = loss codes of category "Availability"; if a unit has none, a built-in idle reason list is used.
-- Licences and user access start with the same terms as Maintenance (mnt). Safe to re-run.

-- ---------- product, price list, listing ----------
insert into console.products (code, name, description, app_path, seat_label, current_version, sort_order) values
  ('idl', 'Idle Machines', 'Shift-wise record of machines that stood idle and the reason, with idle hours by reason, machine and shift', '/it/idle.html', 'users', '1.0.0', 112)
on conflict (code) do update set name = excluded.name, description = excluded.description, app_path = excluded.app_path;
insert into console.releases (product_code, version, notes) values ('idl', '1.0.0', 'Idle Machines: shift-wise idle entry with reason dropdown, dashboard, shift board, register, log, standards alignment') on conflict do nothing;
insert into console.prices (product_code, period, currency, unit_amount, min_seats, active, note)
select 'idl', v.p, 'INR', v.a, 1, true, 'Starting price list — change in Console › Billing' from (values ('month', 1000), ('year', 10000)) v(p, a)
on conflict (product_code, period, currency) do nothing;
insert into public.app_listings (code, name, tagline, features, sort_order, is_active) values
  ('idl', 'Idle Machines', 'See every shift which machines stood idle, for how long and why.', E'Tick the idle machines of a shift and pick the reason from a list\nIdle hours by reason, machine and shift\nMonth board of every machine and shift\nPermanent log of every change and delete', 112, true)
on conflict (code) do update set name = excluded.name;
insert into console.app_features (product_code, name, detail, is_core, price_month, price_year, setup_fee, sort_order) values
  ('idl', 'Idle machines', 'Shift-wise idle entry, reasons, dashboard, board, register, log', true, 1000, 0, 3000, 10)
on conflict do nothing;
select console.sync_app_price('idl');

-- ---------- licences and access: same as Maintenance ----------
insert into console.licences (customer_id, product_ref, product_code, status, starts_on, valid_until, seats, notes)
select l.customer_id, l.customer_id, 'idl', l.status, l.starts_on, l.valid_until, l.seats, 'Same terms as Maintenance' from console.licences l
 where l.product_code = 'mnt' and not exists (select 1 from console.licences x where x.customer_id = l.customer_id and x.product_code = 'idl');
update console.customer_members m set roles = m.roles || jsonb_build_object('idl', m.roles ->> 'mnt')
 where coalesce(m.roles ->> 'mnt', '') <> '' and not (m.roles ? 'idl');

-- ---------- tables ----------
create table if not exists console.idl_entry (
  id uuid primary key default gen_random_uuid(), customer_id uuid not null references console.customers(id) on delete cascade,
  entry_date date not null, shift_code text not null, machine_code text not null, machine_name text,
  reason_code text not null, reason_name text not null, reason_group text, idle_min integer not null check (idle_min > 0),
  remarks text, created_by text, created_at timestamptz not null default now(), updated_by text, updated_at timestamptz,
  unique (customer_id, entry_date, shift_code, machine_code));
create index if not exists idl_entry_c on console.idl_entry (customer_id, entry_date desc);
create table if not exists console.idl_log (
  id bigserial primary key, customer_id uuid not null references console.customers(id) on delete cascade, at timestamptz not null default now(),
  email text, action text not null, detail jsonb, reason text);
create index if not exists idl_log_c on console.idl_log (customer_id, at desc);
alter table console.idl_entry enable row level security; alter table console.idl_log enable row level security;

-- ---------- masters ----------
create or replace function console.idl_shifts(p_cid uuid) returns jsonb language sql stable security definer set search_path = console, public as $$
  with m as (
    select code, name, data ->> 'start' st, data ->> 'end' en, coalesce(nullif(data ->> 'break_min', '')::numeric::int, 0) brk
      from console.ops_records where customer_id = p_cid and kind = 'shifts' and active
       and coalesce(data ->> 'start', '') ~ '^\d{1,2}:\d{2}$' and coalesce(data ->> 'end', '') ~ '^\d{1,2}:\d{2}$'),
  s as (select * from m union all
        select * from (values ('A', 'First shift', '06:00', '14:00', 40), ('B', 'Second shift', '14:00', '22:00', 40), ('C', 'Night shift', '22:00', '06:00', 40)) d(code, name, st, en, brk)
         where not exists (select 1 from m)),
  t as (select *, (extract(epoch from (en::time - st::time)) / 60)::int dm from s)
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'start', st, 'end', en, 'break_min', brk,
           'len_min', case when (dm + 1440) % 1440 = 0 then 1440 else (dm + 1440) % 1440 end,
           'avail_min', greatest(1, case when (dm + 1440) % 1440 = 0 then 1440 else (dm + 1440) % 1440 end - brk)) order by st::time), '[]') from t $$;

create or replace function console.idl_reasons(p_cid uuid) returns jsonb language sql stable security definer set search_path = console, public as $$
  with lc as (select code, name, coalesce(nullif(data ->> 'group', ''), 'Other') grp, coalesce(data ->> 'owner', '') own
      from console.ops_records where customer_id = p_cid and kind = 'loss_codes' and active and coalesce(data ->> 'category', 'Availability') in ('Availability', '')),
  d as (select * from (values
      ('I01', 'No operator / operator absent', 'Manpower', 'Production'),
      ('I02', 'No raw material / material shortage', 'Material', 'Stores'),
      ('I03', 'No production plan / no order', 'Planning', 'PPC'),
      ('I04', 'Machine breakdown', 'Breakdown', 'Maintenance'),
      ('I05', 'Preventive maintenance', 'Maintenance', 'Maintenance'),
      ('I06', 'Tool / fixture not available', 'Tooling', 'Tool room'),
      ('I07', 'Set-up / changeover', 'Set-up & changeover', 'Production'),
      ('I08', 'Waiting for first-piece / inspection approval', 'Quality', 'Quality'),
      ('I09', 'Quality hold', 'Quality', 'Quality'),
      ('I10', 'Power cut', 'Utilities', 'Maintenance'),
      ('I11', 'Air / coolant / utility problem', 'Utilities', 'Maintenance'),
      ('I12', 'Program / drawing not available', 'Engineering', 'Engineering'),
      ('I13', 'Holiday / shift not planned', 'Planning', 'PPC')) v(code, name, grp, own) where not exists (select 1 from lc)),
  a as (select * from lc union all select * from d),
  o as (select 'I99'::text code, 'Others (write the reason in remarks)'::text name, 'Others'::text grp, ''::text own where not exists (select 1 from a where code = 'I99'))
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'group', grp, 'owner', own) order by code), '[]') from (select * from a union all select * from o) z $$;

-- ---------- app functions ----------
create or replace function public.kmr_idl_load(p_slug text) returns jsonb language plpgsql stable security definer set search_path = console, public as $$
declare cid uuid := console.qp_cid(p_slug, 'idl'); td date := (now() at time zone 'Asia/Kolkata')::date;
begin
  return jsonb_build_object('unit', (select coalesce(plant_code, name) from console.customers where id = cid), 'today', td,
    'now', to_char(now() at time zone 'Asia/Kolkata', 'HH24:MI'),
    'can_edit', coalesce(console.qp_role(cid, 'idl'), '') in ('admin', 'editor'),
    'machines', coalesce((select jsonb_agg(jsonb_build_object('code', code, 'name', name, 'type', coalesce(data ->> 'type', ''), 'status', coalesce(data ->> 'status', '')) order by code)
                            from console.ops_records where customer_id = cid and kind = 'machines' and active), '[]'),
    'shifts', console.idl_shifts(cid), 'reasons', console.idl_reasons(cid));
end $$;

create or replace function public.kmr_idl_list(p_slug text, p_from date, p_to date) returns jsonb language plpgsql stable security definer set search_path = console, public as $$
declare cid uuid := console.qp_cid(p_slug, 'idl');
begin
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Choose the dates.'; end if;
  if p_to - p_from > 400 then raise exception 'Choose at most 400 days.'; end if;
  return coalesce((select jsonb_agg(to_jsonb(e) - 'customer_id' order by e.entry_date desc, e.shift_code, e.machine_code)
                     from console.idl_entry e where e.customer_id = cid and e.entry_date between p_from and p_to), '[]');
end $$;

create or replace function public.kmr_idl_save(p_slug text, p jsonb) returns jsonb language plpgsql security definer set search_path = console, public as $$
declare cid uuid := console.qp_edit(p_slug, 'idl'); me text := lower(coalesce(auth.jwt() ->> 'email', '')); td date := (now() at time zone 'Asia/Kolkata')::date;
        d date := nullif(p ->> 'date', '')::date; sc text := trim(coalesce(p ->> 'shift', '')); sh jsonb; rs jsonb; it jsonb; r jsonb;
        mc text; mn text; rc text; mins int; cap int; rem text; old console.idl_entry%rowtype; v_id uuid; n int := 0;
begin
  if d is null then raise exception 'Choose the date.'; end if;
  if d > td then raise exception 'The date cannot be in the future.'; end if;
  select x into sh from jsonb_array_elements(console.idl_shifts(cid)) x where x ->> 'code' = sc;
  if sh is null then raise exception 'Choose the shift.'; end if;
  cap := (sh ->> 'len_min')::int;
  if jsonb_typeof(p -> 'items') is distinct from 'array' or jsonb_array_length(p -> 'items') = 0 then raise exception 'Select at least one idle machine.'; end if;
  rs := console.idl_reasons(cid);
  for it in select * from jsonb_array_elements(p -> 'items') loop
    mc := trim(coalesce(it ->> 'machine', ''));
    select name into mn from console.ops_records where customer_id = cid and kind = 'machines' and active and code = mc limit 1;
    if not found then raise exception 'Machine % is not in the machine master.', mc; end if;
    rc := trim(coalesce(it ->> 'reason', ''));
    select x into r from jsonb_array_elements(rs) x where x ->> 'code' = rc;
    if r is null then raise exception 'Choose the reason for machine %.', mc; end if;
    mins := coalesce(nullif(it ->> 'idle_min', '')::numeric::int, (sh ->> 'avail_min')::int);
    if mins < 1 or mins > cap then raise exception 'Idle minutes for machine % must be between 1 and %.', mc, cap; end if;
    rem := nullif(trim(coalesce(it ->> 'remarks', '')), '');
    if rc = 'I99' and rem is null then raise exception 'Write the reason in remarks for machine % (Others).', mc; end if;
    select * into old from console.idl_entry where customer_id = cid and entry_date = d and shift_code = sc and machine_code = mc;
    if found then
      if old.reason_code = rc and old.idle_min = mins and old.remarks is not distinct from rem then continue; end if;
      update console.idl_entry set reason_code = rc, reason_name = r ->> 'name', reason_group = r ->> 'group', idle_min = mins, remarks = rem, machine_name = mn, updated_by = me, updated_at = now()
       where id = old.id returning id into v_id;
      insert into console.idl_log (customer_id, email, action, detail) values (cid, me, 'update', jsonb_build_object('id', v_id, 'date', d, 'shift', sc, 'machine', mc, 'reason', r ->> 'name', 'idle_min', mins, 'remarks', rem,
        'was', jsonb_build_object('reason', old.reason_name, 'idle_min', old.idle_min, 'remarks', old.remarks)));
    else
      insert into console.idl_entry (customer_id, entry_date, shift_code, machine_code, machine_name, reason_code, reason_name, reason_group, idle_min, remarks, created_by)
      values (cid, d, sc, mc, mn, rc, r ->> 'name', r ->> 'group', mins, rem, me) returning id into v_id;
      insert into console.idl_log (customer_id, email, action, detail) values (cid, me, 'save', jsonb_build_object('id', v_id, 'date', d, 'shift', sc, 'machine', mc, 'reason', r ->> 'name', 'idle_min', mins, 'remarks', rem));
    end if;
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'saved', n);
end $$;

create or replace function public.kmr_idl_delete(p_slug text, p_id uuid, p_reason text) returns jsonb language plpgsql security definer set search_path = console, public as $$
declare cid uuid := console.qp_edit(p_slug, 'idl'); me text := lower(coalesce(auth.jwt() ->> 'email', '')); t console.idl_entry%rowtype;
begin
  if coalesce(length(trim(p_reason)), 0) < 3 then raise exception 'A reason is required. Nothing was deleted.'; end if;
  select * into t from console.idl_entry where id = p_id and customer_id = cid;
  if not found then raise exception 'Entry not found.'; end if;
  insert into console.idl_log (customer_id, email, action, detail, reason) values (cid, me, 'delete',
    jsonb_build_object('id', t.id, 'date', t.entry_date, 'shift', t.shift_code, 'machine', t.machine_code, 'reason', t.reason_name, 'idle_min', t.idle_min, 'remarks', t.remarks), trim(p_reason));
  delete from console.idl_entry where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.kmr_idl_log(p_slug text) returns jsonb language plpgsql stable security definer set search_path = console, public as $$
declare cid uuid := console.qp_cid(p_slug, 'idl');
begin
  return coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'email', l.email, 'action', l.action, 'detail', l.detail, 'reason', l.reason) order by l.at desc)
                     from (select * from console.idl_log where customer_id = cid order by at desc limit 500) l), '[]');
end $$;

-- ---------- sign-in context knows the new app ----------
create or replace function public.kmr_qp_context(p_slug text, p_code text) returns jsonb language sql stable security definer set search_path = console, public as $$
  select case when console.qp_role(c.id, p_code) is null then null else jsonb_build_object('role', console.qp_role(c.id, p_code), 'company', c.name) end
    from console.customers c where c.slug = lower(p_slug) and p_code in ('apqp', 'ppap', 'rmp', 'mmd', 'mnt', 'mom', 'cad', 'hrms', 'tsk', 'msa', 'spc', 'crm', 'd8', 'qms', 'aud', 'off', 'tlp', 'csp', 'cctv', 'announce', 'jwk', 'idl') $$;

-- ---------- KMR Apps card figures ----------
do $$ declare d text; begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'kmr_portal_stats';
  if d is not null and position('''idl''' in d) = 0 then
    d := regexp_replace(d, 'return out;\s*end\s*\$function\$\s*$',
      $r$if exists (select 1 from console.licences where customer_id = c and product_code = 'idl') then
    out := out || jsonb_build_object('idl', (select jsonb_build_object('Idle machine-shifts today', count(*) filter (where entry_date = today), 'Idle hours, last 7 days', round(coalesce(sum(idle_min), 0) / 60.0, 1))
      from console.idl_entry where customer_id = c and entry_date > today - 7));
  end if;
  return out; end $function$
$r$);
    execute d;
  end if;
end $$;
