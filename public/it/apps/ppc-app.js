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
  const SEC = ["std", "dash", "today", "plan", "cal", "lm", "lp", "load", "buy", "bud", "trk"];

  /* ---- auto-hide menu (remembered on this device) ---- */
  (function () {
    const top = $("#top"), cb = $("#ahc"); let on = true; try { on = false; } catch (e) { /* ignore */ }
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
      ({ dash: drawDash, today: drawToday, plan: drawPlan, cal: drawCal, lm: drawLM, lp: drawLP, load: drawLoad, buy: drawBuy, bud: drawBud, trk: drawTrk })[S.go]();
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



  /* ---- Today: daily collection plan, alerts, daily routine (from the SEG workbook) ---- */
  function cover() { let a = 3, b = 4; try { a = +localStorage.getItem("ppc-min") || 3; b = +localStorage.getItem("ppc-max") || 4; } catch (e) { /* ignore */ } return [a, Math.max(b, a)]; }
  function drawToday() {
    const D = days(), W = S.w, [cmin, cmax] = cover(), key = "ppc-cpc-" + td();
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(key) || "{}"); } catch (e) { /* ignore */ }
    const wl = []; for (let n = Math.max(1, D.today || 1); n <= D.dim; n++) if (D.work(n)) wl.push(n);
    const wdAll = []; for (let n = 1; n <= D.dim; n++) if (D.work(n)) wdAll.push(n);
    const k = Math.max(1, wl.length), kAll = Math.max(1, wdAll.length);
    const rows = W.parts.filter((p) => (+p.sched || 0) > 0).map((p) => {
      const rate = (+p.sched || 0) / kAll, min = Math.round(rate * cmin), max = Math.round(rate * cmax), fg = +p.fg || 0, bal = +p.balance || 0;
      const cpc = saved[p.part] != null ? +saved[p.part] : Math.min(bal, Math.ceil(bal / k)), desp = Math.min(fg, cpc), short = cpc - desp, after = fg - desp;
      const mk = Math.max(0, max - after), cov = rate ? after / rate : 0;
      const act = bal <= 0 ? "Month's schedule is complete" : short > 0 ? "SHORT " + n0(short) + ": finish the nearest stock first and tell the customer planner" : after < min ? "Below minimum: run in the next lot" : "Stock is fine";
      const pr = bal <= 0 ? 9 : short > 0 ? 1 : after < min ? 2 : 3;
      return { p, rate, min, max, fg, cpc, desp, short, after, mk, cov, act, pr };
    }).sort((a, b) => a.pr - b.pr || b.rate - a.rate);
    const C = buildCal(), over = C.groups.filter((g) => g.avail && g.hours > g.avail).map((g) => g.proc + " " + Math.round(100 * g.hours / g.avail) + "% load");
    const w = S.w, behind = (w.parts || []).filter((p) => p.lag && p.lag > 15).length;
    const A = [
      ["Customer collection short today", rows.filter((r) => r.short > 0).length, "r", "Parts where today's collection is more than the stock ready to despatch"],
      ["Finished stock below minimum", rows.filter((r) => r.pr === 2).length, "a", "Parts that fall under the minimum after today's despatch (minimum = " + cmin + " days of cover)"],
      ["Machine groups overloaded", over.length, "r", over.length ? over.slice(0, 6).join(", ") : "No group needs more hours than it has"],
      ["Raw material to buy", (w.mats || []).filter((m) => (+m.to_buy || 0) > 0).length, "a", "Materials below what the month needs. See the Buy screen"],
      ["Parts with no route or cycle time", (W.parts || []).filter((p) => p.no_route).length, "a", "Planning cannot be exact until these are filled. See Dashboard"]
    ];
    const tiles = A.map((a) => '<div class="kpi" style="--c:var(--' + (a[1] ? (a[2] === "r" ? "r" : "a") : "g") + ')"><b>' + a[1] + "</b><span>" + esc(a[0]) + "</span><small class='mut'>" + esc(a[3]) + "</small></div>").join("");
    const body = rows.map((r, i) => "<tr><td>" + (i + 1) + "</td><td>" + nm(r.p) + '</td><td class="num">' + n0(r.rate) + '</td><td class="num">' + n0(r.min) + '</td><td class="num">' + n0(r.max) + '</td><td class="num">' + n0(r.fg) + '</td><td class="num"><input type="number" min="0" class="cpc" data-p="' + esc(r.p.part) + '" value="' + r.cpc + '" style="width:80px"></td><td class="num">' + n0(r.desp) + '</td><td class="num">' + (r.short ? "<b style='color:#b91c1c'>" + n0(r.short) + "</b>" : "0") + '</td><td class="num">' + n0(r.after) + '</td><td class="num"><b>' + n0(r.mk) + '</b></td><td class="num">' + n1(r.cov) + "</td><td>" + chip(r.act, r.pr === 1 ? "r" : r.pr === 2 ? "a" : r.pr === 9 ? "x" : "g") + "</td></tr>").join("");
    const routine = [["08:00", "Stores", "Count finished parts ready to despatch, part by part"], ["08:15", "Planning", "Type today's customer collection (CPC) in the yellow column below"], ["08:30", "Despatch", "Pack and invoice what is ready; planning tells the customer planner about any short quantity"], ["09:00", "Planning", "Release the day's make list (Machine calendar) and raw material issue"], ["Each shift", "Shift in-charge", "Load machines in calendar order; check output against plan every 2 hours"], ["17:00", "Quality", "Clear final inspection so parts reach tomorrow's despatch"]];
    $("#today").innerHTML = bar() +
      '<p class="note">One page for the morning. Everything comes from the plan, stock and despatch already in the apps; the only thing to type is the customer\'s collection quantity (yellow). Minimum stock = ' + cmin + " days of daily need, maximum = " + cmax + ' days. <button class="btn" id="cov">Change days of cover</button></p>' +
      '<div class="kpis">' + tiles + "</div>" +
      '<h3 style="margin:12px 0 4px">Daily collection and despatch (' + td() + ")</h3>" +
      T('<table><thead><tr><th>Sl no</th><th>Part</th><th class="num">Daily need</th><th class="num">Minimum stock</th><th class="num">Maximum stock</th><th class="num">Ready stock</th><th class="num">Today\'s collection (type)</th><th class="num">Despatch</th><th class="num">Short</th><th class="num">Stock after despatch</th><th class="num">Make for tomorrow</th><th class="num">Days of cover</th><th>What to do</th></tr></thead><tbody>' + (body || '<tr><td colspan="13" class="mut">No schedule this month.</td></tr>') + "</tbody></table>") +
      '<h3 style="margin:14px 0 4px">Daily routine: who does what, when</h3>' +
      T('<table><thead><tr><th>Sl no</th><th>When</th><th>Who</th><th>What</th></tr></thead><tbody>' + routine.map((r, i) => "<tr><td>" + (i + 1) + "</td><td>" + r[0] + "</td><td>" + r[1] + "</td><td>" + r[2] + "</td></tr>").join("") + "</tbody></table>");
    document.querySelectorAll("#today input.cpc").forEach((i) => { i.style.background = "#fef9c3"; i.addEventListener("change", () => { saved[i.dataset.p] = Math.max(0, +i.value || 0); try { localStorage.setItem(key, JSON.stringify(saved)); } catch (e) { /* ignore */ } drawToday(); }); });
    const cv = $("#cov"); if (cv) cv.addEventListener("click", () => { const a = prompt("Minimum stock: how many days of daily need?", cmin); if (a === null) return; const b = prompt("Maximum stock: how many days of daily need?", cmax); if (b === null) return; try { localStorage.setItem("ppc-min", String(Math.max(0, +a || 3))); localStorage.setItem("ppc-max", String(Math.max(0, +b || 4))); } catch (e) { /* ignore */ } drawToday(); });
    bindBar("PPC today", 8);
  }

  /* ---- working days and machine calendar ---- */
  function days() {
    const [y, mo] = S.month.split("-").map(Number), dim = new Date(y, mo, 0).getDate(), hol = new Set(S.d.holidays || []);
    const iso = (n) => S.month + "-" + String(n).padStart(2, "0"), dow = (n) => new Date(y, mo - 1, n).getDay();
    const cm = td().slice(0, 7), today = S.month === cm ? +td().slice(8, 10) : S.month < cm ? dim + 1 : 0;
    const work = (n) => dow(n) !== 0 && !hol.has(iso(n));
    return { dim, iso, dow, work, today, start: Math.max(1, today) > dim ? 1 : Math.max(1, today), y, mo };
  }
  function buildCal() {
    const d = S.d, W = S.w, D = days(), std = d.std || {}, hpd = +std.hoursPerDay || 21, eff = (+std.oee || (+d.oee || 0.85) * 100) / 100, cand = d.cand || {};
    const hist = {}; (d.hist || []).forEach((h) => { const k = window.PPC.nk(h.part) + "|" + h.proc + "|" + +h.day.slice(8, 10); hist[k] = (hist[k] || 0) + (+h.qty || 0); });
    const G = {};
    W.parts.slice().sort((a, b) => (+b.sched || 0) - (+a.sched || 0)).forEach((p) => p.stages.forEach((s) => {
      if (s.type === "supplier" || !((+s.to_make || 0) > 0)) return;
      const k = String(s.name || "").toUpperCase().trim(), g = G[k] || (G[k] = { proc: s.name, key: k, items: [], mach: cand[k] || [] });
      g.items.push({ part: p.part, name: p.name, ct: +s.ct || 0, qty: Math.round(+s.to_make), hours: (+s.to_make || 0) * (+s.ct || 0) / 3600 });
    }));
    const out = Object.values(G).sort((a, b) => b.items.reduce((x, i) => x + i.hours, 0) - a.items.reduce((x, i) => x + i.hours, 0));
    out.forEach((g) => {
      g.n = Math.max(1, g.mach.length); g.cap = g.n * hpd * eff; let day = D.start, left = g.cap; g.hours = 0;
      g.items.forEach((it) => {
        it.plan = {}; it.over = 0; g.hours += it.hours;
        if (!(it.ct > 0)) { it.nocte = true; return; }
        let rem = it.hours, first = 0, last = 0;
        while (rem > 1e-9 && day <= D.dim) {
          if (!D.work(day)) { day++; left = g.cap; continue; }
          const use = Math.min(rem, left); it.plan[day] = (it.plan[day] || 0) + use * 3600 / it.ct; if (!first) first = day; last = day; rem -= use; left -= use;
          if (left < 1e-9) { day++; left = g.cap; }
        }
        it.over = rem > 1e-9 ? Math.round(rem * 3600 / it.ct) : 0; it.first = first; it.last = last;
        it.act = {}; it.actTot = 0;
        for (let n = 1; n <= D.dim; n++) { const v = hist[window.PPC.nk(it.part) + "|" + g.key + "|" + n]; if (v) { it.act[n] = v; it.actTot += v; } }
      });
      g.items.forEach((it) => { if (!it.act) { it.act = {}; it.actTot = 0; for (let n = 1; n <= D.dim; n++) { const v = hist[window.PPC.nk(it.part) + "|" + g.key + "|" + n]; if (v) { it.act[n] = v; it.actTot += v; } } } });
      const wd = []; for (let n = D.start; n <= D.dim; n++) if (D.work(n)) wd.push(n);
      g.avail = wd.length * g.cap;
    });
    return { D, hpd, eff, groups: out };
  }
  function drawCal() {
    const C = buildCal(), D = C.D, dn = []; for (let n = 1; n <= D.dim; n++) dn.push(n);
    const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const head = dn.map((n) => '<th class="num" style="min-width:34px;padding:3px;font-size:11px;' + (!D.work(n) ? "background:#fde2e2;" : n === D.today ? "background:#dbeafe;" : "") + '">' + n + "<br>" + WD[D.dow(n)] + "</th>").join("");
    let sl = 0;
    const body = C.groups.map((g) => {
      const load = g.avail ? 100 * g.hours / g.avail : 0;
      let h = '<tr><td colspan="' + (7 + D.dim) + '" style="background:var(--bg);font-weight:700"><b>' + esc(g.proc) + "</b> · " + (g.mach.length ? esc(g.mach.slice(0, 5).join(", ")) + (g.mach.length > 5 ? " +" + (g.mach.length - 5) : "") + " (" + g.n + " machines, from production history)" : "machine not known: counted as 1") + " · " + n1(g.cap) + " h per day · hours needed " + n1(g.hours) + " of " + n1(g.avail) + " available " + chip(Math.round(load) + "% load", load > 100 ? "r" : load > 85 ? "a" : "g") + "</td></tr>";
      g.items.forEach((it) => {
        sl++;
        const st = it.nocte ? chip("No cycle time", "x") : it.actTot >= it.qty ? chip("Done", "g") : it.over ? chip("Runs past month end", "a") : it.actTot > 0 ? chip("Running", "b") : chip("Planned", "b");
        const pc = dn.map((n) => '<td class="num" style="padding:3px;font-size:11px;' + (it.plan[n] ? "background:#bfdbfe;font-weight:700;" : !D.work(n) ? "background:#fef2f2;" : "") + '">' + (it.plan[n] ? n0(it.plan[n]) : "") + "</td>").join("");
        const ac = dn.map((n) => '<td class="num" style="padding:3px;font-size:11px;' + (it.act[n] ? "background:#bbf7d0;font-weight:700;" : !D.work(n) ? "background:#fef2f2;" : "") + '">' + (it.act[n] ? n0(it.act[n]) : "") + "</td>").join("");
        h += "<tr><td rowspan='2'>" + sl + "</td><td rowspan='2'><b>" + esc(it.part) + "</b><br><small class='mut'>" + esc(it.name || "") + "</small></td><td rowspan='2' class='num'>" + n0(it.qty) + "</td><td rowspan='2' class='num'>" + (it.first ? it.first + "/" + String(D.mo).padStart(2, "0") : "–") + "</td><td rowspan='2' class='num'>" + (it.last ? it.last + "/" + String(D.mo).padStart(2, "0") : "–") + "</td><td rowspan='2'>" + st + "</td><td>Plan</td>" + pc + "</tr><tr><td>Actual</td>" + ac + "</tr>";
      });
      return h;
    }).join("");
    $("#cal").innerHTML = bar() +
      '<p class="note">Each part and process is placed on the days of the month, in order, up to what its machine group can give per day (' + n1(C.hpd) + " hours × overall equipment effectiveness " + Math.round(C.eff * 100) + "% × number of machines). <b>Plan</b> (blue) starts today; <b>Actual</b> (green) is the production entered in Material movement. Red columns are Sundays and holidays. A process is planned on its own, so the next process should start only after the earlier one has made the parts.</p>" +
      T('<table style="min-width:0"><thead><tr><th>Sl no</th><th>Part</th><th class="num">Quantity</th><th class="num">Start</th><th class="num">End</th><th>Status</th><th></th>' + head + "</tr></thead><tbody>" + (body || '<tr><td colspan="' + (7 + D.dim) + '" class="mut">Nothing to make this month.</td></tr>') + "</tbody></table>");
    bindBar("PPC machine calendar", 7);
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


  function dayWise() {
    const D = days(), left = []; for (let n = Math.max(1, D.today || 1); n <= D.dim; n++) if (D.work(n)) left.push(n);
    const P = S.w.parts.filter((p) => (+p.balance || 0) > 0).sort((a, b) => b.balance - a.balance), k = Math.max(1, left.length);
    const rows = P.map((p, i) => "<tr><td>" + (i + 1) + "</td><td>" + nm(p) + '</td><td class="num">' + n0(p.balance) + '</td><td class="num">' + n0(p.fg) + '</td><td class="num"><b>' + n0(Math.ceil(p.balance / k)) + "</b></td></tr>").join("");
    return '<h3 style="margin:14px 0 4px">Daily despatch needed</h3><p class="note">Balance to deliver ÷ working days left (' + left.length + " days, Sundays and holidays left out). This is the figure to give the despatch team each morning.</p>" +
      T('<table><thead><tr><th>Sl no</th><th>Part</th><th class="num">Balance to deliver</th><th class="num">Finished stock</th><th class="num">Despatch per working day</th></tr></thead><tbody>' + (rows || '<tr><td colspan="5" class="mut">Nothing left to deliver.</td></tr>') + "</tbody></table>");
  }


  /* ---------- Machine loading: by machine and by part (daily quantity from cycle time, process after process) ---------- */
  function buildLoad() {
    const d = S.d, W = S.w, D = days(), std = d.std || {}, hpd = +std.hoursPerDay || 21, eff = (+std.oee || (+d.oee || 0.85) * 100) / 100, cand = d.cand || {}, lag = +std.supplierDays || 2;
    const dayH = hpd * eff, hist = {};
    (d.hist || []).forEach((h) => { const k = window.PPC.nk(h.part) + "|" + h.proc + "|" + +h.day.slice(8, 10); hist[k] = (hist[k] || 0) + (+h.qty || 0); });
    const jobs = [], parts = [];
    W.parts.filter((p) => p.stages.length).sort((a, b) => (+b.sched || 0) - (+a.sched || 0)).forEach((p, rk) => {
      const P = { p, rk, jobs: [] }; let prev = null, pm = 0;
      p.stages.forEach((s, i) => {
        const mk = Math.max(0, Math.round(+s.to_make || 0)), ct = +s.ct || 0, sup = s.type === "supplier";
        const j = { p, s, rk, key: String(s.name || "").toUpperCase().trim(), proc: s.name, bal: mk, ct, sup, noct: !sup && !(ct > 0), stockPrev: i ? Math.max(0, mk - pm) : 0, prev, lag: i && sup ? lag : 0, mc: "", out: {}, cd: {}, cum: 0, first: 0, last: 0, hours: ct > 0 ? mk * ct / 3600 : 0, act: {}, actTot: 0 };
        for (let n = 1; n <= D.dim; n++) { const v = hist[window.PPC.nk(p.part) + "|" + j.key + "|" + n]; if (v) { j.act[n] = v; j.actTot += v; } }
        P.jobs.push(j); jobs.push(j); prev = j; pm = mk;
      });
      parts.push(P);
    });
    const asg = {};
    jobs.filter((j) => !j.sup && !j.noct && j.bal > 0).sort((a, b) => b.hours - a.hours).forEach((j) => {
      const own = String(j.s.machine || "").trim(), list = own ? [own] : (cand[j.key] || []);
      j.mc = list.length ? list.slice().sort((a, b) => (asg[a] || 0) - (asg[b] || 0))[0] : "No machine known: " + j.proc;
      asg[j.mc] = (asg[j.mc] || 0) + j.hours;
    });
    const mach = {}; Object.keys(asg).sort().forEach((m) => (mach[m] = { code: m, jobs: [], used: {}, hours: 0 }));
    jobs.forEach((j) => { if (j.mc) { mach[j.mc].jobs.push(j); mach[j.mc].hours += j.hours; } });
    for (let n = D.start; n <= D.dim; n++) {
      const work = D.work(n), hl = {}; Object.keys(mach).forEach((m) => (hl[m] = work ? dayH : 0));
      jobs.forEach((j) => {
        const cb = j.cum; let avail = Infinity, q = 0;
        if (j.prev) { const ix = n - 1 - j.lag; avail = j.stockPrev + (ix >= D.start ? (j.prev.cd[ix] || 0) : 0); }
        const need = Math.min(j.bal - cb, avail - cb);
        if (work && need > 0) {
          if (j.sup || j.noct) q = need;
          else { q = Math.min(need, Math.floor(hl[j.mc] * 3600 / j.ct)); if (q > 0) hl[j.mc] -= q * j.ct / 3600; }
        }
        if (q > 0) { j.out[n] = q; j.cum = cb + q; if (!j.first) j.first = n; if (j.cum >= j.bal) j.last = n; }
        j.cd[n] = j.cum;
      });
      Object.keys(mach).forEach((m) => (mach[m].used[n] = work ? dayH - hl[m] : 0));
    }
    let wd = 0; for (let n = D.start; n <= D.dim; n++) if (D.work(n)) wd++;
    let from = D.start; jobs.forEach((j) => Object.keys(j.act).forEach((n) => { if (+n < from) from = +n; })); D.from = from;
    return { D, dayH, hpd, eff, jobs, parts, mach, avail: wd * dayH };
  }
  function ldCols(D, who) {
    const w = who === "m" ? [34, 190, 76, 58, 60, 54, 112, 48] : [34, 170, 84, 76, 58, 60, 54, 112, 48];
    return "<colgroup>" + w.map((x) => '<col style="width:' + x + 'px">').join("") + new Array(D.dim - D.from + 2).join('<col style="width:34px">') + "</colgroup>";
  }
  function ldHead(D) {
    const WDN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]; let h = "";
    for (let n = D.from; n <= D.dim; n++) h += '<th class="num" style="min-width:30px;padding:3px;font-size:11px;' + (!D.work(n) ? "background:#fde2e2;" : n === D.today ? "background:#dbeafe;" : "") + '">' + n + "<br>" + WDN[D.dow(n)] + "</th>";
    return h;
  }
  function ldCells(D, o, col) {
    let h = "";
    for (let n = D.from; n <= D.dim; n++) h += '<td class="num" style="padding:3px;font-size:11px;' + (o[n] ? "background:" + col + ";font-weight:700;" : !D.work(n) ? "background:#fef2f2;" : "") + '">' + (o[n] ? n0(o[n]) : "") + "</td>";
    return h;
  }
  function ldRows(C, j, sl, who) {
    const D = C.D, mm = String(D.mo).padStart(2, "0"), over = j.bal - j.cum;
    const st = j.noct ? chip("No cycle time", "x") : j.bal <= 0 ? chip("Not needed", "b") : j.actTot >= j.bal ? chip("Done", "g") : over > 0 ? chip("Past month end: " + n0(over) + " short", "a") : j.actTot > 0 ? chip("Running", "b") : chip("Planned", "b");
    const sp = who === "m" ? "<b>" + esc(j.p.part) + "</b> · " + esc((j.s.op_no ? j.s.op_no + " " : "") + j.proc) + "<br><small class='mut'>" + esc(j.p.name || "") + "</small>" : esc((j.s.op_no ? j.s.op_no + " · " : "") + j.proc) + (j.sup ? " " + chip("Supplier", "x") : "");
    const mid = who === "m" ? "" : "<td rowspan='2'>" + (j.sup ? "–" : esc(String(j.mc || "–").replace(/^No machine known: .*/, "Not known"))) + "</td>";
    return "<tr><td rowspan='2'>" + sl + "</td><td rowspan='2'>" + sp + "</td>" + mid + "<td rowspan='2' class='num'>" + n0(j.bal) + "</td><td rowspan='2' class='num'>" + (j.sup ? "–" : n0(j.ct)) + "</td><td rowspan='2' class='num'>" + (j.first ? j.first + "/" + mm : "–") + "</td><td rowspan='2' class='num'>" + (j.last ? j.last + "/" + mm : "–") + "</td><td rowspan='2'>" + st + "</td><td>Plan</td>" + ldCells(D, j.out, "#bfdbfe") + "</tr><tr><td>Actual</td>" + ldCells(D, j.act, "#bbf7d0") + "</tr>";
  }
  function drawLM() {
    const C = buildLoad(), D = C.D; let sl = 0;
    const body = Object.values(C.mach).map((m) => {
      const pc = C.avail ? 100 * m.hours / C.avail : 0;
      let u = ""; for (let n = D.from; n <= D.dim; n++) { const p = m.used[n] ? Math.round(100 * m.used[n] / C.dayH) : 0; u += '<td class="num" style="padding:3px;font-size:10px;' + (p ? "background:rgba(14,116,144," + (p / 250).toFixed(2) + ");" : !D.work(n) ? "background:#fef2f2;" : "") + '">' + (p || "") + "</td>"; }
      return '<tr><td></td><td colspan="6" style="background:var(--bg)"><b>' + esc(m.code) + "</b> · " + m.jobs.length + " job" + (m.jobs.length === 1 ? "" : "s") + " · needs " + n1(m.hours) + " h of " + n1(C.avail) + " h left this month " + chip(Math.round(pc) + "% load", pc > 100 ? "r" : pc > 85 ? "a" : "g") + '</td><td style="background:var(--bg)">Busy %</td>' + u + "</tr>" +
        m.jobs.slice().sort((a, b) => (a.first || 99) - (b.first || 99)).map((j) => ldRows(C, j, ++sl, "m")).join("");
    }).join("");
    $("#lm").innerHTML = bar() + '<p class="note">Each machine is filled day by day with the parts and processes given to it. Daily quantity = pieces one machine can make in the day (<b>' + n1(C.hpd) + " hours × overall equipment effectiveness " + Math.round(C.eff * 100) + "%</b> ÷ cycle time). A process starts only when the process before it has pieces ready, so a day can be lower than the machine can give. Where the production history knows several machines for a process, the work is shared between them. Red columns are Sundays and holidays; blue is today.</p>" +
      T('<table style="min-width:0;table-layout:fixed">' + ldCols(D, "m") + '<thead><tr><th>Sl no</th><th>Part · process</th><th class="num">Quantity</th><th class="num">Cycle time (s)</th><th class="num">Start</th><th class="num">End</th><th>Status</th><th></th>' + ldHead(D) + "</tr></thead><tbody>" + (body || '<tr><td colspan="' + (9 + D.dim) + '" class="mut">Nothing to make this month.</td></tr>') + "</tbody></table>");
    bindBar("PPC machine loading by machine", 8);
  }
  function drawLP() {
    const C = buildLoad(), D = C.D, mm = String(D.mo).padStart(2, "0"); let sl = 0;
    const body = C.parts.map((P) => {
      const run = P.jobs.filter((j) => j.bal > 0), end = Math.max(0, ...run.map((j) => j.last || 0)), short = run.some((j) => j.bal - j.cum > 0 && !j.noct);
      return '<tr><td></td><td colspan="8" style="background:var(--bg)"><b>' + esc(P.p.part) + "</b> " + esc(P.p.name || "") + " · schedule " + n0(P.p.sched) + " · balance to deliver " + n0(P.p.balance) + " · " + (run.length ? (short ? chip("Does not finish this month", "r") : chip("Finishes " + end + "/" + mm, "g")) : chip("Covered by stock", "b")) + "</td>" + new Array(D.dim - D.from + 2).join("<td style='background:var(--bg)'></td>") + "</tr>" + run.map((j) => ldRows(C, j, ++sl, "p")).join("");
    }).join("");
    $("#lp").innerHTML = bar() + '<p class="note">Each part, process after process: when it starts, when it ends and the quantity planned every day from the cycle time. The next process starts as soon as the earlier one has made pieces, and the supplier process takes its turnaround days. A process shares its machine with other parts, so its days follow what the machine has left.</p>' +
      T('<table style="min-width:0;table-layout:fixed">' + ldCols(D, "p") + '<thead><tr><th>Sl no</th><th>Process</th><th>Machine</th><th class="num">Quantity</th><th class="num">Cycle time (s)</th><th class="num">Start</th><th class="num">End</th><th>Status</th><th></th>' + ldHead(D) + "</tr></thead><tbody>" + (body || '<tr><td colspan="' + (10 + D.dim) + '" class="mut">No part with a route has work this month.</td></tr>') + "</tbody></table>");
    bindBar("PPC machine loading by part", 9);
  }

  window.PPC = { work, nk: (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "") };
  (async () => { try { await QP.init("ppc", "kmr_ppc_context"); if (!QP.ctx) return; await route(); } catch (e) { say(e.message); } })();
})();
