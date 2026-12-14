/* PPC - Production Planning and Control, laid out like the Planning_sample workbook.
   Part Master, Process Master, Sales Plan, Sales Tracker, Production Plan, Production Tracker, Capacity Plan, RM Plan and Tools Plan are editable on the screen
   (add, edit, delete) and saved as masters in the database; the two loading screens work out the daily loading from the same data. Excel and PDF of every table. */
(function () {
  "use strict";
  const S = { go: "std", month: "", d: null, w: null, loaded: "" };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const { $, esc, say, call } = QP;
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
    return '<div class="row"><label>Month <input type="month" id="pm" value="' + S.month + '" style="width:auto"></label><button class="btn sm" id="pgo">' + (withRun ? "Run all plans" : "Show") + '</button><span class="grow"></span><button class="btn o sm" data-a="xl">Excel</button><button class="btn o sm" data-a="pdf">PDF</button></div><div id="pmsg"></div>';
  }
  function bindBar(title, no) {
    const R = $("#" + S.go), q = (id) => R.querySelector(id);
    q("#pgo").onclick = () => { const v = q("#pm").value; if (!v) { say("Choose a month."); return; } flush().then(() => { S.month = v; route(true); }); };
    q("[data-a=xl]").onclick = () => exportXl(); q("[data-a=pdf]").onclick = () => exportPdf();
  }

  /* ======================= editable masters and entries, laid out like Planning_sample.xlsx ======================= */
  const M = { part: [], proc: [], tool: [], sales: [], ext: [], sact: [], pact: [], cfg: [] };
  const MONTHLY = { sales: 1, ext: 1, sact: 1, pact: 1 };
  const KIND = { part: "Part Master", proc: "Process Master", tool: "Tools Plan", sales: "Sales Plan", ext: "Plan entries", sact: "Sales Tracker", pact: "Production Tracker", cfg: "Settings" };
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const uid = () => "r" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const norm = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const num = (v) => (v === "" || v == null || isNaN(v) ? 0 : +v);
  const n2 = (v) => (v == null || isNaN(v) || !isFinite(v) ? "–" : (+v).toLocaleString("en-IN", { maximumFractionDigits: 2 }));
  const CX = [];                 // calculated cells of the screen being shown
  const dirty = new Set();
  let saveT = null, saving = Promise.resolve();

  const partOf = (code) => M.part.find((p) => norm(p.part) === norm(code) && norm(code));
  const nameOf = (code) => (partOf(code) || {}).name || "";
  /* the figures are worked out once for each change, not once for each cell */
  let VER = 1; const C = { v: 0, sp: null, bm: null, ex: null, pr: null };
  const fresh_ = () => { if (C.v !== VER) { C.v = VER; C.sp = C.bm = C.ex = C.pr = null; } };
  const procsOf = (code) => { fresh_(); const k = norm(code); if (!k) return []; if (!C.pr) { C.pr = {}; M.proc.forEach((p) => { const n = norm(p.part); if (n) (C.pr[n] = C.pr[n] || []).push(p); }); Object.keys(C.pr).forEach((n) => C.pr[n].sort((a, b) => (parseFloat(a.opno) || 0) - (parseFloat(b.opno) || 0))); } return (C.pr[k] || []).slice(); };
  const isSup = (p) => /supplier/i.test(p.pname || "") || String(p.mc || "").trim() === "-";
  const getX = (id) => { fresh_(); if (!C.ex) { C.ex = new Map(); M.ext.forEach((x) => { if (!C.ex.has(x.id)) C.ex.set(x.id, x); }); } return C.ex.get(id) || {}; };
  const cfg = () => Object.assign({ eff: 85, hrs: 7.5, shifts: 3, wd: "" }, M.cfg[0] || {});
  const monthDays = () => { const [y, m] = S.month.split("-").map(Number); return { y, m, dim: new Date(y, m, 0).getDate() }; };
  const workDays = () => { const { y, m, dim } = monthDays(); let k = 0; for (let n = 1; n <= dim; n++) if (new Date(y, m - 1, n).getDay() !== 0) k++; return k; };
  const availDays = () => num(cfg().wd) || workDays();
  const dsum = (o) => { let t = 0; for (let n = 1; n <= 31; n++) t += num((o || {})["d" + n]); return t; };

  /* one block per sales row: its processes, the stock at each, and the balance to produce (stock netted back, as in the workbook) */
  function spine() {
    fresh_(); if (C.sp) return C.sp;
    return (C.sp = M.sales.map((s) => {
      const pr = procsOf(s.part), st = pr.map((p) => num(getX("plan|" + p.id).stock)), tot = st.reduce((a, b) => a + b, 0), bal = [];
      pr.forEach((p, i) => bal.push(i === 0 ? num(s.qty) - tot : st[i - 1] + bal[i - 1]));
      return { s, part: partOf(s.part), pr, st, tot, bal };
    }));
  }
  const blockOf = (sid) => { spine(); if (!C.bm) { C.bm = new Map(); C.sp.forEach((b) => { if (!C.bm.has(b.s.id)) C.bm.set(b.s.id, b); }); } return C.bm.get(sid) || { s: {}, pr: [], st: [], bal: [], tot: 0 }; };

  /* ---------- saving ---------- */
  const stat = (t, bad) => { const e = $("#" + S.go + " .pstat"); if (e) { e.textContent = t; e.style.color = bad ? "var(--r)" : "var(--mut)"; } };
  function markDirty(k) { VER++; dirty.add(k); stat("Saving…"); clearTimeout(saveT); saveT = setTimeout(flush, 600); }
  function flush() {
    clearTimeout(saveT);
    const ks = [...dirty], mon = S.month; dirty.clear(); if (!ks.length) return saving;
    saving = saving.then(async () => {
      try {
        for (const k of ks) await call("kmr_ppc_save", { p_kind: k, p_month: MONTHLY[k] ? mon : "", p_rows: M[k] });
        stat("Saved " + new Date(Date.now() + 19800000).toISOString().slice(11, 16));
      } catch (e) { stat("Not saved: " + e.message, true); say(e.message); ks.forEach((k) => dirty.add(k)); }
    });
    return saving;
  }
  /* ---------- link to the Operations Master (machines, parts, raw material, tools, customers) ---------- */
  const MS = { machines: [], parts: [], rms: [], tools: [], customers: [], pm: [], tp: { tools: [], plan: [], wi: [] }, at: 0 };
  const mfind = (arr, c) => (norm(c) ? arr.find((x) => norm(x.code) === norm(c)) : null);
  async function loadMasters(force) {
    if (MS.at && !force) return;
    try { const r = await call("kmr_ppc_masters", {}); ["machines", "parts", "rms", "tools", "customers", "pm"].forEach((k) => { MS[k] = r[k] || []; }); MS.at = Date.now(); } catch (e) { /* screens still work without the link */ }
    try { const t = await call("kmr_ppc_toolplan", {}); MS.tp = { tools: t.tools || [], plan: t.plan || [], wi: t.wi || [] }; } catch (e) { /* Tool Plan app link is optional */ }
  }
  const rmOf = (t) => (norm(t) ? MS.rms.find((r) => norm(r.name) === norm(t) || norm(r.code) === norm(t) || norm(r.spec) === norm(t)) : null);
  const opKey = (v) => String(Math.round(parseFloat(v)));
  const tpLinks = (o) => MS.tp.plan.filter((x) => norm(x.part) === norm(o.part) && opKey(x.op) === opKey(o.opno));
  const wiLinks = (o) => (MS.tp.wi || []).filter((x) => norm(x.part) === norm(o.part) && x.op != null && opKey(x.op) === opKey(o.opno));
  const tpTool = (c) => MS.tp.tools.find((t) => norm(t.code) === norm(c));
  function syncToolPlan() {   /* the Tool Plan app decides which tool is used at which part and process */
    let n = 0; const set = (o, f, v) => { if (v != null && v !== "" && String(o[f] == null ? "" : o[f]) !== String(v)) { o[f] = v; dirty.add("tool"); n++; } };
    M.proc.forEach((p) => {
      const ls = tpLinks(p);
      if (!ls.length) {   /* no Tool Plan app link yet: take the tools from the tool set-up work instruction of this part and process (only blanks) */
        const w = wiLinks(p); if (!w.length) return;
        let o = M.tool.find((x) => x.id === p.id); if (!o) { o = { id: p.id }; M.tool.push(o); dirty.add("tool"); }
        const fill = (f, v) => { if (v != null && v !== "" && (o[f] == null || o[f] === "")) { o[f] = v; dirty.add("tool"); n++; } };
        fill("name", w[0].name || w[0].code); if (w[0].life > 0) { fill("edges", 1); fill("life", w[0].life); }
        fill("rem", w.length > 1 ? "Also: " + w.slice(1).map((x) => x.name || x.code).join(", ") + " (tool set-up work instruction)" : "From tool set-up work instruction");
        return;
      }
      let o = M.tool.find((x) => x.id === p.id); if (!o) { o = { id: p.id }; M.tool.push(o); dirty.add("tool"); }
      const t = tpTool(ls[0].code); set(o, "code", ls[0].code);
      if (t) { set(o, "name", t.name || ls[0].code); if (t.rate != null) set(o, "cost", t.rate); const ed = num(o.edges) || 1; if (!o.edges) set(o, "edges", 1); if (t.life > 0) set(o, "life", Math.round(t.life / ed * 100) / 100); }
      set(o, "rem", ls.length > 1 ? "Also: " + ls.slice(1).map((x) => x.code).join(", ") + " (see Tool Plan app)" : "");
    });
    return n;
  }
  function syncMasters() {   /* master wins for linked fields; filled only where the master has a value */
    let n = 0; const set = (o, f, v, k) => { if (v != null && v !== "" && String(o[f] == null ? "" : o[f]) !== String(v)) { o[f] = v; dirty.add(k); n++; } };
    M.proc.forEach((o) => {
      if (!o.mc || o.mc === "") { const x = MS.pm.find((q) => norm(q.part) === norm(o.part) && String(Math.round(parseFloat(q.op))) === String(Math.round(parseFloat(o.opno))) && q.mc); if (x) set(o, "mc", x.mc, "proc"); }
      if ((o.ct == null || o.ct === "")) { const x = MS.pm.find((q) => norm(q.part) === norm(o.part) && String(Math.round(parseFloat(q.op))) === String(Math.round(parseFloat(o.opno))) && q.ct); if (x) set(o, "ct", x.ct, "proc"); }
      const m = mfind(MS.machines, o.mc); if (m) set(o, "mcname", m.name, "proc");
    });
    M.part.forEach((o) => {
      const m = mfind(MS.parts, o.part);
      if (m) { set(o, "name", m.name, "part"); if (!o.cust) set(o, "cust", m.cust, "part"); if (!o.rm) set(o, "rm", m.mat, "part"); }
      const r = rmOf(o.rm); if (r && r.rate != null) set(o, "rmprice", r.rate, "part");
    });
    M.tool.forEach((o) => { const t = mfind(MS.tools, o.code); if (t) { set(o, "name", t.name, "tool"); if (t.rate != null) set(o, "cost", t.rate, "tool"); } });
    n += syncToolPlan();
    if (n) markDirty([...dirty][0]);
    return n;
  }
  async function pushMaster(kind, code, name, patch) {
    try { await call("kmr_ppc_master_save", { p_kind: kind, p_code: code, p_name: name || "", p_patch: patch || {} }); return true; }
    catch (e) { say(e.message); return false; }
  }
  function syncDom(R) {
    R.querySelectorAll("input[data-k]").forEach((el) => { if (document.activeElement === el) return; const o = M[el.dataset.k].find((x) => x.id === el.dataset.i); if (o && o[el.dataset.f] != null && String(o[el.dataset.f]) !== el.value) { el.value = o[el.dataset.f]; el.title = el.value; } });
  }
  async function afterChange(k, o, f, R) {
    if (k === "proc" && f === "mc") {
      const m = mfind(MS.machines, o.mc);
      if (m) { o.mcname = m.name; markDirty("proc"); } else if (o.mc && o.mc !== "-") say("Machine " + o.mc + " is not in the Machine master. Pick a machine code from the list.");
      syncDom(R);
    }
    if (k === "proc" && f === "mcname" && mfind(MS.machines, o.mc)) {
      const m = mfind(MS.machines, o.mc); m.name = o.mcname;
      if (await pushMaster("machines", m.code, o.mcname, {})) { M.proc.forEach((x) => { if (norm(x.mc) === norm(o.mc)) x.mcname = o.mcname; }); markDirty("proc"); syncDom(R); }
    }
    if (k === "part" && o.part && ["name", "cust", "rm"].includes(f) && o.name) {
      const patch = f === "cust" ? { customer: o.cust } : f === "rm" ? { material: o.rm } : {};
      if (await pushMaster("parts", o.part, o.name, patch)) { const m = mfind(MS.parts, o.part); if (m) { m.name = o.name; if (f === "cust") m.cust = o.cust; if (f === "rm") m.mat = o.rm; } else MS.parts.push({ code: o.part, name: o.name, cust: o.cust, mat: o.rm }); }
    }
    if (k === "part" && f === "rm") { const r = rmOf(o.rm); if (r && r.rate != null) { o.rmprice = r.rate; markDirty("part"); syncDom(R); } }
    if (k === "part" && f === "rmprice" && o.rm && o.rmprice !== "") {
      const r = rmOf(o.rm), code = r ? r.code : o.rm;
      if (await pushMaster("raw_materials", code, r ? r.name : o.rm, { rate_per_kg: +o.rmprice })) { if (r) r.rate = +o.rmprice; else MS.rms.push({ code: o.rm, name: o.rm, spec: o.rm, rate: +o.rmprice }); M.part.forEach((x) => { if (norm(x.rm) === norm(o.rm)) { x.rmprice = o.rmprice; } }); markDirty("part"); syncDom(R); }
    }
    if (k === "tool" && ["code", "life", "edges"].includes(f)) {
      const p = M.proc.find((x) => x.id === o.id); if (!p) return;
      const old = (tpLinks(p)[0] || {}).code || "", t = tpTool(o.code);
      if (!o.code && !old) return;
      if (o.code && !t) { say("Tool " + o.code + " is not in the Tool Plan app tool list. Add it there first, then pick it here."); o.code = old; markDirty("tool"); const el = R.querySelector('[data-k="tool"][data-i="' + o.id + '"][data-f="code"]'); if (el) el.value = old; syncDom(R); return; }
      const total = (num(o.edges) || 1) * num(o.life);
      try {
        await call("kmr_ppc_toolplan_save", { p_part: p.part, p_op: String(Math.round(parseFloat(p.opno))), p_old: old, p_code: o.code || "", p_qty: 1, p_life: total > 0 ? total : null });
        MS.tp.plan = MS.tp.plan.filter((x) => !(norm(x.part) === norm(p.part) && opKey(x.op) === opKey(p.opno) && norm(x.code) === norm(old)));
        if (o.code) { MS.tp.plan.push({ part: p.part, op: String(Math.round(parseFloat(p.opno))), code: o.code, qty: 1 }); if (f === "code" && t) { o.name = t.name || o.code; if (t.rate != null) o.cost = t.rate; if (t.life > 0 && !o.life) o.life = t.life / (num(o.edges) || 1); if (!o.edges) o.edges = 1; } if (total > 0 && t) t.life = total; }
        markDirty("tool"); syncDom(R);
      } catch (e) { say(e.message); }
    }
    if (k === "tool" && o.code && f === "cost" && o.cost !== "") await pushMaster("tools", o.code, o.name || o.code, { rate: +o.cost });
    if ((k === "sales" || k === "proc") && f === "part" && o.part && !partOf(o.part)) {
      const m = mfind(MS.parts, o.part);
      if (m) { M.part.push({ id: uid(), cust: m.cust || o.cust || "", part: m.code, name: m.name, price: "", hsn: "", cgst: "", sgst: "", igst: "", rm: m.mat || "", rmper: m.wt || "", uom: m.mat ? "Kg" : "", rmprice: "" }); markDirty("part"); }
    }
  }
  const bykey = (f) => (a, b) => { const x = f(a), y = f(b); return x < y ? -1 : x > y ? 1 : 0; };
  const ck = (x) => norm(x.cust) || "~";
  function sortM() {
    M.part.sort(bykey((x) => ck(x) + "|" + (norm(x.part) || "~")));
    M.sales.sort(bykey((x) => ck(x) + "|" + (norm(x.part) || "~")));
    M.proc.sort(bykey((x) => ck(x) + "|" + (norm(x.part) || "~") + "|" + String(1e6 + (parseFloat(x.opno) || 0))));
  }
  const same = (arr, i) => i > 0 && ck(arr[i - 1]) === ck(arr[i]);
  async function loadAll() {
    await flush();
    const r = await call("kmr_ppc_load", { p_month: S.month });
    VER++; Object.keys(M).forEach((k) => (M[k] = []));
    (r.recs || []).forEach((x) => { if (M[x.kind]) M[x.kind].push(x.data); });
    S.loaded = S.month; sortM();
  }

  /* ---------- cells ---------- */
  const I = (k, id, f, v, o) => {
    o = o || {};
    return '<input class="cx' + (o.n ? " n" : "") + '" data-k="' + k + '" data-i="' + esc(id) + '" data-f="' + f + '" type="' + (o.t || "text") + '" value="' + esc(v == null ? "" : v) + '"' + (o.t === "number" ? ' step="any" min="0"' : "") + (o.list ? ' data-dl="' + o.list + '" autocomplete="off"' : "") + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : "") + ' title="' + esc(v == null ? "" : v) + '" aria-label="' + esc(o.al || f) + '">';
  };
  const calc = (fn, cls) => { CX.push(fn); return '<td class="n ro ' + (cls || "") + '" data-cx="' + (CX.length - 1) + '">' + esc(fn()) + "</td>"; };
  const ro = (t, cls) => '<td class="ro ' + (cls || "") + '">' + esc(t == null ? "" : t) + "</td>";
  const td_ = (h, cls) => '<td class="' + (cls || "") + '">' + h + "</td>";
  const th_ = (t, cls, span) => '<th class="' + (cls || "") + '"' + (span ? ' rowspan="' + span + '"' : "") + ">" + t + "</th>";
  const actCell = (k, id, plus) => '<td class="act">' + (plus ? '<button class="ib" data-add="' + k + '" data-i="' + esc(id) + '" title="Insert a new row just below this one" aria-label="Insert a new row just below this row">＋</button>' : "") + '<button class="ib d" data-del="' + k + '" data-i="' + esc(id) + '" title="Delete this row" aria-label="Delete this row">🗑</button></td>';
  const dl = () => '<datalist id="dl-part">' + [...M.part.map((p) => [p.part, p.name]), ...MS.parts.filter((m) => !partOf(m.code)).map((m) => [m.code, m.name])].map((x) => '<option value="' + esc(x[0]) + '">' + esc(x[1] || "") + "</option>").join("") + '</datalist><datalist id="dl-cust">' + [...new Set([...MS.customers, ...M.part.map((p) => p.cust)].filter(Boolean))].map((c) => '<option value="' + esc(c) + '">').join("") + '</datalist><datalist id="dl-mc">' + MS.machines.map((m) => '<option value="' + esc(m.code) + '">' + esc(m.name || "") + "</option>").join("") + '</datalist><datalist id="dl-rm">' + MS.rms.map((r) => '<option value="' + esc(r.name) + '">' + esc(r.rate != null ? r.rate + " per Kg" : "") + "</option>").join("") + '</datalist><datalist id="dl-tool">' + MS.tp.tools.map((t) => '<option value="' + esc(t.code) + '">' + esc(t.name || "") + "</option>").join("") + "</datalist>";
  function table(widths, head, body, cls) {
    if (/Actions/.test(head)) { widths = widths.slice(); widths[widths.length - 1] = Math.max(widths[widths.length - 1], 78); }
    if (/Customer Name/.test(head)) { widths = widths.slice(); widths[1] = Math.max(widths[1], 190); widths[2] = Math.max(widths[2], 112); widths[3] = Math.max(widths[3], 150); }
    return '<div class="pp"><table class="pt ' + (cls || "") + '" data-nofilter data-nosno><colgroup>' + widths.map((w) => '<col style="width:' + w + 'px">').join("") + "</colgroup><thead>" + head + "</thead><tbody>" + body + "</tbody></table></div>";
  }
  const hdr = (labels, extra) => "<tr>" + labels.map((l, i) => th_(l, i === 0 ? "sl" : /Nos|INR|Sec|%|hours|Hours|Days|Shift|Stock|Quantity|Balance|Total/.test(l) && i > 3 ? "n" : "")).join("") + (extra || "") + "</tr>";
  function dayHead(fixed, nAct) {
    const { y, m, dim } = monthDays(); let a = "<tr>" + fixed.map((l, i) => th_(l, i === 0 ? "sl" : "", 2)).join(""), b = "<tr class='t2'>";
    for (let n = 1; n <= dim; n++) { const sun = new Date(y, m - 1, n).getDay() === 0; a += '<th class="dy' + (sun ? " sun" : "") + '">' + n + "</th>"; b += '<th class="dy w' + (sun ? " sun" : "") + '">' + WD[new Date(y, m - 1, n).getDay()] + "</th>"; }
    return a + (nAct ? th_("Actions", "act", 2) : "") + "</tr>" + b + "</tr>";
  }
  const dayCells = (k, id, o) => { const { y, m, dim } = monthDays(); let h = ""; for (let n = 1; n <= dim; n++) h += '<td class="dc' + (new Date(y, m - 1, n).getDay() === 0 ? " sun" : "") + '">' + I(k, id, "d" + n, (o || {})["d" + n], { n: 1, t: "number", al: "Day " + n }) + "</td>"; return h; };
  const mtop = (title, o) => {
    o = o || {};
    return '<div class="row pbar"><b style="font-size:15px">' + title + "</b>" + (o.month ? '<label>Month <input type="month" data-a="m" value="' + S.month + '" style="width:auto"></label>' : "") +
      '<input type="search" data-a="q" placeholder="Search this table…" aria-label="Search this table" style="width:200px">' +
      (o.add ? '<button class="btn sm" data-a="add">＋ ' + o.add + "</button>" : "") + (o.nodb ? "" : '<button class="btn o sm" data-a="imp" title="Fill blank cells again from the database. Your own entries are kept.">Refresh from database</button>') +
      '<span class="grow"></span><span class="pstat mut" style="font-size:12px"></span><button class="btn o sm" data-a="xl">Excel</button><button class="btn o sm" data-a="pdf">PDF</button></div>' + (o.note ? '<p class="note">' + String(o.note).split(/\. /)[0].replace(/\.$/, "") + ".</p>" : "");
  };

  /* ---------- editing ---------- */
  function setField(k, id, f, v) {
    let o = M[k].find((x) => x.id === id);
    if (!o) { o = { id }; M[k].push(o); }
    o[f] = v == null ? "" : v;
    markDirty(k);
    return o;
  }
  function autofill(k, o, root) {
    const set = (f, v) => { if (v == null || v === "" || o[f]) return; o[f] = v; const el = root.querySelector('[data-k="' + k + '"][data-i="' + o.id + '"][data-f="' + f + '"]'); if (el) el.value = v; };
    if ((k === "proc" || k === "sales") && partOf(o.part)) { const p = partOf(o.part); set("cust", p.cust); if (k === "sales") set("price", p.price); }
  }
  function refresh() { VER++; const R = $("#" + S.go); R.querySelectorAll("[data-cx]").forEach((c) => { c.textContent = CX[c.dataset.cx](); }); }
  const live = (R) => {
    R.oninput = (e) => {
      const t = e.target; if (t.dataset.a === "q") { const q = t.value.toLowerCase(); R.querySelectorAll(".pt tbody tr").forEach((r) => { r.style.display = !q || r.textContent.toLowerCase().includes(q) || [...r.querySelectorAll("input")].some((i) => i.value.toLowerCase().includes(q)) ? "" : "none"; }); return; }
      if (!t.dataset.k) return;
      const o = setField(t.dataset.k, t.dataset.i, t.dataset.f, t.value); autofill(t.dataset.k, o, R); refresh();
    };
    R.onchange = (e) => { const t = e.target; if (t.dataset.a === "m") { if (t.value) flush().then(() => { S.month = t.value; route(true); }); return; } if (t.dataset && t.dataset.k) { const o = M[t.dataset.k].find((x) => x.id === t.dataset.i); if (o) { autofill(t.dataset.k, o, R); refresh(); afterChange(t.dataset.k, o, t.dataset.f, R).then(refresh); } } };
    R.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.a === "add") return addRow(S.go);
      if (b.dataset.a === "imp") return importOps();
      if (b.dataset.a === "xl") return exportXl();
      if (b.dataset.a === "pdf") return exportPdf();
      if (b.dataset.del) return delRow(b.dataset.del, b.dataset.i);
      if (b.dataset.add) return b.dataset.add === "proc" ? addProc(b.dataset.i) : insertAfter(b.dataset.add, b.dataset.i);
      if (b.dataset.addpart) return addProcPart(b.dataset.addpart);
    };
  };
  function focusNew(id) { const r = $("#" + S.go).querySelector('tr[data-r="' + id + '"] input'); if (r) { r.scrollIntoView({ block: "center" }); r.focus(); } }
  function addRow(go) {
    const id = uid();
    if (go === "part") M.part.push({ id, cust: "", part: "", name: "", price: "", hsn: "", cgst: "", sgst: "", igst: "", rm: "", rmper: "", uom: "", rmprice: "" }), markDirty("part");
    else if (go === "proc") { const l = M.proc[M.proc.length - 1] || {}; M.proc.push({ id, cust: l.cust || "", part: l.part || "", opno: "", pname: "", mc: "", mcname: "", set: "", prog: "", ct: "", rem: "" }); markDirty("proc"); }
    else M.sales.push({ id, cust: "", part: "", price: "", qty: "", deliv: "", t1: "", t2: "" }), markDirty("sales");
    draw(); focusNew(id);
  }
  function addProc(refId) {
    const r = M.proc.find((p) => p.id === refId); if (!r) return;
    const list = procsOf(r.part), k = list.findIndex((p) => p.id === refId), a = parseFloat(r.opno) || 0, nx = list[k + 1], b = nx ? parseFloat(nx.opno) : NaN;
    const op = nx && b > a ? (b - a >= 2 ? Math.floor((a + b) / 2) : (a + b) / 2) : a + 10, id = uid();
    M.proc.splice(M.proc.indexOf(r) + 1, 0, { id, cust: r.cust, part: r.part, opno: String(op), pname: "", mc: "", mcname: "", set: "", prog: "", ct: "", rem: "" });
    markDirty("proc"); draw(); focusNew(id);
  }
  function insertAfter(k, refId) {
    const id = uid(), arr = M[k], i = arr.findIndex((x) => x.id === refId); if (i < 0) return;
    arr.splice(i + 1, 0, k === "part" ? { id, cust: arr[i].cust || "", part: "", name: "", price: "", hsn: "", cgst: "", sgst: "", igst: "", rm: "", rmper: "", uom: "", rmprice: "" } : { id, cust: arr[i].cust || "", part: "", price: "", qty: "", deliv: "", t1: "", t2: "" });
    markDirty(k); draw(); focusNew(id);
  }
  function addProcPart(code) {
    const s = M.sales.find((x) => norm(x.part) === norm(code)) || {}, id = uid();
    M.proc.push({ id, cust: s.cust || (partOf(code) || {}).cust || "", part: code, opno: "10", pname: "", mc: "", mcname: "", set: "", prog: "", ct: "", rem: "" }); markDirty("proc"); draw(); focusNew(id);
  }
  function delRow(k, id) {
    const label = { part: "this part", proc: "this process (it is removed from the Process master and from every plan)", sales: "this sales row", tool: "this process (it is removed from the Process master and from every plan)" }[k] || "this row";
    if (!confirm("Delete " + label + "?")) return;
    if (!confirm("Second confirmation: delete " + label + "? The deleted details are kept in the Change log.")) return;
    if (k === "part") M.part = M.part.filter((x) => x.id !== id);
    else if (k === "sales") { M.sales = M.sales.filter((x) => x.id !== id); M.sact = M.sact.filter((x) => x.id !== id); markDirty("sact"); }
    else { M.proc = M.proc.filter((x) => x.id !== id); M.tool = M.tool.filter((x) => x.id !== id); M.pact = M.pact.filter((x) => x.id !== id); M.ext = M.ext.filter((x) => x.id.split("|")[1] !== id); ["tool", "pact", "ext"].forEach(markDirty); k = "proc"; }
    markDirty(k); draw();
  }
  /* fills only the blanks from the database (Operations Master, Sales Flow, stock, raw material); what you typed is never overwritten */
  async function autoFill(quiet) {
    const [d, sd, sb] = await Promise.all([call("kmr_ppc_data", { p_month: S.month }), call("kmr_ppc_seed", { p_month: S.month }).catch(() => ({})), call("kmr_ppc_seed_b", { p_month: S.month }).catch(() => ({}))]);
    const mach = sd.machines || {}, put = (o, f, v) => { if (v != null && v !== "" && (o[f] == null || o[f] === "")) { o[f] = v; return 1; } return 0; };
    const idx = (a, k) => { const m = {}; (a || []).forEach((x) => { const n = norm(x[k]); if (n && !m[n]) m[n] = x; }); return m; };
    const sale = idx(sd.sales, "part"), inv = idx(sd.inv, "part"), pm = idx(sd.pm, "part"), bom = idx(sd.bom, "part"), rm = idx(sd.rm, "part");
    const rate = {}; (sd.rmrate || []).forEach((x) => { if (!rate[norm(x.key)]) rate[norm(x.key)] = x.rate; });
    const stk = {}; (sb.rmstock || []).forEach((x) => { stk[norm(x.code)] = x.onhand; });
    const desp = {}; (sb.desp || []).forEach((x) => { const k = norm(x.part), dn = +String(x.day).slice(8); (desp[k] = desp[k] || {})["d" + dn] = x.qty; });
    const hist = {}; (d.hist || []).forEach((x) => { const k = norm(x.part) + "|" + norm(x.proc), dn = +String(x.day).slice(8); (hist[k] = hist[k] || {})["d" + dn] = Math.round(x.qty); });
    let n = 0;
    const px = (id) => { let x = M.ext.find((e) => e.id === id); if (!x) { x = { id }; M.ext.push(x); } return x; };
    (d.parts || []).forEach((p) => {
      const k = norm(p.part), sl = sale[k] || {}, iv = inv[k] || {}, pq = pm[k] || {}, bq = bom[k], rr = rm[k];
      let pt = partOf(p.part);
      if (!pt) { pt = { id: uid(), cust: "", part: p.part, name: "", price: "", hsn: "", cgst: "", sgst: "", igst: "", rm: "", rmper: "", uom: "", rmprice: "" }; M.part.push(pt); n++; }
      const cust = p.buyers || sl.buyer || iv.buyer || pq.cust;
      n += put(pt, "cust", cust) + put(pt, "name", p.name || sl.name || pq.name) + put(pt, "price", iv.rate != null ? iv.rate : sl.price) + put(pt, "hsn", iv.hsn);
      if (iv.gst != null) { const h = iv.igst ? 0 : iv.gst / 2; n += put(pt, "cgst", h) + put(pt, "sgst", h) + put(pt, "igst", iv.igst ? iv.gst : 0); }
      const rmName = (bq && bq.mat) || (rr && rr.mat) || pq.mat, perKg = bq && bq.kg != null ? Math.round(bq.kg * (1 + (bq.loss || 0) / 100) * 10000) / 10000 : rr ? rr.per : pq.wt;
      n += put(pt, "rm", rmName) + put(pt, "rmper", perKg);
      if (rmName || perKg) n += put(pt, "uom", "Kg");
      const rt = (rr && rr.rate) || rate[norm(rmName)] || rate[norm((rr || {}).code)];
      n += put(pt, "rmprice", rt);
      let pr = procsOf(p.part);
      if (!pr.length) (p.stages || []).forEach((st, q) => { M.proc.push({ id: uid(), cust: cust || "", part: p.part, opno: String(st.op_no || (q + 1) * 10), pname: (st.name || "") + (st.type === "supplier" && !/supplier/i.test(st.name || "") ? " (Supplier Process)" : ""), mc: st.machine || (st.type === "supplier" ? "-" : ""), mcname: "", set: "", prog: "", ct: st.ct || "", rem: "" }); n++; });
      pr = procsOf(p.part);
      pr.forEach((o, q) => { const st = (p.stages || [])[q] || {}; n += put(o, "cust", cust) + put(o, "opno", (q + 1) * 10) + put(o, "mcname", mach[String(o.mc || "").toUpperCase().trim()]) + put(o, "ct", st.ct); });
      let s0 = M.sales.find((x) => norm(x.part) === k);
      if (!s0 && +p.sched > 0) { s0 = { id: uid(), cust: cust || "", part: p.part, price: "", qty: p.sched, deliv: "", t1: "", t2: "" }; M.sales.push(s0); n++; }
      if (s0) {
        n += put(s0, "cust", cust) + put(s0, "price", iv.rate != null ? iv.rate : sl.price) + put(s0, "deliv", sl.deliv);
        const av = (rr && rr.onhand != null ? rr.onhand : null) != null ? rr.onhand : stk[norm(rmName)];
        if (av != null) n += put(px("rm|" + s0.id), "avail", av);
        const dd = desp[k]; if (dd) { let a = M.sact.find((e) => e.id === s0.id); if (!a) { a = { id: s0.id }; M.sact.push(a); } Object.keys(dd).forEach((f) => { n += put(a, f, dd[f]); }); }
      }
      pr.forEach((o, q) => {
        const st = (p.stages || [])[q];
        if (st && st.book != null) n += put(px("plan|" + o.id), "stock", Math.round(st.book));
        const h = hist[k + "|" + norm(String(o.pname || "").replace(/\(supplier process\)/i, ""))];
        if (h) { let a = M.pact.find((e) => e.id === o.id); if (!a) { a = { id: o.id }; M.pact.push(a); } Object.keys(h).forEach((f) => { n += put(a, f, h[f]); }); }
      });
    });
    ["part", "proc", "sales", "ext", "pact", "sact"].forEach(markDirty); sortM();
    return n;
  }
  async function importOps() {
    try { await loadMasters(true); const n = (await autoFill()) + syncMasters(); say(n ? "Updated from the database: " + n + " blank cells filled. Your own entries are kept." : "Everything is already filled from the database."); draw(); } catch (e) { say(e.message); }
  }

  /* ---------- Part Master ---------- */
  const H_PART = ["Sl no", "Customer Name", "Customer Part #", "Customer Part Name", "Customer Part Price in INR", "HSN #", "CGST", "SGST", "IGST", "Raw Material Specification", "RM Required per part", "UOM", "RM Unit Price in INR"];
  function drawPart() {
    const body = M.part.map((p, i) => '<tr data-r="' + p.id + '"' + (same(M.part, i) ? "" : ' class="blk"') + ">" + td_(i + 1, "sl") + td_(I("part", p.id, "cust", p.cust, { list: "dl-cust" }), same(M.part, i) ? "rep" : "") + td_(I("part", p.id, "part", p.part)) + td_(I("part", p.id, "name", p.name)) + td_(I("part", p.id, "price", p.price, { t: "number", n: 1 })) + td_(I("part", p.id, "hsn", p.hsn)) +
      td_(I("part", p.id, "cgst", p.cgst, { t: "number", n: 1 })) + td_(I("part", p.id, "sgst", p.sgst, { t: "number", n: 1 })) + td_(I("part", p.id, "igst", p.igst, { t: "number", n: 1 })) + td_(I("part", p.id, "rm", p.rm, { list: "dl-rm" })) + td_(I("part", p.id, "rmper", p.rmper, { t: "number", n: 1 })) + td_(I("part", p.id, "uom", p.uom)) + td_(I("part", p.id, "rmprice", p.rmprice, { t: "number", n: 1 })) + actCell("part", p.id, 1) + "</tr>").join("");
    $("#part").innerHTML = mtop("Part Master", { add: "Add part", note: "Type each part once. Everything else in this app picks the part, customer, price and raw material from here. Changes save by themselves." }) + dl() +
      table([36, 120, 100, 150, 80, 76, 52, 52, 52, 150, 76, 52, 80, 64], hdr(H_PART, th_("Actions", "act")), body || '<tr><td colspan="14" class="mut">No parts yet. Press Add part, or fill from the Operations Master.</td></tr>');
  }

  /* ---------- Process Master ---------- */
  const H_PROC = ["Sl no", "Customer Name", "Customer Part #", "Customer Part Name", "Process #", "Process Name", "Machine Code", "Machine Name", "Setting Time in Sec", "Program Time in Sec", "Cycle Time in Sec", "Remarks"];
  function drawProc() {
    const rows = M.proc.slice().sort((a, b) => norm(a.part).localeCompare(norm(b.part)) || (parseFloat(a.opno) || 0) - (parseFloat(b.opno) || 0));
    const body = rows.map((p, i) => { const g = i > 0 && norm(rows[i - 1].part) === norm(p.part), c = g ? "rep" : ""; return '<tr data-r="' + p.id + '"' + (g ? "" : ' class="blk"') + ">" + td_(i + 1, "sl") + td_(I("proc", p.id, "cust", p.cust, { list: "dl-cust" }), c) + td_(I("proc", p.id, "part", p.part, { list: "dl-part" }), c) + calc(() => nameOf(p.part), "l " + c) + td_(I("proc", p.id, "opno", p.opno, { n: 1 })) + td_(I("proc", p.id, "pname", p.pname)) + td_(I("proc", p.id, "mc", p.mc, { list: "dl-mc" })) + td_(I("proc", p.id, "mcname", p.mcname)) +
      td_(I("proc", p.id, "set", p.set, { t: "number", n: 1 })) + td_(I("proc", p.id, "prog", p.prog, { t: "number", n: 1 })) + td_(I("proc", p.id, "ct", p.ct, { t: "number", n: 1 })) + td_(I("proc", p.id, "rem", p.rem)) + actCell("proc", p.id, 1) + "</tr>"; }).join("");
    $("#proc").innerHTML = mtop("Process Master", { add: "Add process", note: "One row for each process of each part. A supplier process is written with (Supplier Process) in its name and - as machine code. Cycle time is in seconds." }) + dl() +
      table([36, 120, 100, 150, 56, 180, 80, 130, 76, 76, 76, 150, 64], hdr(H_PROC, th_("Actions", "act")), body || '<tr><td colspan="13" class="mut">No processes yet.</td></tr>');
  }

  /* ---------- Sales Plan ---------- */
  const H_SALES = ["Sl no", "Customer Name", "Customer Part #", "Customer Part Name", "Customer Part Price in INR", "Customer Schedule Quantity in Nos", "Delivery Date", "Tentative 1 - Schedule Quantity in Nos", "Tentative 2 - Schedule Quantity in Nos", "Customer Schedule Quantity Values in INR", "Tentative 1 - Schedule Quantity Values in INR", "Tentative 2 - Schedule Quantity Values in INR"];
  function drawSales() {
    const body = M.sales.map((s, i) => '<tr data-r="' + s.id + '"' + (same(M.sales, i) ? "" : ' class="blk"') + ">" + td_(i + 1, "sl") + td_(I("sales", s.id, "cust", s.cust, { list: "dl-cust" }), same(M.sales, i) ? "rep" : "") + td_(I("sales", s.id, "part", s.part, { list: "dl-part" })) + calc(() => nameOf(s.part), "l") + td_(I("sales", s.id, "price", s.price, { t: "number", n: 1 })) + td_(I("sales", s.id, "qty", s.qty, { t: "number", n: 1 })) + td_(I("sales", s.id, "deliv", s.deliv, { t: "date" })) +
      td_(I("sales", s.id, "t1", s.t1, { t: "number", n: 1 })) + td_(I("sales", s.id, "t2", s.t2, { t: "number", n: 1 })) + calc(() => n0(num(s.price) * num(s.qty))) + calc(() => n0(num(s.price) * num(s.t1))) + calc(() => n0(num(s.price) * num(s.t2))) + actCell("sales", s.id, 1) + "</tr>").join("");
    const tot = '<tr class="tot"><td></td><td colspan="4"><b>Total</b></td>' + calc(() => n0(M.sales.reduce((a, s) => a + num(s.qty), 0))) + "<td></td>" + calc(() => n0(M.sales.reduce((a, s) => a + num(s.t1), 0))) + calc(() => n0(M.sales.reduce((a, s) => a + num(s.t2), 0))) + calc(() => n0(M.sales.reduce((a, s) => a + num(s.price) * num(s.qty), 0))) + calc(() => n0(M.sales.reduce((a, s) => a + num(s.price) * num(s.t1), 0))) + calc(() => n0(M.sales.reduce((a, s) => a + num(s.price) * num(s.t2), 0))) + "<td></td></tr>";
    $("#sales").innerHTML = mtop("Sales Plan", { month: 1, add: "Add part", note: "The customer schedule for " + mlong(S.month) + ". Choose the part number from the Part Master and its customer, name and price come with it. Values = price × quantity." }) + dl() +
      table([36, 120, 100, 140, 76, 90, 104, 90, 90, 100, 100, 100, 64], hdr(H_SALES, th_("Actions", "act")), (body || '<tr><td colspan="13" class="mut">No schedule for this month yet. Press Add part.</td></tr>') + (M.sales.length ? tot : ""));
  }

  /* ---------- Sales Tracker ---------- */
  function drawSalesT() {
    const fixed = ["Sl no", "Customer Name", "Customer Part #", "Customer Part Name", "Customer Part Price in INR", "Customer Schedule Quantity in Nos", "Delivery Date", "Actual Quantity in Nos", "Pending Quantity in Nos", "Actual Quantity Value in INR", "Pending Quantity Value in INR"];
    const body = M.sales.map((s, i) => { const a = M.sact.find((x) => x.id === s.id) || { id: s.id }; return '<tr data-r="' + s.id + '"' + (same(M.sales, i) ? "" : ' class="blk"') + ">" + td_(i + 1, "sl") + ro(same(M.sales, i) ? "" : s.cust) + ro(s.part) + calc(() => nameOf(s.part), "l") + td_(I("sales", s.id, "price", s.price, { t: "number", n: 1 })) + td_(I("sales", s.id, "qty", s.qty, { t: "number", n: 1 })) + td_(I("sales", s.id, "deliv", s.deliv, { t: "date" })) +
      calc(() => n0(dsum(M.sact.find((x) => x.id === s.id)))) + calc(() => n0(num(s.qty) - dsum(M.sact.find((x) => x.id === s.id)))) + calc(() => n0(num(s.price) * dsum(M.sact.find((x) => x.id === s.id)))) + calc(() => n0(num(s.price) * (num(s.qty) - dsum(M.sact.find((x) => x.id === s.id))))) + dayCells("sact", s.id, a) + actCell("sales", s.id, 1) + "</tr>"; }).join("");
    const nd = monthDays().dim;
    $("#salest").innerHTML = mtop("Sales Tracker", { month: 1, add: "Add part", note: "Type the quantity despatched on each day. Actual = total of the days; Pending = schedule − actual. Sundays are shaded." }) + dl() +
      table([36, 100, 90, 110, 66, 76, 112, 76, 76, 86, 86].concat(new Array(nd).fill(40), [54]), dayHead(fixed, 1), body || '<tr><td colspan="' + (nd + 12) + '" class="mut">No schedule for this month. Add it in the Sales Plan.</td></tr>', "wide");
  }

  /* ---------- the process rows used by Production Plan, Production Tracker, Capacity Plan, RM Plan and Tools Plan ---------- */
  function spineRows(fn, ncols) {
    let out = "", i = 0;
    const sp = spine();
    sp.forEach((b, bi) => {
      const cu = bi > 0 && ck(sp[bi - 1].s) === ck(b.s) ? "" : b.s.cust;
      if (!b.pr.length) { out += '<tr class="blk" data-r="' + b.s.id + '">' + td_(++i, "sl") + ro(cu) + ro(b.s.part) + calc(() => nameOf(b.s.part), "l") + td_(I("sales", b.s.id, "qty", b.s.qty, { t: "number", n: 1 })) + '<td colspan="' + (ncols - 5) + '" class="mut">' + (b.s.part ? "No process for this part yet. Press ＋ to add one." : "Choose the part in the Sales Plan.") + "</td>" + (b.s.part && M.part.length ? '<td class="act"><button class="ib" data-addpart="' + esc(b.s.part) + '" title="Add a process" aria-label="Add a process">＋</button></td>' : "<td></td>") + "</tr>"; return; }
      b.pr.forEach((p, k) => { out += '<tr data-r="' + p.id + '"' + (k === 0 ? ' class="blk"' : "") + ">" + td_(++i, "sl") + (k === 0 ? ro(cu) + ro(b.s.part) + calc(() => nameOf(b.s.part), "l") + td_(I("sales", b.s.id, "qty", b.s.qty, { t: "number", n: 1 })) : ro("") + ro("") + ro("") + ro("")) + fn(b, p, k) + "</tr>"; });
    });
    return out;
  }
  const bal = (sid, pid) => { const b = blockOf(sid), k = b.pr.findIndex((p) => p.id === pid); return k < 0 ? 0 : b.bal[k]; };
  const FIX5 = ["Sl no", "Customer Name", "Customer Part #", "Customer Part Name", "Customer Schedule Quantity in Nos"];
  const procCells = (p) => td_(I("proc", p.id, "opno", p.opno, { n: 1 })) + td_(I("proc", p.id, "pname", p.pname));

  /* ---------- Production Plan ---------- */
  function drawPlan() {
    const body = spineRows((b, p) => procCells(p) + td_(I("ext", "plan|" + p.id, "stock", getX("plan|" + p.id).stock, { t: "number", n: 1 })) + calc(() => n0(bal(b.s.id, p.id))) + td_(I("ext", "plan|" + p.id, "rem", getX("plan|" + p.id).rem)) + actCell("proc", p.id, 1), 10);
    $("#plan").innerHTML = mtop("Production Plan", { month: 1, add: "Add part", note: "Balance to produce at the first process = schedule − stock at all processes. At the next process = stock after the earlier process + the earlier balance. Type the stock in Nos at each process." }) + dl() +
      table([36, 120, 100, 150, 90, 64, 190, 90, 100, 170, 64], hdr(FIX5.concat(["Process #", "Process Name", "Stock in Nos", "Balance to Produce in Nos", "Remarks"]), th_("Actions", "act")), body || '<tr><td colspan="11" class="mut">Add the schedule in the Sales Plan and the processes in the Process Master.</td></tr>');
  }

  /* ---------- Production Tracker ---------- */
  function drawPlanT() {
    const fixed = FIX5.concat(["Process #", "Process Name", "Stock in Nos", "Balance to Produce in Nos", "Actual Produced in Nos", "Pending to Produce in Nos", "Production Efficiency in %", "Remarks"]);
    const body = spineRows((b, p) => { const a = () => M.pact.find((x) => x.id === p.id); return procCells(p) + calc(() => n0(num(getX("plan|" + p.id).stock))) + calc(() => n0(bal(b.s.id, p.id))) + calc(() => n0(dsum(a()))) + calc(() => n0(bal(b.s.id, p.id) - dsum(a()))) + calc(() => (bal(b.s.id, p.id) > 0 ? Math.round(100 * dsum(a()) / bal(b.s.id, p.id)) + "%" : "–")) + td_(I("ext", "pt|" + p.id, "rem", getX("pt|" + p.id).rem)) + dayCells("pact", p.id, a()) + actCell("proc", p.id, 1); }, 13 + monthDays().dim);
    const nd = monthDays().dim;
    $("#plant").innerHTML = mtop("Production Tracker", { month: 1, add: "Add part", note: "Type the quantity produced at each process on each day. Efficiency = actual ÷ balance to produce. The stock and balance come from the Production Plan." }) + dl() +
      table([36, 100, 90, 110, 80, 56, 186, 66, 84, 76, 84, 76, 100].concat(new Array(nd).fill(40), [54]), dayHead(fixed, 1), body || '<tr><td colspan="' + (nd + 14) + '" class="mut">Nothing to track yet.</td></tr>', "wide");
  }

  /* ---------- Capacity Plan ---------- */
  function drawCap() {
    const c = cfg(), body = spineRows((b, p) => {
      const sup = isSup(p), x = "cap|" + p.id, ctn = () => num(p.ct), pph = () => (ctn() > 0 && !sup ? 3600 / ctn() * num(cfg().eff) / 100 : 0), hrs = () => (pph() ? bal(b.s.id, p.id) / pph() : 0), hs = () => num(getX(x).hrs) || num(cfg().hrs), dd = () => hrs() / (hs() * num(cfg().shifts)), av = () => num(getX(x).wd) || availDays();
      return procCells(p) + calc(() => n0(num(getX("plan|" + p.id).stock))) + calc(() => n0(bal(b.s.id, p.id))) + td_(I("proc", p.id, "mc", p.mc, { list: "dl-mc" })) + td_(I("proc", p.id, "mcname", p.mcname)) + td_(I("proc", p.id, "set", p.set, { t: "number", n: 1 })) + td_(I("proc", p.id, "prog", p.prog, { t: "number", n: 1 })) + td_(I("proc", p.id, "ct", p.ct, { t: "number", n: 1 })) +
        calc(() => (pph() ? n0(pph()) : "–")) + calc(() => (pph() ? n1(hrs()) : "–")) + td_(I("ext", x, "hrs", getX(x).hrs, { t: "number", n: 1, ph: String(c.hrs) })) + calc(() => (pph() ? n1(hrs() / hs()) : "–")) + calc(() => (pph() ? n1(dd()) : "–")) + td_(I("ext", x, "wd", getX(x).wd, { t: "number", n: 1, ph: String(availDays()) })) + calc(() => (pph() ? n1(av() - dd()) : "–"), "") + td_(I("ext", x, "rem", getX(x).rem)) + actCell("proc", p.id, 1);
    }, 22);
    $("#cap").innerHTML = mtop("Capacity Plan", { month: 1, add: "Add part", note: "PPH (pieces per hour) = 3,600 ÷ cycle time × efficiency. Hours = balance ÷ PPH. Shifts = hours ÷ hours per shift. Days = hours ÷ (hours per shift × shifts per day). Not booked days = available days − days required." }) +
      '<div class="row cfgbar"><label>Efficiency % <input type="number" id="cf-eff" value="' + c.eff + '" min="1" max="100" step="any"></label><label>Working hours per shift <input type="number" id="cf-hrs" value="' + c.hrs + '" min="0" step="any"></label><label>Shifts per day <input type="number" id="cf-shifts" value="' + c.shifts + '" min="1" step="any"></label><label>Available working days in the month <input type="number" id="cf-wd" value="' + (c.wd || "") + '" placeholder="' + workDays() + '" min="0" step="any"></label></div>' + dl() +
      table([34, 88, 80, 100, 72, 60, 186, 60, 76, 100, 140, 66, 66, 62, 56, 72, 62, 68, 64, 72, 68, 100, 54], hdr(FIX5.concat(["Process #", "Process Name", "Stock in Nos", "Balance to Produce in Nos", "Machine Code", "Machine Name", "Setting Time in Sec", "Program Time in Sec", "Cycle Time in Sec", "PPH @ " + c.eff + "%", "Hours Required to produce balance quantity in hours", "Working Hours / Shift", "Shift Required to produce balance quantity", "Days Required to produce balance quantity", "Available Working Days in a Month", "Not Booked Days in a Month", "Remarks"]), th_("Actions", "act")), body || '<tr><td colspan="23" class="mut">Add the schedule in the Sales Plan and the processes in the Process Master.</td></tr>', "capt");
    ["eff", "hrs", "shifts", "wd"].forEach((k) => { const e = $("#cf-" + k); e.oninput = () => { if (!M.cfg[0]) M.cfg[0] = { id: "cfg" }; M.cfg[0][k] = e.value; markDirty("cfg"); refresh(); const h = $("#cap").querySelector("th:nth-child(15)"); if (h && k === "eff") h.textContent = "PPH @ " + cfg().eff + "%"; }; });
  }

  /* ---------- RM Plan ---------- */
  function drawRM() {
    const body = spineRows((b, p, k) => {
      const first = k === 0, x = "rm|" + b.s.id, pt = () => partOf(b.s.part) || {}, req = () => (num(b.s.qty) - blockOf(b.s.id).tot) * num(pt().rmper), avail = () => num(getX(x).avail);
      return procCells(p) + calc(() => n0(num(getX("plan|" + p.id).stock))) + (first ? calc(() => n0(blockOf(b.s.id).tot)) + calc(() => n0(num(b.s.qty) - blockOf(b.s.id).tot)) + td_(b.part ? I("part", b.part.id, "rm", b.part.rm, { list: "dl-rm" }) : "") + td_(b.part ? I("part", b.part.id, "rmper", b.part.rmper, { t: "number", n: 1 }) : "") + td_(b.part ? I("part", b.part.id, "uom", b.part.uom) : "") + td_(b.part ? I("part", b.part.id, "rmprice", b.part.rmprice, { t: "number", n: 1 }) : "") +
        calc(() => n2(req())) + td_(I("ext", x, "avail", getX(x).avail, { t: "number", n: 1 })) + calc(() => n2(req() - avail())) + calc(() => n0(num(pt().rmprice) * (req() - avail()))) + td_(I("ext", x, "rem", getX(x).rem)) : '<td class="ro"></td>'.repeat(11)) + actCell("proc", p.id, 1);
    }, 19);
    $("#rm").innerHTML = mtop("RM Plan", { month: 1, add: "Add part", note: "Raw material needed = balance to start the 1st process × raw material per part. To be purchased = needed − available stock. Budget = unit price × quantity to purchase. The raw material specification, quantity and price are kept in the Part Master." }) + dl() +
      table([34, 88, 80, 100, 72, 56, 186, 60, 66, 86, 100, 76, 50, 70, 86, 72, 84, 90, 100, 54], hdr(FIX5.concat(["Process #", "Process Name", "Stock in Nos", "Total Stock", "Balance to Start 1st Process in Nos", "Raw Material Name", "Raw Material Required per Part", "UOM", "RM Unit Price in INR", "RM Required to produce the balance quantity", "RM Available Stock", "RM to be Purchased", "RM Budget in INR", "Remarks"]), th_("Actions", "act")), body || '<tr><td colspan="20" class="mut">Add the schedule in the Sales Plan and the processes in the Process Master.</td></tr>', "capt");
  }

  /* ---------- Tools Plan ---------- */
  function drawTool() {
    const body = spineRows((b, p) => {
      const t = M.tool.find((x) => x.id === p.id) || { id: p.id }, life = () => { const q = M.tool.find((x) => x.id === p.id) || {}; return num(q.edges) * num(q.life); }, need = () => (life() > 0 ? bal(b.s.id, p.id) / life() : 0), unit = () => num((M.tool.find((x) => x.id === p.id) || {}).cost);
      return procCells(p) + calc(() => n0(num(getX("plan|" + p.id).stock))) + calc(() => n0(bal(b.s.id, p.id))) + td_(I("tool", p.id, "code", t.code, { list: "dl-tool" })) + td_(I("tool", p.id, "name", t.name)) + td_(I("tool", p.id, "cost", t.cost, { t: "number", n: 1 })) + td_(I("tool", p.id, "edges", t.edges, { t: "number", n: 1 })) + td_(I("tool", p.id, "life", t.life, { t: "number", n: 1 })) +
        calc(() => n0(life())) + calc(() => (life() > 0 ? n2(need()) : "–")) + calc(() => (life() > 0 ? n0(unit() * need()) : "–")) + td_(I("tool", p.id, "rem", t.rem)) + actCell("proc", p.id, 1);
    }, 18);
    $("#tool").innerHTML = mtop("Tools Plan", { month: 1, add: "Add part", note: "Total tool life = cutting edges × life per edge. Tools required = balance to produce ÷ total tool life. Budget = unit cost × tools required. Tool details are kept against the process and stay for every month." }) + dl() +
      table([34, 88, 80, 100, 72, 56, 186, 60, 76, 80, 120, 68, 66, 70, 76, 72, 84, 100, 54], hdr(FIX5.concat(["Process #", "Process Name", "Stock in Nos", "Balance to Produce in Nos", "Tool Code", "Tool Name", "Unit Cost in INR", "No. of Cutting Edges in Nos", "Tool Life per Edge in Nos", "Total Tool Life in Nos", "Tools Required in Nos", "Budget required in INR", "Remarks"]), th_("Actions", "act")), body || '<tr><td colspan="19" class="mut">Add the schedule in the Sales Plan and the processes in the Process Master.</td></tr>', "capt");
  }

  /* ---------- Change log ---------- */
  async function drawLog() {
    const r = await call("kmr_ppc_log", {}), nm_ = (d) => (d && (d.part || d.pname || d.id)) || "";
    const what = (x) => { const o = (x.detail || {}).old, n = (x.detail || {}).new; if (x.action === "edit") return Object.keys(Object.assign({}, o, n)).filter((k) => k !== "id" && String((o || {})[k] == null ? "" : o[k]) !== String((n || {})[k] == null ? "" : n[k])).map((k) => k + ": " + ((o || {})[k] == null ? "" : o[k]) + " → " + ((n || {})[k] == null ? "" : n[k])).join("; "); return Object.entries(x.action === "add" ? n || {} : o || {}).filter(([k, v]) => k !== "id" && v !== "" && v != null).map(([k, v]) => k + ": " + v).join("; "); };
    const body = (r || []).map((x, i) => "<tr>" + td_(i + 1, "sl") + ro(new Date(x.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })) + ro(x.by) + ro(KIND[x.kind] || x.kind) + ro(x.month) + td_(chip(x.action === "add" ? "Added" : x.action === "edit" ? "Edited" : "Deleted", x.action === "add" ? "g" : x.action === "edit" ? "a" : "r")) + ro(nm_((x.detail || {}).new || (x.detail || {}).old)) + ro(what(x), "l") + "</tr>").join("");
    $("#log").innerHTML = mtop("Change log", { nodb: 1, note: "Every add, edit and delete in these screens, with date, time and user. It cannot be changed or deleted." }) +
      table([40, 130, 170, 130, 70, 80, 130, 520], hdr(["Sl no", "Date and time", "User", "Screen", "Month", "Action", "Record", "What changed"]), body || '<tr><td colspan="8" class="mut">Nothing changed yet.</td></tr>');
  }

  /* ---------- Excel and PDF of the table on the screen (values typed in the cells are taken as they stand) ---------- */
  function grab() {
    const t = $("#" + S.go).querySelector("table");
    const txt = (c) => { const k = c.cloneNode(true); k.querySelectorAll("br").forEach((b) => b.replaceWith(" ")); return k.textContent.replace(/\s+/g, " ").trim(); };
    const val = (c) => { const i = c.querySelector("input,select"); return i ? i.value : txt(c); };
    const build = (trs, fn) => {   // rows and columns laid out as on the screen, a joined cell leaves blanks under or beside it
      const out = [], occ = {};
      trs.forEach((tr, ri) => { const row = (out[ri] = out[ri] || []); let ci = 0; [...tr.cells].forEach((c) => { while (occ[ri + "," + ci]) ci++; const rs = c.rowSpan || 1, cs = c.colSpan || 1; for (let a = 0; a < rs; a++) for (let b = 0; b < cs; b++) if (a || b) occ[(ri + a) + "," + (ci + b)] = 1; row[ci] = { v: fn(c), act: c.classList.contains("act"), rs }; ci += cs; }); });
      return out;
    };
    const H = build([...t.tHead.rows], txt), B = build([...t.tBodies[0].rows].filter((r) => r.style.display !== "none" && r.cells.length > 1), val);
    const len = Math.max(...H.concat(B).map((r) => r.length)), cut = new Set();
    (H[0] || []).forEach((c, i) => { if (c && c.act) cut.add(i); });
    const flat = (m) => m.map((r) => Array.from({ length: len }, (_, i) => (r[i] && r[i].v) || "").filter((_, i) => !cut.has(i)));
    let fixedN = 0; while (H.length > 1 && H[0][fixedN] && H[0][fixedN].rs > 1) fixedN++;
    const cols = [...t.querySelectorAll("colgroup col")].map((c) => parseFloat(c.style.width) || 40), widths = cols.length ? cols.filter((_, i) => !cut.has(i)) : new Array(len - cut.size).fill(40);
    return { t, head: flat(H), rows: flat(B), fixedN, widths };
  }
  const scrTitle = () => ($("#" + S.go + " .pbar b") || {}).textContent || { lm: "Loading by machine", lp: "Loading by part" }[S.go] || "PPC";
  async function exportXl() {
    const { head, rows, fixedN } = grab(), name = scrTitle(), day = new Date(Date.now() + 19800000).toISOString().slice(0, 10), co = ($("#co") || {}).textContent || "";
    const toN = (v) => (/^-?[\d,]+(\.\d+)?%?$/.test(String(v).trim()) && String(v).trim() !== "" && !/^0\d/.test(String(v).trim()) ? (String(v).endsWith("%") ? parseFloat(String(v).replace(/,/g, "")) / 100 : parseFloat(String(v).replace(/,/g, ""))) : v);
    try {
      if (!window.ExcelJS) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js"; s.onload = ok; s.onerror = no; document.head.append(s); });
      const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(name.slice(0, 30), { views: [{ state: "frozen", ySplit: 2 + head.length, xSplit: 1 }], pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
      const w = head[0].length;
      ws.mergeCells(1, 1, 1, Math.max(2, w)); ws.getCell(1, 1).value = (co ? co + " — " : "") + name + (MONTHLY_SCREEN[S.go] ? " — " + mlong(S.month) : ""); ws.getCell(1, 1).font = { bold: true, size: 14 };
      ws.mergeCells(2, 1, 2, Math.max(2, w)); ws.getCell(2, 1).value = "Date: " + day + " · Rows: " + rows.length; ws.getCell(2, 1).font = { color: { argb: "FF64748B" } };
      head.forEach((h) => { const r = ws.addRow(h); r.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF174B80" } }; c.alignment = { vertical: "middle", horizontal: "center", wrapText: true }; c.border = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } }; }); });
      if (head.length > 1) for (let c = 1; c <= fixedN; c++) { try { ws.mergeCells(3, c, 4, c); } catch (e) { /* ignore */ } }
      rows.forEach((r) => { const x = ws.addRow(r.map(toN)); x.eachCell((c, ci) => { if (String(r[ci - 1]).endsWith("%") && typeof c.value === "number") c.numFmt = "0%"; c.border = { top: { style: "thin", color: { argb: "FFBBBBBB" } }, left: { style: "thin", color: { argb: "FFBBBBBB" } }, bottom: { style: "thin", color: { argb: "FFBBBBBB" } }, right: { style: "thin", color: { argb: "FFBBBBBB" } } }; c.alignment = { vertical: "middle", wrapText: true }; }); });
      head[0].forEach((h, i) => { const mx = Math.max(...rows.slice(0, 200).map((r) => String(r[i] == null ? "" : r[i]).length), 0); ws.getColumn(i + 1).width = Math.min(34, Math.max(i === 0 ? 6 : 9, Math.min(h.length, 14) + 2, mx + 2)); });
      const buf = await wb.xlsx.writeBuffer(), a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })); a.download = "PPC_" + name.replace(/[^\w]+/g, "_") + "_" + S.month + ".xlsx"; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } catch (e) {
      const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"', a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["﻿" + head.concat(rows).map((r) => r.map(q).join(",")).join("\n")], { type: "text/csv" })); a.download = "PPC_" + name.replace(/[^\w]+/g, "_") + "_" + S.month + ".csv"; document.body.append(a); a.click(); setTimeout(() => a.remove(), 500);
    }
  }
  function exportPdf() {
    const { head, rows, widths } = grab(), name = scrTitle(), wide = head[0].length > 20, no = SCREEN_NO[S.go] || 1;
    if (window.KMRReport) KMRReport.set({ title: "PPC - " + name + (MONTHLY_SCREEN[S.go] ? " - " + mlong(S.month) : ""), doc: "", format: "KMR/PPC/F-" + no, rev: "01", date: "2026-12-13", land: true });
    let h = $("#ppp"); if (!h) { h = document.createElement("div"); h.id = "ppp"; document.body.append(h); }
    const e = (x) => esc(x == null ? "" : x);
    h.className = wide ? "wide" : "";
    const sum = widths.reduce((x, y) => x + y, 0) || 1;
    h.innerHTML = '<table class="ppt" data-nosno><colgroup>' + widths.map((w) => '<col style="width:' + (100 * w / sum).toFixed(3) + '%">').join("") + "</colgroup><thead>" + head.map((r) => "<tr>" + r.map((c) => "<th>" + e(c) + "</th>").join("") + "</tr>").join("") + "</thead><tbody>" + rows.map((r) => "<tr>" + r.map((c) => "<td>" + e(c) + "</td>").join("") + "</tr>").join("") + "</tbody></table>";
    document.body.classList.add("pp-pr");
    const done = () => { document.body.classList.remove("pp-pr"); window.removeEventListener("afterprint", done); }; window.addEventListener("afterprint", done); setTimeout(() => window.print(), 60);
  }
  const MONTHLY_SCREEN = { sales: 1, salest: 1, plan: 1, plant: 1, cap: 1, rm: 1, tool: 1, lm: 1, lp: 1 };
  const SCREEN_NO = { part: 1, proc: 2, sales: 3, salest: 4, plan: 5, plant: 6, cap: 7, rm: 8, tool: 9, lm: 10, lp: 11, log: 12 };
  function fixSticky() { const R = $("#" + S.go); R.querySelectorAll("table.pt").forEach((t) => { const r2 = t.tHead.rows[1]; if (r2) { const dy = t.tHead.rows[0].querySelector("th.dy"), h = dy ? dy.offsetHeight : 24; [...r2.cells].forEach((c) => (c.style.top = h + "px")); } }); }

  /* ---------- loading screens read the same masters ---------- */
  function adapt() {
    const c = cfg(), { y, m, dim } = monthDays(), cand = {}, hist = [], iso = (n) => S.month + "-" + String(n).padStart(2, "0");
    M.proc.forEach((p) => { const k = String(p.pname || "").toUpperCase().trim(); if (p.mc && p.mc !== "-") (cand[k] = cand[k] || []).includes(p.mc) || (cand[k] = cand[k] || []).push(p.mc); });
    const parts = spine().filter((b) => b.s.part).map((b) => {
      const a = M.sact.find((x) => x.id === b.s.id), desp = dsum(a), sched = num(b.s.qty);
      return { part: b.s.part, name: nameOf(b.s.part), sched, desp, fg: 0, first: b.bal[0] || 0, balance: Math.max(0, sched - desp), buyers: b.s.cust, no_route: !b.pr.length,
        stages: b.pr.map((p, i) => { const pa = M.pact.find((x) => x.id === p.id); for (let n = 1; n <= dim; n++) if (num((pa || {})["d" + n])) hist.push({ part: b.s.part, proc: String(p.pname || "").toUpperCase().trim(), day: iso(n), qty: num(pa["d" + n]) }); return { seq: i + 1, name: p.pname, op_no: p.opno, type: isSup(p) ? "supplier" : "in", ct: num(p.ct), machine: p.mc && p.mc !== "-" ? p.mc : "", to_make: Math.max(0, b.bal[i]), made: dsum(pa), book: 0 }; }) };
    });
    return { month: S.month, oee: num(c.eff) / 100, std: { hoursPerDay: num(c.hrs) * num(c.shifts), oee: num(c.eff), supplierDays: 2 }, holidays: [], cand, hist, parts, avail_hours: availDays() * num(c.hrs) * num(c.shifts) * num(c.eff) / 100, materials: [], tools: [], gaps: [], today: td() };
  }

  /* ---- working days and machine calendar ---- */
  function days() {
    const [y, mo] = S.month.split("-").map(Number), dim = new Date(y, mo, 0).getDate(), hol = new Set(S.d.holidays || []);
    const iso = (n) => S.month + "-" + String(n).padStart(2, "0"), dow = (n) => new Date(y, mo - 1, n).getDay();
    const cm = td().slice(0, 7), today = S.month === cm ? +td().slice(8, 10) : S.month < cm ? dim + 1 : 0;
    const work = (n) => dow(n) !== 0 && !hol.has(iso(n));
    return { dim, iso, dow, work, today, start: Math.max(1, today) > dim ? 1 : Math.max(1, today), y, mo };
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
    const w = who === "m" ? [34, 190, 88, 66, 64, 58, 112, 48] : [34, 170, 84, 88, 66, 64, 58, 112, 48];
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
    bindBar("PPC machine loading by machine", 7);
  }
  function drawLP() {
    const C = buildLoad(), D = C.D, mm = String(D.mo).padStart(2, "0"); let sl = 0;
    const body = C.parts.map((P) => {
      const run = P.jobs.filter((j) => j.bal > 0), end = Math.max(0, ...run.map((j) => j.last || 0)), short = run.some((j) => j.bal - j.cum > 0 && !j.noct);
      return '<tr><td></td><td colspan="8" style="background:var(--bg)"><b>' + esc(P.p.part) + "</b> " + esc(P.p.name || "") + " · schedule " + n0(P.p.sched) + " · balance to deliver " + n0(P.p.balance) + " · " + (run.length ? (short ? chip("Does not finish this month", "r") : chip("Finishes " + end + "/" + mm, "g")) : chip("Covered by stock", "b")) + "</td>" + new Array(D.dim - D.from + 2).join("<td style='background:var(--bg)'></td>") + "</tr>" + run.map((j) => ldRows(C, j, ++sl, "p")).join("");
    }).join("");
    $("#lp").innerHTML = bar() + '<p class="note">Each part, process after process: when it starts, when it ends and the quantity planned every day from the cycle time. The next process starts as soon as the earlier one has made pieces, and the supplier process takes its turnaround days. A process shares its machine with other parts, so its days follow what the machine has left.</p>' +
      T('<table style="min-width:0;table-layout:fixed">' + ldCols(D, "p") + '<thead><tr><th>Sl no</th><th>Process</th><th>Machine</th><th class="num">Quantity</th><th class="num">Cycle time (s)</th><th class="num">Start</th><th class="num">End</th><th>Status</th><th></th>' + ldHead(D) + "</tr></thead><tbody>" + (body || '<tr><td colspan="' + (10 + D.dim) + '" class="mut">No part with a route has work this month.</td></tr>') + "</tbody></table>");
    bindBar("PPC machine loading by part", 8);
  }

  const SEC = ["std", "part", "proc", "sales", "salest", "plan", "plant", "cap", "rm", "tool", "lm", "lp", "log"];
  const DRAW = () => ({ part: drawPart, proc: drawProc, sales: drawSales, salest: drawSalesT, plan: drawPlan, plant: drawPlanT, cap: drawCap, rm: drawRM, tool: drawTool });
  function alignHdr(R) {
    R.querySelectorAll("table.pt").forEach((t) => {
      const n = t.querySelectorAll("colgroup col").length, hr = t.tHead && t.tHead.rows[0]; if (!hr) return;
      const br = [...t.tBodies[0].rows].find((r) => r.cells.length === n && !r.classList.contains("tot")); if (!br) return;
      [...hr.cells].forEach((th, i) => { const c = br.cells[i]; if (c && !th.classList.contains("dy") && !th.classList.contains("sl") && !th.classList.contains("act") && (c.classList.contains("n") || c.querySelector("input.cx.n"))) th.classList.add("n"); });
    });
  }
  function draw() { VER++; CX.length = 0; DRAW()[S.go](); const R = $("#" + S.go); alignHdr(R); live(R); fixSticky(); }
  async function route(fresh) {
    const go = hashGo(); S.go = SEC.includes(go) ? go : "std";
    if (!S.month) S.month = td().slice(0, 7);
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.dataset.t === S.go));
    SEC.forEach((s) => $("#" + s).classList.toggle("hide", s !== S.go));
    window.scrollTo(0, 0);
    if (S.go === "std") { KMRStd.draw($("#std"), "ppc"); return; }
    try {
      if (fresh || S.loaded !== S.month) await loadAll();
      const show = async () => {
        if (S.go === "lm" || S.go === "lp") { S.d = adapt(); S.w = work(S.d); (S.go === "lm" ? drawLM : drawLP)(); return; }
        if (S.go === "log") { CX.length = 0; await drawLog(); live($("#log")); fixSticky(); return; }
        draw();
      };
      const mon = S.month, needSync = !MS.at || S.synced !== mon, needFill = S.filled !== mon && S.go !== "log";
      await show();   /* the screen appears at once from the saved data */
      if (needSync || needFill) {   /* the masters and the database are read afterwards, in parallel */
        S.synced = mon; if (needFill) S.filled = mon;
        const [, fl] = await Promise.all([loadMasters(), needFill ? autoFill(true).then(() => 1).catch(() => 0) : 0]);
        if (S.month !== mon) return;
        const ch = syncMasters() || fl;
        if (dirty.size) await flush();
        if (S.month !== mon || !ch) return;
        const ae = document.activeElement, R = $("#" + S.go);
        if (ae && R.contains(ae) && ae.tagName === "INPUT") { syncDom(R); refresh(); } else await show();
      }
    } catch (e) { say(e.message); }
  }
  /* ---------- pick-list for linked fields: opens on click, closes on pick, Esc, second click or click elsewhere ---------- */
  function ddOptions(id) {   /* always read from the masters as they are now, even if they arrived after the screen was drawn */
    const o = (v, l) => ({ v: String(v == null ? "" : v), l: l == null ? "" : String(l) });
    if (id === "dl-mc") return MS.machines.map((m) => o(m.code, m.name));
    if (id === "dl-part") return [...M.part.map((p) => o(p.part, p.name)), ...MS.parts.filter((m) => !partOf(m.code)).map((m) => o(m.code, m.name))];
    if (id === "dl-cust") return [...new Set([...MS.customers, ...M.part.map((p) => p.cust)].filter(Boolean))].map((c) => o(c, ""));
    if (id === "dl-rm") return MS.rms.map((r) => o(r.name, r.rate != null ? r.rate + " per Kg" : ""));
    if (id === "dl-tool") return MS.tp.tools.map((t) => o(t.code, t.name));
    return [];
  }
  const DD = { el: null, box: null };
  function ddClose() { if (DD.box) { DD.box.remove(); DD.box = null; DD.el = null; } }
  function ddOpen(inp, all) {
    const q = norm(inp.value), opts = ddOptions(inp.dataset.dl);
    const list = (all || !q ? opts : opts.filter((o) => norm(o.v).includes(q) || norm(o.l).includes(q))).slice(0, 200);
    ddClose(); if (!list.length) return;
    const b = document.createElement("div"); b.className = "ppdd";
    b.innerHTML = list.map((o, i) => '<div class="ppdo" data-i="' + i + '"><b>' + esc(o.v) + "</b>" + (o.l ? "<span>" + esc(o.l) + "</span>" : "") + "</div>").join("");
    const r = inp.getBoundingClientRect(); b.style.left = Math.max(4, Math.min(r.left, innerWidth - 264)) + "px"; b.style.minWidth = Math.max(r.width, 200) + "px";
    document.body.appendChild(b); const h = Math.min(b.offsetHeight, 260), below = innerHeight - r.bottom;
    if (below < h + 8 && r.top > below) { b.style.bottom = (innerHeight - r.top + 2) + "px"; } else { b.style.top = (r.bottom + 2) + "px"; }
    b.onmousedown = (e) => { e.preventDefault(); const d = e.target.closest(".ppdo"); if (!d) return; inp.value = list[+d.dataset.i].v; inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true })); ddClose(); };
    DD.box = b; DD.el = inp;
  }
  document.addEventListener("mousedown", (e) => { const i = e.target.closest && e.target.closest("input[data-dl]"); if (i) { if (DD.el === i) { e.preventDefault(); ddClose(); } else { setTimeout(() => ddOpen(i, true), 0); } } else if (!(e.target.closest && e.target.closest(".ppdd"))) ddClose(); });
  document.addEventListener("input", (e) => { const i = e.target; if (i.dataset && i.dataset.dl && DD.el === i) ddOpen(i, false); else if (i.dataset && i.dataset.dl && document.activeElement === i) ddOpen(i, false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" || e.key === "Tab") ddClose(); else if (e.key === "ArrowDown" && e.target.dataset && e.target.dataset.dl && !DD.el) ddOpen(e.target, true); });
  document.addEventListener("focusout", (e) => { if (e.target.dataset && e.target.dataset.dl) setTimeout(() => { if (document.activeElement !== e.target) ddClose(); }, 120); });
  window.addEventListener("scroll", (e) => { if (e.target && e.target.closest && e.target.closest(".ppdd")) return; ddClose(); }, true);
  document.addEventListener("click", (e) => { const a = e.target.closest('a[href^="#go="]'); if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); history.replaceState(null, "", location.pathname + location.search + a.getAttribute("href")); route(); });
  window.addEventListener("hashchange", () => route());
  window.addEventListener("resize", () => { try { fixSticky(); } catch (e) { /* ignore */ } });
  window.addEventListener("pagehide", () => { if (dirty.size) flush(); });

  window.PPC = { work, nk: (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "") };
  (async () => { try { await QP.init("ppc", "kmr_ppc_context"); if (!QP.ctx) return; await route(); } catch (e) { say(e.message); } })();
})();
