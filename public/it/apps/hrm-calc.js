/* HRM & Payroll - the rules that turn machine punches into attendance and attendance into pay.
   Pure functions (no screen, no database) so they can be tested on their own: node scripts/test-hrm-calc.js
   Times: a punch is a UTC instant; the company's time zone (settings.tz, default Asia/Kolkata) decides which day it belongs to. */
(function (root) {
  "use strict";
  const DAY = 864e5;
  const DEFAULTS = {
    tz: "Asia/Kolkata", emp_prefix: "E",
    month_days_mode: "calendar",              // calendar = actual days of the month; or a fixed number such as 26 or 30
    ot_multiplier: 2, ot_min_after: 60, ot_day_divisor: 26, ot_hours_per_day: 8,
    pf_rate: 12, pf_wage_cap: 15000, eps_rate: 8.33, pf_admin_rate: 0.5, edli_rate: 0.5,
    esi_emp_rate: 0.75, esi_er_rate: 3.25, esi_limit: 21000,
    pt_slabs: [{ from: 0, amount: 0 }],       // professional tax by monthly gross; set the state's slabs in Setup
    pf_enabled: true, esi_enabled: true, pt_enabled: true,   // company switches: off = nobody pays it, whatever the employee setting
    ot_basis: "basic",                        // basic | gross: what the overtime hour rate is worked out from
    bonus_amount: 0, bonus_max_short: 1,      // attendance bonus for employees marked eligible: paid when at most this many days are short
    round_net: false,                         // pay whole rupees
    min_gap_min: 5,                           // two punches closer than this are one punch (double touch)
    status_rule: "hours",                     // hours = present / half day by hours worked; shift = judged by the shift: late arrival or early leaving = half day
    early_grace_min: 2,                       // with the shift rule: leaving this many minutes before shift end is still full day
  };
  const cfg = (s) => Object.assign({}, DEFAULTS, s || {});
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : (d || 0); };

  /* ---------- dates in the company time zone ---------- */
  const fmtCache = {};
  function fmt(tz) {
    return fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }));
  }
  function local(ts, tz) {                    // -> {date: 'YYYY-MM-DD', min: minutes after local midnight}
    const p = {}; fmt(tz).formatToParts(new Date(ts)).forEach((x) => { p[x.type] = x.value; });
    return { date: `${p.year}-${p.month}-${p.day}`, min: (+p.hour) * 60 + (+p.minute) };
  }
  const dnum = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY;       // date -> day number
  const dstr = (n) => new Date(n * DAY).toISOString().slice(0, 10);
  const addDays = (d, n) => dstr(dnum(d) + n);
  const dow = (d) => new Date(dnum(d) * DAY).getUTCDay();                                         // 0 = Sunday
  const monthDays = (period) => { const y = +period.slice(0, 4), m = +period.slice(5, 7); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
  const monthRange = (period) => ({ from: period + "-01", to: period + "-" + String(monthDays(period)).padStart(2, "0") });
  const rel = (ts, workDate, tz) => { const l = local(ts, tz); return (dnum(l.date) - dnum(workDate)) * 1440 + l.min; };   // minutes from the work date's midnight
  const hhmm = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ""); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  const clock = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };

  /* the day a punch counts for: day shifts = the calendar day; night shifts = the day the shift started (punch minus 8 hours) */
  function workDateOf(ts, shift, tz) {
    return local(shift && shift.night ? new Date(ts).getTime() - 8 * 36e5 : ts, tz).date;
  }

  const DEFAULT_SHIFT = { name: "General", start_time: "09:00", end_time: "18:00", grace_min: 10, break_min: 30, half_day_min: 240, full_day_min: 450, night: false, weekly_off: [0] };

  /* ---------- one employee, one day ----------
     ctx: {tz, holidays:{date:name}, leaves:[{employee_id, from_date, to_date, half, leave_code, paid}], today, settings} */
  function dayRow(emp, shift, date, punches, ctx) {
    const s = cfg(ctx.settings), tz = s.tz, sh = shift || DEFAULT_SHIFT;
    const row = { employee_id: emp.id, work_date: date, in_at: null, out_at: null, worked_min: 0, late_min: 0, early_min: 0, ot_min: 0, status: "A", leave_code: null, source: "punch", remarks: null };
    if (emp.doj && date < String(emp.doj).slice(0, 10)) return null;
    if (emp.dol && date > String(emp.dol).slice(0, 10)) return null;
    const mine = punches.slice().sort((a, b) => new Date(a) - new Date(b));
    // remove double touches
    const ps = []; mine.forEach((t) => { const ms = new Date(t).getTime(); if (!ps.length || ms - ps[ps.length - 1] >= s.min_gap_min * 6e4) ps.push(ms); });
    const hol = ctx.holidays && ctx.holidays[date];
    const wo = (sh.weekly_off || []).includes(dow(date));
    const lv = (ctx.leaves || []).find((l) => l.employee_id === emp.id && l.from_date <= date && l.to_date >= date);
    const worked = () => {
      const first = ps[0], last = ps[ps.length - 1];
      row.in_at = new Date(first).toISOString();
      if (ps.length < 2) {
        if (date === ctx.today) { row.status = "P"; row.remarks = "Not punched out yet"; return; }                  // the day is still running
        row.status = "MP"; row.remarks = "One punch only - enter the missing punch"; return;
      }
      row.out_at = new Date(last).toISOString();
      const span = Math.round((last - first) / 6e4);
      row.worked_min = Math.max(0, span - (span > sh.half_day_min ? num(sh.break_min) : 0));
      const st = hhmm(sh.start_time), en0 = hhmm(sh.end_time);
      if (st != null && en0 != null) {
        const en = en0 <= st ? en0 + 1440 : en0;                                                        // night shift ends next morning
        const inM = rel(first, date, tz), outM = rel(last, date, tz);
        row.late_min = inM > st + num(sh.grace_min) ? inM - st : 0;
        row.early_min = outM < en ? en - outM : 0;
        const extra = outM - en;
        row.ot_min = emp.ot_eligible && extra > num(s.ot_min_after) ? extra : 0;   // up to the limit after the shift is not overtime; beyond it, all the time after the shift is overtime
        // night (third) shift people come early to cover the second half of the second shift: that early time before the shift start is overtime too
        const before = st - inM;
        if (sh.night && emp.ot_eligible && before > num(s.ot_min_after)) { row.ot_min += before; row.remarks = "Came " + Math.round(before / 6) / 10 + " h before the " + (sh.name || "night") + " shift (overtime)"; }
      }
      if (s.status_rule === "shift" && st != null && en0 != null) {                                     // judged by the shift: late arrival or early leaving = half day
        const en = en0 <= st ? en0 + 1440 : en0, late = rel(first, date, tz) > st + num(sh.grace_min), early = rel(last, date, tz) < en - num(s.early_grace_min);
        row.status = late || early ? "HD" : "P";
        if (late || early) row.remarks = (late ? "Late arrival" : "") + (late && early ? " and " : "") + (early ? "Left early" : "") + " (" + (sh.name || "shift") + ")";
        return;
      }
      row.status = row.worked_min >= sh.full_day_min ? "P" : row.worked_min >= sh.half_day_min ? "HD" : "A";
      if (row.status === "A") row.remarks = "Worked less than a half day";
    };
    if (hol) {
      if (ps.length) { worked(); if (row.status !== "MP") { row.status = "P"; row.ot_min = row.worked_min; } row.remarks = "Worked on holiday: " + hol + " (all hours are overtime)"; }
      else { row.status = "H"; row.source = "rule"; row.remarks = hol; }
      return row;
    }
    if (wo) {
      if (ps.length) { worked(); if (row.status !== "MP") { row.status = "P"; row.ot_min = row.worked_min; } row.remarks = "Worked on weekly off (all hours are overtime)"; }
      else { row.status = "WO"; row.source = "rule"; }
      return row;
    }
    if (lv) {
      row.leave_code = lv.leave_code || null; row.source = "leave";
      if (lv.half) { row.status = "HD"; row.remarks = "Half-day leave"; if (ps.length > 1) { worked(); row.status = "HD"; row.source = "leave"; row.remarks = "Half-day leave"; } return row; }
      row.status = lv.paid === false ? "U" : "L"; return row;
    }
    if (ps.length) { worked(); return row; }
    if (date > ctx.today) return null;                                                                 // future days have no row yet
    row.status = "A"; row.source = "rule"; row.remarks = "No punch";
    return row;
  }

  /* ---------- a period for many employees ----------
     data: {employees, shifts, punches:[{employee_id, bio_id, at}], holidays:[{hdate}], leaves, existing:[attendance rows]} */
  function buildAttendance(data, from, to, settings, today) {
    const s = cfg(settings), tz = s.tz, shifts = {}; (data.shifts || []).forEach((x) => { shifts[x.id] = x; });
    const firstShift = (data.shifts || []).find((x) => x.active !== false) || DEFAULT_SHIFT;
    const byBio = {}; (data.employees || []).forEach((e) => { if (e.bio_id) byBio[String(e.bio_id)] = e; });
    const hol = {}; (data.holidays || []).forEach((h) => { hol[String(h.hdate).slice(0, 10)] = h.name; });
    const manual = {}; (data.existing || []).forEach((r) => { if (r.source === "manual") manual[r.employee_id + "|" + String(r.work_date).slice(0, 10)] = 1; });
    const perm = {}; (data.permissions || []).forEach((x) => { const k = x.employee_id + "|" + String(x.date).slice(0, 10); perm[k] = { minutes: (perm[k] ? perm[k].minutes : 0) + num(x.minutes), from_time: x.from_time, to_time: x.to_time }; });
    const ctx = { settings: s, holidays: hol, leaves: data.leaves || [], today: today || local(Date.now(), tz).date };
    // shift roster: the shift a person works on a given day (rotating shifts); days without one use the person's own shift
    const roster = {}, hasRoster = {}; (data.roster || []).forEach((r) => { const sh = shifts[r.s]; if (sh) { roster[r.e + "|" + String(r.d).slice(0, 10)] = sh; hasRoster[r.e] = 1; } });
    /* people with no shift of their own and no roster: the shift is found from their first punch of the day (nearest shift start),
       and a night session (first punch after 20:00 with no punch in the 6 hours before) keeps its morning punches on the same work date */
    const actShifts = (data.shifts || []).filter((x) => x.active !== false && hhmm(x.start_time) != null);
    const autoDate = {}, autoShift = {};
    const isAuto = (e) => !e.shift_id && !hasRoster[e.id] && actShifts.length > 1;
    const shiftOn = (e, d) => roster[e.id + "|" + d] || shifts[e.shift_id] || autoShift[e.id + "|" + d] || firstShift;
    function dateFor(e, ts) {                                                                           // the work date a punch belongs to
      if (isAuto(e)) return autoDate[e.id + "|" + new Date(ts).getTime()] || local(ts, tz).date;
      if (!hasRoster[e.id]) return workDateOf(ts, shifts[e.shift_id] || firstShift, tz);
      const l = local(ts, tz), prev = addDays(l.date, -1), sp = roster[e.id + "|" + prev], st = roster[e.id + "|" + l.date];
      if (!sp && !st) return workDateOf(ts, shifts[e.shift_id] || firstShift, tz);                       // no plan for these days: the person's own fixed shift decides
      if (sp && sp.night) {                                                                             // morning punches after a night shift belong to the night shift's day
        const endM = hhmm(sp.end_time), nextStart = st && !st.night ? hhmm(st.start_time) : null;
        if (endM != null && l.min <= endM + 240 && !(nextStart != null && nextStart - l.min < 90)) return prev;
      }
      return l.date;
    }
    const byId = {}; (data.employees || []).forEach((e) => { byId[e.id] = e; });
    const empOf = (p) => (p.employee_id && byId[p.employee_id]) || byBio[String(p.bio_id)];
    if (actShifts.length > 1) {                                                                         // work dates of the "auto shift" people
      const per = {}; (data.punches || []).forEach((p) => { const e = empOf(p); if (e && isAuto(e)) (per[e.id] || (per[e.id] = [])).push(new Date(p.at).getTime()); });
      Object.keys(per).forEach((id) => {
        const t = per[id].sort((a, b) => a - b), dayUse = {}; let night = null;
        t.forEach((ms) => {
          const l = local(ms, tz);
          // a night session starts with a punch after 20:00 when the person has not punched since 10:00 that day (an afternoon shift's out-punch is not a start)
          if (l.min >= 1200 && !dayUse[l.date] && !(night && night.date === l.date)) night = { start: ms, date: l.date };
          if (night && ms - night.start <= 12 * 36e5 && (l.date === night.date || l.min < 600)) { autoDate[id + "|" + ms] = night.date; return; }
          night = null; autoDate[id + "|" + ms] = l.date; if (l.min >= 600) dayUse[l.date] = 1;
        });
      });
    }
    // sort punches into employee -> work date
    const bucket = {}, unknown = {};
    (data.punches || []).forEach((p) => {
      const e = empOf(p);
      if (!e) { unknown[p.bio_id] = (unknown[p.bio_id] || 0) + 1; return; }
      const d = dateFor(e, p.at);
      if (d < from || d > to) return;
      const k = e.id + "|" + d; (bucket[k] || (bucket[k] = [])).push(p.at);
    });
    Object.keys(bucket).forEach((k) => {                                                              // auto shift: the shift whose start is nearest the first punch (within 3 hours)
      const id = k.split("|")[0], e = byId[id]; if (!e || !isAuto(e)) return;
      const d = k.split("|")[1], first = Math.min(...bucket[k].map((x) => new Date(x).getTime())), fm = rel(first, d, tz);
      let best = null, bd = 1e9; actShifts.forEach((x) => { const st = hhmm(x.start_time), dd = Math.abs(fm - st); if (dd < bd) { bd = dd; best = x; } });
      if (best && bd <= 180) autoShift[k] = best;
    });
    const rows = [];
    (data.employees || []).forEach((e) => {
      if (e.status === "left" && !e.dol) return;
      for (let d = from; d <= to; d = addDays(d, 1)) {
        if (manual[e.id + "|" + d]) continue;                                                           // hand-entered days stay as they are
        const sh = shiftOn(e, d), r = dayRow(e, sh, d, bucket[e.id + "|" + d] || [], ctx);
        if (r) {
          const pm = perm[e.id + "|" + d];                                                              // an approved permission excuses that many minutes of late / early going
          if (pm && (num(r.late_min) > 0 || num(r.early_min) > 0)) {
            let left = pm.minutes, l = Math.min(num(r.late_min), left); r.late_min = num(r.late_min) - l; left -= l; const er = Math.min(num(r.early_min), left); r.early_min = num(r.early_min) - er;
            r.remarks = (r.remarks ? r.remarks + "; " : "") + "Permission " + pm.from_time + "-" + pm.to_time;
          }
          rows.push(r);
        }
      }
    });
    return { rows, unknown };
  }


  /* ---------- holidays and weekly offs applied to attendance rows (used by the HR screens AND the employee mobile page, so both show the same numbers) ----------
     ctx = { employees, shifts, holidays, roster, today, shiftOf(emp) }. Hours worked on a holiday or weekly off are all overtime; a day marked absent on one counts as that holiday / weekly off. */
  function holFix(A, ctx, from, to) {
    const hol = {}, em = {}; (ctx.holidays || []).forEach((h) => { hol[String(h.hdate).slice(0, 10)] = h.name; }); (ctx.employees || []).forEach((e) => { em[e.id] = e; });
    const rs = {}; (ctx.roster || []).forEach((x) => { rs[x.e + "|" + String(x.d).slice(0, 10)] = x.s; });
    const off = (e, d) => { if (hol[d]) return "H"; const sid = rs[e.id + "|" + d], sh = (sid && ((ctx.shifts || []).find((z) => z.id === sid))) || (ctx.shiftOf ? ctx.shiftOf(e) : null) || {}; return (sh.weekly_off || [0]).includes(dow(d)) ? "WO" : ""; };
    const have = {};
    (A.attendance || []).forEach((r) => {
      const d = String(r.work_date).slice(0, 10), e = em[r.employee_id]; have[r.employee_id + "|" + d] = 1; if (!e) return; const o = off(e, d); if (!o) { if (!e.ot_eligible) r.ot_min = 0; return; }
      if (+r.worked_min > 0 && r.status !== "A") { r.ot_min = r.worked_min; if (r.status === "HD") r.status = "P"; r.remarks = (o === "H" ? "Worked on holiday: " + hol[d] : "Worked on weekly off") + " (all hours are overtime)"; }
      else if (r.status === "A" || r.status === "MP" && !(+r.worked_min > 0) && !r.in_at) { r.status = o; r.ot_min = 0; r.late_min = 0; r.remarks = o === "H" ? "Holiday: " + hol[d] : null; }
    });
    if (from && to) {                                                                                       // every person has the holiday / weekly off marked, even where nothing was recorded
      const t = ctx.today, last = to > t ? t : to;
      (ctx.employees || []).forEach((e) => { for (let d = from; d <= last; d = addDays(d, 1)) { const o = off(e, d); if (!o || have[e.id + "|" + d]) continue; if (e.doj && d < String(e.doj).slice(0, 10)) continue; if (e.dol && d > String(e.dol).slice(0, 10)) continue; if (e.status === "left" && !e.dol) continue; (A.attendance = A.attendance || []).push({ employee_id: e.id, work_date: d, status: o, in_at: null, out_at: null, worked_min: 0, ot_min: 0, late_min: 0, early_min: 0, source: "rule", remarks: o === "H" ? "Holiday: " + hol[d] : null, _syn: true }); } });
    }
    return A;
  }

  /* ---------- month summary of one employee from attendance rows ---------- */
  function summary(emp, rows, period, leaveTypes) {
    const days = monthDays(period), { from, to } = monthRange(period);
    const paidCode = {}; (leaveTypes || []).forEach((t) => { paidCode[t.code] = t.paid !== false; });
    const by = {}; rows.forEach((r) => { if (r.employee_id === emp.id) by[String(r.work_date).slice(0, 10)] = r; });
    const o = { days, present: 0, hd: 0, wo: 0, h: 0, paid_leave: 0, unpaid_leave: 0, absent: 0, missed: 0, unrecorded: 0, outside: 0, paid_days: 0, lop_days: 0, ot_min: 0, late_count: 0, late_min: 0 };
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const outside = (emp.doj && d < String(emp.doj).slice(0, 10)) || (emp.dol && d > String(emp.dol).slice(0, 10));
      if (outside) { o.outside++; continue; }
      const r = by[d];
      if (!r) { o.unrecorded++; continue; }
      o.ot_min += num(r.ot_min); if (num(r.late_min) > 0) { o.late_count++; o.late_min += num(r.late_min); }
      switch (r.status) {
        case "P": o.present++; o.paid_days += 1; break;
        case "HD": o.hd++; o.paid_days += 0.5; if (r.leave_code && paidCode[r.leave_code] !== false) { o.paid_leave += 0.5; o.paid_days += 0.5; } break;
        case "WO": o.wo++; o.paid_days += 1; break;
        case "H": o.h++; o.paid_days += 1; break;
        case "L": o.paid_leave++; o.paid_days += 1; break;
        case "U": o.unpaid_leave++; break;
        case "MP": o.missed++; break;
        default: o.absent++;
      }
    }
    o.lop_days = r2(days - o.outside - o.paid_days);
    o.paid_days = r2(o.paid_days);
    return o;
  }

  /* ---------- pay of one employee for one month ---------- */
  function payOf(emp, sum, period, settings, method) {
    const m = method || (settings && settings.pay_method);
    if (m === "excel" || m === "statutory") return payEsbee(emp, sum, period, cfg(settings), m);
    const s = cfg(settings), md = s.month_days_mode === "calendar" ? monthDays(period) : Math.max(1, num(s.month_days_mode, 30));
    const daily = emp.pay_type === "daily", fixed = emp.pay_type === "fixed";
    const full = { basic: num(emp.basic), hra: num(emp.hra), special: num(emp.special), other: num(emp.other_allow) };
    const grossMonthly = full.basic + full.hra + full.special + full.other;
    const f = fixed ? 1 : daily ? sum.paid_days : sum.paid_days / md;
    const earn = (name, code, v) => ({ code, name, amount: r2(v * f) });
    const earnings = [earn("Basic", "BASIC", full.basic), earn("House rent allowance", "HRA", full.hra), earn("Special allowance", "SPL", full.special), earn("Other allowance", "OTH", full.other)].filter((x) => x.amount !== 0 || x.code === "BASIC");
    let otHours = 0, otPay = 0;
    if (emp.ot_eligible && sum.ot_min > 0) {
      otHours = r2(sum.ot_min / 60);
      const hpd = num(emp.hours_per_day) > 0 ? num(emp.hours_per_day) : s.ot_hours_per_day, rate = s.ot_basis === "gross" ? grossMonthly : full.basic;
      const div = s.ot_day_divisor === "calendar" ? md : num(s.ot_day_divisor, 26);
      const hourly = daily ? rate / hpd : rate / div / hpd;
      otPay = r2(otHours * hourly * s.ot_multiplier);
      earnings.push({ code: "OT", name: "Overtime", amount: otPay });
    }
    const bonusOn = emp.bonus_eligible && num(s.bonus_amount) > 0 && sum.paid_days >= sum.days - sum.outside - num(s.bonus_max_short);
    if (bonusOn) earnings.push({ code: "BONUS", name: "Attendance bonus", amount: r2(s.bonus_amount) });
    const earnedBasic = earnings.find((x) => x.code === "BASIC").amount;
    const gross = r2(earnings.reduce((a, x) => a + x.amount, 0));
    const deductions = [], info = { month_days: md, gross_monthly: r2(grossMonthly) };
    if (emp.pf && s.pf_enabled !== false) {
      const wage = Math.min(earnedBasic, s.pf_wage_cap), ee = Math.round(wage * s.pf_rate / 100), eps = Math.round(wage * s.eps_rate / 100);
      deductions.push({ code: "PF", name: "Provident fund", amount: ee });
      Object.assign(info, { pf_wage: wage, er_eps: eps, er_epf: Math.round(wage * s.pf_rate / 100) - eps, er_admin: Math.round(wage * s.pf_admin_rate / 100), er_edli: Math.round(wage * s.edli_rate / 100) });
    }
    if (emp.esi && s.esi_enabled !== false && grossMonthly <= s.esi_limit && gross > 0) {
      const ee = Math.ceil(gross * s.esi_emp_rate / 100 - 1e-9), er = Math.ceil(gross * s.esi_er_rate / 100 - 1e-9);
      deductions.push({ code: "ESI", name: "Employee state insurance", amount: ee }); Object.assign(info, { esi_wage: gross, er_esi: er });
    }
    if (emp.pt && s.pt_enabled !== false) {
      const slabs = (s.pt_slabs || []).slice().sort((a, b) => num(a.from) - num(b.from)); let pt = 0;
      slabs.forEach((x) => { if (grossMonthly >= num(x.from)) pt = num(x.amount); });
      if (pt > 0) deductions.push({ code: "PT", name: "Professional tax", amount: pt });
    }
    const deduct = r2(deductions.reduce((a, x) => a + x.amount, 0));
    if (s.round_net) info.round_off = r2(Math.round(gross - deduct) - (gross - deduct));
    Object.assign(info, { present: sum.present, half_days: sum.hd, weekly_off: sum.wo, holidays: sum.h, paid_leave: sum.paid_leave, unpaid_leave: sum.unpaid_leave, absent: sum.absent, missed_punch: sum.missed, unrecorded: sum.unrecorded, late_count: sum.late_count });
    return { employee_id: emp.id, emp_code: emp.emp_code, emp_name: emp.name, department: emp.department || null, designation: emp.designation || null,
      paid_days: sum.paid_days, lop_days: sum.lop_days, ot_hours: otHours, earnings, deductions, gross, deduct, net: s.round_net ? Math.round(gross - deduct) : r2(gross - deduct), info };
  }

  /* ---------- Esbee salary sheet method ("excel") and the same method corrected to the statutory rules ("statutory") ----------
     Heads per employee: basic = Basic + DA, hra, special = special allowance, other_allow; emp.pay_heads: conv (conveyance, CA), perf (performance incentive),
     bonus (monthly bonus), ot_rate (₹ per OT hour), adv (salary advance recovered per month), pb (production bonus per month, PB1+PB2+PB3), vpf (false = no voluntary PF).
     excel     = exactly as the Esbee "Wages & Salary" workbook: every head pro-rated by pay days / calendar days and rounded to the rupee; overtime up to
                 ot_cap hours (25) paid as overtime with ESI 0.75 %, hours above the cap paid as "Travel & conveyance" (no ESI); PF 12 % of (gross − HRA − bonus)
                 up to ₹25,000 + VPF above it; ESI 0.75 % of (gross − CA) when the fixed (gross − CA) is up to ₹21,000; PT ₹200 when the earned gross is ₹25,000 or more.
     statutory = the same sheet corrected: all overtime hours paid as overtime at least twice the ordinary rate (Basic + DA ÷ 26 ÷ 8 × 2, Factories Act s.59),
                 ESI on all wages incl. overtime and production bonus (ESI Act s.2(22)), PT on the whole month's wages, minimum-wage and overtime-hour warnings. */
  function payEsbee(emp, sum, period, s, mode) {
    const md = monthDays(period), ph = emp.pay_heads || {}, R = Math.round, pd = num(sum.paid_days), f = pd / md, corrected = mode === "statutory";
    const fix = { BASIC: num(emp.basic), HRA: num(emp.hra), CA: num(ph.conv), PI: num(ph.perf), BON: num(ph.bonus), SPL: num(emp.special), OTH: num(emp.other_allow) };
    const NAMES = { BASIC: "Basic + DA", HRA: "House rent allowance", CA: "Conveyance allowance", PI: "Performance incentive", BON: "Bonus", SPL: "Special allowance", OTH: "Other allowance" };
    const earnings = Object.keys(fix).map((k) => ({ code: k, name: NAMES[k], amount: R(fix[k] * f) })).filter((x) => x.amount !== 0 || x.code === "BASIC");
    const e = (c) => (earnings.find((x) => x.code === c) || {}).amount || 0;
    const fixedGross = Object.values(fix).reduce((a, x) => a + x, 0), earned = earnings.reduce((a, x) => a + x.amount, 0);
    const otH = r2(num(sum.ot_min) / 60), cap = num(s.ot_cap_hours, 25), stdRate = r2((fix.BASIC / num(s.ot_day_divisor, 26) / num(s.ot_hours_per_day, 8)) * num(s.ot_multiplier, 2));
    const rate = corrected ? Math.max(num(ph.ot_rate), stdRate) : num(ph.ot_rate) || stdRate;
    const otPaidH = !emp.ot_eligible ? 0 : corrected ? otH : Math.min(otH, cap), trvH = !emp.ot_eligible || corrected ? 0 : r2(otH - otPaidH);
    const otAmt = R(otPaidH * rate), trv = R(trvH * rate);
    if (otAmt) earnings.push({ code: "OT", name: "Overtime", amount: otAmt });
    if (trv) earnings.push({ code: "TRV", name: "Travel & conveyance", amount: trv });
    const pbDays = r2(Math.max(0, pd - num(sum.paid_leave))), pb = num(ph.pb) ? r2(num(ph.pb) / md * pbDays) : 0;
    if (pb) earnings.push({ code: "PB", name: "Production bonus", amount: pb });
    const gross = r2(earnings.reduce((a, x) => a + x.amount, 0)), deductions = [];
    const info = { method: mode, month_days: md, gross_monthly: r2(fixedGross), earned_salary: earned, ot_hours_total: otH, ot_rate: rate, ot_rate_statutory: stdRate, ot_paid_hours: otPaidH, travel_hours: trvH, pb_days: pbDays };
    const esiOn = emp.esi && s.esi_enabled !== false && fixedGross - fix.CA <= num(s.esi_limit, 21000);
    if (esiOn) {
      if (corrected) { const w = earned - e("CA") + otAmt + pb, ee = Math.ceil(w * 0.0075 - 1e-9); if (ee) deductions.push({ code: "ESI", name: "ESI 0.75 % (wages incl. overtime and bonus)", amount: ee }); Object.assign(info, { esi_wage: r2(w), er_esi: Math.ceil(w * 0.0325 - 1e-9) }); }
      else {
        const w = earned - e("CA"), ee = w < num(s.esi_limit, 21000) ? R(w * 0.0075) : 0, eo = R(otAmt * 0.0075);
        if (ee) deductions.push({ code: "ESI", name: "ESI 0.75 % on (gross − CA)", amount: ee });
        if (eo) deductions.push({ code: "ESIOT", name: "ESI on overtime", amount: eo });
        Object.assign(info, { esi_wage: r2(w + otAmt), er_esi: Math.ceil((w + otAmt) * 0.0325 - 1e-9) });
      }
    }
    if (emp.pf && s.pf_enabled !== false) {
      const pfw = earned - e("HRA") - e("BON"), cap25 = num(s.pf_sheet_cap, 25000), pf = R(Math.min(pfw, cap25) * 0.12), vpf = ph.vpf === false || pfw < cap25 ? 0 : R(pfw * 0.12 - cap25 * 0.12);
      if (pf) deductions.push({ code: "PF", name: "Provident fund 12 %", amount: pf });
      if (vpf) deductions.push({ code: "VPF", name: "Voluntary PF", amount: vpf });
      const cw = Math.min(pfw, num(s.pf_wage_cap, 15000)), eps = R(cw * 0.0833);
      Object.assign(info, { pf_wage: pfw, er_eps: eps, er_epf: R(Math.min(pfw, cap25) * 0.12) - eps, er_admin: R(cw * 0.005), er_edli: R(cw * 0.005) });
    }
    const ptBase = corrected ? gross : earned;
    if (emp.pt && s.pt_enabled !== false && ptBase >= num(s.pt_from, 25000)) deductions.push({ code: "PT", name: "Professional tax", amount: num(s.pt_amount, 200) });
    if (num(ph.adv)) deductions.push({ code: "ADV", name: "Salary advance", amount: num(ph.adv) });
    const deduct = r2(deductions.reduce((a, x) => a + x.amount, 0)), warn = [];
    if (corrected) {
      const mw = num(s.min_wage, 25714.07); if (mw && fix.BASIC < mw) warn.push("Basic + DA ₹" + fix.BASIC + " is below the minimum wage ₹" + mw);
      const lim = num(s.ot_month_limit, 48); if (otH > lim) warn.push("Overtime " + otH + " h is above " + lim + " h a month");
    } else if (trvH) warn.push(trvH + " overtime hours paid as travel & conveyance");
    if (warn.length) info.warnings = warn;
    Object.assign(info, { present: sum.present, half_days: sum.hd, weekly_off: sum.wo, holidays: sum.h, paid_leave: sum.paid_leave, unpaid_leave: sum.unpaid_leave, absent: sum.absent, missed_punch: sum.missed, unrecorded: sum.unrecorded, late_count: sum.late_count });
    return { employee_id: emp.id, emp_code: emp.emp_code, emp_name: emp.name, department: emp.department || null, designation: emp.designation || null,
      paid_days: pd, lop_days: sum.lop_days, ot_hours: otH, earnings, deductions, gross, deduct, net: r2(gross - deduct), info };
  }

  /* totals of a payslip list */
  function totals(slips) {
    return { employees: slips.length, gross: r2(slips.reduce((a, x) => a + num(x.gross), 0)), deduct: r2(slips.reduce((a, x) => a + num(x.deduct), 0)), net: r2(slips.reduce((a, x) => a + num(x.net), 0)) };
  }
  /* after a payslip line is changed by hand */
  function reslip(sl) {
    sl.gross = r2((sl.earnings || []).reduce((a, x) => a + num(x.amount), 0)); sl.deduct = r2((sl.deductions || []).reduce((a, x) => a + num(x.amount), 0)); sl.net = r2(sl.gross - sl.deduct); if (sl.info && sl.info.round_off != null) { sl.info.round_off = r2(Math.round(sl.net) - sl.net); sl.net = Math.round(sl.net); } return sl;
  }

  /* ---------- reading a file exported from a machine (CSV / TXT / DAT) ---------- */
  function splitLine(line, d) {
    if (d === ",") { const out = []; let cur = "", q = false; for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (c === "," && !q) { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out.map((x) => x.trim()); }
    return line.split(d).map((x) => x.trim()).filter((x, i, a) => !(x === "" && i === a.length - 1));
  }
  function parseDate(str) {                                                                             // 2026-10-14 | 14/10/2026 | 14-10-2026 | 14-Oct-2026 | 10/14/2026 (never guessed: day first)
    str = String(str || "").trim(); let m;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(str))) return `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`;
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(str))) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
    if ((m = /^(\d{1,2})[-/ ]([A-Za-z]{3})[a-z]*[-/ ](\d{2,4})/.exec(str))) { const mi = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(m[2].toLowerCase()); if (mi >= 0) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${String(mi + 1).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`; }
    return null;
  }
  function parseTime(str) {
    const m = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?/.exec(String(str || "")); if (!m) return null;
    let h = +m[1]; if (m[4]) { const pm = /p/i.test(m[4]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
    return `${String(h).padStart(2, "0")}:${m[2]}:${m[3] || "00"}`;
  }
  /* -> {rows:[{bio_id,time,verify,direction}], bad:n, lines:n, format} */
  function parsePunchFile(text) {
    const lines = String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean); const rows = []; let bad = 0;
    if (!lines.length) return { rows, bad, lines: 0, format: "" };
    const d = lines[0].includes("\t") ? "\t" : lines[0].includes(";") ? ";" : lines[0].includes(",") ? "," : null;
    const head = splitLine(lines[0], d || /\s+/).map((x) => x.toLowerCase()); const hasHead = head.some((x) => /[a-z]{3,}/.test(x)) && !head.some((x) => parseDate(x));
    let idc = 0, dtc = -1, dc = -1, tc = -1, dirc = -1, vc = -1;
    if (hasHead) head.forEach((h, i) => { if (/^(id|pin|user ?id|userid|emp.*(id|code|no)|enroll.*|badge.*|bio.*|person.*id|card.*no)$/.test(h) || (/(id|code|no)$/.test(h) && idc === 0 && i < 3 && !/date|time/.test(h))) { if (!/name/.test(h)) idc = i; } else if (/^(date ?time|datetime|timestamp|punch ?time|punch ?date ?time|check ?time)$/.test(h)) dtc = i; else if (/^(date|punch ?date|att.*date)$/.test(h)) dc = i; else if (/^time$|punch ?time|^in ?time$/.test(h)) tc = i; else if (/dir|state|status|in.?out|punch ?type/.test(h)) dirc = i; else if (/verif|mode|method|type/.test(h)) vc = i; });
    (hasHead ? lines.slice(1) : lines).forEach((line) => {
      const f = splitLine(line, d || /\s+/); let id, date, time, dir = null, ver = "other";
      if (hasHead) {
        id = f[idc]; if (dtc >= 0) { date = parseDate(f[dtc]); time = parseTime(f[dtc]); } else { date = parseDate(f[dc]); time = parseTime(f[tc]); }
        if (dirc >= 0) dir = dirOf(f[dirc]); if (vc >= 0) ver = verOf(f[vc]);
      } else {                                                                                          // headerless (ZKTeco .dat): id, date time, status, verify ...
        id = f[0]; const joined = f.slice(1, 3).join(" "); date = parseDate(f[1]); time = parseTime(f[1]);
        let rest = f.slice(2);
        if (date && !/\d:\d/.test(String(f[1]))) { time = parseTime(f[2]); rest = f.slice(3); }
        else if (!date) { date = parseDate(joined); time = parseTime(joined); }
        dir = dirOf(rest[0]); ver = verOf(rest[1]);
      }
      if (!id || !date || !time) { bad++; return; }
      rows.push({ bio_id: String(id).trim(), time: `${date} ${time}`, verify: ver, direction: dir });
    });
    return { rows, bad, lines: lines.length - (hasHead ? 1 : 0), format: hasHead ? "with column names" : "machine log (no column names)" };
  }
  function dirOf(v) { v = String(v == null ? "" : v).trim().toLowerCase(); if (v === "0" || v === "i" || /^(in|check ?in|c\/in|entry|enter)/.test(v)) return "in"; if (v === "1" || v === "o" || /^(out|check ?out|c\/out|exit)/.test(v)) return "out"; return null; }
  function verOf(v) { v = String(v == null ? "" : v).trim().toLowerCase(); if (v === "1" || /finger|fp/.test(v)) return "finger"; if (/^(15|16|17|18)$/.test(v) || /face/.test(v)) return "face"; if (/^(2|3|4)$/.test(v) || /card|rf/.test(v)) return "card"; if (v === "0" || /pass|pw|pin/.test(v)) return "password"; if (v === "25" || /palm/.test(v)) return "palm"; return "other"; }

  const api = { DEFAULTS, cfg, r2, local, dnum, dstr, addDays, dow, monthDays, monthRange, rel, clock, hhmm, workDateOf, dayRow, buildAttendance, holFix, summary, payOf, payEsbee, totals, reslip, parsePunchFile, parseDate, parseTime, DEFAULT_SHIFT };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.HRMCalc = api;
})(typeof window !== "undefined" ? window : globalThis);
