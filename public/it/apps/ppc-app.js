/* PPC - Production Planning and Control. One run works out every plan from the sales schedule and the stock:
   Plan (what to make), Load (machine hours), Buy (raw material and tools), Budget (cost), Track (plan against actual).
   The other planning apps read this same run and keep only their own data-entry screens. */
(function () {
  "use strict";
  const { $, esc, say, call } = QP;
  const S = { go: "std", month: "", d: null, ran: "" };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const td = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  const mlong = (ym) => MON[+ym.slice(5, 7) - 1] + " " + ym.slice(0, 4);
  const n0 = (v) => (v == null || v === "" || isNaN(v) ? "–" : Math.round(+v).toLocaleString("en-IN"));
  const n1 = (v) => (v == null || isNaN(v) ? "–" : (+v).toLocaleString("en-IN", { maximumFractionDigits: 1 }));
  const inr = (v) => (v == null || isNaN(v) ? "–" : "₹ " + Math.round(+v).toLocaleString("en-IN"));
  const T = (html) => '<div class="sc">' + html + "</div>";
  const chip = (t, c) => '<span class="chip ' + c + '">' + t + "</span>";
  const tile = (l, v, c, sub) => '<div class="tile" style="--c:' + c + '"><small class="mut">' + l + "</small><b style='display:block;font-size:22px'>" + v + "</b>" + (sub ? "<small class='mut'>" + sub + "</small>" : "") + "</div>";
  const nm = (p) => "<b>" + esc(p.part) + "</b><br><small class='mut'>" + esc(p.name || "") + "</small>";
  const rep = (title, no) => { if (window.KMRReport) window.KMRReport.set({ title, doc: "", format: "KMR/PPC/F-" + no, rev: "01", date: "2026-12-13" }); };
  const hashGo = () => { const m = location.hash.match(/go=([a-z]+)/); return m ? m[1] : "std"; };
  const HEAD = { rm: "Raw material", tool: "Tools", cons: "Consumables", man: "Manpower", pwr: "Power", out: "Outsourced work", mnt: "Maintenance", oth: "Other" };
  const SEC = ["std", "dash", "plan", "load", "buy", "bud", "trk"];

  /* ---- auto-hide menu (remembered on this device) ---- */
  (function () {
    const top = $("#top"), cb = $("#ahc"); let on = true; try { on = localStorage.getItem("ppc-ah") !== "0"; } catch (e) { /* ignore */ }
    const apply = () => { document.body.classList.toggle("ah", on); cb.checked = on; top.classList.remove("show"); };
    const show = () => top.classList.add("show");
    $("#rev").addEventListener("mouseenter", show); $("#pill").addEventListener("click", show);
    top.addEventListener("mouseleave", () => { if (document.body.classList.contains("ah")) setTimeout(() => { if (!top.matches(":hover")) top.classList.remove("show"); }, 250); });
    document.addEventListener("click", (e) => { if (document.body.classList.contains("ah") && !top.contains(e.target) && e.target.id !== "pill") top.classList.remove("show"); });
    top.addEventListener("click", (e) => { if (e.target.closest(".tab") && document.body.classList.contains("ah")) setTimeout(() => top.classList.remove("show"), 150); });
    cb.addEventListener("change", () => { on = cb.checked; try { localStorage.setItem("ppc-ah", on ? "1" : "0"); } catch (e) { /* ignore */ } apply(); });
    apply();
  })();

  /* ---- numbers worked out once from the run, used by every screen ---- */
  function work(d) {
    const parts = (d.parts || []).map((p) => ({ ...p, stages: p.stages || [] }));
    const avail = +d.avail_hours || 0;
    const byProc = {};
    parts.forEach((p) => p.stages.forEach((s) => {
      if (s.type === "supplier") return;
      const k = String(s.name || "").toUpperCase().trim(), o = byProc[k] || (byProc[k] = { proc: s.name, hours: 0, pcs: 0, parts: 0, noct: 0 });
      const mk = +s.to_make || 0, ct = +s.ct || 0;
      if (mk > 0) { o.pcs += mk; o.hours += mk * ct / 3600; o.parts++; if (!ct) o.noct++; }
    }));
    const proc = Object.values(byProc).filter((o) => o.pcs > 0).sort((a, b) => b.hours - a.hours).map((o) => ({ ...o, need: avail ? o.hours / avail : 0 }));
    const mats = (d.materials || []);
    const mv = mats.reduce((a, m) => a + (+m.value || 0), 0);
    const [y, m] = S.month.split("-").map(Number), dim = new Date(y, m, 0).getDate();
    const cur = S.month === td().slice(0, 7), day = cur ? +td().slice(8, 10) : (S.month < td().slice(0, 7) ? dim : 0);
    return { parts, avail, proc, mats, mv, dim, elapsed: day / dim, tot: (k) => parts.reduce((a, p) => a + (+p[k] || 0), 0), hrs: proc.reduce((a, p) => a + p.hours, 0) };
  }

  function bar(withRun) {
    return '<div class="row"><label>Month <input type="month" id="pm" value="' + S.month + '" style="width:auto"></label><button class="btn sm" id="pgo">' + (withRun ? "Run all plans" : "Show") + '</button><span class="grow"></span><button class="btn o sm" id="ppr">Print report</button></div><div id="pmsg"></div>';
  }
  function bindBar(title, no) {
    const R = $("#" + S.go), q = (id) => R.querySelector(id);
    q("#pgo").onclick = () => { const v = q("#pm").value; if (!v) { say("Choose a month."); return; } S.month = v; route(true); };
    q("#ppr").onclick = () => { rep(title, no); window.print(); };
  }

  async function route(fresh) {
    const go = hashGo(); S.go = SEC.includes(go) ? go : "std";
    if (!S.month) S.month = td().slice(0, 7);
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.dataset.t === S.go));
    SEC.forEach((s) => $("#" + s).classList.toggle("hide", s !== S.go));
    window.scrollTo(0, 0);
    if (S.go === "std") { KMRStd.draw($("#std"), "ppc"); return; }
    try {
      if (fresh || !S.d || S.d.month !== S.month) { S.d = await call("kmr_ppc_data", { p_month: S.month }); S.d.month = S.month; S.ran = new Date(Date.now() + 19800000).toISOString().slice(11, 16); }
      S.w = work(S.d);
      ({ dash: drawDash, plan: drawPlan, load: drawLoad, buy: drawBuy, bud: drawBud, trk: drawTrk })[S.go]();
    } catch (e) { say(e.message); }
  }
  document.addEventListener("click", (e) => { const a = e.target.closest('a[href^="#go="]'); if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); history.replaceState(null, "", location.pathname + location.search + a.getAttribute("href")); route(); });
  window.addEventListener("hashchange", () => route());

  /* ---------- Dashboard and Run ---------- */
  function drawDash() {
    const W = S.w, d = S.d, P = W.parts, noR = P.filter((p) => p.no_route), gaps = d.gaps || [], over = W.proc.filter((o) => o.need > 0).length;
    const noCt = W.proc.filter((o) => o.noct > 0);
    const link = (code, hash, t) => '<a href="' + QP.appHref(code, hash ? { hash } : {}) + '">' + t + "</a>";
    $("#dash").innerHTML = bar(true) +
      '<h3 style="margin:4px 0">' + mlong(S.month) + " · all plans from the sales schedule</h3>" +
      '<p class="note">Press <b>Run all plans</b> after you change the sales schedule or any stock. One run fills Plan, Load, Buy, Budget and Track. Last run today at ' + esc(S.ran) + ".</p>" +
      '<div class="tiles">' + tile("Parts in the plan", P.length, "#2563eb", "from the Sales Flow schedule") +
      tile("Schedule (pieces)", n0(W.tot("sched")), "#7c3aed", "customer schedule this month") + tile("Despatched so far", n0(W.tot("desp")), "#16a34a", "from Sales Flow") +
      tile("Still to make at first process", n0(W.tot("first")), "#ea580c", "after all stock") + tile("Machine hours needed", n0(W.hrs), "#f97316", "all processes") +
      tile("Raw material to buy", inr(W.mv), "#0d9488", "at the rates in the Operations Master") + "</div>" +
      '<div class="cd wide"><h3>Gaps to close before you trust the plan</h3>' +
      '<table><thead><tr><th>Sl no</th><th>Gap</th><th class="num">Count</th><th>What to do</th></tr></thead><tbody>' +
      [["Parts with no route (no process list or cycle time)", noR.length, noR.slice(0, 6).map((p) => esc(p.part)).join(", ") + (noR.length > 6 ? " …" : "") + " · add the route in the Operations Master"],
       ["Processes with a quantity but no cycle time", noCt.length, noCt.slice(0, 4).map((o) => esc(o.proc)).join(", ") + " · add the cycle time in the Operations Master"],
       ["Tools not linked to the Tool master", gaps.length, "Link each tool in the Operations Master so tool cost and life are worked out"]]
        .map((r, i) => "<tr><td>" + (i + 1) + "</td><td>" + r[0] + '</td><td class="num">' + (r[1] ? chip(r[1], "r") : chip("0", "g")) + "</td><td>" + (r[1] ? r[2] : '<span class="mut">None</span>') + "</td></tr>").join("") + "</tbody></table></div>" +
      '<div class="cd wide"><h3>Where you type data (everything else is worked out here)</h3><div class="links">' +
      link("sales", "go=plan", "Sales Flow · schedule and despatch") + link("ppl", "go=entry", "Production plan · stock by stage") + link("rmp", "", "Raw Material · stock and receipts") +
      link("tlp", "", "Tool plan · tool stock") + link("mlp", "", "Machine loading · machine status") + link("bud", "", "Budget · set budget and actual bills") + link("mmd", "", "Material movement · production entry") + "</div>" +
      '<p class="note">The other planning apps now show this same run, so a number is the same wherever you look.</p></div>';
    bindBar("PPC dashboard", 1);
  }

  /* ---------- Plan: what to make ---------- */
  function drawPlan() {
    const W = S.w, P = W.parts.slice().sort((a, b) => (b.first || 0) - (a.first || 0));
    const rows = P.map((p, i) => {
      const st = p.no_route ? chip("No route", "x") : p.first > 0 ? (p.desp < p.sched * W.elapsed * 0.85 ? chip("Make now", "r") : chip("On plan", "g")) : chip("Covered by stock", "b");
      return "<tr><td>" + (i + 1) + "</td><td>" + nm(p) + '</td><td class="num">' + n0(p.sched) + '</td><td class="num">' + n0(p.desp) + '</td><td class="num">' + n0(p.balance) + '</td><td class="num">' + n0(p.fg) + '</td><td class="num"><b>' + n0(p.first) + "</b></td><td>" + st + '</td><td><button class="btn o sm sh" data-i="' + i + '">Stages</button></td></tr>' +
        '<tr class="hide stg" id="stg' + i + '"><td></td><td colspan="8">' + stages(p) + "</td></tr>";
    }).join("");
    $("#plan").innerHTML = bar() + '<p class="note">Pieces to make = schedule still to deliver − stock at every stage + safety stock. Press <b>Stages</b> to see the quantity at each process.</p>' +
      T('<table><thead><tr><th>Sl no</th><th>Part</th><th class="num">Schedule</th><th class="num">Despatched</th><th class="num">Balance to deliver</th><th class="num">Finished stock</th><th class="num">To make at first process</th><th>Status</th><th></th></tr></thead><tbody>' + (rows || '<tr><td colspan="9" class="mut">No parts have a Sales Flow schedule for this month.</td></tr>') + "</tbody></table>");
    $("#plan").querySelectorAll(".sh").forEach((b) => (b.onclick = () => $("#stg" + b.dataset.i).classList.toggle("hide")));
    bindBar("PPC plan - pieces to make", 2);
  }
  function stages(p) {
    if (!p.stages.length) return '<span class="mut">No route for this part yet. Add its processes and cycle times in the Operations Master.</span>';
    return '<table style="min-width:0"><thead><tr><th>Sl no</th><th>Process</th><th class="num">Cycle time (seconds)</th><th class="num">To make</th><th class="num">Made so far</th><th class="num">Machine hours</th></tr></thead><tbody>' +
      p.stages.map((s, i) => "<tr><td>" + (i + 1) + "</td><td>" + esc(s.op_no ? s.op_no + " · " : "") + esc(s.name) + (s.type === "supplier" ? " " + chip("Supplier", "x") : "") + '</td><td class="num">' + n0(s.ct) + '</td><td class="num">' + n0(s.to_make) + '</td><td class="num">' + n0(s.made) + '</td><td class="num">' + (s.type === "supplier" ? "–" : n1((+s.to_make || 0) * (+s.ct || 0) / 3600)) + "</td></tr>").join("") + "</tbody></table>";
  }

  /* ---------- Load: machine hours ---------- */
  function drawLoad() {
    const W = S.w, mx = Math.max(1, ...W.proc.map((o) => o.need));
    const rows = W.proc.map((o, i) => "<tr><td>" + (i + 1) + "</td><td><b>" + esc(o.proc) + '</b></td><td class="num">' + n0(o.pcs) + '</td><td class="num">' + n1(o.hours) + '</td><td class="num"><b>' + n1(o.need) + '</b></td><td><div class="pb"><i class="' + (o.need > 8 ? "r" : o.need > 4 ? "a" : "") + '" style="width:' + Math.min(100, 100 * o.need / mx) + '%"></i></div></td><td class="num">' + o.parts + "</td><td>" + (o.noct ? chip(o.noct + " without cycle time", "a") : "") + "</td></tr>").join("");
    $("#load").innerHTML = bar() +
      '<p class="note">Each machine can give <b>' + n1(W.avail) + " hours</b> this month (hours per day × working days × overall equipment effectiveness, from the plant standards). <b>Machines needed</b> = hours needed ÷ hours one machine gives. Compare it with the machines you have in the Machine loading plan.</p>" +
      '<div class="tiles">' + tile("Total machine hours", n0(W.hrs), "#f97316") + tile("Processes with work", W.proc.length, "#2563eb") + tile("Overall equipment effectiveness", Math.round((+S.d.oee || 0) * 100) + "%", "#7c3aed", "used for hours available") + "</div>" +
      T('<table><thead><tr><th>Sl no</th><th>Process</th><th class="num">Pieces to make</th><th class="num">Hours needed</th><th class="num">Machines needed</th><th>Load</th><th class="num">Parts</th><th>Check</th></tr></thead><tbody>' + (rows || '<tr><td colspan="8" class="mut">Nothing to make this month.</td></tr>') + "</tbody></table>") +
      '<p class="note">Operators and power follow the same hours: see Budget. To balance machines day by day, open <a href="' + QP.appHref("mlp") + '">Machine loading plan</a>.</p>';
    bindBar("PPC load - machine hours", 3);
  }

  /* ---------- Buy: raw material and tools ---------- */
  function drawBuy() {
    const W = S.w, d = S.d, tools = d.tools || [], gaps = d.gaps || [];
    const mr = W.mats.slice().sort((a, b) => (+b.to_buy || 0) - (+a.to_buy || 0)).map((m, i) => "<tr><td>" + (i + 1) + "</td><td><b>" + esc(m.code) + "</b><br><small class='mut'>" + esc(m.supplier || "No supplier") + '</small></td><td class="num">' + n0(m.need) + '</td><td class="num">' + n0(m.on_hand) + '</td><td class="num">' + n0(m.on_order) + '</td><td class="num"><b>' + n0(m.to_buy) + '</b></td><td class="num">' + n0(m.order_qty) + '</td><td class="num">' + (m.rate ? "₹ " + n1(m.rate) : chip("No rate", "a")) + '</td><td class="num">' + inr(m.value) + "</td><td>" + (m.lead_days ? m.lead_days + " days" : "–") + "</td></tr>").join("");
    const tr = tools.map((t, i) => "<tr><td>" + (i + 1) + "</td><td><b>" + esc(t.tool || "") + "</b><br><small class='mut'>" + esc(t.name || "") + '</small></td><td class="num">' + (t.life > 0 ? n0(t.life) : chip("Life missing", "r")) + '</td><td class="num">' + n0(t.pcs) + '</td><td class="num">' + (t.need == null ? "–" : n0(t.need)) + '</td><td class="num">' + n0(t.on_hand) + '</td><td class="num"><b>' + (t.to_buy == null ? "–" : n0(t.to_buy)) + '</b></td><td class="num">' + (t.cost == null ? "–" : inr(t.cost)) + "</td><td>" + esc(t.used_for || "") + "</td></tr>").join("");
    $("#buy").innerHTML = bar() + '<h3 style="margin:4px 0">Raw material</h3><p class="note">Need = pieces to make × material per piece, less stock and open orders. Orders are placed in the Raw Material app.</p>' +
      T('<table><thead><tr><th>Sl no</th><th>Material and supplier</th><th class="num">Need</th><th class="num">In stock</th><th class="num">On order</th><th class="num">To buy</th><th class="num">Order quantity</th><th class="num">Rate</th><th class="num">Value</th><th>Lead time</th></tr></thead><tbody>' + (mr || '<tr><td colspan="10" class="mut">No raw material need this month.</td></tr>') + "</tbody></table>") +
      '<h3 style="margin:14px 0 4px">Tools</h3><p class="note">Tools needed = pieces to make ÷ (cutting edges × pieces per edge). Only tools linked to the Tool master are counted.</p>' +
      T('<table><thead><tr><th>Sl no</th><th>Tool</th><th class="num">Life (pieces)</th><th class="num">Pieces to make</th><th class="num">Tools needed</th><th class="num">In stock</th><th class="num">To buy</th><th class="num">Cost</th><th>Used for</th></tr></thead><tbody>' + (tr || '<tr><td colspan="9" class="mut">No tool is linked to the Tool master yet, so no tool need can be worked out. ' + (gaps.length ? gaps.length + " tool(s) are waiting to be linked (see Dashboard)." : "") + "</td></tr>") + "</tbody></table>") +
      '<p class="note">Consumables follow the Consumables plan; their stock is changed only in that app.</p>';
    bindBar("PPC buy - raw material and tools", 4);
  }

  /* ---------- Budget ---------- */
  function drawBud() {
    const W = S.w, b = S.d.bud || [], tot = b.reduce((a, r) => a + (+r.actual || 0), 0);
    const rows = b.map((r, i) => {
      const plan = r.head === "rm" ? W.mv : null;
      return "<tr><td>" + (i + 1) + "</td><td><b>" + esc(HEAD[r.head] || r.head) + '</b></td><td class="num">' + (plan != null ? inr(plan) : '<span class="mut">Set in Budget app</span>') + '</td><td class="num">' + inr(r.actual) + "</td><td class='mut'>" + esc(r.basis || "") + "</td></tr>";
    }).join("");
    $("#bud").innerHTML = bar() +
      '<div class="tiles">' + tile("Raw material to buy (plan)", inr(W.mv), "#0d9488", "from the Buy screen") + tile("Spent this month so far", inr(tot), "#7c3aed", "from receipts, issues and estimates") + tile("Sales value of the schedule", "see Sales Flow", "#2563eb") + "</div>" +
      T('<table><thead><tr><th>Sl no</th><th>Cost head</th><th class="num">Planned</th><th class="num">Actual so far</th><th>How the actual is known</th></tr></thead><tbody>' + (rows || '<tr><td colspan="5" class="mut">No cost data this month.</td></tr>') + "</tbody></table>") +
      '<p class="note">Raw material is planned here from the run. The other heads take their budget in the <a href="' + QP.appHref("bud") + '">Budget app</a> and their actuals come from its receipts and issues. Power is an estimate from run hours.</p>';
    bindBar("PPC budget", 5);
  }

  /* ---------- Track: plan against actual ---------- */
  function drawTrk() {
    const W = S.w, e = W.elapsed, P = W.parts.filter((p) => +p.sched > 0);
    const rows = P.map((p, i) => {
      const plan = p.sched * e, gap = p.desp - plan, pct = p.sched ? 100 * p.desp / p.sched : 0;
      const c = p.desp >= p.sched ? "g" : gap >= -0.05 * p.sched ? "g" : gap >= -0.15 * p.sched ? "a" : "r";
      return "<tr><td>" + (i + 1) + "</td><td>" + nm(p) + '</td><td class="num">' + n0(p.sched) + '</td><td class="num">' + n0(plan) + '</td><td class="num">' + n0(p.desp) + '</td><td class="num ' + (gap < 0 ? "over" : "ok2") + '">' + (gap < 0 ? "−" : "+") + n0(Math.abs(gap)) + '</td><td><div class="pb"><i class="' + (c === "g" ? "" : c) + '" style="width:' + Math.min(100, pct) + '%"></i></div></td><td>' + chip(c === "g" ? "Green" : c === "a" ? "Amber" : "Red", c) + "</td></tr>";
    }).join("");
    const red = P.filter((p) => p.desp - p.sched * e < -0.15 * p.sched && p.desp < p.sched).length;
    $("#trk").innerHTML = bar() + '<p class="note">Plan to date = schedule × share of the month gone (' + Math.round(e * 100) + '%). Actual despatch comes from Sales Flow and production from Material movement, so nothing is typed twice. <b>Green</b>: on or ahead. <b>Amber</b>: up to 15% behind. <b>Red</b>: more than 15% behind. Raise an action for each red in <a href="' + QP.appHref("tsk") + '">ActionTrack</a>.</p>' +
      '<div class="tiles">' + tile("Parts tracked", P.length, "#2563eb") + tile("Red parts", red, red ? "#dc2626" : "#16a34a", "more than 15% behind") + tile("Despatched of schedule", W.tot("sched") ? Math.round(100 * W.tot("desp") / W.tot("sched")) + "%" : "–", "#7c3aed") + "</div>" +
      T('<table><thead><tr><th>Sl no</th><th>Part</th><th class="num">Schedule</th><th class="num">Plan to date</th><th class="num">Despatched</th><th class="num">Gap</th><th>Progress</th><th>Status</th></tr></thead><tbody>' + (rows || '<tr><td colspan="8" class="mut">No schedule this month.</td></tr>') + "</tbody></table>");
    bindBar("PPC track - plan against actual", 6);
  }

  window.PPC = { work };
  (async () => { try { await QP.init("ppc", "kmr_ppc_context"); if (!QP.ctx) return; await route(); } catch (e) { say(e.message); } })();
})();
