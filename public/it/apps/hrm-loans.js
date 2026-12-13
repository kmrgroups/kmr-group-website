/* HRM - Loans & advances: one screen to record a salary advance or loan, choose how it is recovered (one time, monthly EMI,
   fixed amount a month, or your own months), and the recovery is taken in the payroll automatically.
   Recovery is added to each payslip as the deduction "LN" and is booked against the loan when the payroll is finalised
   (and taken back if the payroll is re-opened). Database calls: kmr_hrms_loan_save / loans_list / loans_due / loan_action. */
(function () {
  "use strict";
  let H = null, L = { list: [], sel: null, open: null, custom: [{ period: "", amount: "" }] };
  const MET = { one_time: "One time (all in one month)", emi: "Monthly EMI (equal instalments)", fixed: "Fixed amount every month until cleared", custom: "Custom (choose the months and amounts)" };
  const MET_SHORT = { one_time: "One time", emi: "EMI", fixed: "Fixed / month", custom: "Custom" };
  const STAT = { active: ["Recovering", "a"], closed: ["Cleared", "g"], hold: ["On hold", "x"] };
  const CAP = 50;   // most that is recovered from one month's net pay (%), the rest moves to the next month
  const r2 = (n) => Math.round((+n + Number.EPSILON) * 100) / 100;
  const addM = (p, k) => { let y = +p.slice(0, 4), m = +p.slice(5, 7) - 1 + k; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + "-" + String(m + 1).padStart(2, "0"); };
  const $ = (s) => document.querySelector(s), V = (id) => { const e = document.getElementById(id); return e ? e.value : ""; };

  /* the schedule a loan would get (same rule as the database) */
  function plan(o) {
    const pr = +o.principal || 0, ip = +o.interest_pct || 0, m = o.method; let n = m === "one_time" ? 1 : m === "fixed" ? Math.ceil(pr / (+o.fixed_amount || pr || 1)) : m === "custom" ? o.custom.filter((c) => c.period && +c.amount > 0).length : Math.max(1, +o.installments || 1);
    const total = r2(pr + (pr * ip / 100) * n / 12), rows = []; if (!(pr > 0) || !/^\d{4}-\d{2}$/.test(o.start_period || "")) return { total, rows, n, ok: false };
    if (m === "custom") { o.custom.filter((c) => c.period && +c.amount > 0).sort((a, b) => a.period.localeCompare(b.period)).forEach((c) => rows.push({ period: c.period, due: r2(c.amount) })); return { total, rows, n, ok: Math.abs(rows.reduce((a, r) => a + r.due, 0) - total) < 0.51 }; }
    if (m === "fixed" && !(+o.fixed_amount > 0)) return { total, rows, n: 0, ok: false };
    let left = total; for (let i = 0; i < n; i++) { const a = i === n - 1 ? left : m === "fixed" ? +o.fixed_amount : r2(total / n); rows.push({ period: addM(o.start_period, i), due: r2(a) }); left = r2(left - a); }
    return { total, rows, n, ok: rows.length > 0 };
  }

  async function load() { L.list = await H.QP.call("kmr_hrms_loans_list"); return L.list; }
  const bal = (l) => r2(l.total - l.recovered);
  const empOpts = () => H.S.load.employees.filter((e) => e.status === "active").map((e) => [e.id, e.emp_code + " - " + e.name]);

  async function draw(el) {
    el.innerHTML = '<div class="note">Loading…</div>';
    try { await load(); } catch (e) { el.innerHTML = `<div class="note">${H.esc(e.message)}</div>`; return; }
    const ed = H.ed(), list = L.list, open_ = list.filter((l) => l.status !== "closed"), out = open_.reduce((a, l) => a + bal(l), 0), thisMon = H.S.payPeriod || new Date().toISOString().slice(0, 7);
    const dueNow = open_.reduce((a, l) => a + l.sched.filter((s) => s.period <= thisMon).reduce((x, s) => x + s.due, 0) - l.recovered, 0);
    el.innerHTML = `<div class="guide"><b>How it works</b> - record the advance or loan here once and pick how it is recovered. Every payroll then takes the instalment off the payslip by itself (line “Loan / advance recovery”). The balance goes down when the payroll is <b>finalised</b>. At most ${CAP}% of a month’s net pay is taken; anything left moves to the next month.</div>
      <div class="kpis"><div class="kpi"><b>${open_.length}</b><span>Loans / advances running</span></div><div class="kpi" style="--c:var(--a)"><b>₹ ${H.rs0(out)}</b><span>Balance still to recover</span></div><div class="kpi" style="--c:var(--r)"><b>₹ ${H.rs0(Math.max(0, dueNow))}</b><span>Due up to ${H.perName(thisMon)}</span></div><div class="kpi" style="--c:var(--g)"><b>${list.filter((l) => l.status === "closed").length}</b><span>Cleared</span></div></div>
      ${ed ? `<h3 style="margin:14px 0 6px">New advance / loan</h3><div id="lnform"></div>` : '<div class="note">Only editors and administrators can record a loan.</div>'}
      <h3 style="margin:18px 0 6px">All advances and loans</h3>
      <div class="row"><select id="lnf" style="max-width:190px"><option value="open">Running</option><option value="all">All</option><option value="closed">Cleared</option></select><input id="lnq" placeholder="Search employee or loan no" style="max-width:240px"><span class="grow"></span><button class="btn o s" id="lncsv">Export CSV</button></div>
      <div class="twrap" id="lntab"></div><div id="lndet"></div>`;
    if (ed) form();
    const tab = () => {
      const f = V("lnf") || "open", q = V("lnq").toLowerCase(), rows = list.filter((l) => (f === "all" || (f === "open" ? l.status !== "closed" : l.status === "closed")) && (!q || (l.no + " " + l.emp_name + " " + l.emp_code).toLowerCase().includes(q)));
      $("#lntab").innerHTML = rows.length ? `<table><thead><tr><th>Sl no</th><th>Loan no</th><th>Employee</th><th>Type</th><th>Given on</th><th class="num">Amount to recover</th><th class="num">Recovered</th><th class="num">Balance</th><th>Method</th><th>Status</th><th></th></tr></thead><tbody>${rows.map((l, i) => `<tr${L.open === l.id ? ' style="background:#eef6ff"' : ""}><td class="num">${i + 1}</td><td><b>${H.esc(l.no)}</b></td><td>${H.esc(l.emp_name)}<div class="mut">${H.esc(l.emp_code)}</div></td><td>${H.esc(l.kind)}</td><td>${H.fmt(l.given_on)}</td><td class="num">${H.rs(l.total)}</td><td class="num">${H.rs(l.recovered)}</td><td class="num"><b>${H.rs(bal(l))}</b></td><td>${MET_SHORT[l.method] || ""}${l.method === "emi" ? " × " + l.installments : ""}</td><td><span class="chip ${STAT[l.status] ? STAT[l.status][1] : "x"}">${STAT[l.status] ? STAT[l.status][0] : l.status}</span></td><td><button class="btn o s" data-ln="${l.id}">Open</button></td></tr>`).join("")}</tbody></table>` : '<div class="note">No advance or loan recorded yet.</div>';
      document.querySelectorAll("[data-ln]").forEach((b) => (b.onclick = () => { L.open = b.dataset.ln; tab(); detail(); document.getElementById("lndet").scrollIntoView({ behavior: "smooth", block: "start" }); }));
    };
    $("#lnf").onchange = tab; $("#lnq").oninput = tab; tab(); if (L.open) detail();
    $("#lncsv").onclick = () => H.dl("loans-advances.csv", H.toCsv([["Sl no", "Loan no", "Employee code", "Employee", "Type", "Given on", "Amount given", "Interest % a year", "Amount to recover", "Recovered", "Balance", "Method", "Starts", "Status", "Purpose"], ...list.map((l, i) => [i + 1, l.no, l.emp_code, l.emp_name, l.kind, String(l.given_on).slice(0, 10), l.principal, l.interest_pct, l.total, l.recovered, bal(l), MET_SHORT[l.method], l.start_period, l.status, l.purpose || ""])]), "text/csv");
  }

  /* ---------- one-screen entry form ---------- */
  function form() {
    const t = H.today(), cur = t.slice(0, 7), st = { employee_id: "", kind: "Salary advance", principal: "", interest_pct: 0, given_on: t, method: "one_time", installments: 6, fixed_amount: "", start_period: addM(cur, 1), purpose: "", custom: L.custom };
    const box = $("#lnform");
    const paint = () => {
      const p = plan(st);
      box.innerHTML = `<div class="frm"><div><label class="lbl">Employee</label><select id="n_e"><option value="">- choose -</option>${H.opts(empOpts(), st.employee_id)}</select></div>
        <div><label class="lbl">Type</label><select id="n_k">${H.opts(["Salary advance", "Loan"], st.kind)}</select></div>
        <div><label class="lbl">Amount given (₹)</label><input id="n_p" type="number" step="0.01" min="0" value="${H.esc(st.principal)}"></div>
        <div><label class="lbl">Given on</label><input id="n_d" type="date" value="${st.given_on}"></div>
        <div><label class="lbl">Interest % a year (0 if none)</label><input id="n_i" type="number" step="0.01" min="0" value="${st.interest_pct}"></div>
        <div style="grid-column:span 2"><label class="lbl">Reason / purpose</label><input id="n_r" value="${H.esc(st.purpose)}" placeholder="e.g. medical, festival, house"></div></div>
        <div class="frm" style="margin-top:8px"><div style="grid-column:span 2"><label class="lbl">How will it be recovered?</label><select id="n_m">${H.opts(Object.entries(MET), st.method)}</select></div>
        <div><label class="lbl">Recovery starts in</label><input id="n_s" type="month" value="${st.start_period}"></div>
        ${st.method === "emi" ? `<div><label class="lbl">Number of monthly instalments</label><input id="n_n" type="number" min="1" max="120" value="${st.installments}"></div>` : ""}
        ${st.method === "fixed" ? `<div><label class="lbl">Amount taken every month (₹)</label><input id="n_f" type="number" step="0.01" min="0" value="${H.esc(st.fixed_amount)}"></div>` : ""}</div>
        ${st.method === "custom" ? `<div class="twrap" style="max-width:420px;margin-top:8px"><table style="min-width:0"><thead><tr><th>Sl no</th><th>Month</th><th class="num">Amount (₹)</th><th></th></tr></thead><tbody>${st.custom.map((c, i) => `<tr><td class="num">${i + 1}</td><td><input type="month" data-cm="${i}" value="${c.period}"></td><td><input type="number" step="0.01" data-ca="${i}" value="${H.esc(c.amount)}"></td><td><button class="btn r s" data-cr="${i}">✕</button></td></tr>`).join("")}</tbody></table></div><button class="btn o s" id="n_ca" style="margin-top:6px">+ Add month</button>` : ""}
        ${p.rows.length ? `<div class="note" style="margin-top:8px"><b>Recovery plan</b> - total to recover ₹ ${H.rs(p.total)}${+st.interest_pct ? " (with interest)" : ""}: ${p.rows.slice(0, 12).map((r) => `${H.perName(r.period)} ₹ ${H.rs0(r.due)}`).join(" · ")}${p.rows.length > 12 ? " … (" + p.rows.length + " months)" : ""}${p.ok ? "" : ' <span style="color:var(--r)">- the months must add up to ₹ ' + H.rs(p.total) + "</span>"}</div>` : ""}
        <div class="row" style="margin-top:10px"><button class="btn" id="n_save">Save and add to payroll</button><span class="mut" id="n_msg"></span></div>`;
      const g = (id, k, cast) => { const e = document.getElementById(id); if (e) e.onchange = () => { st[k] = cast ? cast(e.value) : e.value; paint(); }; };
      g("n_e", "employee_id"); g("n_k", "kind"); g("n_p", "principal"); g("n_d", "given_on"); g("n_i", "interest_pct"); g("n_r", "purpose"); g("n_m", "method"); g("n_s", "start_period"); g("n_n", "installments"); g("n_f", "fixed_amount");
      box.querySelectorAll("[data-cm]").forEach((e) => (e.onchange = () => { st.custom[+e.dataset.cm].period = e.value; paint(); })); box.querySelectorAll("[data-ca]").forEach((e) => (e.onchange = () => { st.custom[+e.dataset.ca].amount = e.value; paint(); }));
      box.querySelectorAll("[data-cr]").forEach((b) => (b.onclick = () => { st.custom.splice(+b.dataset.cr, 1); if (!st.custom.length) st.custom.push({ period: "", amount: "" }); paint(); }));
      if ($("#n_ca")) $("#n_ca").onclick = () => { st.custom.push({ period: st.custom.length ? addM(st.custom[st.custom.length - 1].period || st.start_period, 1) : st.start_period, amount: "" }); paint(); };
      $("#n_save").onclick = async () => {
        const msg = $("#n_msg"); msg.style.color = "var(--r)";
        if (!st.employee_id) return (msg.textContent = "Choose the employee."); if (!(+st.principal > 0)) return (msg.textContent = "Enter the amount given.");
        const q = plan(st); if (!q.ok) return (msg.textContent = st.method === "custom" ? "The months must add up to ₹ " + H.rs(q.total) + "." : "Complete the recovery details.");
        try { const r = await H.QP.call("kmr_hrms_loan_save", { p: { employee_id: st.employee_id, kind: st.kind, principal: +st.principal, interest_pct: +st.interest_pct || 0, given_on: st.given_on, method: st.method, installments: st.method === "emi" ? +st.installments : null, fixed_amount: st.method === "fixed" ? +st.fixed_amount : null, start_period: st.start_period, purpose: st.purpose, custom: st.method === "custom" ? q.rows.map((x) => ({ period: x.period, amount: x.due })) : undefined } });
          H.say(`Saved as ${r.no}. It will be taken in the payroll from ${H.perName(st.start_period)}.`, true); L.open = r.id; L.custom = [{ period: "", amount: "" }]; draw($("#loans")); } catch (e) { msg.textContent = e.message; }
      };
    };
    paint();
  }

  /* ---------- details of one loan, on the same screen ---------- */
  function detail() {
    const l = L.list.find((x) => x.id === L.open), box = $("#lndet"); if (!l) { box.innerHTML = ""; return; }
    const ed = H.ed(), admin = H.isAdmin(), b = bal(l), rows = l.sched.filter((s) => s.period !== "0000-00");
    let cum = 0; const recDone = l.recovered;
    box.innerHTML = `<div class="dt" style="margin-top:14px;background:#fff"><div class="row"><b class="grow" style="font-size:15px">${H.esc(l.no)} · ${H.esc(l.emp_name)} (${H.esc(l.emp_code)}) · ${H.esc(l.kind)}</b><button class="btn o s" id="d_print">Print statement</button><button class="btn o s" id="d_x">Close</button></div>
      <div class="kv" style="margin:8px 0"><div><span>Amount given</span><b>₹ ${H.rs(l.principal)}</b></div><div><span>To recover${+l.interest_pct ? " (with " + l.interest_pct + "% interest)" : ""}</span><b>₹ ${H.rs(l.total)}</b></div><div><span>Recovered</span><b>₹ ${H.rs(l.recovered)}</b></div><div><span>Balance</span><b>₹ ${H.rs(b)}</b></div><div><span>Method</span><b>${MET_SHORT[l.method]}</b></div><div><span>Purpose</span><b>${H.esc(l.purpose || "-")}</b></div></div>
      <div class="frm"><div><h4 style="margin:0 0 6px">Recovery plan</h4><div class="twrap"><table style="min-width:0"><thead><tr><th>Sl no</th><th>Month</th><th class="num">Due (₹)</th><th>Status</th></tr></thead><tbody>${rows.map((s, i) => { const before = cum; cum += s.due; const st = recDone >= cum - 0.005 ? "Recovered" : recDone > before + 0.005 ? "Part recovered" : s.period <= (H.S.payPeriod || "") ? "Due" : "Coming"; return `<tr><td class="num">${i + 1}</td><td>${H.perName(s.period)}</td><td class="num">${H.rs(s.due)}</td><td>${st}</td></tr>`; }).join("")}</tbody></table></div></div>
      <div><h4 style="margin:0 0 6px">Recovered so far</h4>${l.rec.length ? `<div class="twrap"><table style="min-width:0"><thead><tr><th>Sl no</th><th>Date</th><th>How</th><th class="num">Amount (₹)</th><th>Note</th></tr></thead><tbody>${l.rec.map((r, i) => `<tr><td class="num">${i + 1}</td><td>${H.fmt(r.on)}</td><td>${r.kind === "payroll" ? "Payroll " + H.perName(r.period) : r.kind === "cash" ? "Cash / bank" : "Written off"}</td><td class="num">${H.rs(r.amount)}</td><td>${H.esc(r.note || "")}</td></tr>`).join("")}</tbody></table></div>` : '<div class="note">Nothing recovered yet. The first instalment is taken when the payroll of the starting month is made and finalised.</div>'}</div></div>
      ${ed && l.status !== "closed" ? `<div class="row" style="margin-top:10px"><input id="d_amt" type="number" step="0.01" placeholder="Amount received (₹)" style="max-width:190px"><button class="btn g s" id="d_rcv">Record cash / bank receipt</button><span class="grow"></span><button class="btn o s" id="d_hold">${l.status === "hold" ? "Resume recovery" : "Hold recovery"}</button><button class="btn o s" id="d_res">Change recovery plan</button>${admin ? '<button class="btn r o s" id="d_wo">Write off balance</button>' : ""}</div><div id="d_resbox"></div>` : ""}
      ${ed && !l.rec.length ? '<div class="row" style="margin-top:6px"><span class="grow"></span><button class="btn r o s" id="d_del">Delete this entry</button></div>' : ""}
      <h4 style="margin:12px 0 4px">History (permanent log)</h4>${l.log.length ? `<div class="twrap"><table style="min-width:0"><thead><tr><th>Sl no</th><th>Date and time</th><th>By</th><th>What</th></tr></thead><tbody>${l.log.map((g, i) => `<tr><td class="num">${i + 1}</td><td>${new Date(g.at).toLocaleString("en-IN")}</td><td>${H.esc(g.by || "")}</td><td>${H.esc(g.action)}${g.detail && g.detail.why ? " - " + H.esc(g.detail.why) : g.detail && g.detail.amount ? " ₹ " + H.rs(g.detail.amount) : g.detail && g.detail.period ? " " + H.esc(g.detail.period) : ""}</td></tr>`).join("")}</tbody></table></div>` : '<div class="mut">No history.</div>'}</div>`;
    const act = async (name, p, ok) => { try { await H.QP.call("kmr_hrms_loan_action", { p_id: l.id, p_action: name, p }); H.say(ok, true); await draw($("#loans")); } catch (e) { H.say(e.message); } };
    $("#d_x").onclick = () => { L.open = null; draw($("#loans")); }; $("#d_print").onclick = () => printStmt(l);
    if ($("#d_rcv")) $("#d_rcv").onclick = () => { const a = +V("d_amt"); if (!(a > 0)) return H.say("Enter the amount received."); act("receipt", { amount: a }, "Receipt recorded."); };
    if ($("#d_hold")) $("#d_hold").onclick = () => act(l.status === "hold" ? "resume" : "hold", {}, l.status === "hold" ? "Recovery resumed." : "Recovery put on hold. No instalment will be taken in payroll until you resume it.");
    if ($("#d_wo")) $("#d_wo").onclick = () => { if (!confirm(`Write off the balance of ₹ ${H.rs(b)} for ${l.emp_name}? The loan will be closed.`)) return; if (!confirm("Are you sure? This cannot be undone and is kept in the permanent log.")) return; const why = prompt("Reason for writing off (required):"); if (!why) return; act("writeoff", { why }, "Balance written off."); };
    if ($("#d_del")) $("#d_del").onclick = async () => { if (!confirm(`Delete ${l.no} for ${l.emp_name}? Nothing has been recovered yet.`)) return; if (!confirm("Second warning: this removes the entry and its plan. It is kept in the permanent log. Delete?")) return; const why = prompt("Reason for deleting (required):"); if (!why) return; try { await H.QP.call("kmr_hrms_loan_action", { p_id: l.id, p_action: "delete", p: { why } }); L.open = null; H.say("Deleted.", true); draw($("#loans")); } catch (e) { H.say(e.message); } };
    if ($("#d_res")) $("#d_res").onclick = () => {
      const o = { principal: b, interest_pct: 0, method: "emi", installments: 3, fixed_amount: "", start_period: addM(H.today().slice(0, 7), 1), custom: [{ period: "", amount: "" }] }, rb = $("#d_resbox");
      const pt = () => { const p = plan(o); rb.innerHTML = `<div class="note" style="margin-top:8px"><b>New plan for the balance ₹ ${H.rs(b)}</b><div class="frm" style="margin-top:6px"><div><label class="lbl">Method</label><select id="r_m">${H.opts(Object.entries(MET).filter(([k]) => k !== "custom"), o.method)}</select></div><div><label class="lbl">Starts in</label><input id="r_s" type="month" value="${o.start_period}"></div>${o.method === "emi" ? `<div><label class="lbl">Instalments</label><input id="r_n" type="number" min="1" max="120" value="${o.installments}"></div>` : ""}${o.method === "fixed" ? `<div><label class="lbl">Amount a month</label><input id="r_f" type="number" step="0.01" value="${H.esc(o.fixed_amount)}"></div>` : ""}</div>${p.rows.length ? `<div style="margin-top:6px">${p.rows.slice(0, 12).map((r) => `${H.perName(r.period)} ₹ ${H.rs0(r.due)}`).join(" · ")}</div>` : ""}<div class="row" style="margin-top:8px"><button class="btn s" id="r_go">Save new plan</button></div></div>`;
        const g = (id, k) => { const e = document.getElementById(id); if (e) e.onchange = () => { o[k] = e.value; pt(); }; }; g("r_m", "method"); g("r_s", "start_period"); g("r_n", "installments"); g("r_f", "fixed_amount");
        $("#r_go").onclick = () => { if (!p.ok) return H.say("Complete the plan."); act("reschedule", { method: o.method, installments: o.method === "emi" ? +o.installments : null, fixed_amount: o.method === "fixed" ? +o.fixed_amount : null, start_period: o.start_period }, "Recovery plan changed."); }; }; pt(); };
  }

  /* ---------- statement (print) ---------- */
  function printStmt(l) {
    const co = H.QP.ctx.company, lg = (document.querySelector("#clogo img") || {}).src, d = new Date(), ref = "LNS-" + l.no.replace("LN-", "") + "-" + d.toISOString().slice(0, 10).replace(/-/g, ""), rows = l.sched.filter((s) => s.period !== "0000-00");
    H.open(`<div class="row noprint"><b class="grow">Loan statement · ${H.esc(l.no)}</b><button class="btn" id="s_go">Print</button><button class="btn o s" id="s_cl">Close</button></div>
      <div class="doc"><div class="hd" style="display:flex;justify-content:space-between;align-items:center"><div style="display:flex;gap:10px;align-items:center">${lg ? `<img src="${H.esc(lg)}" alt="" style="max-height:40px;max-width:90px">` : ""}<div><h2>${H.esc(co)}</h2><div>Employee ${H.esc(l.kind.toLowerCase())} statement</div></div></div><div style="text-align:right"><b>${H.esc(l.no)}</b><div style="font-size:9px">Ref. ${H.esc(ref)}</div></div></div>
      <table class="hdr" style="width:100%;margin:8px 0"><tr><th>Employee</th><td>${H.esc(l.emp_name)} (${H.esc(l.emp_code)})</td><th>Given on</th><td>${H.fmt(l.given_on)}</td></tr><tr><th>Amount given</th><td>₹ ${H.rs(l.principal)}</td><th>To recover</th><td>₹ ${H.rs(l.total)}${+l.interest_pct ? " (interest " + l.interest_pct + "% a year)" : ""}</td></tr><tr><th>Method</th><td>${MET[l.method]}</td><th>Purpose</th><td>${H.esc(l.purpose || "")}</td></tr></table>
      <table style="width:100%"><thead><tr><th>Sl no</th><th>Month</th><th class="right">Due (₹)</th></tr></thead><tbody>${rows.map((s, i) => `<tr><td>${i + 1}</td><td>${H.perName(s.period)}</td><td class="right">${H.rs(s.due)}</td></tr>`).join("")}</tbody></table>
      <table style="width:100%;margin-top:8px"><thead><tr><th>Sl no</th><th>Date</th><th>How</th><th class="right">Recovered (₹)</th></tr></thead><tbody>${l.rec.map((r, i) => `<tr><td>${i + 1}</td><td>${H.fmt(r.on)}</td><td>${r.kind === "payroll" ? "Payroll " + H.perName(r.period) : r.kind === "cash" ? "Cash / bank" : "Written off"}</td><td class="right">${H.rs(r.amount)}</td></tr>`).join("") || '<tr><td colspan="4">Nothing recovered yet.</td></tr>'}<tr><th colspan="3">Balance to recover</th><th class="right">${H.rs(bal(l))}</th></tr></tbody></table>
      <div class="sg" style="margin-top:20px"><span>Employer</span><span>Employee</span></div><p class="mut" style="font-size:9px;display:flex;justify-content:space-between"><span>Computer generated statement. Ref. ${H.esc(ref)}</span><span>Format F-HR-LN-01 · Rev 01 · KMR HRM &amp; Payroll</span></p></div>`);
    $("#s_go").onclick = () => window.print(); $("#s_cl").onclick = H.closeM;
  }

  /* ---------- payroll link: add the instalment to each payslip ---------- */
  async function apply(slips, per) {
    let due = []; try { due = await H.QP.call("kmr_hrms_loans_due", { p_period: per }); } catch (e) { return slips; }
    if (!Array.isArray(due) || !due.length) return slips;
    slips.forEach((sl) => {
      const mine = due.filter((d) => d.employee_id === sl.employee_id); if (!mine.length) return;
      sl.deductions = (sl.deductions || []).filter((x) => x.code !== "LN"); H.C.reslip(sl);
      let room = Math.max(0, r2(sl.net * CAP / 100)), got = [], nos = [];
      mine.forEach((d) => { const a = Math.min(+d.due, room); if (a > 0.004) { got.push({ loan_id: d.loan_id, no: d.no, amount: r2(a), due: r2(d.due) }); nos.push(d.no); room = r2(room - a); } });
      const tot = r2(got.reduce((a, g) => a + g.amount, 0)); sl.info = sl.info || {}; delete sl.info.loan;
      const short = r2(mine.reduce((a, d) => a + +d.due, 0) - tot);
      if (tot > 0) { sl.deductions.push({ code: "LN", name: "Loan / advance recovery (" + nos.join(", ") + ")", amount: tot }); sl.info.loan = got; }
      if (short > 0.004) (sl.info.warnings = sl.info.warnings || []).push("Loan / advance: ₹ " + short.toFixed(2) + " could not be taken this month (limit " + CAP + "% of net pay) and moves to the next month.");
      H.C.reslip(sl);
    });
    return slips;
  }
  /* when a payslip is adjusted by hand, keep the loan lines in step with the LN deduction */
  function sync(sl) {
    const ln = (sl.deductions || []).find((x) => x.code === "LN"), info = sl.info || (sl.info = {}); if (!info.loan || !info.loan.length) return;
    let left = ln ? +ln.amount || 0 : 0; info.loan.forEach((g) => { const a = Math.min(left, +g.due || +g.amount); g.amount = r2(a); left = r2(left - a); }); info.loan = info.loan.filter((g) => g.amount > 0);
    if (!info.loan.length) delete info.loan;
  }

  window.HRMLoans = { init: (h) => { H = h; }, draw, apply, sync, CAP };
})();
