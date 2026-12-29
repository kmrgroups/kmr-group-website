/* HRM & Payroll - screens. Data calls are kmr_hrms_* (database) or hrm-demo.js (?demo=1).
   Attendance and pay are worked out by hrm-calc.js in the browser and stored by the database. */
(function () {
  "use strict";
  const { $, esc, iso, today, fmt, say } = QP, C = window.HRMCalc;
  /* every database call goes through here: a write clears the short-lived caches so the screens never show stale numbers */
  const call = (name, args) => { if (!/(_get|_load|_leaves)$/.test(name)) { S.attC = null; S.loadAt = 0; } return QP.call(name, args); };
  const S = { load: null, att: null, month: "", payPeriod: "", devFrom: "", devTo: "", leaveYear: "", leaves: null, pay: null };
  const ed = () => QP.canEdit, money = () => !!(S.load && S.load.money), hasF = (k) => !window.KMRLock || KMRLock.has(k), isAdmin = () => QP.ctx && QP.ctx.role === "admin";
  const cfg = () => C.cfg(S.load && S.load.settings), tz = () => cfg().tz;
  const open = (h) => { $("#mb").innerHTML = h; $("#m").classList.add("on"); }, closeM = () => $("#m").classList.remove("on");
  $("#m").addEventListener("click", (e) => { if (e.target.id === "m") closeM(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeM(); });
  const V = (id) => { const e = $("#" + id); return e ? (e.type === "checkbox" ? e.checked : e.value) : ""; };
  const opts = (arr, sel) => arr.map((x) => (Array.isArray(x) ? `<option value="${esc(x[0])}"${String(x[0]) === String(sel) ? " selected" : ""}>${esc(x[1])}</option>` : `<option${x === sel ? " selected" : ""}>${esc(x)}</option>`)).join("");
  const rs = (n) => Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rs0 = (n) => Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });
  const tm = (t) => (t ? C.clock(C.local(t, tz()).min) : "");
  const dtm = (t) => (t ? fmt(C.local(t, tz()).date) + " " + tm(t) : "—");
  const ago = (t) => { if (!t) return "never"; const m = Math.round((Date.now() - new Date(t)) / 6e4); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " days ago"; };
  const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const perName = (p) => MON[+p.slice(5, 7) - 1] + " " + p.slice(0, 4);
  const ST = { P: "Present", HD: "Half day", A: "Absent", L: "Paid leave", U: "Unpaid leave", WO: "Weekly off", H: "Holiday", MP: "Missed punch" };
  const stChip = (s) => `<span class="chip s-${s}" style="background:none"><span class="s-${s}" style="padding:2px 9px;border-radius:99px;font-weight:700;font-size:11px">${esc(ST[s] || s)}</span></span>`;
  const hashGo = () => { const m = location.hash.match(/go=([a-z]+)/); return m ? m[1] : "std"; };
  const empName = (id) => { const e = ((S.load || {}).employees || []).find((x) => x.id === id); return e ? e.name : ""; };
  const SHIFT_FULL = { GS: "General Shift", MS: "Morning Shift", NS: "Night Shift", SS: "Second Shift (afternoon)", SG: "Staff General Shift", FS: "First Shift" };
  const shiftFull = (n) => (SHIFT_FULL[String(n || "").toUpperCase()] ? n + " = " + SHIFT_FULL[String(n).toUpperCase()] : n);
  const shiftOf = (e) => ((S.load || {}).shifts || []).find((s) => s.id === e.shift_id);
  const yes = (v) => /^(y|yes|true|1|x)$/i.test(String(v || "").trim());
  const dl = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: type || "text/plain" })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const csvCell = (v) => { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  function parseCsv(text) {                                                                           // quoted fields, commas or tabs
    const first = String(text || "").split(/\r?\n/)[0] || "", d = first.includes("\t") ? "\t" : ",", out = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) { const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === d) { row.push(cur); cur = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some((x) => x.trim() !== "")) out.push(row); row = []; } else cur += c; }
    row.push(cur); if (row.some((x) => x.trim() !== "")) out.push(row); return out.map((r) => r.map((x) => x.trim()));
  }
  const pickFile = (accept, cb) => { const i = document.createElement("input"); i.type = "file"; i.accept = accept; i.onchange = () => { const f = i.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => cb(String(r.result), f.name); r.readAsText(f); }; i.click(); };
  /* HH:MM on a date in the company's time zone -> the instant */
  function atLocal(date, hhmm) {
    const m = C.hhmm(hhmm); if (m == null) return null; let t = Date.parse(date + "T00:00:00Z") + m * 6e4;
    for (let i = 0; i < 3; i++) { const l = C.local(t, tz()), diff = (C.dnum(date) - C.dnum(l.date)) * 1440 + (m - l.min); if (!diff) break; t += diff * 6e4; }
    return new Date(t).toISOString();
  }
  const words = (n) => {                                                                                // Indian numbering
    const a = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"], b = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
    const two = (x) => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? " " + a[x % 10] : "")), three = (x) => (x >= 100 ? a[Math.floor(x / 100)] + " hundred" + (x % 100 ? " " + two(x % 100) : "") : two(x));
    n = Math.round(n); if (n <= 0) return "zero"; const parts = []; const cr = Math.floor(n / 1e7), lk = Math.floor((n % 1e7) / 1e5), th = Math.floor((n % 1e5) / 1e3), rest = n % 1e3;
    if (cr) parts.push(three(cr) + " crore"); if (lk) parts.push(two(lk) + " lakh"); if (th) parts.push(two(th) + " thousand"); if (rest) parts.push(three(rest)); return parts.join(" ");
  };

  async function loadAll() { if (S.load && S.loadAt && Date.now() - S.loadAt < 20000) return; S.load = await call("kmr_hrms_load"); S.loadAt = Date.now(); }
  const tabsSetup = () => { ["pay", "loans"].forEach((k) => { const t = document.querySelector('.tab[data-t="' + k + '"]'); if (t) t.style.display = money() ? "" : "none"; }); };
  const activeEmps = () => S.load.employees.filter((e) => e.status === "active");
  /* people who stopped punching are Inactive automatically (and Active again when they punch); payroll and attendance sheets keep them only for months in which they worked */
  const wasHere = (e, rows) => e.status !== "inactive" || rows.some((r) => r.employee_id === e.id && ["P", "HD", "MP", "L"].includes(r.status));

  /* ================= router ================= */
  const SECTIONS = ["std", "dash", "emp", "inact", "att", "ros", "hrs", "reg", "rev", "pres", "dev", "leave", "pay", "loans", "setup", "comp", "resp"];
  async function route() {
    let go = hashGo();
    if (window.KMRLock && KMRLock.locked(go)) { KMRLock.dialog(go); go = "std"; history.replaceState(null, "", location.pathname + location.search + "#go=std"); }
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.dataset.t === go));
    SECTIONS.forEach((s) => $("#" + s).classList.toggle("hide", s !== go));
    if (go === "std") { KMRStd.draw($("#std"), "hrms"); return; }
    if (go === "comp" || go === "resp") { try { await QMSRec.draw($("#" + go), go === "comp" ? HRMCOMP : HRMRESP); } catch (e) { say(e.message); } return; }
    try {
      await loadAll(); tabsSetup(); await autoHolidays();
      if ((go === "pay" || go === "loans") && !money()) { say("Salary and payroll are shown only to the people allowed by the developer."); return; }
      ({ dash: drawDash, emp: drawEmp, inact: drawInact, att: drawAtt, ros: drawRos, hrs: drawHrs, reg: drawReg, rev: drawRev, pres: drawPres, dev: drawDev, leave: drawLeave, pay: drawPay, loans: drawLoans, setup: drawSetup })[go]();
    } catch (e) { say(e.message); }
  }
  document.addEventListener("click", (e) => { const a = e.target.closest('a[href^="#go="]'); if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); history.replaceState(null, "", location.pathname + location.search + a.getAttribute("href")); route(); window.scrollTo(0, 0); });
  window.addEventListener("hashchange", route);
  const refresh = () => route();

  /* attendance worked out live from punches (for today's view, month previews and payroll) */
  async function getAtt(from, to) {
    const key = from + "|" + to;
    if (S.attC && S.attC.k === key && Date.now() - S.attC.t < 45000) { S.att = S.attC.A; return S.attC.A; }                  // same month again within 45 s: no new download
    const [A, ro] = await Promise.all([call("kmr_hrms_att_get", { p_from: from, p_to: to }), call("kmr_hrms_roster_get", { p_from: from, p_to: to }).catch(() => [])]);   // both downloads at the same time
    A.roster = ro || [];                                                                                                     // the shift roster (rotating shifts); none yet = everyone on their own shift
    holFix(A); S.att = A; S.attC = { k: key, t: Date.now(), A }; return A;
  }
  /* holidays from Setup are applied to every month by themselves: a day marked absent on a holiday (for example by the machine report, which does not know the company holidays) counts as a holiday */
  function holFix(A, from, to) {
    const L = S.load || {};
    return C.holFix(A, { employees: L.employees, shifts: L.shifts, holidays: L.holidays, roster: (S.att || A || {}).roster || A.roster || [], today: L.today, shiftOf }, from, to);
  }
  function buildFrom(A, from, to) {
    const L = S.load, leaves = (A.leaves || []);
    return C.buildAttendance({ employees: L.employees, shifts: L.shifts, holidays: L.holidays, leaves, permissions: A.permissions || [], punches: A.punches, existing: A.attendance, roster: A.roster || [] }, from, to, L.settings, L.today);
  }
  const merge = (A, built) => { const have = {}; A.attendance.forEach((r) => { have[r.employee_id + "|" + String(r.work_date).slice(0, 10)] = r; }); const out = A.attendance.slice(); built.forEach((r) => { if (!have[r.employee_id + "|" + r.work_date]) out.push(r); }); return out; };

  /* ================= dashboard ================= */
  async function todayBlock(el) {
    const L = S.load, t = L.today, emps = activeEmps();
    let rows = [], unknown = {}, A = null;
    if (hasF("hrms.attendance")) {
      try { A = await getAtt(C.addDays(t, -1), t); const b = buildFrom(A, C.addDays(t, -1), t); unknown = b.unknown; rows = merge(A, b.rows).filter((r) => r.work_date === t); } catch (e) { say(e.message); }
    }
    const by = {}; rows.forEach((r) => { by[r.employee_id] = r; });
    const notIn = (r) => !r || (r.status === "A" && r.source === "rule");
    const pres = emps.filter((e) => by[e.id] && ["P", "HD", "MP"].includes(by[e.id].status)), late = pres.filter((e) => by[e.id].late_min > 0), onl = emps.filter((e) => by[e.id] && ["L", "U"].includes(by[e.id].status)), off = emps.filter((e) => by[e.id] && ["WO", "H"].includes(by[e.id].status));
    const dev = L.devices, online = dev.filter((d) => d.enabled && d.last_seen && Date.now() - new Date(d.last_seen) < 15 * 6e4);
    const pend = S.leaves ? S.leaves.filter((l) => l.status === "Pending").length : null;
    const alerts = [];
    const noBio = emps.filter((e) => !e.bio_id); if (dev.length && noBio.length) alerts.push(`${noBio.length} employee(s) have no Biometric ID, so their punches cannot be matched: ${noBio.slice(0, 5).map((e) => esc(e.name)).join(", ")}${noBio.length > 5 ? "…" : ""}. <a href="#go=emp">Employees</a>`);
    const uk = Object.keys(unknown); if (uk.length) alerts.push(`Punches from ID ${uk.slice(0, 6).map(esc).join(", ")}${uk.length > 6 ? "…" : ""} do not match any employee. Set the Biometric ID on the person, or delete those punches. <a href="#go=dev">Machines</a>`);
    const noShift = emps.filter((e) => !e.shift_id); if (noShift.length) alerts.push(`${noShift.length} employee(s) have no shift; the first active shift is used for them.`);
    dev.filter((d) => d.enabled && d.protocol !== "file" && (!d.last_seen || Date.now() - new Date(d.last_seen) > 24 * 36e5)).forEach((d) => alerts.push(`Machine “${esc(d.name)}” has not been heard from ${d.last_seen ? "since " + ago(d.last_seen) : "yet"}. <a href="#go=dev">Check the connection</a>`));
    el.innerHTML = `<div class="kpis">
      <div class="kpi"><b>${emps.length}</b><span>Active employees</span></div>
      <div class="kpi" style="--c:var(--g)"><b>${hasF("hrms.attendance") ? pres.length : "—"}</b><span>In today</span></div>
      <div class="kpi" style="--c:var(--a)"><b>${hasF("hrms.attendance") ? late.length : "—"}</b><span>Late today</span></div>
      <div class="kpi" style="--c:var(--r)"><b>${hasF("hrms.attendance") ? emps.filter((e) => notIn(by[e.id]) && !off.includes(e)).length - onl.filter((e) => notIn(by[e.id])).length : "—"}</b><span>Not in yet / absent</span></div>
      <div class="kpi" style="--c:#2563eb"><b>${onl.length}</b><span>On leave</span></div>
      <div class="kpi" style="--c:#0d9488"><b>${hasF("hrms.biometric-machines") ? online.length + " / " + dev.length : "—"}</b><span>Machines online</span></div></div>
      ${alerts.length ? `<div class="guide">${alerts.map((a) => `<div>⚠ ${a}</div>`).join("")}</div>` : ""}
      ${off.length === emps.length && emps.length ? `<div class="empty">Today (${fmt(t)}) is a weekly off or holiday.</div>` : ""}
      ${emps.length ? (hasF("hrms.attendance") ? `<h3 style="margin:10px 0 6px">Today · ${fmt(t)}</h3><table><thead><tr><th>Employee</th><th>Shift</th><th>In</th><th>Out</th><th>Late (min)</th><th>Status</th></tr></thead><tbody>${emps.map((e) => { const r = by[e.id], s = shiftOf(e); return `<tr><td>${esc(e.name)}<div class="mut">${esc(e.emp_code)} · ${esc(e.department || "")}</div></td><td>${esc(s ? s.name : "—")}</td><td>${tm(r && r.in_at) || "—"}</td><td>${tm(r && r.out_at) || "—"}</td><td class="num">${r && r.late_min ? `<span class="late">${r.late_min}</span>` : ""}</td><td>${r ? (notIn(r) ? '<span class="mut">Not in yet</span>' : stChip(r.status)) : "—"}</td></tr>`; }).join("")}</tbody></table>` : `<div class="lock">Attendance is not part of your plan.</div>`)
        : `<div class="empty">No employees yet.<br>Add them in <a href="#go=emp">Employees</a>, set the shifts in <a href="#go=setup">Setup</a>, and connect the machines in <a href="#go=dev">Machines</a>.</div>`}`;
    if (hasF("hrms.leave") && pend == null) { try { S.leaves = await call("kmr_hrms_leaves", { p_year: +t.slice(0, 4) }); const n = S.leaves.filter((l) => l.status === "Pending").length; if (n) el.insertAdjacentHTML("afterbegin", `<div class="guide">⏳ ${n} leave request(s) are waiting for a decision. <a href="#go=leave">Leave</a></div>`); } catch (e) { /* ignore */ } }
  }

  /* the dashboard: any month, a year's trend, everyone or one person; today's live view below */
  const inSvc = (e, d) => (!e.doj || String(e.doj).slice(0, 10) <= d) && (e.status !== "left" ? (!e.dol || String(e.dol).slice(0, 10) >= d) : !!(e.dol && String(e.dol).slice(0, 10) >= d));
  async function dashLoad(force) {
    const y = S.dm.slice(0, 4); if (!force && S.dc && S.dc.year === y) return;
    const [raw, kpi] = await Promise.all([call("kmr_hrms_att_lite", { p_from: y + "-01-01", p_to: y + "-12-31" }), money() ? call("kmr_hrms_kpi", { p_year: +y }).catch(() => null) : Promise.resolve(null)]);
    const A = holFix({ attendance: (raw || []).map((a) => ({ employee_id: a[0], work_date: String(a[1]).slice(0, 10), status: a[2], ot_min: a[3], late_min: a[4], leave_code: a[5], worked_min: a[6], in_at: a[7], remarks: a[8], out_at: a[9] })) });
    const idx = {}, months = {}; A.attendance.forEach((r) => { (idx[r.employee_id] = idx[r.employee_id] || []).push(r); months[String(r.work_date).slice(0, 7)] = 1; });
    S.dc = { year: y, idx, months, kpi };
  }
  function dashStats(per, pick) {
    const L = S.load, { from, to } = C.monthRange(per), prev = C.addDays(from, -1), cost = money();
    const emps = L.employees.filter((e) => pick(e) && (inSvc(e, from) || inSvc(e, to)));
    const o = { per, has: !!S.dc.months[per], head: emps.filter((e) => inSvc(e, to)).length, start: L.employees.filter((e) => pick(e) && inSvc(e, prev)).length, join: 0, left: 0, att: 0, exp: 0, absent: 0, late: 0, otH: 0, cost: 0, otCost: 0, noPay: 0, list: [] };
    emps.forEach((e) => {
      if (e.doj && String(e.doj).slice(0, 10) >= from && String(e.doj).slice(0, 10) <= to) o.join++;
      if (e.status === "left" && e.dol && String(e.dol).slice(0, 10) >= from && String(e.dol).slice(0, 10) <= to) o.left++;
      if (!o.has) return;
      const sm = C.summary(e, S.dc.idx[e.id] || [], per, L.leave_types), att = sm.present + sm.hd * 0.5, exp = to > L.today ? sm.present + sm.hd + sm.absent + sm.missed + (sm.paid_leave || 0) + (sm.unpaid_leave || 0) : Math.max(0, sm.days - sm.outside - sm.wo - sm.h), r = { e, sm, att, exp, otH: sm.ot_min / 60, cost: 0, otCost: 0 };
      o.att += att; o.exp += exp; o.absent += sm.absent + sm.missed; o.late += sm.late_count; o.otH += r.otH;
      if (cost) { const sl = C.payOf(e, sm, per, L.settings), i = sl.info || {}; r.cost = sl.gross + (i.er_eps || 0) + (i.er_epf || 0) + (i.er_admin || 0) + (i.er_edli || 0) + (i.er_esi || 0); r.otCost = (sl.earnings.find((x) => x.code === "OT") || {}).amount || 0; if (!sl.gross && sm.paid_days) o.noPay++; o.cost += r.cost; o.otCost += r.otCost; }
      o.list.push(r);
    });
    o.pct = o.has && o.exp ? Math.min(100, (o.att / o.exp) * 100) : null;
    o.attr = (o.start + o.head) ? (o.left / ((o.start + o.head) / 2)) * 100 : null;
    return o;
  }
  function dashChart(title, vals, f, color, cur) {
    const W = 360, H = 200, pt = 22, pb = 26, mx = Math.max(0, ...vals.filter((v) => v != null)) || 1, bw = W / 12;
    return `<div class="card" style="margin:0"><h3>${esc(title)}</h3><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block" role="img" aria-label="${esc(title)} by month">${vals.map((v, i) => {
      const h = v == null ? 0 : (H - pt - pb) * v / mx, x = i * bw + bw * 0.14, y = H - pb - h;
      return `<g data-m="${i + 1}" style="cursor:pointer"><rect x="${x}" y="${pt - 4}" width="${bw * 0.72}" height="${H - pt - pb + 4}" fill="transparent"/>${v == null ? "" : `<rect x="${x}" y="${y}" width="${bw * 0.72}" height="${Math.max(h, 1)}" rx="3" style="fill:${color};opacity:${i + 1 === cur ? 1 : 0.45}"/><text x="${x + bw * 0.36}" y="${y - 3}" font-size="12" font-weight="600" text-anchor="middle" style="fill:var(--ink)">${f(v)}</text>`}<text x="${x + bw * 0.36}" y="${H - 8}" font-size="12" text-anchor="middle" style="fill:var(--mut);font-weight:${i + 1 === cur ? 700 : 400}">${MON[i].slice(0, 3)}</text></g>`;
    }).join("")}</svg></div>`;
  }
  /* payroll and HR cost KPIs of every month: from the payroll when one is made, otherwise estimated from attendance and the salary master */
  function payKpis(yr, y) {
    const K = (S.dc && S.dc.kpi) || {}, runs = {}; (K.runs || []).forEach((r) => { runs[r.period] = r; });
    return yr.map((x) => {
      const per = x.per, r = runs[per], man = (K.sales_manual || {})[per], erp = (K.sales_erp || {})[per];
      const sales = man != null ? +man : erp != null ? +erp : null, cost = r ? +r.gross + +r.er : x.has ? x.cost : null, ot = r ? +r.ot : x.has ? x.otCost : null;
      const avgHead = (x.start + x.head) / 2, pc = (a, b) => (a != null && b ? (a / b) * 100 : null);
      return { per, x, run: r, src: r ? (r.status === "final" ? "Payroll (final)" : "Payroll (draft)") : x.has ? "Estimate" : "", sales, salesSrc: man != null ? "typed" : erp != null ? "Sales Flow" : "", cost, ot, net: r ? +r.net : null, er: r ? +r.er : null,
        costPct: pc(cost, sales), otPct: pc(ot, cost), otSales: pc(ot, sales), perHead: sales != null && x.head ? sales / x.head : null, costHead: cost != null && x.head ? cost / x.head : null, attr: x.attr, avgHead };
    });
  }
  function payKpiBlock(P, cur, y) {
    const m = P[cur - 1], pc = (v) => (v == null ? "—" : v.toFixed(1) + "%"), rr = (v) => (v == null ? "—" : "₹ " + rs0(v)), k = (t, v, c, tip) => `<div class="kpi" style="--c:${c || "var(--b1)"}"${tip ? ` title="${esc(tip)}"` : ""}><b>${v}</b><span>${t}</span></div>`;
    const sum = (f) => P.slice(0, cur).reduce((a, p) => a + (f(p) || 0), 0), ySales = sum((p) => p.sales), yCost = sum((p) => p.cost), yOt = sum((p) => p.ot);
    const yLeft = P.slice(0, cur).reduce((a, p) => a + p.x.left, 0), hs = P.slice(0, cur).filter((p) => p.x.head), yHead = hs.length ? hs.reduce((a, p) => a + p.x.head, 0) / hs.length : 0;
    const canSales = ed();
    return `<div style="margin:12px 0;padding:10px 12px;border:1px solid #bfdbfe;background:#eff6ff;border-radius:12px"><b>Management review (all units):</b> one year of sales, purchases split by cost head, employee cost, quality loss and what to do next. <a class="btn" style="margin-left:8px;text-decoration:none;display:inline-block" href="/it/review.html?co=${encodeURIComponent(QP.slug)}">Open management review</a></div><h3 style="margin:16px 0 6px">Payroll &amp; HR cost KPIs · ${perName(m.per)} <span class="mut" style="font-weight:400;font-size:12px">(${esc(m.src || "no data")}; sales: ${esc(m.salesSrc || "not entered")})</span></h3>
      <div class="kpis">${k("Sales value", rr(m.sales), "#2563eb", "From Sales Flow (ERP invoices), or typed by hand below")}${k("Employee cost", rr(m.cost), "var(--b1)", "Gross pay + employer PF and ESI")}${k("Employee cost % of sales", pc(m.costPct), m.costPct != null && m.costPct > 15 ? "var(--r)" : "var(--g)")}
        ${k("OT (overtime) cost", rr(m.ot), "#7c3aed", "Overtime (+ travel & conveyance in the Excel method)")}${k("OT cost % of employee cost", pc(m.otPct), m.otPct != null && m.otPct > 8 ? "var(--r)" : "var(--g)")}${k("OT cost % of sales", pc(m.otSales), "#7c3aed")}
        ${k("Sales per employee", rr(m.perHead), "#2563eb")}${k("Cost per employee", rr(m.costHead), "var(--b1)")}${k("Net pay", rr(m.net), "var(--b1)", "Only when a payroll is made for the month")}${k("Employer PF + ESI", rr(m.er), "var(--b1)")}
        ${k("Manpower turnover (attrition) %", pc(m.attr), "var(--r)", "Leavers ÷ average headcount of the month")}${k("Turnover % year to date", yHead ? pc((yLeft / yHead) * 100) : "—", "var(--r)")}</div>
      <div class="note">Year to date ${y}: sales ₹ ${rs0(ySales)} · employee cost ₹ ${rs0(yCost)} (${ySales ? ((yCost / ySales) * 100).toFixed(1) + "% of sales" : "no sales value"}) · OT cost ₹ ${rs0(yOt)} (${yCost ? ((yOt / yCost) * 100).toFixed(1) : "0.0"}% of employee cost) · leavers ${yLeft} on an average headcount of ${yHead.toFixed(0)}.</div>
      <div class="twrap" style="max-height:420px"><table style="min-width:0"><thead><tr><th>Sl no</th><th>Month</th><th class="num">Sales value ₹</th><th class="num">Headcount</th><th class="num">Employee cost ₹</th><th class="num">Cost % of sales</th><th class="num">OT cost ₹</th><th class="num">OT % of cost</th><th class="num">Net pay ₹</th><th class="num">Sales per employee ₹</th><th class="num">Leavers</th><th class="num">Turnover %</th><th>Cost from</th></tr></thead>
      <tbody>${P.map((p, i) => `<tr${i === cur - 1 ? ' class="cur"' : ""}><td class="num">${i + 1}</td><td>${MON[i]}</td><td class="num">${canSales ? `<input type="number" min="0" step="1" data-sales="${p.per}" value="${p.sales == null ? "" : Math.round(p.sales)}" placeholder="type" title="${p.salesSrc === "Sales Flow" ? "From Sales Flow; type a value to replace it" : "Type the sales value of the month"}" style="width:120px;text-align:right;padding:4px">` : p.sales == null ? "—" : rs0(p.sales)}</td>
        <td class="num">${p.x.head || "—"}</td><td class="num">${p.cost == null ? "—" : rs0(p.cost)}</td><td class="num">${pc(p.costPct)}</td><td class="num">${p.ot == null ? "—" : rs0(p.ot)}</td><td class="num">${pc(p.otPct)}</td><td class="num">${p.net == null ? "—" : rs0(p.net)}</td><td class="num">${p.perHead == null ? "—" : rs0(p.perHead)}</td><td class="num">${p.x.left}</td><td class="num">${pc(p.attr)}</td><td>${esc(p.src)}</td></tr>`).join("")}</tbody></table></div>
      <div class="note">Sales value comes from the Sales Flow app (ERP invoices: rate × quantity). Where a month has none, type it in the table; a typed value replaces the Sales Flow value (clear it to go back). Employee cost is taken from the payroll when one is made for the month, otherwise estimated from attendance and each person's salary.</div>`;
  }
  function dashPaint() {
    const L = S.load, el = $("#dmain"), per = S.dm, y = +per.slice(0, 4), cur = +per.slice(5, 7), cost = money(), dd = S.dd || "", de = S.de || "";
    const pick = (e) => (!dd || e.department === dd) && (!de || e.id === de), depts = [...new Set(L.employees.map((e) => e.department).filter(Boolean))].sort();
    const emp = de ? L.employees.find((e) => e.id === de) : null;
    const yr = Array.from({ length: 12 }, (_, i) => dashStats(y + "-" + String(i + 1).padStart(2, "0"), pick)), m = yr[cur - 1];
    const pc = (v) => (v == null ? "—" : v.toFixed(1) + "%"), k = (t, v, c) => `<div class="kpi" style="--c:${c || "var(--b1)"}"><b>${v}</b><span>${t}</span></div>`;
    const lakh = (v) => (v >= 1e7 ? (v / 1e7).toFixed(1) + "Cr" : v >= 1e5 ? (v / 1e5).toFixed(1) + "L" : v >= 1e3 ? (v / 1e3).toFixed(0) + "k" : rs0(v));
    const ser = (f) => yr.map((x) => (x.has ? f(x) : null)), hcs = yr.map((x) => (x.head || x.start ? x.head : null));
    const yHead = yr.reduce((a, x) => a + x.head, 0) / 12, yLeft = yr.reduce((a, x) => a + x.left, 0), yCost = yr.reduce((a, x) => a + x.cost, 0), yOt = yr.reduce((a, x) => a + x.otCost, 0), yOtH = yr.reduce((a, x) => a + x.otH, 0);
    const days = C.monthDays(per), from = C.monthRange(per).from;
    const sk = S.dsort || (S.dsort = { k: "name", d: 1 }), val = (r) => ({ name: String(r.e.name).toLowerCase(), present: r.sm.present, hd: r.sm.hd, absent: r.sm.absent + r.sm.missed, late: r.sm.late_count, pct: r.exp ? r.att / r.exp : -1, otH: r.otH, cost: r.cost, otCost: r.otCost })[sk.k];
    const srt = (a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : String(a.e.name).localeCompare(String(b.e.name))) * sk.d; };
    const peopleList = L.employees.filter((e) => (!dd || e.department === dd) && (inSvc(e, C.monthRange(per).to) || inSvc(e, from) || e.id === de)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
    el.innerHTML = `<div class="row" style="align-items:flex-end;gap:8px;flex-wrap:wrap">
        <div><label class="lbl">Month</label><div class="row" style="gap:4px"><button class="btn o s" id="dmp" title="Previous month">◀</button><input type="month" id="dm" value="${per}" style="width:160px"><button class="btn o s" id="dmn" title="Next month">▶</button></div></div>
        <div><label class="lbl">Department</label><select id="dd" style="max-width:190px"><option value="">All departments</option>${opts(depts, dd)}</select></div>
        <div><label class="lbl">Employee</label><select id="de" style="max-width:260px"><option value="">All employees</option>${opts(peopleList.map((e) => [e.id, e.emp_code + " - " + e.name]), de)}</select></div>
        ${de || dd ? '<button class="btn o s" id="dclr">Show everyone</button>' : ""}</div>
      <div class="note" style="margin:10px 0 6px"><b>${emp ? esc(emp.name) + " · " + esc(emp.emp_code) : dd ? esc(dd) : "All employees"}</b> — ${perName(per)}${m.has ? "" : ' · <span style="color:var(--r)">no attendance recorded for this month yet (Attendance tab → Work out, or import)</span>'}</div>
      <div class="kpis">${emp ? "" : k("Headcount (month end)", m.head) + k("Joined", m.join, "#2563eb") + k("Left", m.left, "var(--r)") + k("Attrition", pc(m.attr), "var(--r)")}${k("Attendance", pc(m.pct), "var(--g)")}${k("Absent days", m.has ? Math.round(m.absent * 10) / 10 : "—", "var(--r)")}${k("Late days", m.has ? m.late : "—", "var(--a)")}${k("OT hours", m.has ? m.otH.toFixed(1) : "—", "#7c3aed")}${cost ? k("Manpower cost ₹", m.has ? rs0(m.cost) : "—", "#0d9488") + k("OT cost ₹", m.has ? rs0(m.otCost) : "—", "#7c3aed") : ""}</div>
      ${cost && !emp && !dd && S.dc.kpi ? payKpiBlock(payKpis(yr, y), cur, y) : ""}
      ${cost && m.has && m.noPay ? `<div class="note">${m.noPay} employee(s) have no salary set, so their cost shows as 0. <a href="#go=emp">Employees</a></div>` : ""}
      <h3 style="margin:14px 0 6px">${y} · month by month <span class="mut" style="font-weight:400;font-size:12px">(click a bar to open that month)</span></h3>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(440px,1fr));gap:12px" id="dch">
        ${dashChart("Attendance %", ser((x) => x.pct), (v) => v.toFixed(0), "var(--g)", cur)}${dashChart("Attrition % (leavers ÷ average headcount)", yr.map((x) => (x.attr == null || (!x.has && !x.left) ? null : x.attr)), (v) => v.toFixed(1), "var(--r)", cur)}
        ${cost ? dashChart("Manpower cost ₹ (pay + employer PF/ESI)", ser((x) => x.cost), lakh, "var(--b1)", cur) + dashChart("OT cost ₹", ser((x) => x.otCost), lakh, "#7c3aed", cur) : ""}
        ${cost && !emp && !dd && S.dc.kpi ? (() => { const P = payKpis(yr, y); return dashChart("Employee cost % of sales", P.map((p) => p.costPct), (v) => v.toFixed(1), "#dc2626", cur) + dashChart("Sales value ₹", P.map((p) => p.sales), lakh, "#2563eb", cur); })() : ""}
        ${dashChart("OT hours", ser((x) => x.otH), (v) => v.toFixed(0), "var(--a)", cur)}${emp ? "" : dashChart("Headcount", hcs, (v) => v, "#2563eb", cur)}</div>
      <div class="note">${y}: ${emp ? "" : `average headcount ${yHead.toFixed(0)} · leavers ${yLeft} · attrition ${yHead ? ((yLeft / yHead) * 100).toFixed(1) : "0.0"}%`}${cost ? ` · manpower cost ₹ ${rs0(yCost)} · OT cost ₹ ${rs0(yOt)}` : ""} · OT ${yOtH.toFixed(0)} h. Cost is estimated from each person's salary master and the recorded attendance; no payroll run is needed.</div>
      ${emp ? dashDays(emp, per) : m.has && m.list.length ? `<h3 style="margin:14px 0 6px">${perName(per)} · by employee</h3><div class="twrap"><table class="sortable"><thead><tr>${[["name", "Employee", ""], ["present", "Present", "num"], ["hd", "Half", "num"], ["absent", "Absent", "num"], ["late", "Late", "num"], ["pct", "Attend %", "num"], ["otH", "OT h", "num"]].concat(cost ? [["cost", "Cost ₹", "num"], ["otCost", "OT cost ₹", "num"]] : []).map(([key, t, c]) => `<th class="${c}" data-sk="${key}" style="cursor:pointer;white-space:nowrap" title="Click to sort; click again to reverse">${t} ${sk.k === key ? (sk.d > 0 ? "▲" : "▼") : '<span class="mut">↕</span>'}</th>`).join("")}</tr></thead><tbody>${m.list.sort(srt).map((r) => `<tr><td><a href="#" data-pe="${r.e.id}">${esc(r.e.name)}</a><div class="mut">${esc(r.e.emp_code)} · ${esc(r.e.department || "")}</div></td><td class="num">${r.sm.present}</td><td class="num">${r.sm.hd || ""}</td><td class="num">${r.sm.absent + r.sm.missed || ""}</td><td class="num">${r.sm.late_count || ""}</td><td class="num">${r.exp ? Math.min(100, (r.att / r.exp) * 100).toFixed(0) + "%" : "—"}</td><td class="num">${r.otH ? r.otH.toFixed(1) : ""}</td>${cost ? `<td class="num">${rs0(r.cost)}</td><td class="num">${r.otCost ? rs0(r.otCost) : ""}</td>` : ""}</tr>`).join("")}</tbody></table></div>` : ""}`;
    el.querySelectorAll("[data-sales]").forEach((inp) => (inp.onchange = async () => {
      const v = inp.value === "" ? null : Math.max(0, +inp.value || 0);
      try { await call("kmr_hrms_sales_save", { p_period: inp.dataset.sales, p_value: v }); const K = S.dc.kpi; K.sales_manual = Object.assign({}, K.sales_manual); if (v == null) delete K.sales_manual[inp.dataset.sales]; else K.sales_manual[inp.dataset.sales] = v; say("Sales value saved.", true); dashPaint(); } catch (er) { say(er.message); }
    }));
    const go = () => { S.dm = V("dm") || S.dm; S.dd = V("dd"); S.de = V("de"); return (S.dc && S.dc.year === S.dm.slice(0, 4) ? Promise.resolve() : dashLoad()).then(dashPaint).catch((e) => say(e.message)); };
    ["dm", "dd", "de"].forEach((i) => ($("#" + i).onchange = () => { if (i === "dd") $("#de").value = ""; go(); }));
    $("#dmp").onclick = () => { $("#dm").value = C.addDays(per + "-01", -1).slice(0, 7); go(); };
    $("#dmn").onclick = () => { $("#dm").value = C.addDays(C.monthRange(per).to, 1).slice(0, 7); go(); };
    if ($("#dclr")) $("#dclr").onclick = () => { $("#dd").value = ""; $("#de").value = ""; go(); };
    document.querySelectorAll("#dch [data-m]").forEach((g) => (g.onclick = () => { $("#dm").value = y + "-" + String(g.dataset.m).padStart(2, "0"); go(); }));
    document.querySelectorAll("[data-sk]").forEach((h) => (h.onclick = () => { const k = h.dataset.sk; S.dsort = { k, d: S.dsort.k === k ? -S.dsort.d : k === "name" ? 1 : -1 }; dashPaint(); }));
    document.querySelectorAll("[data-pe]").forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); $("#de").value = a.dataset.pe; go(); window.scrollTo(0, 0); }));
  }
  function dashDays(emp, per) {
    const { from, to } = C.monthRange(per), by = {}; (S.dc.idx[emp.id] || []).forEach((r) => { by[String(r.work_date).slice(0, 10)] = r; });
    const cells = []; for (let d = from; d <= to; d = C.addDays(d, 1)) { const r = by[d]; cells.push(`<td class="c ${r ? "s-" + r.status : ""}" title="${r ? esc(ST[r.status] + (r.in_at ? " · " + tm(r.in_at) + "–" + tm(r.out_at) : "") + (r.ot_min ? " · OT " + (r.ot_min / 60).toFixed(1) + " h" : "")) : ""}">${r ? ABBR[r.status] : ""}</td>`); }
    return `<h3 style="margin:14px 0 6px">${esc(emp.name)} · ${perName(per)} · day by day</h3><div class="twrap"><table class="sheetg" style="min-width:0"><thead><tr>${cells.map((_, i) => { const d = C.addDays(from, i); return `<th class="${C.dow(d) === 0 ? "wk" : ""}">${i + 1}<small class="dw">${DOW[C.dow(d)]}</small></th>`; }).join("")}</tr></thead><tbody><tr>${cells.join("")}</tr></tbody></table></div>`;
  }
  async function drawDash() {
    const el = $("#dash"); if (!S.dm) S.dm = S.load.today.slice(0, 7);
    autoWork().then((n) => { if (n && hashGo() === "dash") { dashLoad(true).then(dashPaint).catch(() => {}); } });   // in the background: the dashboard does not wait
    el.innerHTML = `<div id="dmain">${hasF("hrms.attendance") ? '<div class="note">Loading…</div>' : ""}</div><details class="card" id="dtod" style="margin-top:14px"><summary style="cursor:pointer;font-weight:700">Today · ${fmt(S.load.today)} — live attendance and alerts</summary><div id="dtb" style="margin-top:10px"></div></details>`;
    if (hasF("hrms.attendance")) { try { await dashLoad(true); dashPaint(); } catch (e) { say(e.message); } }
    else $("#dtod").open = true;
    await todayBlock($("#dtb"));
  }


  /* ================= inactive employees: people who stopped punching move here by themselves and come back when they punch ================= */
  async function drawInact() {
    const L = S.load, el = $("#inact"); el.innerHTML = '<p class="mut">Loading…</p>';
    let g; try { g = await call("kmr_hrms_inactive"); } catch (e) { el.innerHTML = `<div class="empty">${esc(/does not exist|Could not find/i.test(e.message) ? "This needs the latest KMR database update. Please contact KMR support." : e.message)}</div>`; return; }
    const st = L.settings || {}, rows = g.rows || [], dt = (x) => (x ? fmt(String(x).slice(0, 10)) : "—");
    el.innerHTML = `<div class="note"><b>How it works.</b> A person who has a Biometric ID and has punched before, but has <b>no punch for ${g.days} days</b>, moves here by himself (not while on approved leave). The moment he <b>punches again</b> he is back in the Employees list. After <b>${g.left_days} days</b> without a punch he is set to <b>Left</b> automatically, with the <b>last punch date as the last working day</b>, and is counted in attrition from that day. If he punches again later he is rejoined.</div>
      ${ed() ? `<div class="row"><label class="lbl" style="margin:0">Inactive after</label><input type="number" id="ia_d" min="0" value="${esc(String(st.inactive_days ?? 30))}" style="max-width:80px"><span class="mut">days</span><label class="lbl" style="margin:0 0 0 14px">Left (attrition) after</label><input type="number" id="ia_l" min="0" value="${esc(String(st.left_days ?? 90))}" style="max-width:80px"><span class="mut">days (0 = never automatically)</span><button class="btn o s" id="ia_s">Save</button></div>` : ""}
      <p class="mut" style="margin:10px 0 6px">${rows.length} inactive employee(s)</p>
      ${rows.length ? `<div class="twrap"><table><thead><tr><th>Sl no</th><th>Code</th><th>Name</th><th>Department · Designation</th><th>Bio ID</th><th>Last punch</th><th>Inactive since</th><th></th></tr></thead><tbody>${rows.map((x, i) => `<tr><td class="num">${i + 1}</td><td>${esc(x.emp_code)}</td><td>${esc(x.name)}</td><td>${esc((x.department || "") + (x.designation ? " · " + x.designation : ""))}</td><td>${esc(x.bio_id || "—")}</td><td>${dt(x.last_punch)}</td><td>${dt(x.inactive_since)}</td><td>${ed() ? `<button class="btn o s" data-ia="${x.id}|active">Make active</button> <button class="btn o s" data-ia="${x.id}|left">Mark as left</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : '<div class="empty">Nobody is inactive. People who stop punching appear here by themselves.</div>'}`;
    if ($("#ia_s")) $("#ia_s").onclick = async () => {
      const a = Math.max(0, Math.round(+V("ia_d"))), b = Math.max(0, Math.round(+V("ia_l")));
      if (a && b && b <= a) return say("The Left days must be more than the Inactive days.");
      try { await call("kmr_hrms_settings_save", { p: Object.assign({}, L.settings, { inactive_days: a, left_days: b }) }); S.loadAt = 0; await loadAll(); say("Saved. The rule runs every night.", true); drawInact(); } catch (er) { say(er.message); }
    };
    el.querySelectorAll("[data-ia]").forEach((b) => (b.onclick = async () => {
      const [id, to] = b.dataset.ia.split("|"), x = rows.find((r) => r.id === id);
      if (to === "left" && !confirm(`Mark ${x.name} as left? His last working day will be his last punch (${dt(x.last_punch)}) and he is counted in attrition.`)) return;
      try { await call("kmr_hrms_employee_save", { p: to === "active" ? { id, status: "active" } : { id, status: "left", dol: x.last_punch ? String(x.last_punch).slice(0, 10) : null } }); S.loadAt = 0; await loadAll(); say(to === "active" ? x.name + " is active again." : x.name + " is marked as left.", true); drawInact(); } catch (er) { say(er.message); }
    }));
  }
  /* ================= shift plan (roster) =================
     One screen: week (or 2 weeks / month) across, people down; each day cell is a shift drop-down.
     Blank = the person's own shift. Tick people and use "Fill" to set many at once; "Copy previous" repeats the last period.
     Saved days decide the shift used for attendance and for the shift-wise Telegram attendance reports. */
  /* the mobile shift plan screen: one link and QR code for every unit (supervisors scan the one of their unit) */
  async function mobLinks() {
    const el = $("#rs_mob"); if (!el || !QP.slug) return;
    let pl = S.plants; if (!pl) { try { const h = await call("kmr_mobile_home"); pl = S.plants = ((h && h.units) || []).filter((x) => h.developer || (x.apps || []).includes("hrms")); } catch (e) { pl = S.plants = []; } }
    if (!pl.length) pl = [{ slug: QP.slug, plant_code: (QP.ctx && QP.ctx.company) || "This unit" }];
    const url = (x) => location.origin + "/it/hrm-shift.html?co=" + encodeURIComponent(x.slug);
    const qr = (x) => { try { const q = qrcode(0, "M"); q.addData(url(x)); q.make(); return `<img alt="QR code" width="88" height="88" src="${q.createDataURL(3, 1)}">`; } catch (e) { return ""; } };
    const home = location.origin + "/it/m.html?co=" + encodeURIComponent(QP.slug);
    let hq = ""; try { const q = qrcode(0, "M"); q.addData(home); q.make(); hq = `<img alt="QR code" width="88" height="88" src="${q.createDataURL(3, 1)}">`; } catch (e) { /* link still works */ }
    el.innerHTML = `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px;padding:8px;border:2px solid var(--b1);border-radius:10px"><div>${hq}</div><div><b>KMR Mobile — one common link for all mobile screens</b><br><span class="mut">Shift schedule, raw material in &amp; out, job work in &amp; out, rejection entry and more. Each person sees only the units and apps they have access to.</span><br><a href="${esc(home)}" target="_blank">Open</a> · <a href="#" data-cp="${esc(home)}">Copy link</a></div></div>
      <b>Mobile shift plan screen — one link per unit</b> (scan the QR code of the unit with the phone camera; same KMR sign-in):
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px">${pl.map((x) => `<div style="border:${x.slug === QP.slug ? "2px solid var(--b1)" : "1px solid var(--line)"};border-radius:10px;padding:8px;text-align:center;min-width:130px"><b>${esc(x.plant_code || x.name)}</b><br>${window.qrcode ? qr(x) : ""}<br><a href="${esc(url(x))}" target="_blank">Open</a> · <a href="#" data-cp="${esc(url(x))}">Copy link</a></div>`).join("")}</div>`;
    el.querySelectorAll("[data-cp]").forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); navigator.clipboard.writeText(a.dataset.cp).then(() => say("Link copied.", true), () => say(a.dataset.cp)); }));
  }
  async function drawRos() {
    const L = S.load, el = $("#ros"), shifts = (L.shifts || []).filter((x) => x.active !== false);
    const addD = (d, n) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
    const monday = (d) => { const t = new Date(d + "T00:00:00Z"); return addD(d, -((t.getUTCDay() + 6) % 7)); };
    const t0 = L.today || today();
    const R = (S.ros = S.ros || { from: monday(t0), days: 7, q: "", dp: "", pat: "", edit: {}, sel: {} });
    const to = addD(R.from, R.days - 1), dates = Array.from({ length: R.days }, (_, i) => addD(R.from, i));
    if (!shifts.length) { el.innerHTML = `<div class="empty">No shifts yet. Add the shifts (for example MS 06:00–14:30, SS 14:00–22:00) in <a href="#go=setup">Setup</a> first.</div>`; return; }
    if (R.ck !== R.from + "|" + R.days) {                                                     // the saved plan is read once per date range, not on every click
      el.innerHTML = '<p class="mut">Loading…</p>';
      let have; try { have = await call("kmr_hrms_roster_get", { p_from: R.from, p_to: to }); } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
      R.cur = {}; (have || []).forEach((x) => { R.cur[x.e + "|" + String(x.d).slice(0, 10)] = x.s; }); R.ck = R.from + "|" + R.days;
    }
    const cur = R.cur;
    const byId = {}; shifts.forEach((x, i) => { byId[x.id] = Object.assign({ i }, x); });
    const COL = ["#dcfce7", "#fef3c7", "#dbeafe", "#fce7f3", "#e0e7ff", "#ccfbf1", "#ffedd5", "#f3e8ff"];
    const colOf = (sid) => (sid && byId[sid] ? COL[byId[sid].i % COL.length] : "");
    const val = (eid, d) => { const k = eid + "|" + d; return k in R.edit ? R.edit[k] : cur[k] || ""; };
    const depts = [...new Set(activeEmps().map((e) => e.department).filter(Boolean))].sort();
    const emps = activeEmps().filter((e) => (!R.dp || e.department === R.dp) && (!R.pat || (e.shift_pattern || "") === R.pat) && (!R.q || (e.name + " " + e.emp_code).toLowerCase().includes(R.q.toLowerCase())))
      .sort((a, b) => String(a.department || "").localeCompare(String(b.department || "")) || String(a.name).localeCompare(String(b.name)));
    const pend = Object.keys(R.edit).filter((k) => (R.edit[k] || "") !== (cur[k] || "")).length;
    const dw = (d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(d + "T00:00:00Z").getUTCDay()];
    const ownOf = (e) => shiftOf(e) || null;                                                  // blank day = the person's own fixed shift (weekly off shown as Off)
    const ownTxt = (e, d) => { const o = ownOf(e); if (!o) return "—"; return ((o.weekly_off || []).includes(new Date(d + "T00:00:00Z").getUTCDay()) ? "Off" : o.name) + " (own)"; };
    const eff = (e, d) => { const v = val(e.id, d); if (v) return v; const o = ownOf(e); return o && !(o.weekly_off || []).includes(new Date(d + "T00:00:00Z").getUTCDay()) ? o.id : ""; };
    const sOpts = (sel, own) => `<option value="">${esc(own || "—")}</option>` + shifts.map((x) => `<option value="${esc(x.id)}"${x.id === sel ? " selected" : ""}>${esc(x.name)}</option>`).join("");
    const can = ed();
    el.innerHTML = `<div class="note"><b>Shift plan.</b> Choose the shift each person works on each day. <b>"(own)"</b> = the person's own fixed shift (set on the Employees screen), used every day until you choose another shift for a day here. Tick people on the left and use <b>Fill</b> to set many cells at once, then press <b>Save</b>. The saved plan decides the shift used for attendance and for the first / second shift attendance reports on Telegram.
        <div id="rs_mob" style="margin:8px 0"></div>
        <br>Shifts: ${shifts.map((x) => `<span style="background:${colOf(x.id)};padding:1px 7px;border-radius:6px;font-weight:700">${esc(shiftFull(x.name))}</span> ${esc(x.start_time || "")}–${esc(x.end_time || "")}`).join(" &nbsp; ")}</div>
      <div class="row">
        <button class="btn o s" id="rs_prev">◀ Previous</button>
        <label class="lbl" style="margin:0">From</label><input type="date" id="rs_from" value="${esc(R.from)}" style="max-width:150px">
        <select id="rs_days" style="max-width:130px">${opts([["7", "1 week"], ["14", "2 weeks"], ["31", "1 month"]], String(R.days))}</select>
        <button class="btn o s" id="rs_next">Next ▶</button>
        <input id="rs_q" placeholder="Search name or code" value="${esc(R.q)}" style="max-width:200px">
        <span style="display:inline-block;width:200px"><select id="rs_dp"><option value="">All departments</option>${opts(depts, R.dp)}</select></span>
        <select id="rs_pat" style="max-width:170px">${opts([["", "All shift types"], ["rotation", "Rotation shift people"], ["general", "General shift people"]], R.pat)}</select>
      </div>
      ${can ? `<div class="row" style="background:#f8fafc;border:1px solid var(--line);border-radius:8px;padding:8px">
        <b>Fill</b><span class="mut">ticked people (${Object.keys(R.sel).filter((k) => R.sel[k] && emps.some((e) => e.id === k)).length})</span>
        <label class="lbl" style="margin:0">with shift</label><select id="rs_fs" style="max-width:200px">${shifts.map((x) => `<option value="${esc(x.id)}">${esc(shiftFull(x.name))}</option>`).join("")}<option value="">— own shift</option></select>
        <label class="lbl" style="margin:0">on</label><span style="display:inline-block;width:190px"><select id="rs_fd">${opts([["all", "every day shown"], ["ms", "Mon to Sat"], ...dates.map((d) => [d, dw(d) + " " + fmt(d)])], "ms")}</select></span>
        <button class="btn s" id="rs_fill">Fill</button>
        <span style="flex:1"></span>
        <button class="btn o s" id="rs_copy" title="Repeat the plan of the ${R.days} days before ${fmt(R.from)}">Copy previous ${R.days === 7 ? "week" : "period"}</button>
        <button class="btn" id="rs_save"${pend ? "" : " disabled"}>Save${pend ? " (" + pend + " change" + (pend > 1 ? "s" : "") + ")" : ""}</button>
      </div>` : `<div class="note">Only editors can change the shift plan.</div>`}
      <div class="twrap"><table style="width:100%"><thead><tr><th>Sl no</th>${can ? `<th><input type="checkbox" id="rs_all" title="Tick all shown"></th>` : ""}<th>Code</th><th>Name</th><th>Department</th><th>Own shift</th>${dates.map((d) => `<th style="text-align:center${d === t0 ? ";outline:2px solid var(--b1)" : ""}">${dw(d)}<br><small>${d.slice(8, 10)}-${d.slice(5, 7)}</small></th>`).join("")}</tr></thead>
      <tbody>${emps.map((e, i) => `<tr><td class="num">${i + 1}</td>${can ? `<td><input type="checkbox" data-rsel="${esc(e.id)}"${R.sel[e.id] ? " checked" : ""}></td>` : ""}<td>${esc(e.emp_code)}</td><td>${esc(e.name)}</td><td>${esc(e.department || "")}</td><td>${esc((shiftOf(e) || {}).name || "—")}</td>
        ${dates.map((d) => { const v = val(e.id, d), ch = (R.edit[e.id + "|" + d] ?? null) !== null && (R.edit[e.id + "|" + d] || "") !== (cur[e.id + "|" + d] || "");
          return `<td style="padding:2px;background:${colOf(v || eff(e, d))}${ch ? ";outline:2px solid #f59e0b" : ""}">${can ? `<select data-rc="${esc(e.id)}|${d}" style="width:100%;min-width:58px;padding:2px;background:transparent;border:0;font-weight:${v ? 700 : 400}">${sOpts(v, ownTxt(e, d))}</select>` : `<b>${esc(v && byId[v] ? byId[v].name : ownTxt(e, d))}</b>`}</td>`; }).join("")}</tr>`).join("") || `<tr><td colspan="${6 + R.days}" class="mut">No employee matches.</td></tr>`}</tbody>
      <tfoot>${shifts.map((x) => `<tr><td></td>${can ? "<td></td>" : ""}<td colspan="4" style="text-align:right;font-weight:700;background:${colOf(x.id)}">People on ${esc(x.name)}</td>${dates.map((d) => `<td class="num" style="text-align:center;font-weight:700">${emps.filter((e) => eff(e, d) === x.id).length || ""}</td>`).join("")}</tr>`).join("")}</tfoot></table></div>`;
    mobLinks();
    const keep = () => { R.q = V("rs_q"); R.dp = V("rs_dp"); R.pat = V("rs_pat"); };
    const move = (from, days) => { if (pend && !confirm(`You have ${pend} unsaved change(s). Leave them and move to other dates?`)) return drawRos(); R.edit = {}; R.from = from; R.days = days; drawRos(); };
    $("#rs_prev").onclick = () => move(addD(R.from, -R.days), R.days);
    $("#rs_next").onclick = () => move(addD(R.from, R.days), R.days);
    $("#rs_from").onchange = () => { const v = V("rs_from"); if (v) move(R.days === 7 ? monday(v) : v, R.days); };
    $("#rs_days").onchange = () => { const n = +V("rs_days"); move(n === 31 ? R.from.slice(0, 8) + "01" : R.from, n); };
    let tq; $("#rs_q").oninput = () => { clearTimeout(tq); tq = setTimeout(() => { keep(); drawRos().then(() => { const q = $("#rs_q"); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }); }, 350); };
    $("#rs_dp").onchange = $("#rs_pat").onchange = () => { keep(); drawRos(); };
    if (!can) return;
    el.querySelectorAll("[data-rc]").forEach((s) => (s.onchange = () => { R.edit[s.dataset.rc] = s.value; drawRos(); }));
    el.querySelectorAll("[data-rsel]").forEach((c) => (c.onchange = () => { R.sel[c.dataset.rsel] = c.checked; drawRos(); }));
    $("#rs_all").onchange = () => { const on = V("rs_all"); emps.forEach((e) => { R.sel[e.id] = on; }); drawRos(); };
    $("#rs_fill").onclick = () => {
      const who = emps.filter((e) => R.sel[e.id]); if (!who.length) return say("Tick the people first (box on the left of each name).");
      const sid = V("rs_fs"), on = V("rs_fd"), ds = on === "all" ? dates : on === "ms" ? dates.filter((d) => dw(d) !== "Sun") : [on];
      who.forEach((e) => ds.forEach((d) => { R.edit[e.id + "|" + d] = sid; })); drawRos();
    };
    $("#rs_copy").onclick = async () => {
      try {
        const pf = addD(R.from, -R.days), prev = await call("kmr_hrms_roster_get", { p_from: pf, p_to: addD(R.from, -1) }), pm = {};
        (prev || []).forEach((x) => { pm[x.e + "|" + String(x.d).slice(0, 10)] = x.s; });
        if (!Object.keys(pm).length) return say(`No shift plan saved for ${fmt(pf)} to ${fmt(addD(R.from, -1))}.`);
        let n = 0; emps.forEach((e) => dates.forEach((d, i) => { const v = pm[e.id + "|" + addD(pf, i)]; if (v !== undefined) { R.edit[e.id + "|" + d] = v; n++; } }));
        say(`Copied ${n} day(s) from the previous ${R.days === 7 ? "week" : "period"}. Check, change what is different, then press Save.`, true); drawRos();
      } catch (er) { say(er.message); }
    };
    $("#rs_save").onclick = async () => {
      const rows = Object.keys(R.edit).filter((k) => (R.edit[k] || "") !== (cur[k] || "")).map((k) => { const [employee_id, work_date] = k.split("|"); return { employee_id, work_date, shift_id: R.edit[k] || null }; });
      if (!rows.length) return;
      const b = $("#rs_save"); b.disabled = true; b.textContent = "Saving…";
      try {
        const tot = { saved: 0, locked: 0 };
        for (let i = 0; i < rows.length; i += 5000) { const r = await call("kmr_hrms_roster_save", { p: { rows: rows.slice(i, i + 5000) } }); tot.saved += r.saved || 0; tot.locked += r.locked || 0; }
        R.edit = {}; R.ck = null; say(`Shift plan saved (${rows.length} change${rows.length > 1 ? "s" : ""})` + (tot.locked ? `; ${tot.locked} day(s) in a finalised month were not changed` : "") + ".", true); drawRos();
      } catch (er) { say(er.message); b.disabled = false; b.textContent = "Save"; }
    };
  }
  /* ================= employees ================= */
  function drawEmp() {
    const L = S.load, q = (V("eq") || "").toLowerCase(), dp = V("ed") || "", st = V("es") || "active", depts = [...new Set(L.employees.map((e) => e.department).filter(Boolean))].sort();
    const rows = L.employees.filter((e) => (st === "all" || e.status === st) && (!dp || e.department === dp) && (!q || (e.name + " " + e.emp_code + " " + (e.bio_id || "") + " " + (e.designation || "")).toLowerCase().includes(q)));
    $("#emp").innerHTML = `<div class="row"><input id="eq" placeholder="Search name, code, designation, Biometric ID" style="max-width:300px" value="${esc(V("eq"))}"><select id="ed" style="max-width:180px"><option value="">All departments</option>${opts(depts, dp)}</select><select id="es" style="max-width:150px">${opts([["active", "Active"], ["inactive", "Inactive"], ["left", "Left"], ["all", "All"]], st)}</select><span class="grow"></span>
      ${ed() ? `<button class="btn" id="eadd">+ Add employee</button><details class="mm"><summary class="btn o">More ▾</summary><div><button class="btn o s" id="eimp">Import from CSV</button><button class="btn o s" id="etpl">CSV template</button><button class="btn o s" id="ecsv">Export CSV</button>${money() ? '<button class="btn o s" id="epfon">PF on for everyone shown</button><button class="btn o s" id="epfoff">PF off for everyone shown</button>' : ""}</div></details>` : `<button class="btn o s" id="ecsv">Export CSV</button>`}</div>
      <div class="note">${rows.length} of ${L.employees.length} employees. The <b>Biometric ID</b> is the number the person is enrolled with on the fingerprint / face machine; punches are matched to the employee by it.</div>
      ${rows.length ? `<div class="twrap"><table><thead><tr><th>Code</th><th>Name</th><th>Department · Designation</th><th>Shift</th><th title="Staff = general shift; Workers = rotation shift. Staff are reported separately (Telegram, 09:30)">Category</th><th title="Switch on for people who get overtime: hours above the working hours then count as overtime">OT</th><th>Bio ID</th>${money() ? "<th class='num'>Monthly gross</th><th title='Switch on only for the people who pay PF'>PF</th>" : ""}<th>Status</th><th></th></tr></thead><tbody>${rows.map((e) => `<tr><td>${esc(e.emp_code)}</td><td><a href="#" data-e="${e.id}">${esc(e.name)}</a>${e.sample ? ' <span class="chip x">sample</span>' : ""}</td><td>${esc(e.department || "")}<div class="mut">${esc(e.designation || "")}</div></td><td>${esc(shiftFull((shiftOf(e) || {}).name) || "—")}</td><td>${e.shift_pattern === "general" ? "Staff · general" : e.shift_pattern === "rotation" ? "Worker · rotation" : '<span class="mut">Auto</span>'}</td><td><label class="sw"><input type="checkbox" data-ot="${e.id}"${e.ot_eligible ? " checked" : ""}${ed() ? "" : " disabled"}><i></i></label></td><td>${esc(e.bio_id || "—")}</td>${money() ? `<td class="num">${e.pay_type === "daily" ? rs0(e.basic) + " /day" : rs0(+e.basic + +e.hra + +e.special + +e.other_allow)}</td><td><label class="sw"><input type="checkbox" data-pf="${e.id}"${e.pf ? " checked" : ""}${ed() ? "" : " disabled"}><i></i></label></td>` : ""}<td>${e.status === "left" ? '<span class="chip x">Left</span>' : e.status === "inactive" ? '<span class="chip a">Inactive</span>' : '<span class="chip g">Active</span>'}</td><td>${ed() ? `<button class="btn o s" data-e="${e.id}">Edit</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">No employees match.</div>`}`;
    ["eq", "ed", "es"].forEach((i) => { $("#" + i).oninput = () => { const pos = $("#eq").selectionStart; drawEmp(); if (i === "eq") { $("#eq").focus(); $("#eq").setSelectionRange(pos, pos); } }; });
    document.querySelectorAll("[data-e]").forEach((b) => (b.onclick = (ev) => { ev.preventDefault(); empForm(L.employees.find((x) => x.id === b.dataset.e)); }));
    if ($("#eadd")) { $("#eadd").onclick = () => empForm(null); $("#eimp").onclick = empImport; $("#etpl").onclick = empTemplate; }
    document.querySelectorAll("[data-ot]").forEach((c) => (c.onchange = async () => { try { await call("kmr_hrms_employee_save", { p: { id: c.dataset.ot, ot_eligible: c.checked } }); const x = L.employees.find((y) => y.id === c.dataset.ot); if (x) x.ot_eligible = c.checked; say("Overtime " + (c.checked ? "switched on" : "switched off") + " for " + (x ? x.name : "the employee") + ".", true); } catch (er) { c.checked = !c.checked; say(er.message); } }));
    document.querySelectorAll("[data-pf]").forEach((c) => (c.onchange = async () => { try { await call("kmr_hrms_employee_save", { p: { id: c.dataset.pf, pf: c.checked } }); const x = L.employees.find((y) => y.id === c.dataset.pf); if (x) x.pf = c.checked; say("PF " + (c.checked ? "switched on" : "switched off") + " for " + (x ? x.name : "the employee") + ".", true); } catch (er) { c.checked = !c.checked; say(er.message); } }));
    const bulkPf = (v) => async () => { if (!confirm(`Switch PF ${v ? "on" : "off"} for the ${rows.length} employee(s) shown?`)) return; try { for (const x of rows) if (!!x.pf !== v) await call("kmr_hrms_employee_save", { p: { id: x.id, pf: v } }); say("Done.", true); await loadAll(); drawEmp(); } catch (er) { say(er.message); } };
    if ($("#epfon")) { $("#epfon").onclick = bulkPf(true); $("#epfoff").onclick = bulkPf(false); }
    $("#ecsv").onclick = () => dl("employees.csv", toCsv([EMP_COLS.filter((c) => money() || !MONEY_COLS.includes(c)), ...L.employees.map((e) => EMP_COLS.filter((c) => money() || !MONEY_COLS.includes(c)).map((c) => (c === "shift_name" ? (shiftOf(e) || {}).name || "" : typeof e[c] === "boolean" ? (e[c] ? "yes" : "no") : e[c])))]), "text/csv");
  }
  const EMP_COLS = ["emp_code", "name", "department", "designation", "doj", "shift_name", "bio_id", "pay_type", "basic", "hra", "special", "other_allow", "pf", "esi", "pt", "ot_eligible", "hours_per_day", "bonus_eligible", "mobile", "email", "uan", "esi_no", "pan", "bank_name", "bank_account", "ifsc"];
  const MONEY_COLS = ["basic", "hra", "special", "other_allow", "pf", "esi", "pt", "hours_per_day", "bonus_eligible", "uan", "esi_no", "pan", "bank_name", "bank_account", "ifsc"];
  function empTemplate() { dl("employees-template.csv", toCsv([EMP_COLS, ["", "Ravi Kumar", "Production", "CNC Operator", "2026-04-01", (S.load.shifts[0] || {}).name || "General", "101", "monthly", "10000", "4000", "2000", "0", "yes", "no", "yes", "yes", "8", "no", "9800000000", "", "", "", "", "Bank", "1234567890", "IFSC0000001"]]), "text/csv"); }
  function empImport() {
    pickFile(".csv,.txt,.tsv", async (text) => {
      const t = parseCsv(text); if (t.length < 2) return say("The file has no rows.");
      const head = t[0].map((h) => h.toLowerCase().replace(/[^a-z_]+/g, "_").replace(/^_|_$/g, "")), alias = { employee_code: "emp_code", code: "emp_code", employee_name: "name", shift: "shift_name", biometric_id: "bio_id", ot: "ot_eligible", other: "other_allow", account_no: "bank_account", account: "bank_account", joining_date: "doj", date_of_joining: "doj" };
      const rows = t.slice(1).map((r) => { const o = {}; head.forEach((h, i) => { const k = alias[h] || h; if (EMP_COLS.includes(k)) o[k] = r[i]; }); ["pf", "esi", "pt", "ot_eligible", "bonus_eligible"].forEach((k) => { if (k in o) o[k] = yes(o[k]); }); if (o.pay_type) o.pay_type = /fixed/i.test(o.pay_type) ? "fixed" : /day/i.test(o.pay_type) ? "daily" : "monthly"; if (o.hours_per_day === "") delete o.hours_per_day; return o; }).filter((o) => o.name);
      if (!rows.length) return say("No row has a name. Use the CSV template for the column names.");
      if (!confirm(`Add or update ${rows.length} employees from this file? Rows with an existing employee code update that employee.`)) return;
      try { const r = await call("kmr_hrms_employees_import", { p: { rows } }); say(`${r.added} employee(s) saved.` + (r.errors.length ? " " + r.errors.length + " row(s) not saved: " + r.errors.slice(0, 3).map((x) => "row " + x.row + " " + x.error).join("; ") : ""), !r.errors.length); await loadAll(); drawEmp(); } catch (e) { say(e.message); }
    });
  }
  function empForm(e) {
    const isNew = !e, L = S.load; e = e || { status: "active", pay_type: "monthly", shift_id: (L.shifts.find((s) => s.active) || {}).id, doj: today() };
    const ph = e.pay_heads || {};
    const f = (id, label, v, type, ph) => `<div><label class="lbl" for="${id}">${label}</label><input id="${id}" type="${type || "text"}" value="${esc(v == null ? "" : v)}" placeholder="${esc(ph || "")}"></div>`;
    const cb = (id, label, v) => `<label style="display:flex;gap:6px;align-items:center;font-weight:600"><input type="checkbox" id="${id}" style="width:auto"${v ? " checked" : ""}> ${label}</label>`;
    const depts = [...new Set(L.employees.map((x) => x.department).filter(Boolean))].sort();
    open(`<div class="row"><b class="grow" style="font-size:16px">${isNew ? "Add employee" : "Employee · " + esc(e.name)}</b><button class="btn o s" id="xc">Close</button></div>
      <datalist id="dl_dep">${depts.map((d) => `<option>${esc(d)}</option>`).join("")}</datalist>
      <div class="frm">${f("f_code", "Employee code", e.emp_code, "", "blank = automatic")}${f("f_name", "Name *", e.name)}<div><label class="lbl">Gender</label><select id="f_gender"><option value=""></option>${opts(["Male", "Female", "Other"], e.gender)}</select></div>${f("f_dob", "Date of birth", e.dob, "date")}${f("f_doj", "Date of joining", e.doj, "date")}${f("f_dol", "Date of leaving", e.dol, "date")}
        <div><label class="lbl">Department</label><input id="f_dep" list="dl_dep" value="${esc(e.department || "")}"></div>${f("f_des", "Designation", e.designation)}${f("f_grade", "Grade", e.grade)}${f("f_mob", "Mobile", e.mobile)}${f("f_mail", "E-mail", e.email, "email")}
        <div><label class="lbl">Shift</label><select id="f_shift"><option value="">—</option>${opts(L.shifts.filter((s) => s.active || s.id === e.shift_id).map((s) => [s.id, s.name + " (" + s.start_time + "–" + s.end_time + ")"]), e.shift_id)}</select></div>
        ${f("f_bio", "Biometric ID", e.bio_id, "", "ID enrolled on the machine")}<div><label class="lbl">Status</label><select id="f_status">${opts([["active", "Active"], ["inactive", "Inactive"], ["left", "Left"]], e.status)}</select></div>
        <div><label class="lbl" for="f_pat">Category</label><select id="f_pat">${opts([["", "Auto (by punch time: usually after 8:30 = staff)"], ["general", "Staff · general shift"], ["rotation", "Worker · rotation shift"]], e.shift_pattern || "")}</select><div class="mut" style="font-size:12px">Staff absence goes in its own Telegram report (09:30); workers go in the first / second shift reports.</div></div></div>
      ${money() ? `<details class="opt" open><summary>Salary and statutory</summary><div class="frm" style="margin-top:8px"><div><label class="lbl">Paid</label><select id="f_pt">${opts([["monthly", "Monthly salary (pay for days worked)"], ["daily", "Daily wage"], ["fixed", "Fixed amount (not reduced for absence)"]], e.pay_type)}</select></div>
        ${f("f_hpd", "Working hours per day (for the overtime rate)", e.hours_per_day == null ? 8 : e.hours_per_day, "number")}
        ${f("f_basic", "Basic + DA (₹ per month / per day)", e.basic, "number")}${f("f_hra", "HRA", e.hra, "number")}${f("f_ca", "Conveyance allowance (CA)", ph.conv, "number")}${f("f_pi", "Performance incentive", ph.perf, "number")}${f("f_bonm", "Bonus (monthly)", ph.bonus, "number")}${f("f_spl", "Special allowance", e.special, "number")}${f("f_oth", "Other allowance", e.other_allow, "number")}
        ${f("f_otr", "Overtime rate ₹ per hour (blank = 2 × Basic+DA ÷ 26 ÷ 8)", ph.ot_rate, "number")}${f("f_pb", "Production bonus per month (PB1 + PB2 + PB3)", ph.pb, "number")}${f("f_adv", "Salary advance recovered per month", ph.adv, "number")}</div>
        <div class="row" style="margin-top:8px">${cb("f_pf", "Provident fund (PF) - tick only if this person pays PF", e.pf)}${cb("f_esi", "ESI", e.esi)}${cb("f_ptx", "Professional tax", e.pt)}${cb("f_ot", "Overtime eligible", e.ot_eligible)}${cb("f_bon", "Attendance bonus eligible", e.bonus_eligible)}${cb("f_vpf", "Voluntary PF above the PF limit", ph.vpf !== false)}<span class="mut" id="f_gross"></span></div>
        <div class="frm">${f("f_uan", "UAN", e.uan)}${f("f_esin", "ESI number", e.esi_no)}${f("f_pan", "PAN", e.pan)}${f("f_bank", "Bank", e.bank_name)}${f("f_acc", "Account number", e.bank_account)}${f("f_ifsc", "IFSC", e.ifsc)}</div></details>` : ""}
      <div class="row" style="margin-top:12px">${ed() ? '<button class="btn" id="fsave">Save</button>' : ""}${!isNew && isAdmin() ? '<button class="btn r o" id="fdel">Delete</button>' : ""}<span class="mut" id="fmsg"></span></div>`);
    const gross = () => { if (!$("#f_gross")) return; $("#f_gross").textContent = "Monthly gross ₹ " + rs0(+V("f_basic") + +V("f_hra") + +V("f_ca") + +V("f_pi") + +V("f_bonm") + +V("f_spl") + +V("f_oth")); };
    if (money()) ["f_basic", "f_hra", "f_ca", "f_pi", "f_bonm", "f_spl", "f_oth"].forEach((i) => ($("#" + i).oninput = gross)); gross();
    $("#xc").onclick = closeM;
    if ($("#fsave")) $("#fsave").onclick = async () => {
      const p = { id: e.id, shift_pattern: V("f_pat"), emp_code: V("f_code"), name: V("f_name"), gender: V("f_gender"), dob: V("f_dob"), doj: V("f_doj"), dol: V("f_dol"), department: V("f_dep"), designation: V("f_des"), grade: V("f_grade"), mobile: V("f_mob"), email: V("f_mail"), shift_id: V("f_shift"), bio_id: V("f_bio"), status: V("f_status") };
      if (money()) Object.assign(p, { pay_type: V("f_pt"), basic: V("f_basic"), hra: V("f_hra"), special: V("f_spl"), other_allow: V("f_oth"), pf: V("f_pf"), esi: V("f_esi"), pt: V("f_ptx"), ot_eligible: V("f_ot"), bonus_eligible: V("f_bon"), hours_per_day: V("f_hpd"), uan: V("f_uan"), esi_no: V("f_esin"), pan: V("f_pan"), bank_name: V("f_bank"), bank_account: V("f_acc"), ifsc: V("f_ifsc") });
      if (money()) { const nn = (id) => (V(id) === "" ? undefined : Math.max(0, +V(id) || 0)), heads = Object.assign({}, ph, { conv: nn("f_ca"), perf: nn("f_pi"), bonus: nn("f_bonm"), ot_rate: nn("f_otr"), pb: nn("f_pb"), adv: nn("f_adv"), vpf: !!V("f_vpf") }); Object.keys(heads).forEach((k) => heads[k] === undefined && delete heads[k]); p.pay_heads = heads; }
      try { await call("kmr_hrms_employee_save", { p }); closeM(); say("Saved.", true); await loadAll(); drawEmp(); } catch (er) { $("#fmsg").textContent = er.message; $("#fmsg").style.color = "var(--r)"; }
    };
    if ($("#fdel")) $("#fdel").onclick = async () => { if (!confirm("Delete this employee with their attendance, punches and leave? A person who has left should be set to Left instead.")) return; try { await call("kmr_hrms_employee_delete", { p_id: e.id }); closeM(); await loadAll(); drawEmp(); } catch (er) { $("#fmsg").textContent = er.message; } };
  }

  /* ================= attendance ================= */
  const ABBR = { P: "P", HD: "½", A: "A", L: "L", U: "U", WO: "W", H: "H", MP: "?" };
  /* a person who has left is listed only for the month he worked in or left in */
  const shown = (e, A, from) => e.status === "active" || (e.dol && String(e.dol).slice(0, 10) >= from) || A.attendance.some((r) => r.employee_id === e.id && ["P", "HD", "MP", "L", "U"].includes(r.status));
  async function drawAtt() {
    const L = S.load; if (!S.month) S.month = L.today.slice(0, 7);
    const { from, to } = C.monthRange(S.month), nd = C.monthDays(S.month), el = $("#att");
    await autoWork();
    const A = holFix(await getAtt(from, to), from, to), lockedM = A.locked.includes(S.month);
    const by = {}; A.attendance.forEach((r) => { by[r.employee_id + "|" + String(r.work_date).slice(0, 10)] = r; });
    const dep = V("ad") || "", depts = [...new Set(L.employees.map((e) => e.department).filter(Boolean))].sort();
    const emps = L.employees.filter((e) => shown(e, A, from) && (!dep || e.department === dep));
    const days = Array.from({ length: nd }, (_, i) => from.slice(0, 8) + String(i + 1).padStart(2, "0"));
    const noRows = !A.attendance.length, byEmp = {}; A.attendance.forEach((r) => { (byEmp[r.employee_id] || (byEmp[r.employee_id] = [])).push(r); });
    el.innerHTML = `<div class="row"><input type="month" id="am" value="${S.month}" style="max-width:170px"><select id="ad" style="max-width:190px"><option value="">All departments</option>${opts(depts, dep)}</select><span class="grow"></span>
      ${ed() ? `<button class="btn" id="awork"${lockedM ? " disabled" : ""}>Work out attendance from punches</button><button class="btn o" id="apun">+ Add a punch</button><button class="btn o" id="aros">Import shift roster</button><button class="btn o" id="aimp">Import attendance sheet</button><button class="btn o" id="atidy"${lockedM ? " disabled" : ""}>Tidy people from this month</button><button class="btn o" id="aclr"${lockedM ? " disabled" : ""}>Clear imported / hand-entered days</button>` : ""}<button class="btn o" id="acsv">Export sheet (CSV)</button></div>
      ${lockedM ? `<div class="guide">🔒 The payroll of ${perName(S.month)} is finalised. Attendance of this month cannot be changed unless the payroll is re-opened.</div>` : ""}
      ${noRows && ed() && !lockedM ? `<div class="guide">No attendance has been worked out for ${perName(S.month)} yet. Press <b>Work out attendance from punches</b>: it reads the punches of the machines (and the ones you added), applies each person's shift, holidays and approved leave, and fills in Present / Absent / Late / Overtime for every day. Days you correct by hand are never overwritten.</div>` : ""}
      <div class="note"><span class="s-P" style="padding:1px 7px;border-radius:6px">P</span> present · <span class="s-HD" style="padding:1px 7px;border-radius:6px">½</span> half day · <span class="s-A" style="padding:1px 7px;border-radius:6px">A</span> absent · <span class="s-L" style="padding:1px 7px;border-radius:6px">L</span> paid leave · <span class="s-U" style="padding:1px 7px;border-radius:6px">U</span> unpaid leave · <span class="s-WO" style="padding:1px 7px;border-radius:6px">W</span> weekly off · <span class="s-H" style="padding:1px 7px;border-radius:6px">H</span> holiday · <span class="s-MP" style="padding:1px 7px;border-radius:6px">?</span> missed punch. Click a day to see the punches or to correct it.</div>
      ${emps.length ? `<div class="twrap"><table class="sheetg att"><thead><tr><th class="nm">Employee</th>${days.map((d) => `<th class="${C.dow(d) === 0 ? "wk" : ""}">${+d.slice(8)}<small class="dw">${DOW[C.dow(d)]}</small></th>`).join("")}<th>Paid days</th><th>Absent</th><th>Late days</th><th>OT h (Overtime hours)</th></tr></thead><tbody>${emps.map((e) => {
        const rows = byEmp[e.id] || [], sm = C.summary(e, rows, S.month, L.leave_types);
        return `<tr><td class="nm">${esc(e.name)}<div class="mut">${esc(e.emp_code)}</div></td>${days.map((d) => { const r = by[e.id + "|" + d]; return `<td class="c ${r ? "s-" + r.status : ""}${r && r.source === "manual" ? " mn" : ""} ${C.dow(d) === 0 && !r ? "wk" : ""}" data-c="${e.id}|${d}">${r ? ABBR[r.status] : ""}</td>`; }).join("")}<td><b>${sm.paid_days}</b></td><td>${sm.absent + sm.missed || ""}</td><td>${sm.late_count || ""}</td><td>${sm.ot_min ? (sm.ot_min / 60).toFixed(1) : ""}</td></tr>`;
      }).join("")}</tbody></table></div><div class="note"><span class="mnkey"></span> small corner mark = entered or corrected by hand</div>` : `<div class="empty">No employees yet.</div>`}`;
    $("#am").onchange = () => { S.month = V("am") || S.month; drawAtt(); }; $("#ad").onchange = () => drawAtt();
    if ($("#awork")) $("#awork").onclick = workOut; if ($("#apun")) $("#apun").onclick = () => punchForm(); if ($("#aros")) $("#aros").onclick = rosterImport; if ($("#aimp")) $("#aimp").onclick = attendanceImport; if ($("#atidy")) $("#atidy").onclick = async () => {
      const { from, to } = C.monthRange(S.month), A2 = await getAtt(from, to), act = S.load.employees.filter((e) => e.status === "active");
      const rowsOf = (e) => A2.attendance.filter((r) => r.employee_id === e.id);
      const gone = act.filter((e) => !rowsOf(e).some((r) => r.status !== "A" && r.status !== "WO" && r.status !== "H")), ot = act.filter((e) => !e.ot_eligible && rowsOf(e).some((r) => r.ot_min > 0));
      if (!gone.length && !ot.length) return say("Nothing to tidy.", true);
      if (!confirm(`Set ${gone.length} people with no attendance at all in ${perName(S.month)} to Left, and switch Overtime on for ${ot.length} people who have overtime?`)) return;
      try { for (const e of gone) await call("kmr_hrms_employee_save", { p: { id: e.id, status: "left" } }); for (const e of ot) await call("kmr_hrms_employee_save", { p: { id: e.id, ot_eligible: true } }); await loadAll(); say(`${gone.length} set to Left, overtime on for ${ot.length}.`, true); drawAtt(); } catch (er) { say(er.message); }
    };
    if ($("#aclr")) $("#aclr").onclick = async () => {
      const { from, to } = C.monthRange(S.month);
      if (!confirm(`Remove every imported or hand-entered attendance day of ${perName(S.month)} for all employees? Days worked out from punches are not touched.`)) return;
      try { let n = 0; for (const e of S.load.employees) n += +(await call("kmr_hrms_att_reset", { p_employee: e.id, p_from: from, p_to: to })) || 0; say(`${n} day(s) removed.`, true); drawAtt(); } catch (er) { say(er.message); }
    };
    $("#acsv").onclick = () => dl(`attendance-${S.month}.csv`, toCsv([["Code", "Name", "Department", ...days.map((d) => +d.slice(8)), "Paid days", "Absent", "Late days", "OT hours"], ...emps.map((e) => { const rows = A.attendance.filter((r) => r.employee_id === e.id), sm = C.summary(e, rows, S.month, L.leave_types); return [e.emp_code, e.name, e.department || "", ...days.map((d) => (by[e.id + "|" + d] || {}).status || ""), sm.paid_days, sm.absent + sm.missed, sm.late_count, (sm.ot_min / 60).toFixed(1)]; })]), "text/csv");
    sheetEvents("#att", by, (r) => ST[r.status] + (r.in_at ? " · " + tm(r.in_at) + "–" + tm(r.out_at) : "") + (r.remarks ? " · " + r.remarks : "") + (r.source === "manual" ? " · entered by hand" : ""));
  }
  /* one click handler and one hover handler for a whole sheet (instead of one per day cell): quicker to draw and to answer */
  function sheetEvents(root, by, tip) {
    const t = document.querySelector(root + " table.sheetg"); if (!t) return;
    t.addEventListener("click", (e) => { const td = e.target.closest("td[data-c]"); if (!td) return; const [id, d] = td.dataset.c.split("|"); dayForm(id, d); });
    t.addEventListener("mouseover", (e) => { const td = e.target.closest("td[data-c]"); if (!td || td.title) return; const r = by[td.dataset.c]; if (r) td.title = tip(r); });
  }
  /* ================= hours sheet: every day of every person, regular hours (top left) and overtime hours (bottom right) in one cell ================= */
  /* Time register: the whole month, every employee, day by day - in time, out time, late, duty hours and overtime, colour coded */
  async function drawReg() {
    const L = S.load, el = $("#reg"); if (!S.rm) S.rm = L.today.slice(0, 7);
    if (!hasF("hrms.attendance")) { el.innerHTML = '<div class="empty">Attendance is not part of this plan.</div>'; return; }
    const { from, to } = C.monthRange(S.rm), nd = C.monthDays(S.rm);
    el.innerHTML = '<div class="empty">Loading the month…</div>';
    await autoWork();   // days since the last visit are worked out from the punches first, so the register is never behind
    let raw; try { raw = await call("kmr_hrms_att_lite", { p_from: from, p_to: to }); } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    const A = holFix({ attendance: (raw || []).map((a) => ({ employee_id: a[0], work_date: String(a[1]).slice(0, 10), status: a[2], ot_min: a[3], late_min: a[4], leave_code: a[5], worked_min: a[6], in_at: a[7], remarks: a[8], out_at: a[9] })) }, from, to);
    const by = {}; A.attendance.forEach((r) => { by[r.employee_id + "|" + r.work_date] = r; });
    const days = Array.from({ length: nd }, (_, i) => from.slice(0, 8) + String(i + 1).padStart(2, "0"));
    const dep = S.rd || "", q = (S.rq || "").toLowerCase(), depts = [...new Set(L.employees.map((e) => e.department).filter(Boolean))].sort();
    const E = L.employees.filter((e) => shown(e, A, from) && (!dep || e.department === dep) && (!q || (e.name + " " + e.emp_code).toLowerCase().includes(q))).sort((a, b) => (/^new employee/i.test(a.name) ? 1 : 0) - (/^new employee/i.test(b.name) ? 1 : 0) || String(a.name).localeCompare(String(b.name)));
    const hm = (m) => { m = Math.round(+m || 0); return m ? Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0") : ""; };
    const sh = (e) => shiftOf(e) || L.shifts.find((x) => x.active) || C.DEFAULT_SHIFT;
    const ITEMS = [["in", "In time"], ["out", "Out time"], ["late", "Late (h:mm)"], ["duty", "Duty (h:mm)"], ["ot", "OT (h:mm)"]];
    const cell = (e, d, k) => { const r = by[e.id + "|" + d]; if (!r) return ["", ""];
      const st = r.status, cls = "s-" + st;
      if (k === "in") return [r.in_at ? tm(r.in_at) : st === "P" || st === "HD" || st === "MP" ? "?" : st, cls];
      if (k === "out") return [r.out_at ? tm(r.out_at) : r.in_at ? "?" : "", r.in_at && !r.out_at ? "s-MP" : cls];
      if (k === "late") return [hm(r.late_min), +r.late_min ? "rg-late" : ""];
      if (k === "duty") { const full = +sh(e).full_day_min || 0, w = +r.worked_min || 0; return [hm(w), w && full && w < full ? "rg-short" : w ? "rg-ok" : ""]; }
      return [hm(r.ot_min), +r.ot_min ? "rg-ot" : ""]; };
    const tot = (e, k) => { let n = 0, m = 0; days.forEach((d) => { const r = by[e.id + "|" + d]; if (!r) return; if (k === "in" && r.in_at) n++; if (k === "out" && r.out_at) n++; if (k === "late" && +r.late_min) { n++; m += +r.late_min; } if (k === "duty") m += +r.worked_min || 0; if (k === "ot") m += +r.ot_min || 0; });
      return k === "in" || k === "out" ? n + " day(s)" : k === "late" ? (n ? n + "× · " + hm(m) : "") : hm(m); };
    const dw = (d) => DOW[C.dow(d)];
    el.innerHTML = `<style>#reg .rg td,#reg .rg th{padding:3px 4px;font-size:11.5px;text-align:center;white-space:nowrap;border:1px solid #e5e9f2}#reg .rg th{position:sticky;top:0;z-index:3;background:#0c1a3a;color:#fff}#reg .rg .stk{position:sticky;left:0;z-index:2;background:#fff;text-align:left}#reg .rg th.stk{z-index:4;background:#0c1a3a}
        #reg .rg tr.e1 td{border-top:2px solid #94a3b8}#reg .rg-late{background:#fee2e2;color:#991b1b;font-weight:700}#reg .rg-ot{background:#ede9fe;color:#5b21b6;font-weight:700}#reg .rg-short{background:#fef3c7;color:#92400e}#reg .rg-ok{color:#166534}#reg .rg th.we{background:#334155}#reg .onlyprint{display:none}@media print{#reg .onlyprint{display:block}#reg .twrap{max-height:none!important;overflow:visible!important}}</style>
      <div class="row noprint"><input type="month" id="rg_m" value="${esc(S.rm)}" style="max-width:170px"><select id="rg_d" style="max-width:190px"><option value="">All departments</option>${depts.map((x) => `<option${x === dep ? " selected" : ""}>${esc(x)}</option>`).join("")}</select><input id="rg_q" placeholder="Search name or code" value="${esc(S.rq || "")}" style="max-width:220px"><span class="grow"></span><button class="btn o" id="rg_csv">Excel</button><button class="btn o" id="rg_pdf">Print / PDF</button></div>
      <div class="note noprint">Colours: <span class="chip s-P">P present</span> <span class="chip s-HD">half day</span> <span class="chip s-A">absent</span> <span class="chip s-L">leave</span> <span class="chip s-WO">weekly off</span> <span class="chip s-H">holiday</span> <span class="chip s-MP">punch missing</span> <span class="chip rg-late">late</span> <span class="chip rg-short">duty below a full day</span> <span class="chip rg-ot">overtime</span>. OT (overtime) counts only when a person stays more than ${+cfg().ot_min_after || 0} minutes after the shift end; then all the time after the shift end is overtime. ${E.length} employee(s).</div>
      <h3 class="onlyprint" style="margin:0 0 6px">Time register · ${perName(S.rm)}</h3>
      <div class="twrap" style="max-height:75vh"><table class="rg" style="min-width:0;border-collapse:collapse"><thead><tr><th class="stk">Sl no</th><th class="stk" style="left:42px">Code · Name</th><th>Item</th>${days.map((d) => `<th class="${["Sun"].includes(dw(d)) ? "we" : ""}">${+d.slice(8)}<br>${dw(d)}</th>`).join("")}<th>Total</th></tr></thead><tbody>
      ${E.map((e, i) => ITEMS.map(([k, lab], j) => `<tr class="${j === 0 ? "e1" : ""}">${j === 0 ? `<td class="stk" rowspan="5" style="vertical-align:top">${i + 1}</td><td class="stk" rowspan="5" style="left:42px;vertical-align:top;min-width:150px"><b>${esc(e.name)}</b><br><span class="mut">${esc(e.emp_code)}${e.department ? " · " + esc(e.department) : ""}<br>${e.shift_id ? `Shift ${esc(sh(e).name || "")} ${esc(String(sh(e).start_time || "").slice(0, 5))}–${esc(String(sh(e).end_time || "").slice(0, 5))}` : "Shift: found each day from the first punch"}</span></td>` : ""}<td style="text-align:left;font-weight:600">${lab}</td>${days.map((d) => { const [v, c] = cell(e, d, k); return `<td class="${c}">${esc(v)}</td>`; }).join("")}<td><b>${esc(tot(e, k))}</b></td></tr>`).join("")).join("") || `<tr><td colspan="${nd + 4}" class="mut">No employees.</td></tr>`}</tbody></table></div>`;
    $("#rg_m").onchange = () => { S.rm = V("rg_m") || S.rm; drawReg(); };
    $("#rg_d").onchange = () => { S.rd = V("rg_d"); drawReg(); };
    let tq; $("#rg_q").oninput = () => { clearTimeout(tq); tq = setTimeout(() => { S.rq = V("rg_q"); drawReg().then(() => { const x = $("#rg_q"); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }); }, 400); };
    $("#rg_csv").onclick = () => { const out = [["Sl no", "Code", "Name", "Department", "Item"].concat(days.map((d) => d.slice(8) + " " + dw(d)), ["Total"])];
      E.forEach((e, i) => ITEMS.forEach(([k, lab]) => out.push([i + 1, e.emp_code, e.name, e.department || "", lab].concat(days.map((d) => cell(e, d, k)[0]), [tot(e, k)]))));
      dl(`time-register-${S.rm}.csv`, out.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv"); };
    $("#rg_pdf").onclick = () => { if (window.KMRReport) KMRReport.set({ title: "Time register · " + perName(S.rm), doc: "", format: "KMR/HRM/F-05", rev: "01", date: "2026-12-05" }); window.print(); };
  }
  async function drawHrs() {
    const L = S.load; if (!S.hm) S.hm = L.today.slice(0, 7);
    const { from, to } = C.monthRange(S.hm), nd = C.monthDays(S.hm), el = $("#hrs");
    if (!hasF("hrms.attendance")) { el.innerHTML = '<div class="empty">Attendance is not part of this plan.</div>'; return; }
    await autoWork();
    const A = holFix(await getAtt(from, to), from, to), by = {}; A.attendance.forEach((r) => { by[r.employee_id + "|" + String(r.work_date).slice(0, 10)] = r; });
    const dep = V("hd") || "", q = (V("hq") || "").toLowerCase(), depts = [...new Set(L.employees.map((e) => e.department).filter(Boolean))].sort();
    const emps = L.employees.filter((e) => shown(e, A, from) && (!dep || e.department === dep) && (!q || (e.name + " " + e.emp_code).toLowerCase().includes(q)));
    const days = Array.from({ length: nd }, (_, i) => from.slice(0, 8) + String(i + 1).padStart(2, "0"));
    const hh = (m) => (m / 60).toFixed(1).replace(/\.0$/, ""), split = (r) => { const w = +r.worked_min || 0, o = Math.min(+r.ot_min || 0, w); return { reg: w - o, ot: o, w }; };
    const vw = S.hv || "both", pay = money(), byE = {}; A.attendance.forEach((r) => { (byE[r.employee_id] || (byE[r.employee_id] = [])).push(r); });
    let TR = 0, TO = 0, TS = 0, TP = 0;
    const lines = emps.map((e) => { let reg = 0, ot = 0, wd = 0, sal = 0, otp = 0;
      if (pay) { try { const sl = C.payOf(e, C.summary(e, byE[e.id] || [], S.hm, L.leave_types), S.hm, L.settings); otp = (sl.earnings.find((x) => x.code === "OT") || {}).amount || 0; sal = sl.gross - otp; } catch (er) { /* no pay set up for this person */ } }
      TS += sal; TP += otp; const cells = days.map((d) => { const r = by[e.id + "|" + d]; if (!r) return { d, r: null }; const s = split(r); if (s.w > 0) { reg += s.reg; ot += s.ot; wd++; } return { d, r, s }; }); TR += reg; TO += ot; return { e, cells, reg, ot, wd, sal, otp }; });
    el.innerHTML = `<div class="row"><input type="month" id="hm" value="${S.hm}" style="max-width:170px"><select id="hd" style="max-width:190px"><option value="">All departments</option>${opts(depts, dep)}</select><input type="search" id="hq" placeholder="Search name or code" value="${esc(q)}" style="max-width:200px"><select id="hv" style="max-width:240px" title="Choose which hours to show"><option value="both"${vw === "both" ? " selected" : ""}>Show: Both hours (working + OT)</option><option value="reg"${vw === "reg" ? " selected" : ""}>Show: Working hours only</option><option value="ot"${vw === "ot" ? " selected" : ""}>Show: OT hours only (Overtime)</option></select><span class="grow"></span><button class="btn o" id="hcsv">Export sheet (CSV)</button></div>
      <div class="note">Choose what to show with the <b>Show</b> box: both hours, working hours only, or OT (Overtime) hours only. In "both", each cell has the <b>working hours</b> on top and <span style="color:var(--r,#c0392b);font-weight:700">+OT hours</span> in red below it. Days without work show the status letter (A = Absent, W = Weekly off, H = Holiday, L = Paid leave, U = Unpaid leave, ? = Missed punch, ½ = Half day, P = Present). OT = Overtime. Regular hours = hours between first in and last out, less the overtime. Click a day to see the punches or correct it.</div>
      ${emps.length ? `<div class="twrap"><table class="sheetg"><thead><tr><th class="nm">Employee</th>${days.map((d) => `<th class="${C.dow(d) === 0 ? "wk" : ""}">${+d.slice(8)}<small class="dw">${DOW[C.dow(d)]}</small></th>`).join("")}<th>Days worked</th>${vw !== "ot" ? "<th>Working h (hours)</th>" : ""}${vw !== "reg" ? "<th>OT h (Overtime hours)</th>" : ""}${vw === "both" ? "<th>Total h (hours)</th>" : ""}${pay ? "<th title=\"Salary earned for the days recorded so far this month, before deductions\">Salary earned so far (₹)</th><th title=\"Overtime pay earned so far this month\">OT pay earned so far (₹)</th><th title=\"Salary + OT pay earned so far\">Total earned so far (₹)</th>" : ""}</tr></thead><tbody>${lines.map((x) => `<tr><td class="nm">${esc(x.e.name)}<div class="mut">${esc(x.e.emp_code)}</div></td>${x.cells.map((c) => !c.r ? `<td class="st ${C.dow(c.d) === 0 ? "wk" : ""}"></td>` : c.s.w > 0 ? `<td class="c hcell ${C.dow(c.d) === 0 ? "wk" : ""}" data-v="${hh(vw === "reg" ? c.s.reg : vw === "ot" ? c.s.ot : c.s.reg + c.s.ot)}" data-c="${x.e.id}|${c.d}">${vw === "ot" ? `<b class="otv">${c.s.ot ? hh(c.s.ot) : "–"}</b>` : `<b>${c.s.reg ? hh(c.s.reg) : "–"}</b>${vw === "both" && c.s.ot ? `<i>+${hh(c.s.ot)}</i>` : ""}`}</td>` : `<td class="c hcell st s-${c.r.status}" data-v="${ABBR[c.r.status]}" data-c="${x.e.id}|${c.d}">${ABBR[c.r.status]}</td>`).join("")}<td>${x.wd || ""}</td>${vw !== "ot" ? `<td><b>${x.reg ? hh(x.reg) : ""}</b></td>` : ""}${vw !== "reg" ? `<td><b style="color:var(--r,#c0392b)">${x.ot ? hh(x.ot) : ""}</b></td>` : ""}${vw === "both" ? `<td><b>${x.reg + x.ot ? hh(x.reg + x.ot) : ""}</b></td>` : ""}${pay ? `<td class="num">${x.sal ? rs0(x.sal) : ""}</td><td class="num" style="color:var(--r,#c0392b)">${x.otp ? rs0(x.otp) : ""}</td><td class="num"><b>${x.sal + x.otp ? rs0(x.sal + x.otp) : ""}</b></td>` : ""}</tr>`).join("")}<tr><td class="nm"><b>Total</b></td>${days.map((d) => { let r = 0, o = 0; lines.forEach((x) => { const c = x.cells[+d.slice(8) - 1]; if (c && c.s && c.s.w > 0) { r += c.s.reg; o += c.s.ot; } }); return `<td class="hcell st">${vw === "ot" ? `<b class="otv">${o ? hh(o) : ""}</b>` : `<b>${r ? hh(r) : ""}</b>${vw === "both" && o ? `<i>+${hh(o)}</i>` : ""}`}</td>`; }).join("")}<td></td>${vw !== "ot" ? `<td><b>${hh(TR)}</b></td>` : ""}${vw !== "reg" ? `<td><b style="color:var(--r,#c0392b)">${hh(TO)}</b></td>` : ""}${vw === "both" ? `<td><b>${hh(TR + TO)}</b></td>` : ""}${pay ? `<td class="num"><b>${rs0(TS)}</b></td><td class="num" style="color:var(--r,#c0392b)"><b>${rs0(TP)}</b></td><td class="num"><b>${rs0(TS + TP)}</b></td>` : ""}</tr></tbody></table></div>` : `<div class="empty">No employees match.</div>`}`;
    $("#hm").onchange = () => { S.hm = V("hm") || S.hm; drawHrs(); }; $("#hd").onchange = () => drawHrs(); $("#hq").onchange = () => drawHrs(); $("#hv").onchange = () => { S.hv = V("hv"); drawHrs(); };
    $("#hcsv").onclick = () => dl(`hours-${S.hm}.csv`, toCsv([["Code", "Name", "Department", "Type", ...days.map((d) => +d.slice(8)), "Total", ...(pay ? ["Salary earned so far", "OT pay earned so far", "Total earned so far"] : [])], ...lines.flatMap((x) => [[x.e.emp_code, x.e.name, x.e.department || "", "Regular h", ...x.cells.map((c) => (c.s && c.s.w > 0 ? hh(c.s.reg) : (c.r ? c.r.status : ""))), hh(x.reg), ...(pay ? [Math.round(x.sal), Math.round(x.otp), Math.round(x.sal + x.otp)] : [])], [x.e.emp_code, x.e.name, x.e.department || "", "OT h", ...x.cells.map((c) => (c.s && c.s.ot ? hh(c.s.ot) : "")), hh(x.ot), ...(pay ? ["", "", ""] : [])]])]), "text/csv");
    sheetEvents("#hrs", by, (r) => { const q = split(r); return ST[r.status] + " · " + tm(r.in_at) + "–" + tm(r.out_at) + " · regular " + hh(q.reg) + " h (hours), overtime " + hh(q.ot) + " h (hours)"; });
  }
  /* ================= review: missed punches and long absence ================= */
  async function drawRev() {
    const L = S.load, el = $("#rev"); if (!S.rm) S.rm = L.today.slice(0, 7); if (!S.rdays) S.rdays = 7;
    if (!hasF("hrms.attendance")) { el.innerHTML = '<div class="empty">Attendance is not part of this plan.</div>'; return; }
    await autoWork();
    const { from, to } = C.monthRange(S.rm), em = {}; L.employees.forEach((e) => { em[e.id] = e; });
    const Am = holFix(await getAtt(from, to)), mp = Am.attendance.filter((r) => r.status === "MP" && em[r.employee_id] && em[r.employee_id].status !== "left").sort((x, y) => (em[x.employee_id].name + x.work_date).localeCompare(em[y.employee_id].name + y.work_date));
    const t = L.today, end = C.addDays(t, -1), beg = C.addDays(end, -90), A3 = holFix(await getAtt(beg, end)), rows = {};
    A3.attendance.forEach((r) => { (rows[r.employee_id] = rows[r.employee_id] || []).push(r); });
    const N = Math.max(2, +S.rdays || 7), list = [];
    L.employees.filter((e) => e.status === "active").forEach((e) => {
      const rs = (rows[e.id] || []).sort((x, y) => String(y.work_date).localeCompare(String(x.work_date))); if (!rs.length) return;
      let ab = 0, last = null; for (const r of rs) { if (r.status === "A") ab++; else if (r.status === "WO" || r.status === "H") continue; else { last = String(r.work_date).slice(0, 10); break; } }
      if (ab >= N) list.push({ e, ab, last, since: last ? C.addDays(last, 1) : String(rs[rs.length - 1].work_date).slice(0, 10) });
    });
    list.sort((x, y) => y.ab - x.ab);
    const left = L.employees.filter((e) => e.status === "left" && e.dol).sort((x, y) => String(y.dol).localeCompare(String(x.dol))).slice(0, 15);
    el.innerHTML = `<div class="note">Two lists to review. Fix what is wrong, or mark people who no longer come as <b>left</b>: they disappear from every list and are counted in attrition from their last working day.</div>
      <h3 style="margin:14px 0 6px">Missed punches</h3>
      <div class="row"><input type="month" id="rm" value="${S.rm}" style="max-width:170px"><span class="mut">${mp.length} day(s) with one punch only. Click Fix to enter the missing punch.</span></div>
      ${mp.length ? `<div class="twrap" style="max-height:340px"><table style="min-width:0"><thead><tr><th>Employee</th><th>Code</th><th>Department</th><th>Date</th><th>Punch</th><th></th></tr></thead><tbody>${mp.map((r) => { const e = em[r.employee_id]; return `<tr><td>${esc(e.name)}</td><td>${esc(e.emp_code)}</td><td>${esc(e.department || "")}</td><td>${fmt(r.work_date)}</td><td>${r.in_at ? tm(r.in_at) : ""}</td><td>${ed() ? `<button class="btn o s" data-fx="${e.id}|${String(r.work_date).slice(0, 10)}">Fix</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>` : `<div class="empty">No missed punches in ${perName(S.rm)}.</div>`}
      <h3 style="margin:22px 0 6px">Long absent</h3>
      <div class="row"><label class="lbl" style="margin:0">Absent for at least</label><input type="number" id="rd" min="2" value="${N}" style="max-width:80px"><span class="mut">days in a row, up to yesterday (weekly offs and holidays do not break the run). Switch the person off when he has left.</span></div>
      ${list.length ? `<div class="twrap" style="max-height:420px"><table style="min-width:0"><thead><tr><th>Employee</th><th>Code</th><th>Department</th><th>Last present</th><th>Absent days</th><th>Still working</th></tr></thead><tbody>${list.map((x) => `<tr><td>${esc(x.e.name)}</td><td>${esc(x.e.emp_code)}</td><td>${esc(x.e.department || "")}</td><td>${x.last ? fmt(x.last) : "not in the last 3 months"}</td><td><b>${x.ab}</b></td><td><label class="sw"><input type="checkbox" data-lv="${x.e.id}|${x.last || x.since}" checked${ed() ? "" : " disabled"}><i></i></label></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">Nobody has been absent for ${N} days or more.</div>`}
      ${left.length ? `<h3 style="margin:22px 0 6px">Recently left</h3><div class="twrap" style="max-height:300px"><table style="min-width:0"><thead><tr><th>Employee</th><th>Code</th><th>Last working day</th><th>Left</th></tr></thead><tbody>${left.map((e) => `<tr><td>${esc(e.name)}</td><td>${esc(e.emp_code)}</td><td>${fmt(e.dol)}</td><td><label class="sw"><input type="checkbox" data-lv="${e.id}|" ${ed() ? "" : "disabled"}><i></i></label></td></tr>`).join("")}</tbody></table></div><div class="note">Switch back on to bring a person back as working.</div>` : ""}`;
    $("#rm").onchange = () => { S.rm = V("rm") || S.rm; drawRev(); }; $("#rd").onchange = () => { S.rdays = +V("rd") || 7; drawRev(); };
    el.querySelectorAll("[data-fx]").forEach((b) => (b.onclick = () => { const [id, d] = b.dataset.fx.split("|"); dayForm(id, d); }));
    el.querySelectorAll("[data-lv]").forEach((c) => (c.onchange = async () => {
      const [id, d] = c.dataset.lv.split("|"), x = em[id], on = c.checked;
      try { await call("kmr_hrms_employee_save", { p: on ? { id, status: "active", dol: "" } : { id, status: "left", dol: d || null } }); x.status = on ? "active" : "left"; x.dol = on ? null : d; say(on ? x.name + " is working again." : x.name + " is marked as left" + (d ? " from " + fmt(d) : "") + ". Counted in attrition.", true); setTimeout(drawRev, 900); } catch (er) { c.checked = !on; say(er.message); }
    }));
  }
  /* ================= presentation: management review of HR KPIs from the live records ================= */
  async function drawPres() {
    const L = S.load, el = $("#pres"); if (!S.pm) S.pm = L.today.slice(0, 7);
    if (el._kp) { el._kp.reload(); return; }
    if (!window.KMRPresent) { el.innerHTML = '<div class="empty">The presentation module did not load. Refresh the page.</div>'; return; }
    el._kp = KMRPresent.mount(el, { app: "hrms", code: "hrms", stdKey: "hrms", appName: "HRM & Payroll", company: (QP.ctx && QP.ctx.company) || "", slug: QP.slug, call, canEdit: ed(),
      controls: [{ id: "month", label: "Month", type: "month", value: S.pm }],
      load: async (v) => {
        const per = v.month || S.pm; S.pm = per; S.dm = per; await dashLoad(per.slice(0, 4) !== (S.dc && S.dc.year));
        const y = +per.slice(0, 4), cur = +per.slice(5, 7), all = () => true, cost = money();
        const yr = Array.from({ length: 12 }, (_, i) => dashStats(y + "-" + String(i + 1).padStart(2, "0"), all)), m = yr[cur - 1], pm = cur > 1 ? yr[cur - 2] : null;
        const lab = MON.map((x) => x.slice(0, 3)), ser = (f) => yr.map((x) => (x.has ? f(x) : null)), pickp = (x, f) => (x && x.has ? f(x) : null);
        const missed = (x) => x.list.reduce((s, r) => s + (r.sm.missed || 0), 0), mpPct = (x) => (x.att + missed(x) ? missed(x) / (x.att + missed(x)) * 100 : null);
        const latePct = (x) => (x.att ? x.late / x.att * 100 : null), absPct = (x) => (x.exp ? x.absent / x.exp * 100 : null), otHead = (x) => (x.head ? x.otH / x.head : null);
        const ytdLeft = yr.slice(0, cur).reduce((s, x) => s + x.left, 0), avgHead = yr.slice(0, cur).filter((x) => x.head).reduce((s, x, _, a) => s + x.head / a.length, 0), ytdAttr = avgHead ? ytdLeft / avgHead * 100 : null;
        const kpis = [
          { id: "att", name: "Attendance %", value: m.pct, unit: "%", target: 95, tol: 3, dir: "high", prev: pickp(pm, (x) => x.pct), trend: ser((x) => x.pct), std: [["ISO", "7.1.2"], ["IATF", "7.1.2"], ["ISO", "9.1.1"], ["ISO", "9.1.3"], ["VDA", "P6"]], why: "Days present (half days count 0.5) divided by the days the person was expected to work (month days less weekly offs, holidays and days before joining / after leaving)." },
          { id: "abs", name: "Absenteeism %", value: m.has ? absPct(m) : null, unit: "%", target: 3, tol: 50, dir: "low", prev: pickp(pm, absPct), trend: ser(absPct), std: [["ISO", "7.1.2"], ["IATF", "7.1.2"], ["ISO", "9.1.3"]], why: "Absent days (including missed-punch days) divided by expected working days." },
          { id: "late", name: "Late arrivals %", value: m.has ? latePct(m) : null, unit: "%", target: 5, tol: 40, dir: "low", prev: pickp(pm, latePct), trend: ser(latePct), std: [["ISO", "7.1.2"], ["ISO", "8.1"]], why: "Late arrivals (after shift start plus grace) divided by present days." },
          { id: "mp", name: "Missed punches %", value: m.has ? mpPct(m) : null, unit: "%", target: 1, amber: 3, dir: "low", prev: pickp(pm, mpPct), trend: ser(mpPct), std: [["ISO", "7.5.2"], ["ISO", "7.5.3"], ["IATF", "7.5.3.2.1"]], why: "Days with one punch only, divided by days present plus missed. Each one needs a correction on the Review screen so the record is complete." },
          { id: "oth", name: "Overtime hours per employee", value: m.has ? otHead(m) : null, unit: "h", target: 20, tol: 25, dir: "low", prev: pickp(pm, otHead), trend: ser(otHead), std: [["ISO", "8.1"], ["IATF", "7.1.2"]], why: "Overtime hours of the month divided by the headcount. Overtime applies only to people with OT switched on; all hours on holidays and weekly offs count as overtime." },
          { id: "attr", name: "Attrition % (month)", value: m.attr, unit: "%", target: 2, amber: 3, dir: "low", prev: pickp(pm, (x) => x.attr), trend: ser((x) => x.attr), std: [["ISO", "7.1.2"], ["IATF", "7.1.2"], ["ISO", "9.1.3"]], why: "People who left in the month divided by the average of opening and closing headcount." },
          { id: "attry", name: "Attrition % (year to date)", value: ytdAttr, unit: "%", target: 1.25 * cur, amber: 1.75 * cur, dir: "low", std: [["ISO", "7.1.2"], ["ISO", "9.1.3"]], why: "Leavers since January divided by the average headcount; target is 15% for the year, spread by month." },
          { id: "head", name: "Headcount (month end)", value: m.head, unit: "", std: [["ISO", "7.1.2"]], prev: pm ? pm.head : null, trend: yr.map((x) => (x.head || x.start ? x.head : null)), why: "People in service on the last day of the month." },
          { id: "join", name: "Joiners", value: m.join, unit: "", std: [["ISO", "7.1.2"]], why: "People whose date of joining is in the month." },
          { id: "left", name: "Leavers", value: m.left, unit: "", std: [["ISO", "7.1.2"]], why: "People whose date of leaving is in the month." }];
        if (cost) {
          const otPct = (x) => (x.cost ? x.otCost / x.cost * 100 : null), cph = (x) => (x.head ? x.cost / x.head : null);
          kpis.push({ id: "cost", name: "Manpower cost", value: m.has ? m.cost : null, unit: "₹", prev: pickp(pm, (x) => x.cost), trend: ser((x) => x.cost), std: [["ISO", "9.1.3"], ["ISO", "8.1"]], why: "Gross pay plus the employer's PF and ESI contributions, for everyone in service." },
            { id: "otc", name: "Overtime cost", value: m.has ? m.otCost : null, unit: "₹", prev: pickp(pm, (x) => x.otCost), trend: ser((x) => x.otCost), std: [["ISO", "8.1"], ["ISO", "9.1.3"]], why: "The overtime earnings line of the payroll." },
            { id: "otp", name: "Overtime cost % of manpower cost", value: m.has ? otPct(m) : null, unit: "%", target: 8, tol: 25, dir: "low", prev: pickp(pm, otPct), trend: ser(otPct), std: [["ISO", "8.1"], ["ISO", "9.1.3"]], why: "Overtime cost divided by manpower cost." },
            { id: "cph", name: "Cost per employee", value: m.has ? cph(m) : null, unit: "₹", prev: pickp(pm, cph), trend: ser(cph), std: [["ISO", "9.1.3"]], why: "Manpower cost divided by headcount." });
          if (S.dc && S.dc.kpi) {
            const P = payKpis(yr, y), pm2 = cur > 1 ? P[cur - 2] : null, mp = P[cur - 1];
            kpis.push({ id: "cps", name: "Employee cost % of sales", value: mp.costPct, unit: "%", target: 15, tol: 10, dir: "low", prev: pm2 ? pm2.costPct : null, trend: P.map((p) => p.costPct), std: [["ISO", "9.1.3"], ["ISO", "9.3.2"]], why: "Employee cost (from the payroll, or estimated) divided by the month's sales value (Sales Flow invoices, or typed on the Dashboard)." },
              { id: "sph", name: "Sales per employee", value: mp.perHead, unit: "₹", prev: pm2 ? pm2.perHead : null, trend: P.map((p) => p.perHead), std: [["ISO", "9.1.3"]], why: "Sales value divided by the month-end headcount." },
              { id: "ots", name: "Overtime cost % of sales", value: mp.otSales, unit: "%", target: 1.5, tol: 25, dir: "low", prev: pm2 ? pm2.otSales : null, trend: P.map((p) => p.otSales), std: [["ISO", "8.1"], ["ISO", "9.1.3"]], why: "Overtime cost divided by sales value." });
          }
        }
        const charts = [
          { title: "Attendance % - month by month", kind: "line", kpi: "att", labels: lab, series: [{ name: "Attendance %", values: ser((x) => x.pct) }], note: "Target 95%. Months without attendance records are left blank." },
          { title: "Absenteeism % and late arrivals %", kind: "bar", kpi: "abs", labels: lab, series: [{ name: "Absenteeism %", values: ser(absPct) }, { name: "Late arrivals %", values: ser(latePct) }] },
          { title: "Attrition % - month by month", kind: "bar", kpi: "attr", labels: lab, series: [{ name: "Attrition %", values: ser((x) => x.attr) }], note: "Leavers: " + yr.map((x, i) => lab[i] + " " + x.left).filter((_, i) => i < cur).join(", ") },
          { title: "Overtime hours per employee", kind: "bar", kpi: "oth", labels: lab, series: [{ name: "OT h / employee", values: ser(otHead) }] }];
        if (cost) charts.push({ title: "Manpower cost and overtime cost (₹)", kind: "bar", kpi: "cost", labels: lab, series: [{ name: "Manpower cost", values: ser((x) => x.cost) }, { name: "Overtime cost", values: ser((x) => x.otCost) }] });
        const depts = [...new Set(L.employees.map((e) => e.department).filter(Boolean))].sort();
        if (depts.length > 1) { const ds = depts.map((d) => dashStats(per, (e) => e.department === d)); charts.push({ title: "Department comparison - " + perName(per), kind: "bar", labels: depts, series: [{ name: "Attendance %", values: ds.map((x) => x.pct) }, { name: "Absenteeism %", values: ds.map(absPct) }] }); }
        const top = m.list.slice().sort((x, y2) => y2.otH - x.otH).slice(0, 10).filter((r) => r.otH > 0);
        if (top.length) charts.push({ title: "Top 10 overtime hours - " + perName(per), kind: "bar", kpi: "oth", labels: top.map((r) => r.e.name.split(" ")[0]), series: [{ name: "OT hours", values: top.map((r) => r.otH) }], note: top.map((r) => esc(r.e.name) + " " + r.otH.toFixed(1) + " h").join("<br>") });
        return { period: perName(per), kpis, charts };
      } });
  }
  const slim = (r) => ({ employee_id: r.employee_id, work_date: r.work_date, in_at: r.in_at, out_at: r.out_at, worked_min: r.worked_min, late_min: r.late_min, early_min: r.early_min, ot_min: r.ot_min, status: r.status, leave_code: r.leave_code, source: r.source, remarks: r.remarks });
  /* attendance is worked out by itself from the punches: no button needed. Runs when the dashboard or Attendance opens, for this month and last month. */
  async function autoWork() {
    if (!ed() || !hasF("hrms.attendance") || (S.autoAt && Date.now() - S.autoAt < 90000)) return 0;
    S.autoAt = Date.now(); let n = 0;
    try {
      const t = S.load.today, cur = t.slice(0, 7), prev = C.addDays(cur + "-01", -1).slice(0, 7);
      for (const per of [prev, cur]) {
        const { from, to } = C.monthRange(per), last = to > t ? t : to; if (last < from) continue;
        const A = await getAtt(from, to); if ((A.locked || []).includes(per)) continue;
        const rows = changedOnly(A, buildFrom(A, from, last).rows);
        if (rows.length) { const r = await saveRows(rows, "auto"); n += r.saved; }
      }
    } catch (e) { /* quiet: the person can still press the button on the Attendance tab */ }
    return n;
  }
  /* only the days that differ from what is saved are sent: far fewer rows, so saving is quick */
  function changedOnly(A, rows) {
    const have = {}; A.attendance.forEach((r) => { have[r.employee_id + "|" + String(r.work_date).slice(0, 10)] = r; });
    const tsEq = (a, b) => (a ? Date.parse(a) : 0) === (b ? Date.parse(b) : 0), num = (v) => +v || 0;
    return rows.filter((r) => { const o = have[r.employee_id + "|" + r.work_date]; return !o || (o.source !== "manual" && (o.status !== r.status || !tsEq(o.in_at, r.in_at) || !tsEq(o.out_at, r.out_at) || num(o.ot_min) !== num(r.ot_min) || num(o.late_min) !== num(r.late_min))); });
  }
  async function saveRows(rows, mode) {
    const tot = { saved: 0, locked: 0, kept_manual: 0 };
    for (let i = 0; i < rows.length; i += 800) { const r = await call("kmr_hrms_att_save", { p: { mode, rows: rows.slice(i, i + 800).map(slim) } }); tot.saved += r.saved; tot.locked += r.locked; tot.kept_manual += r.kept_manual; }
    return tot;
  }
  /* shift roster: who works which shift on which day (rotating shifts). File columns: Employee Code, Date, Shift; optional Start, End, Grace create shifts that do not exist yet. */
  function rosterImport() {
    pickFile(".csv,.txt,.tsv", async (text) => {
      try {
        const t = parseCsv(text); if (t.length < 2) return say("The file has no rows.");
        const head = t[0].map((h) => h.toLowerCase().replace(/[^a-z_]+/g, "_").replace(/^_|_$/g, "")), ix = (...n) => head.findIndex((h) => n.includes(h));
        const ic = ix("emp_code", "employee_code", "code"), idt = ix("date", "work_date"), is = ix("shift", "shift_name"), ist = ix("start", "start_time"), ien = ix("end", "end_time"), ig = ix("grace", "grace_min");
        if (ic < 0 || idt < 0 || is < 0) return say("The file needs the columns Employee Code, Date and Shift.");
        const L = S.load, byCode = {}; L.employees.forEach((e) => { byCode[String(e.emp_code).toLowerCase()] = e; });
        const hm = (v) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || "").trim()); return m ? m[1].padStart(2, "0") + ":" + m[2] : ""; };
        const rows = [], miss = new Set(), want = {};
        t.slice(1).forEach((r) => {
          const code = (r[ic] || "").trim(), date = (r[idt] || "").trim().slice(0, 10), sn = (r[is] || "").trim(); if (!code || !date || !sn) return;
          const e = byCode[code.toLowerCase()]; if (!e) { miss.add(code); return; }
          rows.push([e.id, date, sn]); if (!want[sn.toLowerCase()]) want[sn.toLowerCase()] = { name: sn, start: hm(ist >= 0 ? r[ist] : ""), end: hm(ien >= 0 ? r[ien] : ""), grace: ig >= 0 ? +r[ig] || 0 : 0 };
        });
        if (!rows.length) return say("No row matches an employee. Add the employees first (Employees tab), using the same codes as in the file.");
        const have = {}; L.shifts.forEach((x) => { have[x.name.toLowerCase()] = x; });
        const make = Object.values(want).filter((w) => !have[w.name.toLowerCase()]), bad = make.filter((w) => !w.start || !w.end);
        if (bad.length) return say("These shifts do not exist yet and the file gives no Start and End time for them: " + bad.map((w) => w.name).join(", ") + ". Add them in Setup, or add Start and End columns to the file.");
        if (!confirm(`Set the shift of ${rows.length} day(s) for ${new Set(rows.map((r) => r[0])).size} people.` + (make.length ? ` These new shifts will be created: ${make.map((w) => w.name + " " + w.start + "-" + w.end).join(", ")}.` : "") + (miss.size ? ` ${miss.size} employee code(s) in the file are not in the HRM and will be skipped.` : "") + " Continue?")) return;
        for (const w of make) await call("kmr_hrms_shift_save", { p: { name: w.name, start_time: w.start, end_time: w.end, grace_min: w.grace, break_min: 0, half_day_min: 240, full_day_min: 450, night: w.end <= w.start, weekly_off: [0], active: true } });
        if (make.length) await loadAll();
        const sid = {}; S.load.shifts.forEach((x) => { sid[x.name.toLowerCase()] = x.id; }); const tot = { saved: 0, locked: 0 };
        for (let i = 0; i < rows.length; i += 5000) { const r = await call("kmr_hrms_roster_save", { p: { rows: rows.slice(i, i + 5000).map((x) => ({ employee_id: x[0], work_date: x[1], shift_id: sid[x[2].toLowerCase()] })) } }); tot.saved += r.saved; tot.locked += r.locked; }
        say(`Shift roster saved for ${tot.saved} day(s)` + (tot.locked ? `, ${tot.locked} day(s) in a finalised month were not changed` : "") + (miss.size ? `. Not in the HRM: ${[...miss].slice(0, 5).join(", ")}${miss.size > 5 ? "…" : ""}` : "") + ". Now press Work out attendance from punches.", true);
        if (cfg().status_rule !== "shift" && confirm("Judge each day by its shift (late arrival or early leaving = half day, like your attendance machine software)? Press Cancel to keep judging by hours worked.")) { await call("kmr_hrms_settings_save", { p: Object.assign({}, S.load.settings, { status_rule: "shift" }) }); await loadAll(); }
        drawAtt();
      } catch (e) { say(/roster/i.test(e.message) && /function|schema|exist/i.test(e.message) ? "The shift roster is not switched on in the database yet. Run the file 0087_hrm_shift_roster.sql once in the Supabase SQL editor, then try again." : e.message); }
    });
  }
  /* attendance sheet from another system (for example the machine software's timecard report), day by day: Employee Code, Date, Status, In, Out, OT Minutes, Remarks.
     The days are saved exactly as given and are kept when attendance is worked out from punches again. */
  function attendanceImport() {
    pickFile(".csv,.txt,.tsv", async (text) => {
      try {
        const t = parseCsv(text); if (t.length < 2) return say("The file has no rows.");
        const head = t[0].map((h) => h.toLowerCase().replace(/[^a-z_]+/g, "_").replace(/^_|_$/g, "")), ix = (...n) => head.findIndex((h) => n.includes(h));
        const ic = ix("emp_code", "employee_code", "code"), idt = ix("date", "work_date"), ist = ix("status"), iin = ix("in", "in_time"), iout = ix("out", "out_time"), iot = ix("ot_minutes", "ot_min"), irm = ix("remarks", "remark");
        if (ic < 0 || idt < 0 || ist < 0) return say("The file needs the columns Employee Code, Date and Status (P, HD, A, L, U, WO, H, MP).");
        const byCode = {}; S.load.employees.forEach((e) => { byCode[String(e.emp_code).toLowerCase()] = e; });
        const OK = ["P", "HD", "A", "L", "U", "WO", "H", "MP"], rows = [], miss = new Set(); let bad = 0;
        t.slice(1).forEach((r) => {
          const code = (r[ic] || "").trim(), date = (r[idt] || "").trim().slice(0, 10), st = (r[ist] || "").trim().toUpperCase(); if (!code && !date) return;
          const e = byCode[code.toLowerCase()]; if (!e) { miss.add(code); return; } if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !OK.includes(st)) { bad++; return; }
          const ti = iin >= 0 ? (r[iin] || "").trim() : "", to = iout >= 0 ? (r[iout] || "").trim() : "", inI = ti ? atLocal(date, ti) : null; let outI = to ? atLocal(date, to) : null;
          if (inI && outI && outI <= inI) outI = new Date(Date.parse(outI) + 864e5).toISOString();
          rows.push({ employee_id: e.id, work_date: date, status: st, in_at: inI, out_at: outI, worked_min: inI && outI ? Math.round((Date.parse(outI) - Date.parse(inI)) / 6e4) : 0, ot_min: iot >= 0 ? Math.max(0, Math.round(+r[iot] || 0)) : 0, source: "manual", remarks: irm >= 0 ? (r[irm] || "").trim() || null : null });
        });
        if (!rows.length) return say("No row could be used. Check that the employee codes exist in the HRM (Employees tab) and the dates look like 2026-09-01.");
        const ds = rows.map((x) => x.work_date).sort();
        if (!confirm(`Save ${rows.length} attendance day(s) for ${new Set(rows.map((x) => x.employee_id)).size} people, ${ds[0]} to ${ds[ds.length - 1]}? They are saved exactly as in the file and are not changed when you work out attendance from punches. Days already saved for the same person and date are replaced.` + (miss.size ? ` ${miss.size} employee code(s) are not in the HRM and will be skipped.` : "") + (bad ? ` ${bad} row(s) have a wrong date or status and will be skipped.` : ""))) return;
        const tot = { saved: 0, locked: 0 };
        for (let i = 0; i < rows.length; i += 3000) { const r = await call("kmr_hrms_att_save", { p: { mode: "manual", rows: rows.slice(i, i + 3000) } }); tot.saved += r.saved; tot.locked += r.locked; }
        say(`${tot.saved} attendance day(s) saved` + (tot.locked ? `, ${tot.locked} day(s) in a finalised month were not changed` : "") + (miss.size ? `. Not in the HRM: ${[...miss].slice(0, 5).join(", ")}${miss.size > 5 ? "…" : ""}` : "") + ".", true);
        drawAtt();
      } catch (e) { say(e.message); }
    });
  }
  async function workOut() {
    const { from, to } = C.monthRange(S.month), last = to > S.load.today ? S.load.today : to;
    if (last < from) return say("This month has not started yet.");
    const btn = $("#awork"); btn.disabled = true; btn.textContent = "Working out…";
    try {
      const A = await getAtt(from, to), b = buildFrom(A, from, last), r = await saveRows(changedOnly(A, b.rows), "auto"), uk = Object.keys(b.unknown);
      say(`Attendance worked out: ${r.saved} day(s) saved${r.kept_manual ? `, ${r.kept_manual} day(s) you entered by hand were kept` : ""}${r.locked ? `, ${r.locked} day(s) in a finalised month were not changed` : ""}.` + (uk.length ? ` Punches from ID ${uk.slice(0, 5).join(", ")} match no employee (set the Biometric ID on the person).` : ""), true);
    } catch (e) { say(e.message); }
    drawAtt();
  }
  function dayForm(empId, date) {
    const L = S.load, e = L.employees.find((x) => x.id === empId), A = S.att, sh = shiftOf(e) || L.shifts.find((s) => s.active) || C.DEFAULT_SHIFT;
    const r = A.attendance.find((x) => x.employee_id === empId && String(x.work_date).slice(0, 10) === date);
    const lockedM = A.locked.includes(date.slice(0, 7)), can = ed() && !lockedM;
    const ps = A.punches.filter((p) => (p.employee_id === empId || (!p.employee_id && e.bio_id && p.bio_id === e.bio_id)) && C.workDateOf(p.at, sh, tz()) === date);
    open(`<div class="row"><b class="grow" style="font-size:16px">${esc(e.name)} · ${fmt(date)}</b><button class="btn o s" id="xc">Close</button></div>
      <div class="note">${r ? `Now: ${esc(ST[r.status])}${r.source === "manual" ? " (entered by hand)" : r.source === "leave" ? " (from leave)" : r.source === "rule" ? " (by rule)" : " (from punches)"}${r.late_min ? " · late " + r.late_min + " min" : ""}${r.ot_min ? " · overtime " + (r.ot_min / 60).toFixed(1) + " h" : ""}` : "Nothing worked out for this day yet."}</div>
      <h4 style="margin:8px 0 4px">Punches</h4>${ps.length ? `<table style="min-width:0"><tbody>${ps.map((p) => `<tr><td>${tm(p.at)}</td><td>${esc(p.direction || "")}</td><td>${esc(p.verify)}</td><td>${esc(p.source)}</td><td class="num">${can ? `<button class="btn r s" data-dp="${p.id}">Delete</button>` : ""}</td></tr>`).join("")}</tbody></table>` : '<div class="mut">No punches this day.</div>'}
      ${can ? `<hr style="border:0;border-top:1px solid var(--line);margin:12px 0"><h4 style="margin:0 0 6px">Correct this day by hand</h4><div class="frm"><div><label class="lbl">Status</label><select id="d_st">${opts(Object.keys(ST).map((k) => [k, ST[k]]), r ? r.status : "P")}</select></div>
        <div><label class="lbl">In (HH:MM)</label><input id="d_in" type="time" value="${r && r.in_at ? tm(r.in_at) : ""}"></div><div><label class="lbl">Out (HH:MM)</label><input id="d_out" type="time" value="${r && r.out_at ? tm(r.out_at) : ""}"></div>
        <div><label class="lbl">Leave type (leave only)</label><select id="d_lv"><option value="">—</option>${opts(L.leave_types.map((t) => [t.code, t.code + " - " + t.name]), r && r.leave_code)}</select></div><div style="grid-column:1/-1"><label class="lbl">Reason / remarks</label><input id="d_rm" value="${esc((r && r.source === "manual" && r.remarks) || "")}"></div></div>
        <div class="row" style="margin-top:10px"><button class="btn" id="dsave">Save</button>${r && r.source === "manual" ? '<button class="btn o" id="drst">Go back to punches</button>' : ""}<button class="btn o" id="dpun">+ Add a punch</button><span class="mut" id="dmsg"></span></div>` : lockedM ? '<div class="guide">🔒 This month’s payroll is finalised.</div>' : ""}`);
    $("#xc").onclick = closeM;
    document.querySelectorAll("[data-dp]").forEach((b) => (b.onclick = async () => { try { await call("kmr_hrms_punch_delete", { p_ids: [b.dataset.dp] }); closeM(); say("Punch deleted. Work out attendance again to update the day.", true); drawAtt(); } catch (er) { say(er.message); } }));
    if ($("#dpun")) $("#dpun").onclick = () => punchForm(empId, date);
    if ($("#drst")) $("#drst").onclick = async () => { try { await call("kmr_hrms_att_reset", { p_employee: empId, p_from: date, p_to: date }); closeM(); await workOut(); } catch (er) { say(er.message); } };
    if ($("#dsave")) $("#dsave").onclick = async () => {
      try {
        const st = V("d_st"), inI = V("d_in") ? atLocal(date, V("d_in")) : null; let outI = V("d_out") ? atLocal(date, V("d_out")) : null; if (inI && outI && outI <= inI) outI = new Date(Date.parse(outI) + 864e5).toISOString();
        const row = { employee_id: empId, work_date: date, status: st, in_at: inI, out_at: outI, worked_min: 0, late_min: 0, early_min: 0, ot_min: 0, leave_code: ["L", "U"].includes(st) ? V("d_lv") || null : null, remarks: V("d_rm") || "Entered by hand" };
        if (inI && outI && ["P", "HD", "A"].includes(st)) { const m = C.dayRow(e, sh, date, [inI, outI], { settings: L.settings, holidays: {}, leaves: [], today: "9999-12-31" }); if (m) Object.assign(row, { worked_min: m.worked_min, late_min: m.late_min, early_min: m.early_min, ot_min: m.ot_min }); }
        const prev = S.att, per = date.slice(0, 7), rg = C.monthRange(per);
        await call("kmr_hrms_att_save", { p: { mode: "manual", rows: [row] } }); closeM(); say("Saved.", true);
        if (prev && prev.attendance) {                                                                                       // update the one day on screen: no full download again
          const rr = Object.assign({}, row, { source: "manual" }), i = prev.attendance.findIndex((x) => x.employee_id === empId && String(x.work_date).slice(0, 10) === date);
          if (i >= 0) prev.attendance[i] = Object.assign({}, prev.attendance[i], rr); else prev.attendance.push(rr);
          holFix(prev); S.att = prev; S.attC = { k: rg.from + "|" + rg.to, t: Date.now(), A: prev };
        }
        hashGo() === "hrs" ? drawHrs() : drawAtt();
      } catch (er) { $("#dmsg").textContent = er.message; $("#dmsg").style.color = "var(--r)"; }
    };
  }
  function punchForm(empId, date) {
    const L = S.load, emps = activeEmps();
    open(`<div class="row"><b class="grow" style="font-size:16px">Add a punch by hand</b><button class="btn o s" id="xc">Close</button></div><div class="note">For a person who forgot to punch or when a machine was down. The punch is marked “manual” and can be deleted later.</div>
      <div class="frm"><div><label class="lbl">Employee</label><select id="p_e">${opts(emps.map((e) => [e.id, e.emp_code + " - " + e.name]), empId)}</select></div><div><label class="lbl">Date</label><input id="p_d" type="date" value="${date || L.today}"></div><div><label class="lbl">Time</label><input id="p_t" type="time" value="09:00"></div>
        <div><label class="lbl">In / out</label><select id="p_dir"><option value="">Not stated</option><option value="in">In</option><option value="out">Out</option></select></div></div>
      <div class="row" style="margin-top:10px"><button class="btn" id="psave">Add punch</button><span class="mut" id="pmsg"></span></div>`);
    $("#xc").onclick = closeM;
    $("#psave").onclick = async () => {
      try { const e = L.employees.find((x) => x.id === V("p_e")); if (!e) throw new Error("Choose the employee."); if (!V("p_t")) throw new Error("Enter the time.");
        const r = await call("kmr_hrms_punch_import", { p: { source: "manual", rows: [{ employee_id: e.id, bio_id: e.bio_id || e.emp_code, time: atLocal(V("p_d"), V("p_t")), verify: "manual", direction: V("p_dir") }] } });
        closeM(); say(r.added ? "Punch added. Work out attendance again to update the day." : "That punch already exists.", !!r.added); if (hashGo() === "att") drawAtt(); } catch (er) { $("#pmsg").textContent = er.message; $("#pmsg").style.color = "var(--r)"; }
    };
  }

  /* ================= biometric machines ================= */
  const VENDORS = ["eSSL / ZKTeco", "ZKTeco", "eSSL", "Realtime", "Matrix COSEC", "Mantra", "Suprema", "Hikvision", "Anviz", "BioMax", "Other"];
  const MODES = [["finger", "Fingerprint"], ["face", "Face"], ["card", "Card"], ["palm", "Palm"], ["password", "Password"]];
  const SITE = "www.kmr-groups.com", PUSH_URL = "https://" + SITE + "/it/console/api/hrm/punch";
  const devState = (d) => !d.enabled ? ["x", "Switched off"] : d.protocol === "file" ? ["x", "File import"] : !d.last_seen ? ["x", "Never connected"] : Date.now() - new Date(d.last_seen) < 15 * 6e4 ? ["g", "Online"] : Date.now() - new Date(d.last_seen) < 24 * 36e5 ? ["a", "Seen " + ago(d.last_seen)] : ["r", "Silent since " + ago(d.last_seen)];
  async function drawDev() {
    const L = S.load, el = $("#dev"); if (!S.devFrom) { S.devFrom = C.addDays(L.today, -2); S.devTo = L.today; }
    let A = { punches: [] }; try { A = await getAtt(S.devFrom, S.devTo); } catch (e) { say(e.message); }
    const dv = Object.fromEntries(L.devices.map((d) => [d.id, d])), fo = V("dfil") || "all";
    const mapE = (p) => L.employees.find((e) => e.id === p.employee_id) || L.employees.find((e) => e.bio_id && e.bio_id === p.bio_id);
    let ps = A.punches.slice().reverse().filter((p) => fo === "all" || (fo === "unmatched" ? !mapE(p) : p.device_id === fo)); const total = ps.length; ps = ps.slice(0, 300);
    el.innerHTML = `<div class="guide"><b>How the machines connect.</b> Every fingerprint / face / card machine works with this app. Pick the way that fits your machine on <b>+ Add machine</b>: <b>Push (eSSL / ZKTeco / Realtime “cloud server”)</b>, <b>Universal push (JSON)</b> for any other make or a small bridge program, or <b>File import</b> from a USB drive or the machine’s software. People are matched by the <b>Biometric ID</b> set on the employee.</div>
      <div class="row"><b class="grow" style="font-size:15px">Machines</b>${ed() ? '<button class="btn" id="dadd">+ Add machine</button>' : ""}</div>
      ${L.devices.length ? `<div class="mach">${L.devices.map((d) => { const s = devState(d); return `<div class="card"><h3><span class="on-dot ${s[0] === "g" ? "up" : s[0] === "a" ? "mid" : ""}"></span>${esc(d.name)} ${d.sample ? '<span class="chip x">sample</span>' : ""}</h3><div class="kv"><div><span>Status</span><b>${esc(s[1])}</b></div><div><span>Connection</span><b>${{ adms: "Push (ADMS)", json: "Universal JSON", file: "File import" }[d.protocol]}</b></div><div><span>Make · model</span><b>${esc(d.vendor || "")}${d.model ? " · " + esc(d.model) : ""}</b></div><div><span>Identifies by</span><b>${esc((d.modes || []).map((m) => (MODES.find((x) => x[0] === m) || [0, m])[1]).join(", "))}</b></div><div><span>Place</span><b>${esc(d.location || "—")}</b></div><div><span>Last punch</span><b>${d.last_punch ? dtm(d.last_punch) : "—"}</b></div><div><span>Punches received</span><b>${d.punches_total}</b></div>${d.serial ? `<div><span>Serial no.</span><b class="mono">${esc(d.serial)}</b></div>` : ""}</div>${ed() ? `<div class="row" style="margin:10px 0 0"><button class="btn o s" data-d="${d.id}">Settings and connection</button></div>` : ""}</div>`; }).join("")}</div>` : `<div class="empty">No machine added yet.<br>Add your first machine, or use <b>Import punches from a file</b> below.</div>`}
      <h3 style="margin:18px 0 6px">Import punches from a file</h3>
      <div class="note">Any machine can export its attendance log (USB drive or its own software) as .dat, .csv or .txt: columns for the ID, the date and time, and optionally in/out. The file is read here in your browser; nothing is sent until you confirm.</div>
      <div class="row">${ed() ? `<select id="ifd" style="max-width:260px"><option value="">Machine (optional)</option>${L.devices.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select><button class="btn o" id="ifile">Choose file…</button>` : '<span class="mut">Editors can import files.</span>'}<span id="iprev" class="grow"></span></div>
      <h3 style="margin:18px 0 6px">Recent punches</h3>
      <div class="row"><label class="lbl" style="margin:0">From</label><input type="date" id="dfrom" value="${S.devFrom}" style="max-width:160px"><label class="lbl" style="margin:0">to</label><input type="date" id="dto" value="${S.devTo}" style="max-width:160px"><select id="dfil" style="max-width:220px">${opts([["all", "All machines"], ["unmatched", "Not matched to an employee"], ...L.devices.map((d) => [d.id, d.name])], fo)}</select><span class="mut">${total} punches${total > 300 ? " (showing the latest 300)" : ""}</span></div>
      ${ps.length ? `<div class="twrap"><table><thead><tr><th>Time</th><th>Employee</th><th>Bio ID</th><th>In/out</th><th>Method</th><th>Machine</th><th>Source</th><th></th></tr></thead><tbody>${ps.map((p) => { const e = mapE(p); return `<tr><td>${dtm(p.at)}</td><td>${e ? esc(e.name) : '<span class="chip r">not matched</span>'}</td><td>${esc(p.bio_id)}</td><td>${esc(p.direction || "")}</td><td>${esc(p.verify)}</td><td>${esc((dv[p.device_id] || {}).name || "—")}</td><td>${esc(p.source)}</td><td>${ed() ? `<button class="btn r s" data-dp="${p.id}">Delete</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>` : `<div class="empty">No punches in this period.</div>`}`;
    if ($("#dadd")) $("#dadd").onclick = () => devForm(null);
    document.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => devForm(L.devices.find((x) => x.id === b.dataset.d))));
    document.querySelectorAll("[data-dp]").forEach((b) => (b.onclick = async () => { if (!confirm("Delete this punch?")) return; try { await call("kmr_hrms_punch_delete", { p_ids: [b.dataset.dp] }); drawDev(); } catch (er) { say(er.message); } }));
    ["dfrom", "dto"].forEach((i) => ($("#" + i).onchange = () => { S.devFrom = V("dfrom") || S.devFrom; S.devTo = V("dto") || S.devTo; if (S.devTo < S.devFrom) S.devTo = S.devFrom; if (C.dnum(S.devTo) - C.dnum(S.devFrom) > 92) S.devFrom = C.addDays(S.devTo, -92); drawDev(); }));
    $("#dfil").onchange = drawDev; if ($("#ifile")) $("#ifile").onclick = importFile;
  }
  function importFile() {
    pickFile(".dat,.csv,.txt,.tsv,.log", (text, name) => {
      const r = C.parsePunchFile(text), dev = V("ifd");
      if (!r.rows.length) { $("#iprev").innerHTML = `<span style="color:var(--r)">No punches could be read from ${esc(name)}. Each line needs an ID and a date and time.</span>`; return; }
      const ids = new Set(r.rows.map((x) => x.bio_id)), times = r.rows.map((x) => x.time).sort();
      $("#iprev").innerHTML = `<b>${esc(name)}</b>: ${r.rows.length} punches of ${ids.size} people, ${times[0].slice(0, 10)} to ${times[times.length - 1].slice(0, 10)} (${esc(r.format)})${r.bad ? `, ${r.bad} line(s) not understood` : ""}. <button class="btn s" id="igo">Import</button>`;
      $("#igo").onclick = async () => {
        $("#igo").disabled = true; const tot = { added: 0, duplicate: 0, invalid: 0, unknown_ids: [] };
        try { for (let i = 0; i < r.rows.length; i += 5000) { const x = await call("kmr_hrms_punch_import", { p: { source: "import", device_id: dev || null, rows: r.rows.slice(i, i + 5000) } }); tot.added += x.added; tot.duplicate += x.duplicate; tot.invalid += x.invalid; x.unknown_ids.forEach((u) => !tot.unknown_ids.includes(u) && tot.unknown_ids.push(u)); }
          say(`${tot.added} punch(es) added${tot.duplicate ? `, ${tot.duplicate} already existed` : ""}${tot.invalid ? `, ${tot.invalid} invalid` : ""}.` + (tot.unknown_ids.length ? ` IDs not matched to an employee: ${tot.unknown_ids.slice(0, 8).join(", ")}${tot.unknown_ids.length > 8 ? "…" : ""} - set them as Biometric ID on the person.` : "") + " Now work out attendance in the Attendance tab.", true); await loadAll(); drawDev(); } catch (e) { say(e.message); $("#igo").disabled = false; }
      };
    });
  }
  function devForm(d) {
    const isNew = !d, L = S.load; d = d || { protocol: "adms", vendor: "eSSL", modes: ["finger"], enabled: true }; const BR = HP().MACHINES, brandNow = () => HP().brandOf(V("v_ven")) || HP().brandOf(HP().BRAND_ALIAS[d.vendor] || d.vendor) || BR[BR.length - 1]; if (HP().BRAND_ALIAS[d.vendor]) d.vendor = HP().BRAND_ALIAS[d.vendor];
    const f = (id, label, v, ph, type) => `<div><label class="lbl" for="${id}">${label}</label><input id="${id}" type="${type || "text"}" value="${esc(v == null ? "" : v)}" placeholder="${esc(ph || "")}"></div>`;
    open(`<div class="row"><b class="grow" style="font-size:16px">${isNew ? "Add machine" : "Machine · " + esc(d.name)}</b><button class="btn o s" id="xc">Close</button></div>
      <div class="frm">${f("v_name", "Name *", d.name, "Gate 1 fingerprint")}<div><label class="lbl">Make (brand)</label><select id="v_ven">${opts(BR.map((b) => b.brand).concat(BR.some((b) => b.brand === d.vendor) || !d.vendor ? [] : [d.vendor]), d.vendor)}</select></div><div><label class="lbl" for="v_mod">Model (pick or type)</label><input id="v_mod" list="dl_mod" value="${esc(d.model || "")}" placeholder="e.g. K40, MB160, X990"><datalist id="dl_mod"></datalist></div>
        <div><label class="lbl">How the machine sends punches</label><select id="v_pro">${opts([["adms", "Machine pushes by itself - eSSL / ZKTeco / Realtime “cloud server” (ADMS)"], ["json", "Connect by the machine’s IP (bridge program) / any make (JSON)"], ["file", "File import only (USB / machine software)"]], d.protocol)}</select></div>
        <div id="v_serbox">${f("v_ser", "Serial number *", d.serial, "printed on the machine")}</div>${f("v_loc", "Place", d.location, "Main gate")}${f("v_ip", "Machine IP and port", d.ip, "192.168.1.201:4370")}</div>
      <div class="row" style="margin-top:8px"><span class="lbl" style="margin:0">Identifies by</span>${MODES.map((m) => `<label style="display:flex;gap:5px;align-items:center"><input type="checkbox" class="v_mode" value="${m[0]}" style="width:auto"${(d.modes || []).includes(m[0]) ? " checked" : ""}> ${m[1]}</label>`).join("")}<label style="display:flex;gap:5px;align-items:center;margin-left:auto"><input type="checkbox" id="v_en" style="width:auto"${d.enabled ? " checked" : ""}> Active</label></div>
      <div style="margin-top:8px"><label class="lbl">Notes</label><input id="v_not" value="${esc(d.notes || "")}"></div><div id="v_how"></div>
      <div class="row" style="margin-top:12px"><button class="btn" id="vsave">Save</button>${!isNew ? '<button class="btn r o" id="vdel">Delete machine</button>' : ""}<span class="mut" id="vmsg"></span></div>`);
    const brandUI = () => { const b = brandNow(); $("#dl_mod").innerHTML = b.models.map((m) => `<option>${esc(m)}</option>`).join(""); };
    const EB = { on: false, srv: ".\\SQLEXPRESS", db: "eBioServerNew", dev: "1=MC1, 2=MC2" };
    const bridgeBox = (b, d, key) => {
      const ipv = V("v_ip").trim();
      if (b.brand === "Realtime") return `<div class="guide" style="margin:8px 0"><b>Realtime machines with the “Attendance Tracker” program (live, nothing in the machine changes).</b> Realtime’s program can copy every punch into a database table. A small program reads that table and sends the punches here.<ol style="margin:6px 0 6px 18px;padding:0"><li>On the PC that has Realtime Attendance Tracker, install a free <b>MySQL</b> (or use SQL Server) and make an empty database, for example <code>attendance</code>, with a table <code>AttendanceLogs</code> (columns <code>EmployeeCode, LogDateTime, Direction</code>) and a read-only user.</li><li>In Attendance Tracker open <b>Data Converter → Realtime Data Integration</b>, choose the database type, type the server, database, user and password, keep the table name <code>AttendanceLogs</code>, press <b>Test Connection</b> and <b>Save</b>.</li><li>Download the program below, put the database password in it, and double-click it on that PC: it hides in the system tray, starts with Windows by itself and loads every missed day. It checks every 2 minutes.</li></ol><div class="row" style="margin:8px 0 0"><button class="btn s" id="vrtb"${!isNew && d.push_key ? "" : " disabled"}>Download the Realtime bridge (kmr_realtime_bridge.pyw)</button>${isNew ? '<span class="mut">Save the machine first to get its key.</span>' : ""}</div><div class="note" style="margin:6px 0 0">Realtime’s own cloud push and program keep working as before; this only reads the table. People are matched by the <b>Biometric ID</b> = the employee code in the machine (leading zeros are ignored).</div></div>`;
      if (b.link !== "zk") return `<div class="note" style="margin:6px 0">${esc(b.brand)} machines do not use the ZKTeco protocol, so the ready-made bridge does not apply.${b.brand === "Realtime" ? " Realtime machines (RS9w …) use Realtime’s own “FkWeb” protocol on port 5005: until a bridge for it is added, export the log with Realtime’s software and use <b>Import punches from a file</b>." : ""} Use the machine maker’s software / API to export or call the log and send it with the request above, or use <b>File import</b>. If you tell us the model we can add a ready bridge.</div>`;
      const eb = EB;
      return `<div class="guide" style="margin:8px 0"><b>Connect by the machine’s IP address.</b> Type the machine’s IP (and port, usually 4370) above and save. Then download the bridge program and run it on any PC that is on the same network as the machine and stays switched on (it needs Python installed). Double-click the file: no window opens, a small KMR icon appears near the clock (green = sending, red = problem). It starts by itself with Windows and a Windows task restarts it every 5 minutes if it ever stops. Right-click the icon: <i>Send now</i>, <i>Re-pull data from a date</i>, <i>Start with Windows</i>, <i>Change close password</i>, <i>Open log</i>, <i>Quit</i> (asks the close password). It reads the new punches every 5 minutes, also sends the names enrolled on the machine, and any biometric ID not yet in Employees is added as an employee automatically. ${ipv ? "" : "<b>Enter the IP first.</b>"}<div class="row" style="margin:8px 0 0"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="v_eb"${eb.on ? " checked" : ""}> This PC also runs the eSSL <b>eBioServer</b> software (SQL Server): read its database too (more than one machine, full history)</label></div>${eb.on ? `<div class="row" style="margin:6px 0 0">${f("v_ebs", "SQL Server on that PC", eb.srv, ".\\SQLEXPRESS")}${f("v_ebd", "Database", eb.db, "eBioServerNew")}${f("v_ebm", "Machines: DeviceId=name", eb.dev, "1=MC1, 2=MC2")}</div>` : ""}<div class="row" style="margin:8px 0 0"><button class="btn s" id="vbridge"${ipv && !isNew ? "" : " disabled"}>Download the bridge program (kmr_bridge.pyw)</button>${isNew ? '<span class="mut">Save the machine first.</span>' : ""}</div></div>`;
    };
    const how = () => {
      const pro = V("v_pro"), key = d.push_key || "(save the machine first to get its key)", ser = V("v_ser") || "(serial number)";
      $("#v_serbox").style.display = ""; const sl = document.querySelector("label[for=v_ser]"); if (sl) sl.textContent = pro === "adms" ? "Serial number *" : "Serial number (optional)";
      $("#v_how").innerHTML = pro === "adms" ? `<div class="guide" style="margin-top:10px"><b>On the machine</b> (menu <b>Comm. → Cloud Server Setting</b>, also called <i>ADMS</i> or <i>Web Server</i>; eSSL, ZKTeco and Realtime use the same push protocol):<div class="cmd">Server address :  ${SITE}\nServer port    :  443   (switch on HTTPS / SSL if the machine has that option)\nProxy          :  off\nSerial number  :  ${esc(ser)}   (System info → Device)</div><div class="note" style="margin:0">Enrol each person on the machine with the same ID as the <b>Biometric ID</b> in Employees. The machine sends every punch within seconds, and again after a power or network break, so nothing is lost. <b>Note:</b> older firmware that can only talk plain HTTP on port 80 cannot reach a secure (HTTPS) address; use <i>Universal push</i> with a bridge program or <i>File import</i> for those machines.</div></div>`
        : pro === "json" ? `<div class="guide" style="margin-top:10px"><b>Send punches as JSON</b> from the machine’s software, a small bridge program or a script on your PC / server (works for any make: Matrix, Mantra, Suprema, Hikvision, Anviz, BioMax …):<div class="cmd">POST ${PUSH_URL}\nx-device-key: ${esc(key)}\nContent-Type: application/json\n\n{"punches":[{"bio_id":"101","time":"2026-10-14 09:02:11","verify":"finger","direction":"in"}]}</div>${bridgeBox(brandNow(), d, key)}<div class="note" style="margin:0"><code>time</code> is the machine’s own clock in the company time zone (or an ISO time with +05:30 / Z). <code>verify</code>: finger, face, card, palm or password. A list of up to 5,000 punches can be sent at once; punches already received are ignored, so it is safe to resend. ${isNew ? "" : '<button class="btn o s" id="vkey">Make a new key</button>'}</div></div>`
        : `<div class="guide" style="margin-top:10px">Export the attendance log from the machine (USB drive or its software) and use <b>Import punches from a file</b> on this screen. No connection is needed.</div>`;
      if ($("#v_eb")) $("#v_eb").onchange = () => { EB.on = $("#v_eb").checked; how(); };
      ["v_ebs:srv", "v_ebd:db", "v_ebm:dev"].forEach((x) => { const [i, k] = x.split(":"); if ($("#" + i)) $("#" + i).oninput = () => { EB[k] = $("#" + i).value; }; });
      if ($("#vbridge")) $("#vbridge").onclick = () => { const m = V("v_ip").trim().match(/^([^:\s]+)(?::(\d+))?$/); if (!m) return say("Type the IP like 192.168.1.201 or 192.168.1.201:4370."); const devs = {}; if (EB.on) String(EB.dev).split(",").forEach((t) => { const q = t.split("="); const n = parseInt(q[0], 10); if (n) devs[n] = (q[1] || "MC" + n).trim(); }); dl("kmr_bridge.pyw", HP().bridgeScript({ name: V("v_name"), ip: m[1], port: +(m[2] || brandNow().port || 4370), key: d.push_key, url: PUSH_URL, every: 5, ebio: EB.on && Object.keys(devs).length ? { server: EB.srv, db: EB.db, devices: devs } : null }), "text/x-python"); };
      if ($("#vrtb")) $("#vrtb").onclick = () => dl("kmr_realtime_bridge.pyw", HP().realtimeBridgeScript({ url: PUSH_URL, key: d.push_key, every: 2, name: V("v_name") }), "text/x-python");
      if ($("#vkey")) $("#vkey").onclick = async () => { if (!confirm("Make a new key? The old key stops working at once; update the bridge program with the new one.")) return; try { d.push_key = await call("kmr_hrms_device_key", { p_id: d.id }); how(); say("New key made.", true); } catch (er) { $("#vmsg").textContent = er.message; } };
    };
    $("#v_ven").onchange = () => { brandUI(); if (isNew) { $("#v_pro").value = brandNow().protocol; } how(); };
    $("#v_pro").onchange = how; $("#v_ser").oninput = how; $("#v_ip").oninput = how; brandUI(); how();
    $("#xc").onclick = closeM;
    $("#vsave").onclick = async () => {
      try { const p = { id: d.id, name: V("v_name"), vendor: V("v_ven"), model: V("v_mod"), protocol: V("v_pro"), serial: V("v_pro") === "adms" ? V("v_ser") : V("v_ser") || null, location: V("v_loc"), ip: V("v_ip"), notes: V("v_not"), enabled: V("v_en"), modes: [...document.querySelectorAll(".v_mode:checked")].map((x) => x.value) };
        const r = await call("kmr_hrms_device_save", { p }); say("Saved.", true); await loadAll(); if (isNew && p.protocol === "json") { d = S.load.devices.find((x) => x.id === r.id) || d; d.push_key = r.push_key; devForm(d); say("Saved. The key for the bridge program is shown in the box.", true); drawDevList(); } else { closeM(); drawDev(); } } catch (er) { $("#vmsg").textContent = er.message; $("#vmsg").style.color = "var(--r)"; }
    };
    if ($("#vdel")) $("#vdel").onclick = async () => { if (!confirm("Delete this machine? Punches already received are kept.")) return; try { await call("kmr_hrms_device_delete", { p_id: d.id }); closeM(); await loadAll(); drawDev(); } catch (er) { $("#vmsg").textContent = er.message; } };
  }
  const drawDevList = () => { if (hashGo() === "dev") drawDev(); };

  /* ================= leave ================= */
  async function drawLeave() {
    const L = S.load; if (!S.leaveYear) S.leaveYear = +L.today.slice(0, 4);
    S.leaves = await call("kmr_hrms_leaves", { p_year: S.leaveYear }); const fs = V("lst") || "open", tab = S.lvTab || "leave", lv = S.leaves.filter((l) => l.kind !== "permission"), pv = S.leaves.filter((l) => l.kind === "permission"), types = L.leave_types.filter((t) => t.active);
    const waitL = lv.filter((l) => l.status === "Pending").length, waitP = pv.filter((l) => l.status === "Pending").length;
    const used = (eid, code) => lv.filter((l) => l.employee_id === eid && l.leave_code === code && l.status === "Approved" && l.from_date.slice(0, 4) === String(S.leaveYear)).reduce((a, l) => a + +l.days, 0);
    const rows = (tab === "perm" ? pv : lv).filter((l) => (fs === "all" ? true : fs === "open" ? l.status === "Pending" : l.status === fs));
    const hdr = `<div class="tabs2"><button data-lt2="leave" class="${tab === "leave" ? "on" : ""}">Leave${waitL ? " (" + waitL + " waiting)" : ""}</button><button data-lt2="perm" class="${tab === "perm" ? "on" : ""}">Permission${waitP ? " (" + waitP + " waiting)" : ""}</button></div>`;
    const stChipL = (l) => `<span class="chip ${({ Pending: "a", Approved: "g", Rejected: "r", Cancelled: "x" })[l.status]}">${l.status}</span>${l.decided_by ? `<div class="mut">${esc(l.decided_by)}</div>` : ""}`;
    const actL = (l, edit) => ed() ? (l.status === "Pending" ? `<button class="btn g s" data-ls="${l.id}|Approved">Approve</button> <button class="btn r s" data-ls="${l.id}|Rejected">Reject</button> <button class="btn o s" ${edit}="${l.id}">Edit</button>` : l.status === "Approved" ? `<button class="btn o s" data-ls="${l.id}|Cancelled">Cancel</button>` : `<button class="btn o s" data-ls="${l.id}|Pending">Re-open</button> <button class="btn r o s" data-ld="${l.id}">Delete</button>`) : "";
    const permHtml = () => `<div class="row"><select id="lst" style="max-width:190px">${opts([["open", "Waiting for decision"], ["Approved", "Approved"], ["Rejected", "Rejected"], ["Cancelled", "Cancelled"], ["all", "All"]], fs)}</select><span class="grow"></span>${ed() ? '<button class="btn" id="padd">+ Permission</button>' : ""}</div>
      <div class="note">A permission is a few hours off inside a working day (bank, school, doctor …). Employees apply on their mobile. An approved permission is shown on the attendance and excuses that many minutes of late coming or early going; it does not cut any pay by itself.</div>
      ${rows.length ? `<div class="twrap"><table><thead><tr><th>Employee</th><th>Date</th><th>From</th><th>To</th><th class="num">Minutes</th><th>Reason</th><th>Status</th><th></th></tr></thead><tbody>${rows.map((l) => `<tr><td>${esc(l.emp_name)}<div class="mut">${esc(l.emp_code)}</div></td><td>${fmt(l.from_date)}</td><td>${esc(l.from_time || "")}</td><td>${esc(l.to_time || "")}</td><td class="num">${l.minutes || ""}</td><td>${esc(l.reason || "")}</td><td>${stChipL(l)}</td><td>${actL(l, "data-pe")}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">No permission requests here.</div>`}`;
    $("#leave").innerHTML = hdr + (tab === "perm" ? permHtml() : `<div class="row"><select id="ly" style="max-width:110px">${[S.leaveYear - 1, S.leaveYear, S.leaveYear + 1].map((y) => `<option${y === S.leaveYear ? " selected" : ""}>${y}</option>`).join("")}</select><select id="lst" style="max-width:190px">${opts([["open", "Waiting for decision"], ["Approved", "Approved"], ["Rejected", "Rejected"], ["Cancelled", "Cancelled"], ["all", "All"]], fs)}</select><span class="grow"></span>${ed() ? '<button class="btn" id="ladd">+ Leave request</button>' : ""}</div>
      ${rows.length ? `<div class="twrap"><table><thead><tr><th>Employee</th><th>Leave</th><th>From</th><th>To</th><th class="num">Days</th><th>Reason</th><th>Status</th><th></th></tr></thead><tbody>${rows.map((l) => `<tr><td>${esc(l.emp_name)}<div class="mut">${esc(l.emp_code)}</div></td><td>${esc(l.leave_code || "")}${l.half ? " (half)" : ""}</td><td>${fmt(l.from_date)}</td><td>${fmt(l.to_date)}</td><td class="num">${+l.days}</td><td>${esc(l.reason || "")}</td><td><span class="chip ${({ Pending: "a", Approved: "g", Rejected: "r", Cancelled: "x" })[l.status]}">${l.status}</span>${l.decided_by ? `<div class="mut">${esc(l.decided_by)}</div>` : ""}</td><td>${ed() ? (l.status === "Pending" ? `<button class="btn g s" data-ls="${l.id}|Approved">Approve</button> <button class="btn r s" data-ls="${l.id}|Rejected">Reject</button> <button class="btn o s" data-le="${l.id}">Edit</button>` : l.status === "Approved" ? `<button class="btn o s" data-ls="${l.id}|Cancelled">Cancel leave</button>` : `<button class="btn o s" data-ls="${l.id}|Pending">Re-open</button> <button class="btn r o s" data-ld="${l.id}">Delete</button>`) : ""}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">No leave requests here.</div>`}
      <div id="lbal"></div>`);
    document.querySelectorAll("[data-lt2]").forEach((b) => (b.onclick = () => { S.lvTab = b.dataset.lt2; drawLeave(); }));
    if (tab !== "perm") leaveBal(types, used);
    if ($("#padd")) $("#padd").onclick = () => permForm(null); document.querySelectorAll("[data-pe]").forEach((b) => (b.onclick = () => permForm(pv.find((x) => x.id === b.dataset.pe))));
    if ($("#ly")) $("#ly").onchange = () => { S.leaveYear = +V("ly"); drawLeave(); }; $("#lst").onchange = drawLeave; if ($("#ladd")) $("#ladd").onclick = () => leaveForm(null);
    document.querySelectorAll("[data-ls]").forEach((b) => (b.onclick = async () => { const [id, st] = b.dataset.ls.split("|"); try { await call("kmr_hrms_leave_decide", { p_id: id, p_status: st }); say(st === "Approved" ? "Approved. Work out attendance again so the leave shows on the sheet." : "Updated.", true); drawLeave(); } catch (e) { say(e.message); } }));
    document.querySelectorAll("[data-ld]").forEach((b) => (b.onclick = async () => { if (!confirm("Delete this leave request?")) return; try { await call("kmr_hrms_leave_delete", { p_id: b.dataset.ld }); drawLeave(); } catch (e) { say(e.message); } }));
    document.querySelectorAll("[data-le]").forEach((b) => (b.onclick = () => leaveForm(lv.find((x) => x.id === b.dataset.le))));
  }
  /* leave balance of every employee, edited directly in the table (each change saved at once and logged) */
  async function leaveBal(types, used) {
    const el = $("#lbal"); if (!el) return;
    let B; try { B = await call("kmr_hrms_leave_bal_get"); } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    const codes = [...new Set(types.map((t) => t.code).concat(B.map((b) => b.leave_code)))];
    if (!codes.length) { el.innerHTML = '<div class="empty">Add leave types in Setup.</div>'; return; }
    if (!S.lbType || !codes.includes(S.lbType)) S.lbType = codes.includes("EL") ? "EL" : codes[0];
    const code = S.lbType, by = {}; B.filter((b) => b.leave_code === code).forEach((b) => { by[b.employee_id] = b; });
    const q = (S.lbQ || "").toLowerCase(), E = activeEmps().filter((e) => !q || (e.name + " " + e.emp_code).toLowerCase().includes(q)).sort((a, b) => (by[b.id] ? 1 : 0) - (by[a.id] ? 1 : 0) || String(a.emp_code).localeCompare(String(b.emp_code))), can = ed();
    const n = (v) => (v == null || v === "" ? "" : +v), bal = (b) => (b ? +b.opening + +b.earned - +b.taken - +b.after : null);
    const inp = (e, f, v, w) => can ? `<input type="${f === "as_of" ? "date" : "number"}" ${f === "as_of" ? "" : 'step="0.5" min="0"'} data-lb="${e.id}|${f}" value="${esc(v == null ? "" : String(v).slice(0, 10))}" style="width:${w || 80}px;padding:4px;text-align:right">` : esc(f === "as_of" ? (v ? fmt(String(v).slice(0, 10)) : "") : v == null ? "" : String(v));
    const tName = (c) => (types.find((t) => t.code === c) || {}).name || c;
    el.innerHTML = `<h3 style="margin:18px 0 6px">Leave balance</h3>
      <div class="row"><select id="lb_t" style="max-width:220px">${codes.map((c) => `<option value="${esc(c)}"${c === code ? " selected" : ""}>${esc(c)} - ${esc(tName(c))}</option>`).join("")}</select><input id="lb_q" placeholder="Search name or code" value="${esc(S.lbQ || "")}" style="max-width:240px"><span class="grow"></span><button class="btn o s" id="lb_csv">Excel</button></div>
      <div class="note">Balance now = opening + earned − taken (as on the date) − leave of this type approved in the app after that date. ${can ? "Type in the white boxes; each change is saved at once and kept in the change log." : ""}</div>
      <div class="twrap" style="max-height:560px"><table style="min-width:0"><thead><tr><th>Sl no</th><th>Code</th><th>Name</th><th>As on</th><th class="num">Opening</th><th class="num">Earned</th><th class="num">Taken</th><th class="num">Approved after</th><th class="num">Balance now</th><th class="num">Used in ${S.leaveYear} (app)</th></tr></thead><tbody>
      ${E.map((e, i) => { const b = by[e.id], bl = bal(b); return `<tr><td class="num">${i + 1}</td><td>${esc(e.emp_code)}</td><td>${esc(e.name)}</td><td>${inp(e, "as_of", b && b.as_of, 140)}</td><td class="num">${inp(e, "opening", b && n(b.opening))}</td><td class="num">${inp(e, "earned", b && n(b.earned))}</td><td class="num">${inp(e, "taken", b && n(b.taken))}</td><td class="num">${b ? +b.after : ""}</td><td class="num"><b style="color:${bl == null ? "inherit" : bl < 0 ? "var(--r)" : bl < 2 ? "#b45309" : "var(--g)"}">${bl == null ? "—" : bl}</b></td><td class="num">${used(e.id, code) || "–"}</td></tr>`; }).join("")}</tbody></table></div>`;
    $("#lb_t").onchange = () => { S.lbType = V("lb_t"); leaveBal(types, used); };
    let tq; $("#lb_q").oninput = () => { clearTimeout(tq); tq = setTimeout(() => { S.lbQ = V("lb_q"); leaveBal(types, used).then(() => { const x = $("#lb_q"); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }); }, 350); };
    $("#lb_csv").onclick = () => dl(`leave-balance-${code}.csv`, [["Sl no", "Code", "Name", "Leave type", "As on", "Opening", "Earned", "Taken", "Approved after", "Balance now"]].concat(E.map((e, i) => { const b = by[e.id]; return [i + 1, e.emp_code, e.name, code, b ? String(b.as_of).slice(0, 10) : "", b ? +b.opening : "", b ? +b.earned : "", b ? +b.taken : "", b ? +b.after : "", b ? bal(b) : ""]; })).map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv");
    el.querySelectorAll("[data-lb]").forEach((x) => (x.onchange = async () => {
      const [eid, f] = x.dataset.lb.split("|"), p = { employee_id: eid, leave_code: code }; p[f] = f === "as_of" ? x.value : x.value === "" ? 0 : +x.value;
      if (!by[eid] && f !== "as_of") p.as_of = S.load.today;
      try { await call("kmr_hrms_leave_bal_save", { p }); x.style.background = "#dcfce7"; setTimeout(() => leaveBal(types, used), 400); } catch (e) { x.style.background = "#fee2e2"; say(e.message); }
    }));
  }
  function permForm(l) {
    l = l || { from_date: S.load.today, from_time: "10:00", to_time: "11:00" };
    open(`<div class="row"><b class="grow" style="font-size:16px">${l.id ? "Change permission" : "New permission"}</b><button class="btn o s" id="xc">Close</button></div>
      <div class="frm"><div><label class="lbl">Employee</label><select id="p_e">${opts(activeEmps().map((e) => [e.id, e.emp_code + " - " + e.name]), l.employee_id)}</select></div><div><label class="lbl">Date</label><input type="date" id="p_d" value="${esc(String(l.from_date).slice(0, 10))}"></div>
        <div><label class="lbl">From time</label><input type="time" id="p_f" value="${esc(l.from_time || "")}"></div><div><label class="lbl">To time</label><input type="time" id="p_t" value="${esc(l.to_time || "")}"></div><div style="grid-column:1/-1"><label class="lbl">Reason</label><input id="p_r" value="${esc(l.reason || "")}"></div></div>
      <div class="row" style="margin-top:12px"><button class="btn" id="psave">Save</button><span class="mut" id="pmsg"></span></div>`);
    $("#xc").onclick = closeM;
    $("#psave").onclick = async () => { try { await call("kmr_hrms_perm_save", { p: { id: l.id, employee_id: V("p_e"), pdate: V("p_d"), from_time: V("p_f"), to_time: V("p_t"), reason: V("p_r") } }); closeM(); say("Saved.", true); drawLeave(); } catch (e) { $("#pmsg").textContent = e.message; $("#pmsg").style.color = "var(--r)"; } };
  }
  function leaveForm(l) {
    const L = S.load, types = L.leave_types.filter((t) => t.active); l = l || { from_date: L.today, to_date: L.today };
    open(`<div class="row"><b class="grow" style="font-size:16px">${l.id ? "Change leave request" : "New leave request"}</b><button class="btn o s" id="xc">Close</button></div>
      <div class="frm"><div><label class="lbl">Employee</label><select id="l_e">${opts(activeEmps().map((e) => [e.id, e.emp_code + " - " + e.name]), l.employee_id)}</select></div><div><label class="lbl">Leave type</label><select id="l_t">${opts(types.map((t) => [t.id, t.code + " - " + t.name + (t.paid ? "" : " (unpaid)")]), l.leave_type_id)}</select></div>
        <div><label class="lbl">From</label><input type="date" id="l_f" value="${l.from_date}"></div><div><label class="lbl">To</label><input type="date" id="l_to" value="${l.to_date}"></div><div><label class="lbl">Days</label><input id="l_d" type="number" step="0.5" value="${l.days || ""}" placeholder="automatic"></div>
        <div style="display:flex;align-items:end"><label style="display:flex;gap:6px;align-items:center;font-weight:600"><input type="checkbox" id="l_h" style="width:auto"${l.half ? " checked" : ""}> Half day</label></div><div style="grid-column:1/-1"><label class="lbl">Reason</label><input id="l_r" value="${esc(l.reason || "")}"></div></div>
      <div class="row" style="margin-top:12px"><button class="btn" id="lsave">Save</button><span class="mut" id="lmsg"></span></div>`);
    $("#xc").onclick = closeM;
    $("#lsave").onclick = async () => { try { await call("kmr_hrms_leave_save", { p: { id: l.id, employee_id: V("l_e"), leave_type_id: V("l_t"), from_date: V("l_f"), to_date: V("l_to"), half: V("l_h"), days: V("l_h") ? 0.5 : V("l_d"), reason: V("l_r") } }); closeM(); say("Saved.", true); drawLeave(); } catch (e) { $("#lmsg").textContent = e.message; $("#lmsg").style.color = "var(--r)"; } };
  }

  /* ================= loans and advances (hrm-loans.js) ================= */
  async function drawLoans() {
    if (!S.payPeriod) { const t = S.load.today; S.payPeriod = +t.slice(8) <= 10 ? C.addDays(t.slice(0, 8) + "01", -1).slice(0, 7) : t.slice(0, 7); }
    window.HRMLoans.init({ S, QP, C, esc, rs, rs0, say, open, closeM, perName, ed, isAdmin, V, opts, dl, toCsv, fmt, today });
    await window.HRMLoans.draw($("#loans"));
  }

  /* ================= payroll ================= */
  async function drawPay() {
    const L = S.load; if (!S.payPeriod) { const t = L.today; S.payPeriod = +t.slice(8) <= 10 ? C.addDays(t.slice(0, 8) + "01", -1).slice(0, 7) : t.slice(0, 7); }
    const per = S.payPeriod, runs = await call("kmr_hrms_payroll_list"), got = await call("kmr_hrms_payroll_get", { p_period: per }), run = got && got.run, slips = got ? got.slips : [];
    let live = null; if (!got || !got.run) { try { live = await liveSlips(per); } catch (e) { /* the preview is optional */ } }
    S.pay = got; const fin = run && run.status === "final", tot = run ? run.totals || {} : {}, el = $("#pay");
    const pmNow = (L.settings || {}).pay_method || "standard", shown = run ? slips : live ? live.slips : [];
    el.innerHTML = `<div class="row" style="background:#f8fafc;border:1px solid var(--line);border-radius:10px;padding:8px 10px"><b>Salary method</b><div class="tabs2" style="margin:0" role="group" aria-label="Salary method">${Object.keys(METHODS).map((k) => `<button type="button" data-pmeth="${k}" class="${pmNow === k ? "on" : ""}"${ed() ? "" : " disabled"} aria-pressed="${pmNow === k}">${METHODS[k]}</button>`).join("")}</div>${pmNow === "standard" ? '<span class="mut">now: KMR standard</span>' : ""}<span class="grow"></span>${shown.length ? '<button class="btn o s" id="pcmp">Compare both methods</button>' : ""}${run && run.note ? `<span class="mut">${esc(run.note)}</span>` : ""}</div>
      <div class="row"><input type="month" id="pm" value="${per}" style="max-width:170px">${run ? `<span class="chip ${fin ? "g" : "a"}">${fin ? "Finalised" : "Draft"}</span>` : '<span class="chip x">Not made yet</span>'}<span class="grow"></span>
      ${ed() && !fin ? `<button class="btn" id="pgen">${run ? "Make again from attendance" : "Make payroll for " + perName(per)}</button>` : ""}${ed() && run && !fin ? '<button class="btn g" id="pfin">Finalise</button><button class="btn r o" id="pdel">Delete draft</button>' : ""}${run && fin && isAdmin() ? '<button class="btn o" id="pre">Re-open</button>' : ""}</div>
      ${!run && live && live.slips.length ? `<div class="guide"><b>Live salary of ${perName(per)}</b> - worked out right now from the machine punches and attendance, and it changes as new punches arrive. It is not saved: press <b>Make payroll</b> to keep it as the month’s payroll.</div>
        <div class="kpis"><div class="kpi"><b>${live.slips.length}</b><span>Employees</span></div><div class="kpi" style="--c:var(--g)"><b>₹ ${rs0(C.totals(live.slips).net)}</b><span>Net pay so far</span></div></div>
        <div class="twrap"><table><thead><tr><th>Employee</th><th class="num">Paid days</th><th class="num">OT h</th><th class="num">Gross</th><th class="num">Deductions</th><th class="num">Net pay</th></tr></thead><tbody>${live.slips.map((s) => `<tr><td>${esc(s.emp_name)}<div class="mut">${esc(s.emp_code)}</div></td><td class="num">${+s.paid_days}</td><td class="num">${+s.ot_hours || ""}</td><td class="num">${rs(s.gross)}</td><td class="num">${s.deduct ? rs(s.deduct) : ""}</td><td class="num"><b>${rs(s.net)}</b></td></tr>`).join("")}</tbody></table></div>` : ""}
      ${!run ? `<div class="guide">Payroll is made from the attendance of the month: paid days (present, half days, weekly offs, holidays and paid leave), loss of pay, overtime, then PF, ESI and professional tax as set in <a href="#go=setup">Setup</a>. Before you start, make sure the month’s punches are in and press <b>Work out attendance</b> in the Attendance tab (the payroll also does this for days that are not yet worked out). You can adjust any payslip before finalising.</div>` : ""}
      ${run ? `<div class="kpis"><div class="kpi"><b>${tot.employees || slips.length}</b><span>Employees</span></div><div class="kpi" style="--c:#2563eb"><b>₹ ${rs0(tot.gross)}</b><span>Gross earnings</span></div><div class="kpi" style="--c:var(--a)"><b>₹ ${rs0(tot.deduct)}</b><span>Deductions</span></div><div class="kpi" style="--c:var(--g)"><b>₹ ${rs0(tot.net)}</b><span>Net pay</span></div></div>
        ${payWarnings(slips)}
        <div class="row"><button class="btn o s" id="pprint">Print all payslips</button><details class="mm"><summary class="btn o s">Files ▾</summary><div><button class="btn o s" id="pbank">Bank transfer file (CSV)</button><button class="btn o s" id="ppf">PF - ECR file</button><button class="btn o s" id="pesi">ESI - contribution file</button><button class="btn o s" id="pcsv">Salary statement (CSV)</button></div></details>${fin ? `<span class="mut">Finalised by ${esc(run.finalised_by || "")} on ${fmt(run.finalised_at)}</span>` : ""}</div>
        <div class="twrap"><table><thead><tr><th>Employee</th><th class="num">Paid days</th><th class="num">LOP</th><th class="num">OT h</th><th class="num">Gross</th><th class="num">PF</th><th class="num">ESI</th><th class="num">PT</th><th class="num">Other</th><th class="num">Net pay</th><th></th></tr></thead><tbody>${slips.map((s) => { const d = (c) => (s.deductions.find((x) => x.code === c) || {}).amount || 0, oth = s.deduct - d("PF") - d("ESI") - d("PT"); const wn = (s.info && s.info.warnings) || []; return `<tr><td>${esc(s.emp_name)}${wn.length ? ` <span title="${esc(wn.join("; "))}" style="color:var(--a);cursor:help">⚠</span>` : ""}<div class="mut">${esc(s.emp_code)} · ${esc(s.department || "")}</div></td><td class="num">${+s.paid_days}</td><td class="num">${+s.lop_days || ""}</td><td class="num">${+s.ot_hours || ""}</td><td class="num">${rs(s.gross)}</td><td class="num">${d("PF") ? rs0(d("PF")) : ""}</td><td class="num">${d("ESI") ? rs0(d("ESI")) : ""}</td><td class="num">${d("PT") ? rs0(d("PT")) : ""}</td><td class="num">${oth ? rs(oth) : ""}</td><td class="num"><b>${rs(s.net)}</b></td><td><button class="btn o s" data-sl="${s.id}">${ed() && !fin ? "Open / adjust" : "View"}</button></td></tr>`; }).join("")}</tbody></table></div>` : ""}
      <h3 style="margin:18px 0 6px">Payroll history</h3>${runs.length ? `<div class="twrap"><table style="min-width:0"><thead><tr><th>Month</th><th>Status</th><th class="num">Employees</th><th class="num">Gross</th><th class="num">Net pay</th><th></th></tr></thead><tbody>${runs.map((r) => `<tr><td>${perName(r.period)}</td><td>${r.status === "final" ? "Finalised" : "Draft"}</td><td class="num">${(r.totals || {}).employees || ""}</td><td class="num">${rs0((r.totals || {}).gross)}</td><td class="num">${rs0((r.totals || {}).net)}</td><td><button class="btn o s" data-pp="${r.period}">Open</button></td></tr>`).join("")}</tbody></table></div>` : '<div class="note">No payroll made yet.</div>'}`;
    $("#pm").onchange = () => { S.payPeriod = V("pm") || per; drawPay(); };
    document.querySelectorAll("[data-pmeth]").forEach((b) => (b.onclick = () => setMethod(b.dataset.pmeth)));
    if ($("#pcmp")) $("#pcmp").onclick = () => compareMethods(shown, per);
    document.querySelectorAll("[data-pp]").forEach((b) => (b.onclick = () => { S.payPeriod = b.dataset.pp; drawPay(); window.scrollTo(0, 0); }));
    if ($("#pgen")) $("#pgen").onclick = () => genPayroll(!!run);
    if ($("#pfin")) $("#pfin").onclick = async () => { if (!confirm(`Finalise the payroll of ${perName(per)}? Attendance and leave of this month are locked. Only the administrator can re-open it.`)) return; try { await call("kmr_hrms_payroll_final", { p_id: run.id, p_final: true }); say("Payroll finalised.", true); drawPay(); } catch (e) { say(e.message); } };
    if ($("#pre")) $("#pre").onclick = async () => { if (!confirm("Re-open this payroll? Attendance of the month can then be changed.")) return; try { await call("kmr_hrms_payroll_final", { p_id: run.id, p_final: false }); drawPay(); } catch (e) { say(e.message); } };
    if ($("#pdel")) $("#pdel").onclick = async () => { if (!confirm("Delete this draft payroll?")) return; try { await call("kmr_hrms_payroll_delete", { p_id: run.id }); drawPay(); } catch (e) { say(e.message); } };
    if ($("#pprint")) $("#pprint").onclick = () => printSlips(slips, per);
    document.querySelectorAll("[data-sl]").forEach((b) => (b.onclick = () => slipForm(slips.find((x) => x.id === b.dataset.sl), fin, per)));
    if ($("#pbank")) { $("#pbank").onclick = () => bankFile(slips, per); $("#ppf").onclick = () => pfFile(slips, per); $("#pesi").onclick = () => esiFile(slips, per); $("#pcsv").onclick = () => statement(slips, per); }
  }
  function payWarnings(slips) {
    const w = [], mp = slips.filter((s) => s.info && s.info.missed_punch), un = slips.filter((s) => s.info && s.info.unrecorded);
    if (mp.length) w.push(`${mp.length} employee(s) have a day with a missed punch (counted as absent): ${mp.slice(0, 5).map((s) => esc(s.emp_name)).join(", ")}${mp.length > 5 ? "…" : ""}. Correct it in Attendance, then make the payroll again.`);
    if (un.length) w.push(`${un.length} employee(s) have days with no attendance (${S.payPeriod >= S.load.today.slice(0, 7) ? "the month is not finished" : "attendance not worked out"}); those days are counted as loss of pay.`);
    const nu = slips.filter((s) => s.info && s.info.pf_wage != null && !((S.load.employees.find((e) => e.id === s.employee_id) || {}).uan)); if (nu.length) w.push(`${nu.length} employee(s) with PF have no UAN (needed for the PF file).`);
    return w.length ? `<div class="guide">${w.map((x) => `<div>⚠ ${x}</div>`).join("")}</div>` : "";
  }
  /* salary worked out right now from the punches (nothing is saved) */
  async function liveSlips(per) {
    const L = S.load, { from, to } = C.monthRange(per), last = to > L.today ? L.today : to; if (last < from) return { slips: [], noPay: [] };
    const A = await getAtt(from, to), b = buildFrom(A, from, last), rows = merge(A, b.rows);
    const emps = L.employees.filter((e) => (!e.doj || String(e.doj).slice(0, 10) <= to) && ((e.status !== "left" && wasHere(e, rows)) || (e.dol && String(e.dol).slice(0, 10) >= from)));
    const noPay = emps.filter((e) => !(+e.basic || +e.hra || +e.special || +e.other_allow || +((e.pay_heads || {}).conv) || +((e.pay_heads || {}).perf)));
    return { slips: await loanLink(emps.filter((e) => !noPay.includes(e)).map((e) => C.payOf(e, C.summary(e, rows, per, L.leave_types), per, L.settings)), per), noPay };
  }
  /* salary advances / loans due this month are taken off each payslip (see hrm-loans.js) */
  async function loanLink(slips, per) { if (!money() || !window.HRMLoans) return slips; window.HRMLoans.init({ S, QP, C, esc, rs, rs0, say, open, closeM, perName, ed, isAdmin, V, opts, dl, toCsv, fmt, today }); try { return await window.HRMLoans.apply(slips, per); } catch (e) { return slips; } }
  async function genPayroll(again) {
    if (again && !confirm("Make this draft again from attendance? Changes you made to individual payslips will be replaced.")) return;
    const L = S.load, per = S.payPeriod, { from, to } = C.monthRange(per), last = to > L.today ? L.today : to; if (last < from) return say("This month has not started yet.");
    const btn = $("#pgen"); btn.disabled = true; btn.textContent = "Working…";
    try {
      const A = await getAtt(from, to), b = buildFrom(A, from, last);
      if (hasF("hrms.attendance") && !A.locked.includes(per)) { try { await saveRows(b.rows, "auto"); } catch (e) { /* payroll still uses the worked-out days below */ } }
      const rows = merge(A, b.rows), cfgv = cfg();
      const emps = L.employees.filter((e) => (!e.doj || String(e.doj).slice(0, 10) <= to) && ((e.status !== "left" && wasHere(e, rows)) || (e.dol && String(e.dol).slice(0, 10) >= from)));
      const noPay = emps.filter((e) => !(+e.basic || +e.hra || +e.special || +e.other_allow || +((e.pay_heads || {}).conv) || +((e.pay_heads || {}).perf))), slips = await loanLink(emps.filter((e) => !noPay.includes(e)).map((e) => C.payOf(e, C.summary(e, rows, per, L.leave_types), per, L.settings)), per);
      if (!slips.length) throw new Error("No employee has a salary set. Enter the salary in Employees first.");
      await call("kmr_hrms_payroll_save", { p: { period: per, month_days: slips[0].info.month_days || C.monthDays(per), slips } });
      say(`Payroll made for ${slips.length} employee(s).` + (noPay.length ? ` ${noPay.length} employee(s) without a salary were left out (${noPay.slice(0, 4).map((e) => e.name).join(", ")}${noPay.length > 4 ? "…" : ""}).` : ""), true);
    } catch (e) { say(e.message); }
    drawPay();
  }
  const LOCKED = ["LN", "BASIC", "HRA", "SPL", "OTH", "OT", "PF", "ESI", "PT", "CA", "PI", "BON", "TRV", "PB", "ESIOT", "VPF"];
  const METHODS = { excel: "As per Excel sheet", statutory: "Corrected (statutory)" };
  /* both Esbee methods side by side for the payslips shown (made run or live preview) */
  function compareMethods(slips, per) {
    const L = S.load, rows = slips.map((s) => { const e = empOf(s), i = s.info || {}, sum = { paid_days: +s.paid_days, lop_days: +s.lop_days, ot_min: (+s.ot_hours || 0) * 60, paid_leave: +i.paid_leave || 0, present: i.present, hd: i.half_days, wo: i.weekly_off, h: i.holidays, unpaid_leave: i.unpaid_leave, absent: i.absent, missed: i.missed_punch, unrecorded: i.unrecorded, late_count: i.late_count };
      const x = C.payOf(e, sum, per, L.settings, "excel"), st = C.payOf(e, sum, per, L.settings, "statutory"); return { s, x, st }; });
    const tx = rows.reduce((a, r) => a + r.x.net, 0), ts = rows.reduce((a, r) => a + r.st.net, 0), ln = (sl, c) => (sl.earnings.concat(sl.deductions).find((y) => y.code === c) || {}).amount || 0;
    open(`<div class="row"><b class="grow" style="font-size:16px">Both salary methods · ${perName(per)}</b><button class="btn o s" id="cmcsv">Export CSV</button><button class="btn o s" id="xc">Close</button></div>
      <div class="kpis"><div class="kpi"><b>₹ ${rs0(tx)}</b><span>Total pay as per Excel sheet</span></div><div class="kpi" style="--c:var(--g)"><b>₹ ${rs0(ts)}</b><span>Total pay corrected (statutory)</span></div><div class="kpi" style="--c:var(--a)"><b>₹ ${rs0(ts - tx)}</b><span>Difference a month</span></div><div class="kpi" style="--c:var(--r)"><b>${rows.filter((r) => (r.st.info.warnings || []).length).length}</b><span>People with a warning</span></div></div>
      <div class="twrap"><table><thead><tr><th>Sl no</th><th>Code</th><th>Name</th><th class="num">OT h</th><th class="num">Excel: OT + travel</th><th class="num">Excel: ESI</th><th class="num">Excel: total pay</th><th class="num">Corrected: OT</th><th class="num">Corrected: ESI</th><th class="num">Corrected: PT</th><th class="num">Corrected: total pay</th><th class="num">Difference</th><th>Warnings (corrected)</th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr><td class="num">${i + 1}</td><td>${esc(r.s.emp_code)}</td><td>${esc(r.s.emp_name)}</td><td class="num">${+r.s.ot_hours || ""}</td><td class="num">${rs0(ln(r.x, "OT") + ln(r.x, "TRV"))}</td><td class="num">${rs0(ln(r.x, "ESI") + ln(r.x, "ESIOT"))}</td><td class="num"><b>${rs0(r.x.net)}</b></td><td class="num">${rs0(ln(r.st, "OT"))}</td><td class="num">${rs0(ln(r.st, "ESI"))}</td><td class="num">${rs0(ln(r.st, "PT"))}</td><td class="num"><b>${rs0(r.st.net)}</b></td><td class="num" style="color:${r.st.net - r.x.net > 0 ? "var(--r)" : "inherit"}">${rs0(r.st.net - r.x.net)}</td><td style="font-size:12px">${esc((r.st.info.warnings || []).join("; "))}</td></tr>`).join("")}</tbody></table></div>
      <div class="note">Total pay = net salary + overtime + travel &amp; conveyance + production bonus, after deductions. Corrected: all overtime hours at least twice the ordinary rate (Factories Act s.59), ESI on all wages (ESI Act s.2(22)), PT on the whole month's wages (Karnataka PT Act). The minimum wage warning uses the figure in Setup.</div>`);
    $("#xc").onclick = closeM;
    $("#cmcsv").onclick = () => dl(`salary-methods-${per}.csv`, toCsv([["Sl no", "Code", "Name", "OT hours", "Excel OT + travel", "Excel ESI", "Excel total pay", "Corrected OT", "Corrected ESI", "Corrected PT", "Corrected total pay", "Difference", "Warnings"], ...rows.map((r, i) => [i + 1, r.s.emp_code, r.s.emp_name, +r.s.ot_hours || 0, ln(r.x, "OT") + ln(r.x, "TRV"), ln(r.x, "ESI") + ln(r.x, "ESIOT"), r.x.net, ln(r.st, "OT"), ln(r.st, "ESI"), ln(r.st, "PT"), r.st.net, C.r2(r.st.net - r.x.net), (r.st.info.warnings || []).join("; ")])]), "text/csv");
  }
  async function setMethod(m) {
    const L = S.load; if ((L.settings || {}).pay_method === m) return;
    try { await call("kmr_hrms_settings_save", { p: Object.assign({}, L.settings, { pay_method: m }) }); await loadAll(); say("Salary method: " + METHODS[m] + ". " + (S.pay && S.pay.run && S.pay.run.status !== "final" ? "Press “Make again from attendance” to work the draft out this way." : "New payrolls are worked out this way."), true); drawPay(); } catch (e) { say(e.message); }
  }
  function slipForm(s, fin, per) {
    const can = ed() && !fin, line = (kind, x, i) => `<div class="ln" style="grid-template-columns:1fr 130px auto;margin-bottom:4px"><input data-k="${kind}" data-i="${i}" data-f="name" value="${esc(x.name)}"${can && !LOCKED.includes(x.code) ? "" : " disabled"}><input data-k="${kind}" data-i="${i}" data-f="amount" type="number" step="0.01" value="${x.amount}"${can ? "" : " disabled"}>${can && !LOCKED.includes(x.code) ? `<button class="btn r s" data-rm="${kind}|${i}">✕</button>` : "<span></span>"}</div>`;
    const sl = JSON.parse(JSON.stringify(s)), draw = () => {
      C.reslip(sl); if (window.HRMLoans) window.HRMLoans.sync(sl); const i = sl.info || {};
      $("#sbody").innerHTML = `<div class="kv"><div><span>Paid days</span><b>${+sl.paid_days}</b></div><div><span>Loss of pay</span><b>${+sl.lop_days}</b></div><div><span>Overtime hours</span><b>${+sl.ot_hours}</b></div><div><span>Present / half / absent</span><b>${i.present || 0} / ${i.half_days || 0} / ${i.absent || 0}</b></div><div><span>Late days</span><b>${i.late_count || 0}</b></div></div>
        <div class="frm" style="margin-top:10px"><div><h4 style="margin:0 0 6px">Earnings</h4>${sl.earnings.map((x, k) => line("earnings", x, k)).join("")}${can ? '<button class="btn o s" id="aer">+ Add earning</button>' : ""}</div><div><h4 style="margin:0 0 6px">Deductions</h4>${sl.deductions.map((x, k) => line("deductions", x, k)).join("")}${can ? '<button class="btn o s" id="add">+ Add deduction (advance, loan …)</button>' : ""}</div></div>
        <div class="kpis" style="margin-top:12px"><div class="kpi"><b>${rs(sl.gross)}</b><span>Gross</span></div><div class="kpi" style="--c:var(--a)"><b>${rs(sl.deduct)}</b><span>Deductions</span></div><div class="kpi" style="--c:var(--g)"><b>${rs(sl.net)}</b><span>Net pay</span></div></div>
        ${i.er_eps != null ? `<div class="note">Employer’s PF share: EPS ₹ ${i.er_eps}, EPF ₹ ${i.er_epf}, admin ₹ ${i.er_admin}, EDLI ₹ ${i.er_edli}${i.er_esi != null ? `; ESI ₹ ${i.er_esi}` : ""} (not deducted from the employee).</div>` : i.er_esi != null ? `<div class="note">Employer’s ESI share: ₹ ${i.er_esi}.</div>` : ""}`;
      document.querySelectorAll("#sbody [data-k]").forEach((inp) => (inp.onchange = () => { const x = sl[inp.dataset.k][+inp.dataset.i]; if (inp.dataset.f === "amount") x.amount = C.r2(inp.value); else x.name = inp.value; draw(); }));
      document.querySelectorAll("#sbody [data-rm]").forEach((b) => (b.onclick = () => { const [k, n] = b.dataset.rm.split("|"); sl[k].splice(+n, 1); draw(); }));
      if ($("#aer")) $("#aer").onclick = () => { sl.earnings.push({ code: "X", name: "Bonus / arrears", amount: 0 }); draw(); }; if ($("#add")) $("#add").onclick = () => { sl.deductions.push({ code: "X", name: "Advance recovery", amount: 0 }); draw(); };
    };
    open(`<div class="row"><b class="grow" style="font-size:16px">${esc(s.emp_name)} · ${esc(s.emp_code)} · ${perName(per)}</b><button class="btn o s" id="xc">Close</button></div><div id="sbody"></div>
      <div class="row" style="margin-top:12px">${can ? '<button class="btn" id="ssave">Save payslip</button>' : ""}<button class="btn o" id="sprint">Print</button><span class="mut" id="smsg"></span></div>`);
    draw(); $("#xc").onclick = closeM; $("#sprint").onclick = () => printSlips([sl], per);
    if ($("#ssave")) $("#ssave").onclick = async () => { try { await call("kmr_hrms_payslip_save", { p: { id: sl.id, earnings: sl.earnings, deductions: sl.deductions, gross: sl.gross, deduct: sl.deduct, net: sl.net, info: sl.info } }); closeM(); say("Payslip saved.", true); drawPay(); } catch (e) { $("#smsg").textContent = e.message; $("#smsg").style.color = "var(--r)"; } };
  }
  function printSlips(slips, per) {
    const co = QP.ctx.company, emp = (id) => S.load.employees.find((e) => e.id === id) || {};
    const doc = (s) => { const e = emp(s.employee_id), n = Math.max(s.earnings.length, s.deductions.length), i = s.info || {};
      const lg = (document.querySelector("#clogo img") || {}).src, ref = "PAY-" + String(s.emp_code || "").replace(/[^A-Za-z0-9]/g, "") + "-" + per.replace("-", "") + "-" + String(s.id || s.employee_id || "").slice(0, 4).toUpperCase();
      return `<div class="doc slip"><div class="hd"><div style="display:flex;gap:10px;align-items:center">${lg ? `<img src="${esc(lg)}" alt="" style="max-height:40px;max-width:90px">` : ""}<div><h2>${esc(co)}</h2><div>Payslip for ${perName(per)}${i.method ? " · " + esc(METHODS[i.method] || "") : ""}</div></div></div><div style="text-align:right"><b>${esc(s.emp_code)}</b><div style="font-size:9px">Ref. ${esc(ref)}</div></div></div>
      <table class="hdr" style="width:100%;margin:8px 0"><tr><th>Name</th><td>${esc(s.emp_name)}</td><th>Department</th><td>${esc(s.department || "")}</td></tr><tr><th>Designation</th><td>${esc(s.designation || "")}</td><th>Date of joining</th><td>${e.doj ? fmt(e.doj) : ""}</td></tr>
      <tr><th>UAN</th><td>${esc(e.uan || "")}</td><th>ESI no.</th><td>${esc(e.esi_no || "")}</td></tr><tr><th>Bank account</th><td>${e.bank_account ? "XXXX" + esc(String(e.bank_account).slice(-4)) + " " + esc(e.bank_name || "") : ""}</td><th>Days: paid / loss of pay</th><td>${+s.paid_days} / ${+s.lop_days} (of ${i.month_days || ""})</td></tr></table>
      <table style="width:100%"><thead><tr><th>Earnings</th><th class="right">Amount (₹)</th><th>Deductions</th><th class="right">Amount (₹)</th></tr></thead><tbody>${Array.from({ length: n }, (_, k) => `<tr><td>${esc((s.earnings[k] || {}).name || "")}</td><td class="right">${s.earnings[k] ? rs(s.earnings[k].amount) : ""}</td><td>${esc((s.deductions[k] || {}).name || "")}</td><td class="right">${s.deductions[k] ? rs(s.deductions[k].amount) : ""}</td></tr>`).join("")}
      <tr><th>Gross earnings</th><th class="right">${rs(s.gross)}</th><th>Total deductions</th><th class="right">${rs(s.deduct)}</th></tr><tr><th colspan="3" style="font-size:13px">NET PAY</th><th class="right" style="font-size:13px">${rs(s.net)}</th></tr></tbody></table>
      <p style="margin:8px 0">Net pay in words: <b>Rupees ${esc(words(s.net))} only</b></p><div class="sg"><span>Employer</span><span>Employee</span></div><p class="mut" style="font-size:9px;display:flex;justify-content:space-between"><span>This is a computer generated payslip. Ref. ${esc(ref)}</span><span>Format F-HR-PAY-01 · Rev 01 · KMR HRM &amp; Payroll</span></p></div>`; };
    open(`<div class="row noprint"><b class="grow">Payslips · ${perName(per)}</b><button class="btn" id="pgo">Print</button><button class="btn o s" id="pcl">Close</button></div>${slips.map(doc).join("")}`);
    $("#pgo").onclick = () => window.print(); $("#pcl").onclick = closeM;
  }
  const empOf = (s) => S.load.employees.find((e) => e.id === s.employee_id) || {};
  function bankFile(slips, per) { dl(`bank-transfer-${per}.csv`, toCsv([["Employee code", "Name", "Bank", "Account number", "IFSC", "Amount", "Narration"], ...slips.filter((s) => s.net > 0).map((s) => { const e = empOf(s); return [s.emp_code, s.emp_name, e.bank_name || "", e.bank_account || "", e.ifsc || "", s.net.toFixed ? (+s.net).toFixed(2) : s.net, "Salary " + perName(per)]; })]), "text/csv"); }
  function pfFile(slips, per) {
    const rows = slips.filter((s) => s.deductions.some((d) => d.code === "PF")), miss = rows.filter((s) => !empOf(s).uan);
    if (!rows.length) return say("No employee has PF in this payroll.");
    if (miss.length && !confirm(`${miss.length} employee(s) have no UAN and will have an empty UAN in the file. Continue?`)) return;
    // EPFO ECR text format: UAN#~#name#~#gross#~#EPF wages#~#EPS wages#~#EDLI wages#~#EPF contribution#~#EPS contribution#~#difference#~#NCP days#~#refund
    dl(`pf-ecr-${per}.txt`, rows.map((s) => { const i = s.info, ee = s.deductions.find((d) => d.code === "PF").amount; return [empOf(s).uan || "", s.emp_name, Math.round(s.gross), i.pf_wage, i.pf_wage, i.pf_wage, ee, i.er_eps, i.er_epf, Math.round(s.lop_days), 0].join("#~#"); }).join("\r\n"), "text/plain");
    say("PF file made. Check it on the EPFO portal (ECR upload) before submitting; the portal validates every line.", true);
  }
  function esiFile(slips, per) {
    const rows = slips.filter((s) => s.deductions.some((d) => d.code === "ESI")); if (!rows.length) return say("No employee has ESI in this payroll.");
    dl(`esi-${per}.csv`, toCsv([["IP number", "IP name", "No. of days", "Total monthly wages", "Reason code (0 = none)", "Last working day"], ...rows.map((s) => { const e = empOf(s); return [e.esi_no || "", s.emp_name, +s.paid_days, Math.round(s.info.esi_wage || s.gross), s.paid_days <= 0 ? 1 : 0, e.dol ? String(e.dol).slice(0, 10) : ""]; })]), "text/csv");
  }
  function statement(slips, per) {
    const eh = [...new Set(slips.flatMap((s) => s.earnings.map((x) => x.name)))], dh = [...new Set(slips.flatMap((s) => s.deductions.map((x) => x.name)))];
    const sum = (arr, n) => arr.filter((x) => x.name === n).reduce((a, x) => a + +x.amount, 0);
    dl(`salary-statement-${per}.csv`, toCsv([["Code", "Name", "Department", "Paid days", "LOP days", "OT hours", ...eh, "Gross", ...dh, "Total deductions", "Net pay"], ...slips.map((s) => [s.emp_code, s.emp_name, s.department || "", +s.paid_days, +s.lop_days, +s.ot_hours, ...eh.map((h) => sum(s.earnings, h)), s.gross, ...dh.map((h) => sum(s.deductions, h)), s.deduct, s.net])]), "text/csv");
  }

  /* ================= setup ================= */
  /* who can see salary and money data: only the developer changes the list; every change is kept in the log */
  async function moneyAccess() {
    const el = $("#s_money"); if (!el) return;
    let g; try { g = await call("kmr_hrms_money_access_get"); } catch (e) { el.innerHTML = ""; return; }
    if (!g || !g.money) { el.innerHTML = ""; return; }
    const dev = !!g.developer, users = g.users || [], log = g.log || [];
    el.innerHTML = `<h3 style="margin:22px 0 6px">Who can see salary and money data</h3>
      <div class="note">Salary, bank and statutory numbers, payroll, payslips and cost KPIs are shown only to the developer and the people below (they also need HRM access in this unit). ${dev ? "Only the developer login can add or remove people." : "Only the developer can change this list."}</div>
      <div class="twrap" style="max-height:260px"><table style="min-width:0"><thead><tr><th>Sl no</th><th>E-mail (login)</th><th>Added by</th><th>Added on</th>${dev ? "<th></th>" : ""}</tr></thead><tbody>
        <tr><td class="num">1</td><td><b>Developer (KMR)</b></td><td>—</td><td>—</td>${dev ? "<td></td>" : ""}</tr>
        ${users.map((u, i) => `<tr><td class="num">${i + 2}</td><td>${esc(u.email)}</td><td>${esc(u.added_by || "")}</td><td>${fmt(String(u.added_at).slice(0, 10))}</td>${dev ? `<td><button class="btn r s" data-mrm="${esc(u.email)}">Remove</button></td>` : ""}</tr>`).join("")}</tbody></table></div>
      ${dev ? `<div class="row" style="margin-top:8px"><input id="m_em" type="email" placeholder="name@company.com" style="max-width:280px"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="m_all" checked style="width:auto"> for all units of this company</label><button class="btn s" id="m_add">Add</button></div>
        ${log.length ? `<details class="opt"><summary>Change log (${log.length})</summary><div class="twrap" style="max-height:260px"><table style="min-width:0"><thead><tr><th>Sl no</th><th>Date and time</th><th>E-mail</th><th>Change</th><th>By</th></tr></thead><tbody>${log.map((l, i) => `<tr><td class="num">${i + 1}</td><td>${esc(new Date(l.at).toLocaleString("en-IN"))}</td><td>${esc(l.email)}</td><td>${esc(l.action)}</td><td>${esc(l.by_email || "")}</td></tr>`).join("")}</tbody></table></div></details>` : ""}` : ""}`;
    if (!dev) return;
    $("#m_add").onclick = async () => {
      try { const r = await call("kmr_hrms_money_access_save", { p_email: V("m_em"), p_action: "add", p_all_units: V("m_all") }); say(`Added for ${r.units} unit(s).`, true); moneyAccess(); } catch (e) { say(e.message); }
    };
    el.querySelectorAll("[data-mrm]").forEach((b) => (b.onclick = async () => {
      const em = b.dataset.mrm;
      if (!confirm(`Remove ${em}? This person will no longer see salary and money data.`)) return;
      if (!confirm(`Second confirmation: really remove ${em}${V("m_all") ? " from all units of this company" : ""}? The change is logged.`)) return;
      try { const r = await call("kmr_hrms_money_access_save", { p_email: em, p_action: "remove", p_all_units: V("m_all") }); say(`Removed from ${r.units} unit(s).`, true); moneyAccess(); } catch (e) { say(e.message); }
    }));
  }
  /* Setup tables edited in place (no pop-up windows): a change is saved at once; deleting asks twice */
  function shRow(x, i) {
    const e = ed(), nw = x.id === "new", k = (f) => `data-shf="${x.id}|${f}"`;
    const t = (f, v) => e ? `<input type="time" ${k(f)} value="${esc(String(v || "").slice(0, 5))}" style="width:110px">` : esc(String(v || "").slice(0, 5));
    const nn = (f, v, w, st) => e ? `<input type="number" min="0" step="${st || 1}" ${k(f)} value="${v}" style="width:${w || 70}px;text-align:right">` : v;
    return `<tr${nw ? ' style="background:#f0fdfa"' : ""}><td class="num">${nw ? "New" : i + 1}</td><td>${e ? `<input ${k("name")} value="${esc(x.name)}" placeholder="${nw ? "e.g. GS" : ""}" style="width:90px" title="${esc(shiftFull(x.name))}">` : esc(shiftFull(x.name))}</td>
      <td>${t("start_time", x.start_time)}</td><td>${t("end_time", x.end_time)}</td><td class="num">${nn("grace_min", x.grace_min)}</td><td class="num">${nn("break_min", x.break_min)}</td>
      <td class="num">${nn("half_day_h", +(x.half_day_min / 60).toFixed(2), 70, 0.25)}</td><td class="num">${nn("full_day_h", +(x.full_day_min / 60).toFixed(2), 70, 0.25)}</td>
      <td style="white-space:nowrap">${DOW.map((d, n) => e ? `<label style="display:inline-flex;gap:2px;align-items:center;margin-right:4px;font-size:12px"><input type="checkbox" ${k("wo" + n)} style="width:auto"${(x.weekly_off || []).includes(n) ? " checked" : ""}>${d}</label>` : (x.weekly_off || []).includes(n) ? d + " " : "").join("")}</td>
      <td>${e ? `<input type="checkbox" ${k("night")} style="width:auto"${x.night ? " checked" : ""}>` : x.night ? "Yes" : ""}</td><td>${e ? `<input type="checkbox" ${k("active")} style="width:auto"${x.active ? " checked" : ""}>` : x.active ? "Yes" : "No"}</td>
      <td>${e ? (nw ? '<button class="btn s" data-shadd="1">Add</button>' : `<button class="btn r o s" data-shdel="${x.id}">Delete</button>`) : ""}</td></tr>`;
  }
  function ltRow(t, i) {
    const e = ed(), nw = t.id === "new", k = (f) => `data-ltf="${t.id}|${f}"`;
    return `<tr${nw ? ' style="background:#f0fdfa"' : ""}><td class="num">${nw ? "New" : i + 1}</td><td>${e ? `<input ${k("code")} value="${esc(t.code)}" maxlength="6" style="width:70px" placeholder="${nw ? "e.g. CL" : ""}">` : esc(t.code)}</td><td>${e ? `<input ${k("name")} value="${esc(t.name)}" style="min-width:180px" placeholder="${nw ? "e.g. Casual leave" : ""}">` : esc(t.name)}</td>
      <td>${e ? `<select ${k("paid")} style="width:150px"><option value="1"${t.paid ? " selected" : ""}>Paid</option><option value="0"${t.paid ? "" : " selected"}>Unpaid (loss of pay)</option></select>` : t.paid ? "Paid" : "Unpaid (loss of pay)"}</td>
      <td class="num">${e ? `<input type="number" min="0" step="0.5" ${k("annual_quota")} value="${+t.annual_quota}" style="width:80px;text-align:right">` : +t.annual_quota || "–"}</td><td>${e ? `<input type="checkbox" ${k("active")} style="width:auto"${t.active ? " checked" : ""}>` : t.active ? "Yes" : "No"}</td>
      <td>${e ? (nw ? '<button class="btn s" data-ltadd="1">Add</button>' : `<button class="btn r o s" data-ltdel="${t.id}">Delete</button>`) : ""}</td></tr>`;
  }
  function setupInline() {
    const L = S.load, two = (what) => confirm(`Delete ${what}?`) && confirm(`Second confirmation: really delete ${what}? This cannot be undone; the deletion is logged.`);
    const flash = (els, ok) => els.forEach((x) => { x.style.background = ok ? "#dcfce7" : "#fee2e2"; setTimeout(() => { x.style.background = ""; }, 1200); });
    const shOf = (id) => { const g = (f) => document.querySelector(`[data-shf="${id}|${f}"]`); return { el: [...document.querySelectorAll(`[data-shf^="${id}|"]`)], p: { id: id === "new" ? undefined : id, name: g("name").value.trim(), start_time: g("start_time").value, end_time: g("end_time").value, grace_min: +g("grace_min").value || 0, break_min: +g("break_min").value || 0,
      half_day_min: Math.round((+g("half_day_h").value || 0) * 60), full_day_min: Math.round((+g("full_day_h").value || 0) * 60), weekly_off: DOW.map((_, n) => (g("wo" + n).checked ? n : -1)).filter((n) => n >= 0), night: g("night").checked, active: g("active").checked } }; };
    const saveSh = async (id, again) => { const r = shOf(id); try { await call("kmr_hrms_shift_save", { p: r.p }); await loadAll(); if (again) drawSetup(); else flash(r.el, true); } catch (e) { flash(r.el, false); say(e.message); } };
    document.querySelectorAll('[data-shf]:not([data-shf^="new|"])').forEach((x) => (x.onchange = () => saveSh(x.dataset.shf.split("|")[0])));
    document.querySelectorAll("[data-shadd]").forEach((b) => (b.onclick = () => { if (!shOf("new").p.name) return say("Enter the shift name."); saveSh("new", true).then(() => say("Shift added.", true)); }));
    document.querySelectorAll("[data-shdel]").forEach((b) => (b.onclick = async () => { const s0 = L.shifts.find((x) => x.id === b.dataset.shdel); if (!two(`the shift “${s0 ? s0.name : ""}”`)) return; try { await call("kmr_hrms_shift_delete", { p_id: b.dataset.shdel }); await loadAll(); drawSetup(); say("Shift deleted.", true); } catch (e) { say(e.message); } }));
    document.querySelectorAll("[data-hof]").forEach((x) => (x.onchange = async () => { const id = x.dataset.hof.split("|")[0], d = document.querySelector(`[data-hof="${id}|hdate"]`), n = document.querySelector(`[data-hof="${id}|name"]`);
      try { await call("kmr_hrms_holiday_save", { p: { id, hdate: d.value, name: n.value } }); await loadAll(); flash([d, n], true); } catch (e) { flash([d, n], false); say(e.message); } }));
    document.querySelectorAll("[data-hd]").forEach((b) => (b.onclick = async () => { const h = L.holidays.find((x) => x.id === b.dataset.hd); if (!two(`the holiday “${h ? h.name + " " + fmt(h.hdate) : ""}”`)) return; try { await call("kmr_hrms_holiday_delete", { p_id: b.dataset.hd }); await loadAll(); drawSetup(); say("Holiday deleted.", true); } catch (e) { say(e.message); } }));
    const ltOf = (id) => { const g = (f) => document.querySelector(`[data-ltf="${id}|${f}"]`); return { el: [...document.querySelectorAll(`[data-ltf^="${id}|"]`)], p: { id: id === "new" ? undefined : id, code: g("code").value.trim(), name: g("name").value.trim(), paid: g("paid").value === "1", annual_quota: +g("annual_quota").value || 0, active: g("active").checked } }; };
    const saveLt = async (id, again) => { const r = ltOf(id); try { await call("kmr_hrms_leave_type_save", { p: r.p }); await loadAll(); if (again) drawSetup(); else flash(r.el, true); } catch (e) { flash(r.el, false); say(e.message); } };
    document.querySelectorAll('[data-ltf]:not([data-ltf^="new|"])').forEach((x) => (x.onchange = () => saveLt(x.dataset.ltf.split("|")[0])));
    document.querySelectorAll("[data-ltadd]").forEach((b) => (b.onclick = () => { const r = ltOf("new"); if (!r.p.code || !r.p.name) return say("Enter the code and the name."); saveLt("new", true).then(() => say("Leave type added.", true)); }));
    document.querySelectorAll("[data-ltdel]").forEach((b) => (b.onclick = async () => { const t = L.leave_types.find((x) => x.id === b.dataset.ltdel); if (!two(`the leave type “${t ? t.code : ""}”`)) return; try { await call("kmr_hrms_leave_type_delete", { p_id: b.dataset.ltdel }); await loadAll(); drawSetup(); say("Leave type deleted.", true); } catch (e) { say(e.message); } }));
  }
  function drawSetup() {
    const L = S.load, c = cfg(), el = $("#setup"), hy = S.holYear || +L.today.slice(0, 4), hrows = L.holidays.filter((h) => String(h.hdate).slice(0, 4) === String(hy));
    const sw = (id, label, on) => `<label style="display:flex;gap:8px;align-items:center;font-weight:600"><span class="sw"><input type="checkbox" id="${id}"${on ? " checked" : ""}><i></i></span> ${label}</label>`;
    const n = (id, label, v, step) => `<div><label class="lbl" for="${id}">${label}</label><input id="${id}" type="number" step="${step || "any"}" value="${v}"></div>`;
    el.innerHTML = `<div class="row"><b class="grow" style="font-size:15px">Company rules</b>${ed() ? '<button class="btn" id="ssv">Save rules</button>' : ""}</div>
      <datalist id="dl_tz">${["Asia/Kolkata", "Asia/Dubai", "Asia/Kathmandu", "Asia/Colombo", "Asia/Dhaka", "Asia/Karachi", "Asia/Singapore", "Asia/Riyadh", "Europe/London", "UTC"].map((z) => `<option>${z}</option>`).join("")}</datalist>
      <div class="frm"><div><label class="lbl">Time zone of the machines</label><input id="s_tz" list="dl_tz" value="${esc(c.tz)}"></div><div><label class="lbl">Employee code prefix</label><input id="s_pre" value="${esc(c.emp_prefix)}"></div>
        <div><label class="lbl">Days in a month for pay</label><select id="s_md">${opts([["calendar", "Actual days of the month"], ["26", "Fixed 26 days"], ["30", "Fixed 30 days"]], String(c.month_days_mode))}</select></div>${n("s_gap", "Ignore a second punch within (minutes)", c.min_gap_min)}
        <div><label class="lbl">How a day is judged</label><select id="s_rule">${opts([["hours", "By hours worked (full day / half day by hours)"], ["shift", "By the shift: late arrival or early leaving = half day"]], c.status_rule || "hours")}</select></div>${n("s_egr", "Early leaving allowed up to (minutes)", c.early_grace_min)}</div>
      <div class="note">“By the shift” follows the attendance-machine software: arriving after the shift start plus its grace, or leaving before the shift end, makes the day a half day. Each shift’s grace is set in the Shifts table below.</div>
      <h4 style="margin:14px 0 4px">What is deducted from pay</h4><div class="note">One switch for the whole company. When a switch is off, nobody pays it, whatever is set on the employee. When it is on, it applies to the employees who have it ticked (Employees tab: the PF column).</div>
      <div class="row">${sw("s_pfe", "Provident fund (PF)", c.pf_enabled !== false)}${sw("s_esie2", "ESI", c.esi_enabled !== false)}${sw("s_pte", "Professional tax", c.pt_enabled !== false)}${sw("s_rnd", "Pay whole rupees (round the net pay)", !!c.round_net)}</div>
      ${money() ? `      <h4 style="margin:14px 0 4px">Salary method</h4><div class="frm"><div><label class="lbl" for="s_pm">How the salary is worked out</label><select id="s_pm">${opts([["standard", "KMR standard (basic + allowances, PF on basic)"], ["excel", "As per the Esbee salary sheet (Excel)"], ["statutory", "Esbee sheet corrected to the statutory rules"]], c.pay_method || "standard")}</select></div>
        ${n("s_otc", "Excel method: overtime paid as overtime up to (hours a month)", c.ot_cap_hours ?? 25, 1)}${n("s_pfs", "PF 12 % on wages up to ₹ (voluntary PF above)", c.pf_sheet_cap ?? 25000, 1)}${n("s_ptf", "Professional tax from monthly wages ₹", c.pt_from ?? 25000, 1)}${n("s_pta", "Professional tax amount ₹", c.pt_amount ?? 200, 1)}${n("s_mw", "Minimum wage ₹ a month (Basic + DA) - warning", c.min_wage ?? 25714.07)}${n("s_otl", "Overtime limit (hours a month) - warning", c.ot_month_limit ?? 48, 1)}</div>
      <div class="note"><b>Excel</b> works out pay exactly like the Esbee “Wages &amp; Salary” workbook: overtime above the hour limit is paid as travel &amp; conveyance, ESI and PT on salary only. <b>Corrected</b> pays all overtime as overtime at least twice the ordinary rate (Factories Act s.59), takes ESI on overtime and bonus (ESI Act s.2(22)) and PT on the whole month’s wages, and warns about minimum wage and overtime hours. Switch between them on the Payroll screen; the salary heads (conveyance, performance incentive, bonus, overtime rate, production bonus, advance) are on each employee.</div>` : ""}
      <h4 style="margin:14px 0 4px">Overtime</h4><div class="frm">${n("s_otm", "Pay rate (× normal hourly)", c.ot_multiplier)}${n("s_ota", "Overtime starts after (minutes beyond shift end) - up to this it is not overtime; more than this, ALL the time after the shift end is overtime", c.ot_min_after)}<div><label class="lbl">Days to divide the salary by (monthly staff)</label><select id="s_otd">${opts([["calendar", "Actual days of the month"], ["26", "26 days"], ["30", "30 days"]], String(c.ot_day_divisor))}</select></div><div><label class="lbl">Hourly rate is worked out from</label><select id="s_otb">${opts([["basic", "Basic salary"], ["gross", "Full salary (basic + allowances)"]], c.ot_basis)}</select></div>${n("s_oth", "Hours in a day (when the employee has none set)", c.ot_hours_per_day)}</div>
      <div class="note">The hourly rate is the daily salary ÷ the employee’s own “working hours per day” (set on the employee).</div>
      <h4 style="margin:14px 0 4px">Attendance bonus</h4><div class="frm">${n("s_bon", "Bonus amount ₹ (0 = none)", c.bonus_amount)}${n("s_bons", "Paid when at most this many days are short", c.bonus_max_short)}</div><div class="note">Only for employees ticked “Attendance bonus eligible”.</div>
      <h4 style="margin:14px 0 4px">Provident fund, ESI and professional tax</h4><div class="note">Statutory rates and limits change; check the current ones before you run payroll. The values below are the common ones in India.</div>
      <div class="frm">${n("s_pfr", "PF employee % of basic", c.pf_rate)}${n("s_pfc", "PF wage ceiling ₹ / month", c.pf_wage_cap)}${n("s_eps", "EPS % (employer)", c.eps_rate)}${n("s_pfa", "PF admin charge %", c.pf_admin_rate)}${n("s_edli", "EDLI %", c.edli_rate)}${n("s_esie", "ESI employee %", c.esi_emp_rate)}${n("s_esir", "ESI employer %", c.esi_er_rate)}${n("s_esil", "ESI applies up to monthly gross ₹", c.esi_limit)}</div>
      <div style="margin-top:8px"><label class="lbl">Professional tax slabs (one line per slab: <i>monthly gross from, tax amount</i>) - set your state’s slabs</label><textarea id="s_pt" rows="4" style="font-family:ui-monospace,monospace">${esc((c.pt_slabs || []).map((x) => x.from + "," + x.amount).join("\n"))}</textarea></div>
      <h4 style="margin:14px 0 4px">Frequent absentees (highlighted in the Telegram attendance report)</h4><div class="frm">${n("s_fqd", "Highlight a person absent at least (days)", c.freq_days ?? 3, 1)}${n("s_fqw", "within the last (working-day window, days)", c.freq_window ?? 30, 1)}</div>
      <div class="note">An absent person who reached this limit is shown highlighted in the notification, and the remarks tell the story: how many days, which dates, how many days in a row. Approved leave, holidays and weekly off are not counted.</div>
      <h4 style="margin:14px 0 4px">Employee status rules (inactive and attrition)</h4><div class="frm">${n("s_ina", "Move to Inactive after no punch for (days, 0 = off)", c.inactive_days ?? 30, 1)}${n("s_lft", "Mark as Left (attrition) after no punch for (days, 0 = off)", c.left_days ?? 90, 1)}</div>
      <div class="note">Set these to your company rule. A person with a Biometric ID who has punched before moves to the Inactive tab after the first period, and is set to Left after the second (last punch date becomes the last working day). One punch brings him back to Active. The Left days must be more than the Inactive days. Changes apply at the next nightly run.</div>
      <div id="s_money"></div>
      <h3 style="margin:22px 0 6px">Employee mobile access</h3>
      <div class="row">${sw("s_ess", "Employees can sign in on their mobile (employee ID + date of birth)", c.ess_enabled !== false)}</div>
      <div class="note">Share this link (or the QR) with the employees. They see only their own attendance and payslips and can apply for leave and permission; you approve in the Leave tab. Enter every employee’s <b>date of birth</b> in Employees, otherwise they cannot sign in.</div>
      <div class="row"><input id="s_link" readonly value="${esc(essLink())}" style="max-width:520px"><button class="btn o s" id="s_copy">Copy link</button><span id="s_qr"></span></div>
      <h3 style="margin:22px 0 6px">Load ready-made data</h3><div class="note">Everything loaded can be edited or deleted afterwards. Nothing is loaded twice.</div>
      <div class="row">${ed() ? `<button class="btn o s" id="pre_sh">Starter shifts (${HP().SHIFTS.length})</button><button class="btn o s" id="pre_lt">Starter leave types (${HP().LEAVE_TYPES.length})</button><button class="btn o s" id="pre_rules">Indian PF / ESI rates</button>` : ""}</div>
      <h3 style="margin:22px 0 6px">Shifts</h3><div class="note">${ed() ? "Change any box: it is saved at once. Fill the last row and press Add for a new shift." : ""} Half day / full day: the least hours worked to count as a half or full day.</div>
      <div class="twrap"><table style="min-width:0"><thead><tr><th>Sl no</th><th>Name</th><th>Starts</th><th>Ends</th><th class="num">Grace (min)</th><th class="num">Break (min)</th><th class="num">Half day ≥ (h)</th><th class="num">Full day ≥ (h)</th><th>Weekly off</th><th>Night</th><th>Active</th><th></th></tr></thead><tbody>
      ${L.shifts.concat(ed() ? [{ id: "new", name: "", start_time: "09:00", end_time: "18:00", grace_min: 10, break_min: 30, half_day_min: 240, full_day_min: 450, weekly_off: [0], night: false, active: true }] : []).map((x, i) => shRow(x, i)).join("") || '<tr><td colspan="12" class="mut">No shift yet. Without a shift, 09:00–18:00 with Sunday off is used.</td></tr>'}</tbody></table></div>
      <h3 style="margin:22px 0 6px">Holidays</h3><div class="note">National holidays are loaded for you automatically for the current year. Add your own, change a date or name, or delete any. Check the dates that depend on the moon (Id, Muharram) against your own calendar.</div>
      <div class="row"><select id="h_y" style="max-width:110px">${[hy - 1, hy, hy + 1].map((y) => `<option${y === hy ? " selected" : ""}>${y}</option>`).join("")}</select>${ed() ? `<input type="date" id="h_d" style="max-width:160px"><input id="h_n" placeholder="Holiday name" style="max-width:240px"><button class="btn o s" id="hadd">+ Add holiday</button><button class="btn o s" id="hpre">Load national holidays for ${hy}</button>` : ""}</div>
      <div class="twrap"><table style="min-width:0"><thead><tr><th>Sl no</th><th>Date</th><th>Day</th><th>Holiday name</th><th></th></tr></thead><tbody>${hrows.map((h, i) => `<tr><td class="num">${i + 1}</td><td>${ed() ? `<input type="date" data-hof="${h.id}|hdate" value="${esc(String(h.hdate).slice(0, 10))}" style="width:150px">` : fmt(h.hdate)}</td><td>${DOW[C.dow(h.hdate)]}</td><td>${ed() ? `<input data-hof="${h.id}|name" value="${esc(h.name)}" style="min-width:220px">` : esc(h.name)}</td><td class="num">${ed() ? `<button class="btn r o s" data-hd="${h.id}">Delete</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="5" class="mut">No holidays listed for ${hy}.</td></tr>`}</tbody></table></div>
      <h3 style="margin:22px 0 6px">Leave types</h3><div class="note">${ed() ? "Change any box: it is saved at once. Fill the last row and press Add for a new leave type." : ""} Yearly quota 0 = no limit.</div>
      <div class="twrap"><table style="min-width:0"><thead><tr><th>Sl no</th><th>Code</th><th>Name</th><th>Paid</th><th class="num">Yearly quota (days)</th><th>Active</th><th></th></tr></thead><tbody>
      ${L.leave_types.concat(ed() ? [{ id: "new", code: "", name: "", paid: true, annual_quota: 0, active: true }] : []).map((t, i) => ltRow(t, i)).join("")}</tbody></table></div>
      <h3 style="margin:22px 0 6px">Backup</h3><div class="row"><button class="btn o" id="bex">Export JSON</button>${ed() ? '<button class="btn o" id="bim">Import JSON</button>' : ""}</div><div class="note">The backup holds company rules, shifts, holidays, leave types and employees (not punches, attendance or payroll, which stay in the database and are backed up daily). Import adds what is missing.</div>`;
    if ($("#ssv")) $("#ssv").onclick = saveSettings;
    moneyAccess();
    setupInline();
    $("#h_y").onchange = () => { S.holYear = +V("h_y"); drawSetup(); };
    if ($("#hadd")) $("#hadd").onclick = async () => { try { await call("kmr_hrms_holiday_save", { p: { hdate: V("h_d"), name: V("h_n") } }); await loadAll(); drawSetup(); } catch (e) { say(e.message); } };
    if ($("#hpre")) $("#hpre").onclick = async () => { const rows = HP().holidays(hy).filter((h) => !L.holidays.some((x) => String(x.hdate).slice(0, 10) === h.hdate)); if (!rows.length) return say("All of them are already in the list."); try { await call("kmr_hrms_holiday_save", { p: { rows } }); await loadAll(); drawSetup(); say(rows.length + " holiday(s) added.", true); } catch (e) { say(e.message); } };
    $("#s_copy").onclick = () => { $("#s_link").select(); try { navigator.clipboard.writeText($("#s_link").value); say("Link copied.", true); } catch (e) { document.execCommand("copy"); } };
    try { if (window.qrcode) { const q = qrcode(0, "M"); q.addData($("#s_link").value); q.make(); $("#s_qr").innerHTML = `<img alt="QR code of the employee link" width="96" height="96" src="${q.createDataURL(4, 2)}">`; } } catch (e) { /* the link still works */ }
    if ($("#pre_sh")) { $("#pre_sh").onclick = async () => { let n = 0; try { for (const s of HP().SHIFTS) if (!L.shifts.some((x) => x.name.toLowerCase() === s.name.toLowerCase())) { await call("kmr_hrms_shift_save", { p: s }); n++; } await loadAll(); drawSetup(); say(n ? n + " shift(s) added." : "They are already there.", true); } catch (e) { say(e.message); } };
      $("#pre_lt").onclick = async () => { let n = 0; try { for (const s of HP().LEAVE_TYPES) if (!L.leave_types.some((x) => x.code === s.code)) { await call("kmr_hrms_leave_type_save", { p: Object.assign({ active: true }, s) }); n++; } await loadAll(); drawSetup(); say(n ? n + " leave type(s) added." : "They are already there.", true); } catch (e) { say(e.message); } };
      $("#pre_rules").onclick = async () => { if (!confirm("Set the PF, EPS, admin, EDLI and ESI rates and limits to the common Indian values? Your other rules are kept.")) return; const d = C.DEFAULTS; try { await call("kmr_hrms_settings_save", { p: Object.assign({}, L.settings, { pf_rate: d.pf_rate, pf_wage_cap: d.pf_wage_cap, eps_rate: d.eps_rate, pf_admin_rate: d.pf_admin_rate, edli_rate: d.edli_rate, esi_emp_rate: d.esi_emp_rate, esi_er_rate: d.esi_er_rate, esi_limit: d.esi_limit }) }); await loadAll(); drawSetup(); say("Rates loaded. Check them against the current rules before payroll.", true); } catch (e) { say(e.message); } }; }
    $("#bex").onclick = backup; if ($("#bim")) $("#bim").onclick = restore;
  }
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const HP = () => window.HRMPresets;
  const essLink = () => location.origin + "/it/hrm-me.html?" + (QP.slug && !/demo/.test(location.search) ? "co=" + encodeURIComponent(QP.slug) : "demo=1");
  function holForm(h) {
    open(`<div class="row"><b class="grow" style="font-size:16px">Holiday</b><button class="btn o s" id="xc">Close</button></div><div class="frm"><div><label class="lbl">Date</label><input type="date" id="o_d" value="${esc(String(h.hdate).slice(0, 10))}"></div><div><label class="lbl">Name</label><input id="o_n" value="${esc(h.name)}"></div></div>
      <div class="row" style="margin-top:12px"><button class="btn" id="osave">Save</button><button class="btn r o" id="odel">Delete</button><span class="mut" id="omsg"></span></div>`);
    $("#xc").onclick = closeM;
    $("#osave").onclick = async () => { try { await call("kmr_hrms_holiday_save", { p: { id: h.id, hdate: V("o_d"), name: V("o_n") } }); closeM(); await loadAll(); drawSetup(); } catch (e) { $("#omsg").textContent = e.message; $("#omsg").style.color = "var(--r)"; } };
    $("#odel").onclick = async () => { if (!confirm("Delete this holiday?")) return; try { await call("kmr_hrms_holiday_delete", { p_id: h.id }); closeM(); await loadAll(); drawSetup(); } catch (e) { $("#omsg").textContent = e.message; } };
  }
  /* the national holidays of the current year arrive by themselves, once (a holiday you delete later does not come back) */
  async function autoHolidays() {
    const L = S.load, y = +L.today.slice(0, 4), key = "holidays_loaded_" + y;
    if (!ed() || !HP() || (L.settings || {})[key] || L.holidays.some((h) => String(h.hdate).slice(0, 4) === String(y))) return;
    try { await call("kmr_hrms_holiday_save", { p: { rows: HP().holidays(y) } }); await call("kmr_hrms_settings_save", { p: Object.assign({}, L.settings, { [key]: true }) }); await loadAll(); } catch (e) { /* the list can be loaded from Setup */ }
  }
  async function saveSettings() {
    try {
      const slabs = V("s_pt").split(/\n/).map((l) => l.trim()).filter(Boolean).map((l) => { const [a, b] = l.split(/[,\s]+/); if (!Number.isFinite(+a) || !Number.isFinite(+b)) throw new Error("Professional tax slab lines must look like: 15000,200"); return { from: +a, amount: +b }; });
      if (!slabs.some((x) => x.from === 0)) slabs.unshift({ from: 0, amount: 0 });
      const p = Object.assign({}, S.load.settings, { tz: V("s_tz").trim() || "Asia/Kolkata", emp_prefix: V("s_pre").trim() || "E", month_days_mode: V("s_md") === "calendar" ? "calendar" : +V("s_md"), min_gap_min: +V("s_gap"), status_rule: V("s_rule") === "shift" ? "shift" : "hours", early_grace_min: +V("s_egr") || 0, ot_multiplier: +V("s_otm"), ot_min_after: +V("s_ota"), ot_day_divisor: V("s_otd") === "calendar" ? "calendar" : +V("s_otd"), ot_basis: V("s_otb"), ot_hours_per_day: +V("s_oth"), pf_enabled: V("s_pfe"), esi_enabled: V("s_esie2"), pt_enabled: V("s_pte"), round_net: V("s_rnd"), bonus_amount: +V("s_bon"), bonus_max_short: +V("s_bons"), ess_enabled: V("s_ess"),
        pf_rate: +V("s_pfr"), pf_wage_cap: +V("s_pfc"), eps_rate: +V("s_eps"), pf_admin_rate: +V("s_pfa"), edli_rate: +V("s_edli"), esi_emp_rate: +V("s_esie"), esi_er_rate: +V("s_esir"), esi_limit: +V("s_esil"), pt_slabs: slabs, freq_days: Math.max(1, Math.round(+V("s_fqd")) || 3), freq_window: Math.min(90, Math.max(7, Math.round(+V("s_fqw")) || 30)), inactive_days: Math.max(0, Math.round(+V("s_ina"))), left_days: Math.max(0, Math.round(+V("s_lft")))
      }, $("#s_pm") ? { pay_method: ["excel", "statutory"].includes(V("s_pm")) ? V("s_pm") : "standard", ot_cap_hours: Math.max(0, +V("s_otc") || 0), pf_sheet_cap: Math.max(0, +V("s_pfs") || 25000), pt_from: Math.max(0, +V("s_ptf") || 0), pt_amount: Math.max(0, +V("s_pta") || 0), min_wage: Math.max(0, +V("s_mw") || 0), ot_month_limit: Math.max(0, +V("s_otl") || 0) } : {});
      if (p.inactive_days && p.left_days && p.left_days <= p.inactive_days) throw new Error("The Left days must be more than the Inactive days.");
      try { new Intl.DateTimeFormat("en", { timeZone: p.tz }); } catch (e) { throw new Error("The time zone “" + p.tz + "” is not known. Example: Asia/Kolkata"); }
      await call("kmr_hrms_settings_save", { p }); await loadAll(); say("Rules saved.", true);
    } catch (e) { say(e.message); }
  }
  function shiftForm(s) {
    s = s || { name: "", start_time: "09:00", end_time: "18:00", grace_min: 10, break_min: 30, half_day_min: 240, full_day_min: 450, night: false, weekly_off: [0], active: true };
    const f = (id, label, v, type) => `<div><label class="lbl" for="${id}">${label}</label><input id="${id}" type="${type || "number"}" value="${esc(v)}"></div>`;
    open(`<div class="row"><b class="grow" style="font-size:16px">${s.id ? "Shift · " + esc(s.name) : "Add shift"}</b><button class="btn o s" id="xc">Close</button></div><div class="frm">${f("h_name", "Name *", s.name, "text")}${f("h_st", "Starts", s.start_time, "time")}${f("h_en", "Ends", s.end_time, "time")}${f("h_gr", "Grace for late arrival (min)", s.grace_min)}${f("h_br", "Break to deduct (min)", s.break_min)}${f("h_hd", "Half day if worked at least (min)", s.half_day_min)}${f("h_fd", "Full day if worked at least (min)", s.full_day_min)}</div>
      <div class="row" style="margin-top:8px"><span class="lbl" style="margin:0">Weekly off</span>${DOW.map((d, i) => `<label style="display:flex;gap:4px;align-items:center"><input type="checkbox" class="h_wo" value="${i}" style="width:auto"${(s.weekly_off || []).includes(i) ? " checked" : ""}>${d}</label>`).join("")}<label style="display:flex;gap:5px;align-items:center;margin-left:auto"><input type="checkbox" id="h_ng" style="width:auto"${s.night ? " checked" : ""}> Night shift (ends next morning)</label><label style="display:flex;gap:5px;align-items:center"><input type="checkbox" id="h_ac" style="width:auto"${s.active ? " checked" : ""}> Active</label></div>
      <div class="row" style="margin-top:12px"><button class="btn" id="hsave">Save</button>${s.id ? '<button class="btn r o" id="hdel">Delete</button>' : ""}<span class="mut" id="hmsg"></span></div>`);
    $("#xc").onclick = closeM;
    $("#hsave").onclick = async () => { try { await call("kmr_hrms_shift_save", { p: { id: s.id, name: V("h_name"), start_time: V("h_st"), end_time: V("h_en"), grace_min: V("h_gr"), break_min: V("h_br"), half_day_min: V("h_hd"), full_day_min: V("h_fd"), weekly_off: [...document.querySelectorAll(".h_wo:checked")].map((x) => +x.value), night: V("h_ng"), active: V("h_ac") } }); closeM(); await loadAll(); drawSetup(); } catch (e) { $("#hmsg").textContent = e.message; $("#hmsg").style.color = "var(--r)"; } };
    if ($("#hdel")) $("#hdel").onclick = async () => { if (!confirm("Delete this shift?")) return; try { await call("kmr_hrms_shift_delete", { p_id: s.id }); closeM(); await loadAll(); drawSetup(); } catch (e) { $("#hmsg").textContent = e.message; } };
  }
  function ltForm(t) {
    t = t || { code: "", name: "", paid: true, annual_quota: 0, active: true };
    open(`<div class="row"><b class="grow" style="font-size:16px">${t.id ? "Leave type · " + esc(t.code) : "Add leave type"}</b><button class="btn o s" id="xc">Close</button></div><div class="frm"><div><label class="lbl">Code *</label><input id="t_c" value="${esc(t.code)}" maxlength="6"></div><div><label class="lbl">Name *</label><input id="t_n" value="${esc(t.name)}"></div><div><label class="lbl">Yearly quota (days, 0 = no limit)</label><input id="t_q" type="number" step="0.5" value="${+t.annual_quota}"></div>
      <div style="display:flex;gap:16px;align-items:end"><label style="display:flex;gap:5px;align-items:center;font-weight:600"><input type="checkbox" id="t_p" style="width:auto"${t.paid ? " checked" : ""}> Paid leave</label><label style="display:flex;gap:5px;align-items:center;font-weight:600"><input type="checkbox" id="t_a" style="width:auto"${t.active ? " checked" : ""}> Active</label></div></div>
      <div class="row" style="margin-top:12px"><button class="btn" id="tsave">Save</button>${t.id ? '<button class="btn r o" id="tdel">Delete</button>' : ""}<span class="mut" id="tmsg"></span></div>`);
    $("#xc").onclick = closeM;
    $("#tsave").onclick = async () => { try { await call("kmr_hrms_leave_type_save", { p: { id: t.id, code: V("t_c"), name: V("t_n"), annual_quota: V("t_q"), paid: V("t_p"), active: V("t_a") } }); closeM(); await loadAll(); drawSetup(); } catch (e) { $("#tmsg").textContent = e.message; $("#tmsg").style.color = "var(--r)"; } };
    if ($("#tdel")) $("#tdel").onclick = async () => { if (!confirm("Delete this leave type?")) return; try { await call("kmr_hrms_leave_type_delete", { p_id: t.id }); closeM(); await loadAll(); drawSetup(); } catch (e) { $("#tmsg").textContent = e.message; } };
  }
  function backup() {
    const L = S.load; dl(`hrm-backup-${L.today}.json`, JSON.stringify({ app: "hrms", version: 1, exported_at: new Date().toISOString(), company: QP.ctx.company, settings: L.settings, shifts: L.shifts.map((s) => ({ name: s.name, start_time: s.start_time, end_time: s.end_time, grace_min: s.grace_min, break_min: s.break_min, half_day_min: s.half_day_min, full_day_min: s.full_day_min, night: s.night, weekly_off: s.weekly_off, active: s.active })),
      holidays: L.holidays.map((h) => ({ hdate: h.hdate, name: h.name })), leave_types: L.leave_types.map((t) => ({ code: t.code, name: t.name, paid: t.paid, annual_quota: t.annual_quota, active: t.active })), employees: L.employees.map((e) => Object.assign({}, e, { shift_name: (shiftOf(e) || {}).name || null })) }, null, 1), "application/json");
  }
  function restore() {
    pickFile(".json", async (text) => {
      try {
        const b = JSON.parse(text); if (b.app !== "hrms") throw new Error("This is not an HRM & Payroll backup file.");
        if (!confirm(`Add what is missing from this backup (${(b.employees || []).length} employees, ${(b.shifts || []).length} shifts)? Existing records with the same name or code are kept.`)) return;
        const L = S.load; if (b.settings && !Object.keys(L.settings || {}).length) await call("kmr_hrms_settings_save", { p: b.settings });
        for (const s of b.shifts || []) if (!L.shifts.some((x) => x.name.toLowerCase() === String(s.name).toLowerCase())) await call("kmr_hrms_shift_save", { p: s });
        if ((b.holidays || []).length) await call("kmr_hrms_holiday_save", { p: { rows: b.holidays } });
        for (const t of b.leave_types || []) if (!L.leave_types.some((x) => x.code === String(t.code).toUpperCase())) await call("kmr_hrms_leave_type_save", { p: t });
        const have = new Set(L.employees.map((e) => e.emp_code)), rows = (b.employees || []).filter((e) => !have.has(e.emp_code)).map((e) => { const o = Object.assign({}, e); delete o.id; delete o.shift_id; return o; });
        const r = rows.length ? await call("kmr_hrms_employees_import", { p: { rows } }) : { added: 0, errors: [] };
        await loadAll(); drawSetup(); say(`Backup added: ${r.added} employee(s)` + (r.errors.length ? `, ${r.errors.length} not added (${r.errors[0].error})` : "") + ".", !r.errors.length);
      } catch (e) { say(e.message); }
    });
  }

  (async () => { try { await QP.init("hrms"); if (!QP.ctx) return; await route(); } catch (e) { say(e.message); } })();
})();
