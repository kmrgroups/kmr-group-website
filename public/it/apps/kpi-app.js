/* KPI Tracker - customer satisfaction and internal performance KPIs, 12 months, targets, red misses, action plans in ActionTrack.
   Auto rows come from the database (kmr_kpi_auto: complaints/8D, rejection, maintenance, audit). Other rows are typed in here.
   Saved in console.qms_records (app kpi, kind set) with a permanent history. */
(function () {
  "use strict";
  const { $, esc, say, call } = QP;
  // code, group, name, unit, better (lo = lower is better, hi = higher is better), default target, auto key, standard reference
  const K = [
    ["otd", "C", "On-time delivery", "%", "hi", 98, 0, "IATF 9.1.2.1 · VDA 6.3 P7"],
    ["cmp_n", "C", "Customer complaints received", "count", "lo", 0, 1, "IATF 9.1.2.1 · 10.2.6 · VDA 6.3 P7"],
    ["cmp_ot", "C", "Customer complaints (8D) closed on time", "%", "hi", 90, 1, "IATF 10.2.3 · 10.2.6"],
    ["ppm", "C", "Customer PPM (defective parts per million)", "ppm", "lo", 100, 0, "IATF 9.1.2.1 · 9.3.2.1 d"],
    ["score", "C", "Customer scorecard rating", "%", "hi", 90, 0, "IATF 9.1.2.1 · 9.3.2.1 i"],
    ["csi", "C", "Customer satisfaction index (survey / feedback)", "%", "hi", 85, 0, "ISO 9.1.2 · IATF 9.1.2.1"],
    ["esc", "C", "Customer escalations / special status", "count", "lo", 0, 0, "IATF 9.1.2.1 · customer-specific requirements"],
    ["rej_pct", "I", "Internal rejection (scrap + hold) of input", "%", "lo", 1.5, 1, "IATF 9.1.1.1 · 9.1.3.1"],
    ["rew_pct", "I", "Rework of input", "%", "lo", 1.0, 1, "IATF 9.1.1.1 · 8.7.1.4"],
    ["copq", "I", "Cost of poor quality (rejection and rework value)", "₹ lakh", "lo", 2.0, 1, "IATF 9.3.2.1 a"],
    ["oee", "I", "Overall equipment effectiveness (OEE)", "%", "hi", 75, 0, "IATF 5.1.1.2 · 9.3.2.1 c"],
    ["sched", "I", "Production schedule adherence", "%", "hi", 95, 0, "IATF 5.1.1.2 · 8.1"],
    ["bd_n", "I", "Machine breakdowns", "count", "lo", 5, 1, "IATF 8.5.1.5 · 9.3.2.1 g"],
    ["bd_h", "I", "Breakdown hours", "hours", "lo", 20, 1, "IATF 8.5.1.5 · 9.3.2.1 g"],
    ["mttr", "I", "Mean time to repair (MTTR)", "hours", "lo", 3, 1, "IATF 8.5.1.5"],
    ["pm_ok", "I", "Preventive maintenance done on time", "%", "hi", 95, 1, "IATF 8.5.1.5"],
    ["cal", "I", "Calibration done on time", "%", "hi", 100, 0, "IATF 7.1.5.2.1"],
    ["nc_ot", "I", "Audit findings closed on time", "%", "hi", 90, 1, "IATF 9.2.2.1 · 10.2.3"],
    ["train", "I", "Training plan completed", "%", "hi", 90, 0, "ISO 7.2 · IATF 7.2.1"],
    ["absent", "I", "Absenteeism", "%", "lo", 3, 0, "ISO 7.1.2 · IATF 6.1.2.3"],
    ["safety", "I", "Safety incidents", "count", "lo", 0, 0, "ISO 7.1.4 · IATF 7.1.4"]];
  const AUTO = { cmp_n: 1, cmp_ot: 1, rej_pct: 1, rew_pct: 1, copq: 1, bd_n: 1, bd_h: 1, mttr: 1, pm_ok: 1, nc_ot: 1 };
  const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mlab = (m) => MN[+m.slice(5) - 1] + "-" + m.slice(2, 4);
  const S = { months: [], auto: {}, man: {}, tg: {}, plan: {}, id: null, dirty: false, people: null, tasks: {} };
  const num = (v) => (v === "" || v == null || isNaN(+v) ? null : +v);
  const tgt = (c) => (S.tg[c[0]] != null && S.tg[c[0]] !== "" ? +S.tg[c[0]] : c[5]);
  const val = (c, m, i) => (c[6] ? ((S.auto[c[0]] || [])[i] ?? null) : num((S.man[c[0]] || {})[m]));
  const state = (c, v) => (v == null ? "none" : (c[4] === "hi" ? v >= tgt(c) : v <= tgt(c)) ? "ok" : "bad");
  const fv = (v) => (v == null ? "–" : Math.round(v * 100) / 100);
  const monthsEnding = (to) => { const out = []; let y = +to.slice(0, 4), m = +to.slice(5, 7); for (let i = 0; i < 12; i++) { out.unshift(y + "-" + String(m).padStart(2, "0")); m--; if (m < 1) { m = 12; y--; } } return out; };

  /* ---------- sample data for the demo view ---------- */
  function demoAuto() {
    const r = (seed, i) => { const x = Math.sin(seed * 9.1 + i * 3.7) * 10000; return x - Math.floor(x); };
    const a = {}; K.filter((c) => c[6]).forEach((c, n) => { a[c[0]] = S.months.map((m, i) => { const t = c[5], rr = r(n + 1, i); return Math.round((c[4] === "hi" ? Math.min(100, t * (0.85 + rr * 0.2)) : (t || 1) * (0.5 + rr * 1.2) + (t ? 0 : Math.floor(rr * 3))) * 100) / 100; }); });
    return a;
  }

  /* ---------- load / save ---------- */
  async function loadAll() {
    const to = $("#to").value || new Date().toISOString().slice(0, 7); S.months = monthsEnding(to);
    if (QP.DEMO) { S.auto = demoAuto(); return; }
    const A = await call("kmr_kpi_auto", { p_to: to + "-01" });
    S.months = A.months; S.auto = A.series || {};
    const rows = (await call("kmr_qms_list", { p_app: "kpi", p_kind: "set" })) || [], r = rows[0];
    if (r) { S.id = r.id; const d = r.data || {}; S.man = d.man || {}; S.tg = d.tg || {}; S.plan = d.plan || {}; }
  }
  async function save(why) {
    const data = { man: S.man, tg: S.tg, plan: S.plan };
    if (QP.DEMO) { S.dirty = false; say("Saved for this sample view only."); return; }
    const r = await call("kmr_qms_save", { p_app: "kpi", p_kind: "set", p: { id: S.id, ref: "KPI-SET", data, why: why || "KPI update" } });
    S.id = S.id || (r && r.id); S.dirty = false;
  }

  /* ---------- KPI table ---------- */
  const stat = () => { let ok = 0, bad = 0, np = 0; K.forEach((c) => S.months.forEach((m, i) => { const s = state(c, val(c, m, i)); if (s === "ok") ok++; if (s === "bad") { bad++; if (!(S.plan[c[0]] || {})[m]) np++; } })); return { ok, bad, np }; };
  function tableHtml(compact) {
    let h = `<div class="sc" style="max-height:${compact ? "none" : "72vh"}"><table class="kt" style="table-layout:auto;width:100%"><thead><tr><th>Sl no</th><th style="min-width:230px">KPI</th><th>Unit</th><th>Better</th><th>Target</th>${S.months.map((m) => `<th class="n" style="text-align:center">${mlab(m)}</th>`).join("")}<th>Met</th></tr></thead><tbody>`;
    let sl = 0;
    [["C", "Customer satisfaction"], ["I", "Internal performance"]].forEach(([g, gn]) => {
      h += `<tr class="g"><td colspan="${S.months.length + 6}">${gn}</td></tr>`;
      K.filter((c) => c[1] === g).forEach((c) => {
        sl++; let ok = 0, tot = 0;
        const cells = S.months.map((m, i) => { const v = val(c, m, i), s = state(c, v); if (v != null) { tot++; if (s === "ok") ok++; }
          const pl = (S.plan[c[0]] || {})[m];
          if (!c[6] && !compact) return `<td class="v ${s}" data-c="${c[0]}" data-m="${m}"><input data-man="${c[0]}|${m}" type="number" step="any" value="${v == null ? "" : v}" title="Type the actual for ${mlab(m)}">${s === "bad" ? `<small>${pl ? esc(pl.no || "plan") : "⚑ plan"}</small>` : ""}</td>`;
          return `<td class="v ${s}" data-c="${c[0]}" data-m="${m}">${fv(v)}${s === "bad" ? `<small>${pl ? esc(pl.no || "plan") : "⚑ plan"}</small>` : ""}</td>`; }).join("");
        h += `<tr><td>${sl}</td><td><b>${esc(c[2])}</b><small>${AUTO[c[0]] ? "Pulled live from the apps" : "Enter monthly"} · ${esc(c[7])}</small></td><td>${esc(c[3])}</td><td>${c[4] === "hi" ? "Higher" : "Lower"}</td><td>${compact ? tgt(c) : `<input class="tg" data-tg="${c[0]}" type="number" step="any" value="${tgt(c)}" style="width:62px">`}</td>${cells}<td><b>${ok}/${tot}</b></td></tr>`; });
    });
    return h + "</tbody></table></div>";
  }
  function drawKpi() {
    const t = stat();
    $("#sum").innerHTML = `<span class="tag tg">${t.ok} on target</span> <span class="tag tr">${t.bad} target missed</span> <span class="tag ${t.np ? "tr" : "tg"}">${t.np} missed without action plan</span> ${S.dirty ? '<span class="tag ta">unsaved changes</span>' : ""}`;
    $("#kt").innerHTML = `<p class="note">Green = target met, <b style="color:#991b1b">red = target missed</b> (click a red month to write the action plan; it is created in ActionTrack). Type targets and the monthly actuals of the non-live KPIs directly in the table, then press Save. Targets shown are starting values; set your own.</p>` + tableHtml(false);
  }
  function onInput(e) {
    const t = e.target;
    if (t.dataset.man) { const [c, m] = t.dataset.man.split("|"); (S.man[c] = S.man[c] || {})[m] = t.value === "" ? "" : +t.value; S.dirty = true; const td = t.closest("td"), cc = K.find((x) => x[0] === c), v = num(t.value); td.className = "v " + state(cc, v); }
    if (t.dataset.tg) { S.tg[t.dataset.tg] = t.value === "" ? "" : +t.value; S.dirty = true; }
  }
  /* ---------- action plan panel (creates the task in ActionTrack) ---------- */
  async function people() { if (S.people) return S.people; try { S.people = await call("kmr_tsk_people"); } catch (e) { S.people = { people: [], can_assign: false, me: { email: "" }, err: e.message }; } return S.people; }
  async function openPlan(code, m) {
    const c = K.find((x) => x[0] === code), i = S.months.indexOf(m), v = val(c, m, i), pl = (S.plan[code] || {})[m], P = await people(), box = $("#plan");
    const gap = c[4] === "hi" ? (tgt(c) - v) : (v - tgt(c));
    box.hidden = false;
    box.innerHTML = `<h2 style="margin:0 0 4px;color:#991b1b">Action plan needed · ${esc(c[2])} · ${mlab(m)}</h2><p class="note">Actual <b>${fv(v)} ${esc(c[3])}</b> against target <b>${tgt(c)} ${esc(c[3])}</b> (${c[4] === "hi" ? "higher is better" : "lower is better"}). <b>KPI gap: ${fv(gap)} ${esc(c[3])}</b>. Standards: ${esc(c[7])}.</p>` +
      (pl ? `<p>Action plan is in ActionTrack as <b>${esc(pl.no || "")}</b> · owner ${esc(pl.owner || "")} · due ${esc(pl.due || "")}.<br>${esc(pl.action || "")}</p><button class="btn" id="pl-open">Open ActionTrack</button> <button class="btn o" id="pl-x">Close</button>` :
      `<div class="mgrid"><label class="wide">Root cause (why was the target missed?)<textarea id="pl-rc" rows="2"></textarea></label><label class="wide">Action to bring the KPI back to target<textarea id="pl-ac" rows="2"></textarea></label>
      <label>Owner${P.can_assign && P.people.length ? `<select id="pl-ow">${P.people.map((p) => `<option value="${esc(p.email)}"${P.me && p.email === P.me.email ? " selected" : ""}>${esc(p.name)}</option>`).join("")}</select>` : `<input id="pl-ow" value="${esc((P.me && P.me.email) || "me")}" disabled>`}</label>
      <label>Due date<input id="pl-du" type="date"></label><label>Priority<select id="pl-pr"><option>normal</option><option>high</option><option>urgent</option><option>low</option></select></label></div>
      <p style="margin:8px 0 0"><button class="btn" id="pl-go">Create in ActionTrack</button> <button class="btn o" id="pl-x">Close</button></p>`);
    box.scrollIntoView({ block: "nearest" });
    $("#pl-x").onclick = () => (box.hidden = true);
    if ($("#pl-open")) $("#pl-open").onclick = () => (location.href = QP.appHref("tsk", { hash: "go=mine" }));
    if ($("#pl-go")) $("#pl-go").onclick = async () => {
      const ac = $("#pl-ac").value.trim(), rc = $("#pl-rc").value.trim(), du = $("#pl-du").value, ow = $("#pl-ow").value;
      if (!ac || !du) { say("Write the action and pick a due date."); return; }
      const title = "KPI gap: " + c[2] + " " + mlab(m) + " (actual " + fv(v) + " vs target " + tgt(c) + " " + c[3] + ")";
      try {
        let r; const detail = "KPI: " + c[2] + "\nMonth: " + mlab(m) + "\nActual " + fv(v) + " " + c[3] + ", target " + tgt(c) + " " + c[3] + ", KPI gap " + fv(gap) + " " + c[3] + "\nRoot cause: " + (rc || "-") + "\nAction: " + ac + "\nStandards: " + c[7];
        if (QP.DEMO) r = { no: "T-DEMO-" + (Object.keys(S.plan).length + 1) };
        else r = await call("kmr_tsk_save", { p: { title, detail, assignee: ow, priority: $("#pl-pr").value, due: du, tags: "KPI", source_app: "kpi", source_ref: c[0] + " " + m, source_label: "KPI Tracker", source_url: QP.appHref("kpi", { hash: "go=plans" }), source_key: "kpi-" + c[0] + "-" + m } });
        (S.plan[c[0]] = S.plan[c[0]] || {})[m] = { no: r.no, id: r.id || null, action: ac, root: rc, owner: ow, due: du, gap: fv(gap) };
        await save("Action plan " + (r.no || "") + " created for " + c[2] + " " + m); say("Created in ActionTrack as " + (r.no || "a task") + ".", true); box.hidden = true; refresh();
      } catch (er) { say(er.message); }
    };
  }
  /* ---------- Action plans list ---------- */
  async function drawPlans() {
    const rows = []; K.forEach((c) => S.months.forEach((m, i) => { const v = val(c, m, i); if (state(c, v) === "bad") rows.push([c, m, v]); }));
    const st = {};
    if (!QP.DEMO) for (const [c, m] of rows) { const pl = (S.plan[c[0]] || {})[m]; if (pl && pl.id && !st[pl.id]) { try { const t = await call("kmr_tsk_get", { p_id: pl.id, p: { today: new Date().toISOString().slice(0, 10) } }); st[pl.id] = (t && (t.status || (t.task && t.task.status))) || "linked"; } catch (e) { st[pl.id] = "linked"; } } }
    $("#plans").innerHTML = `<div class="card" style="padding:14px"><h2 style="margin:0 0 4px">Action plans for targets not achieved</h2><p class="note">Every red month of the KPI table with its action plan. Plans are tasks in ActionTrack: <a href="${QP.appHref("tsk", { hash: "go=mine" })}">open ActionTrack</a>.</p>
    <div class="sc" style="max-height:72vh"><table class="plt"><thead><tr><th>Sl no</th><th>KPI</th><th>Month</th><th class="n">Actual</th><th class="n">Target</th><th class="n">KPI gap</th><th>Standards</th><th>ActionTrack task</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(([c, m, v], i) => { const pl = (S.plan[c[0]] || {})[m], gap = c[4] === "hi" ? tgt(c) - v : v - tgt(c);
      return `<tr><td>${i + 1}</td><td><b>${esc(c[2])}</b></td><td>${mlab(m)}</td><td class="n">${fv(v)} ${esc(c[3])}</td><td class="n">${tgt(c)}</td><td class="n" style="color:#991b1b"><b>${fv(gap)}</b></td><td style="font-size:12px">${esc(c[7])}</td><td>${pl ? esc(pl.no || "") + " · " + esc(pl.owner || "") + " · due " + esc(pl.due || "") : '<span class="tag tr">Action plan needed</span>'}</td><td>${pl ? esc(pl.id ? st[pl.id] || "" : "created") : ""}</td><td><button class="btn o" data-pc="${c[0]}" data-pm="${m}">${pl ? "View" : "Plan"}</button></td></tr>`; }).join("") || '<tr><td colspan="10">No target missed in these 12 months.</td></tr>'}</tbody></table></div></div>`;
  }
  /* ---------- presentation ---------- */
  let P = 0;
  const slideOf = (title, std, inner) => `<section class="slide card"><h2>${title}</h2><div class="std">Standards: ${std}</div>${inner}</section>`;
  function buildSlides() {
    const t = stat(), rows = []; K.forEach((c) => S.months.forEach((m, i) => { const v = val(c, m, i); if (state(c, v) === "bad") rows.push([c, m, v]); }));
    const sub = (g) => { const keep = K; return tableHtml(true).replace(/<tr class="g">.*?<\/tr>/gs, (x) => x); };
    const tb = tableHtml(true);
    const half = (g) => { const d = document.createElement("div"); d.innerHTML = tb; const trs = [...d.querySelectorAll("tbody tr")]; let on = false, out = ""; trs.forEach((tr) => { if (tr.classList.contains("g")) on = tr.textContent.startsWith(g === "C" ? "Customer" : "Internal"); if (on) out += tr.outerHTML; }); const th = d.querySelector("thead").outerHTML; return `<div class="sc"><table class="kt" style="width:100%">${th}<tbody>${out}</tbody></table></div>`; };
    $("#app2") && $("#app2").remove();
    const host = document.createElement("div"); host.id = "app2"; host.className = "nopres-hide";
    host.innerHTML = slideOf("KPI summary · " + mlab(S.months[0]) + " to " + mlab(S.months[11]), "ISO 9001 9.1.1, 9.1.3, 9.3.2 · IATF 16949 9.1.1.1, 9.1.2.1, 9.1.3.1, 9.3.2.1", `<div class="kpis"><div class="kpi" style="--c:var(--g)"><span>Months on target</span><b>${t.ok}</b></div><div class="kpi" style="--c:var(--r)"><span>Targets missed</span><b>${t.bad}</b></div><div class="kpi" style="--c:var(--a)"><span>Missed without action plan</span><b>${t.np}</b></div><div class="kpi" style="--c:var(--b2)"><span>KPIs tracked</span><b>${K.length}</b></div></div>`) +
      slideOf("Customer satisfaction KPIs", "IATF 16949 9.1.2.1, 9.3.2.1 f, i · ISO 9001 9.1.2 · VDA 6.3 P7", half("C")) +
      slideOf("Internal performance KPIs", "IATF 16949 9.1.1.1, 5.1.1.2, 9.3.2.1 b, c, g · VDA 6.3 P6", half("I")) +
      slideOf("Targets not achieved and action plans", "ISO 9001 10.2, 9.3.3 · IATF 16949 9.3.3.1, 10.2.3", `<div class="sc"><table class="plt"><thead><tr><th>Sl no</th><th>KPI gap (KPI · month)</th><th class="n">Actual</th><th class="n">Target</th><th>Action plan</th></tr></thead><tbody>${rows.map(([c, m, v], i) => { const pl = (S.plan[c[0]] || {})[m]; return `<tr><td>${i + 1}</td><td><b>${esc(c[2])}</b> · ${mlab(m)}</td><td class="n">${fv(v)}</td><td class="n">${tgt(c)}</td><td>${pl ? esc(pl.no || "") + " · " + esc(pl.action || "") + " · " + esc(pl.owner || "") + " · due " + esc(pl.due || "") : '<span class="tag tr">Action plan needed</span>'}</td></tr>`; }).join("") || '<tr><td colspan="5">No target missed.</td></tr>'}</tbody></table></div>`);
    $("main").appendChild(host);
  }
  function show(i) { const sl = [...document.querySelectorAll("#app2 .slide")]; if (!sl.length) return; P = Math.max(0, Math.min(sl.length - 1, i)); sl.forEach((s, k) => s.classList.toggle("cur", k === P)); $("#pno").textContent = (P + 1) + " / " + sl.length; }
  function present() { buildSlides(); document.body.classList.add("pres"); show(0); if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); }
  function unpresent() { document.body.classList.remove("pres"); const a = $("#app2"); if (a) a.remove(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement) unpresent(); });
  document.addEventListener("keydown", (e) => { if (!document.body.classList.contains("pres")) return; if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); show(P + 1); } if (["ArrowLeft", "PageUp"].includes(e.key)) show(P - 1); if (e.key === "Escape") unpresent(); });

  /* ---------- tabs ---------- */
  let T = "";
  function refresh() { drawKpi(); if (T === "plans") drawPlans(); }
  async function tab(t) {
    if (t === "pres") { await tab("kpi"); present(); return; }
    T = t; document.querySelectorAll("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.t === t));
    $("#stdhost").hidden = t !== "std"; $("#kpi").hidden = t !== "kpi"; $("#plans").hidden = t !== "plans"; if (t === "std") $("#plan").hidden = true;
    if (t === "std") { const h = $("#stdhost"); if (!h.dataset.d && window.KMRStd) { KMRStd.draw(h, "kpi"); h.dataset.d = 1; } }
    if (t === "kpi") drawKpi();
    if (t === "plans") await drawPlans();
    try { history.replaceState(null, "", "#go=" + t); } catch (e) {}
  }
  (async () => {
    try {
      if (!(await QP.init("kpi"))) return;
      const mob = matchMedia("(max-width: 820px)").matches; $("#home").href = mob ? "/it/m.html?co=" + encodeURIComponent(QP.slug) : "/it/app/" + encodeURIComponent(QP.slug);
      $("#to").value = new Date().toISOString().slice(0, 7);
      $("#ref").textContent = "KPI-" + new Date().toISOString().slice(0, 7).replace("-", "") + "-ALL";
      document.querySelectorAll("#tabs a").forEach((a) => (a.onclick = () => tab(a.dataset.t)));
      $("#reload").onclick = async () => { try { await loadAll(); refresh(); } catch (e) { say(e.message); } };
      $("#save").onclick = async () => { try { await save(); say("Saved. Every change is kept in the permanent history.", true); drawKpi(); } catch (e) { say(e.message); } };
      document.addEventListener("input", onInput);
      document.addEventListener("click", (e) => { const td = e.target.closest("td.bad"); if (td && !e.target.matches("input")) openPlan(td.dataset.c, td.dataset.m); const b = e.target.closest("[data-pc]"); if (b) openPlan(b.dataset.pc, b.dataset.pm); if (e.target.closest("#pexit")) unpresent(); if (e.target.closest("#pnext")) show(P + 1); if (e.target.closest("#pprev")) show(P - 1); });
      window.addEventListener("beforeunload", (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ""; } });
      await loadAll();
      tab(((location.hash.match(/go=(\w+)/) || [])[1]) || "std");
    } catch (e) { say(e.message); }
  })();
})();
