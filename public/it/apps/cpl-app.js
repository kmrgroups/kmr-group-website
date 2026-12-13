/* Contingency Plan - IATF 16949 6.1.2.3. One screen: live facts from the other apps, risk rating, and a plan for each scenario.
   Live facts: database function kmr_cpl_data (maintenance, calibration, 8D, HRM, goods receipts, customers).
   Saved in console.qms_records (app cpl, kind plan) with a permanent history. Statements are summaries, not the standard's text. */
(function () {
  "use strict";
  const { $, esc, say, call } = QP;
  // key, name, threat description, live-fact app code
  const LIB = [
    ["equip", "Key equipment failure", "Breakdown of key machines, tooling or gauges stops production.", "mnt"],
    ["supply", "Interruption of external supply (materials, job work, services)", "A key supplier cannot deliver on time.", "dcg"],
    ["quality", "Measuring equipment and calibration failure", "Instruments out of calibration or damaged, so parts cannot be released.", "calib"],
    ["disaster", "Natural disaster (flood, storm, earthquake)", "Recurring natural events damage plant, stock or access.", ""],
    ["fire", "Fire", "Fire in the plant, stores or electrical rooms.", ""],
    ["utility", "Utility interruption (power, water, compressed air)", "Loss of power or utilities stops machines.", ""],
    ["cyber", "Cyber attack, IT failure and data loss", "ERP, KMR apps, files or network are unavailable or corrupted.", ""],
    ["labour", "Labour shortage (strike, absenteeism, key people)", "Not enough trained operators or key people.", "hrms"],
    ["field", "Field returns and customer complaints", "Defective parts reach the customer and must be contained.", "d8"]];
  const STAT = ["Draft", "Approved", "Tested", "Needs review"];
  const FIELDS = [["trigger", "Trigger: when is this plan started?"], ["prevention", "Prevention: what is done to stop it happening?"], ["response", "Immediate response (first hours): who does what"], ["alternate", "Alternate arrangement (other machine, supplier, plant, job worker, manual mode)"], ["notify", "Customer notification: who is told, by whom, within how many hours"], ["resources", "Resources needed (people, stock, tools, money, contacts)"], ["test", "Test or drill done and result"]];
  const S = { sc: [], id: null, D: null, dirty: false, people: null, approved_by: "", rev: "01" };
  const rate = (x) => (x.L || 0) * (x.S || 0), band = (r) => (r >= 15 ? ["High", "rh"] : r >= 8 ? ["Medium", "rm"] : r > 0 ? ["Low", "rl"] : ["Not rated", "rl"]);
  const mk = (l) => ({ key: l[0], name: l[1], threat: l[2], app: l[3], L: 0, S: 0, status: "Draft" });
  const demoD = () => ({ machines: [{ m: "VMC-04", n: "VMC 04", c: 6, h: 41.5 }, { m: "CNC-02", n: "CNC 02", c: 4, h: 22 }], bd_open: 1, pm_overdue: 2, pm_plans: 24, cal_overdue: 3, cal_total: 120, cal_critical: [{ tag: "PG-6.5", name: "Plain Plug Gauge", next_due: "2026-11-02" }], cmp_open: 4, cmp_late: 1, staff: 120, customers: ["Sample customer A", "Sample customer B"], suppliers: [{ n: "Sample Forgings", c: 40, last: "2026-12-10" }, { n: "Sample Heat Treaters", c: 33, last: "2026-12-11" }] });
  const lnk = (code, label) => `<a href="${QP.appHref(code, {})}">${label}</a>`;

  function live(x) {
    const D = S.D || {}, L = [];
    if (x.key === "equip") L.push(`Breakdowns in the last 12 months: ${(D.machines || []).map((m) => esc(m.n || m.m) + " " + m.c + " times, " + m.h + " h").join("; ") || "none recorded"}. Open now: <b>${D.bd_open ?? "-"}</b>. Preventive maintenance overdue: <b>${D.pm_overdue ?? "-"}</b> of ${D.pm_plans ?? "-"} plans. ${lnk("mnt", "Open Maintenance")}`);
    if (x.key === "supply") L.push(`Main suppliers by goods receipts in the last 12 months: ${(D.suppliers || []).map((s) => esc(s.n) + " (" + s.c + ")").join(", ") || "none"}. Write an alternate source for each critical one. ${lnk("dcg", "Open Goods Receipt")}`);
    if (x.key === "quality") L.push(`Instruments overdue for calibration: <b>${D.cal_overdue ?? "-"}</b> of ${D.cal_total ?? "-"}. ${(D.cal_critical || []).map((c) => esc(c.tag) + " (due " + esc(c.next_due) + ")").join(", ")} ${lnk("calib", "Open Calibration Hub")}`);
    if (x.key === "labour") L.push(`Active employees: <b>${D.staff ?? "-"}</b>. ${lnk("hrms", "Open HRM")}`);
    if (x.key === "field") L.push(`Open customer complaints: <b>${D.cmp_open ?? "-"}</b>, past due: <b>${D.cmp_late ?? "-"}</b>. ${lnk("d8", "Open 8D Problem Solving")}`);
    if (x.key === "cyber") L.push("Keep backups of all app data; see the central backup plan. Write who restores what and how long it takes.");
    return L.length ? `<div class="live"><b>Live facts from the apps:</b> ${L.join("<br>")}</div>` : "";
  }
  function card(x, i) {
    const r = rate(x), [bn, bc] = band(r), due = x.next_review && x.next_review < new Date().toISOString().slice(0, 10);
    return `<details class="sc2" data-i="${i}" ${x.open !== false ? "open" : ""}><summary><span>${i + 1}.</span><span>${esc(x.name)}</span><span class="rt ${bc}">${bn}${r ? " " + r : ""}</span><span class="tag ${x.status === "Tested" || x.status === "Approved" ? "tg" : x.status === "Needs review" ? "tr" : "ta"}">${esc(x.status)}</span>${due ? '<span class="tag tr">review overdue</span>' : ""}</summary><div class="in">
      <p class="note" style="margin:0 0 8px">${esc(x.threat || "")}</p>${live(x)}
      <div class="mgrid">
        <label>Likelihood (1 rare to 5 very likely)<select data-f="L">${[0, 1, 2, 3, 4, 5].map((n) => `<option value="${n}"${n === x.L ? " selected" : ""}>${n || "Pick"}</option>`).join("")}</select></label>
        <label>Severity on customer supply (1 low to 5 severe)<select data-f="S">${[0, 1, 2, 3, 4, 5].map((n) => `<option value="${n}"${n === x.S ? " selected" : ""}>${n || "Pick"}</option>`).join("")}</select></label>
        <label>Recovery time target (hours)<input data-f="rec" type="number" min="0" value="${esc(x.rec ?? "")}"></label>
        <label>Responsible person<input data-f="owner" value="${esc(x.owner || "")}"></label>
        <label>Status<select data-f="status">${STAT.map((s) => `<option${s === x.status ? " selected" : ""}>${s}</option>`).join("")}</select></label>
        <label>Last tested on<input data-f="last_test" type="date" value="${esc(x.last_test || "")}"></label>
        <label>Next review / test due<input data-f="next_review" type="date" value="${esc(x.next_review || "")}"></label>
        ${FIELDS.map(([k, l]) => `<label class="wide">${esc(l)}<textarea data-f="${k}" rows="2">${esc(x[k] || "")}</textarea></label>`).join("")}
      </div><p style="margin:8px 0 0"><button class="btn o" data-act="task">Schedule the test / review in ActionTrack</button> <button class="btn o" data-act="del" style="color:#991b1b">Remove scenario</button></p></div></details>`;
  }
  function draw() {
    const D = S.D || {}, hi = S.sc.filter((x) => rate(x) >= 15).length, unr = S.sc.filter((x) => !rate(x)).length, ov = S.sc.filter((x) => x.next_review && x.next_review < new Date().toISOString().slice(0, 10)).length, nt = S.sc.filter((x) => !x.last_test).length;
    $("#plansv").innerHTML = `<div class="card" style="padding:14px"><div class="bar" style="margin-bottom:6px"><b style="font-size:16px">Contingency plans</b><span style="flex:1"></span><button class="btn o" id="add">+ Add scenario</button><button class="btn" id="save">Save plans</button><button class="btn o" onclick="window.print()">Print / PDF</button></div>
    <p class="note">One plan for each way production or supply to the customer can be interrupted. Rate the risk, write the response, and record the test. Open each scenario below to fill it in; then press <b>Save plans</b>. ${S.dirty ? '<span class="tag ta">unsaved changes</span>' : ""}</p>
    <div style="margin-bottom:8px"><span class="tag tr">${hi} high risk</span> <span class="tag ta">${unr} not rated</span> <span class="tag ${nt ? "ta" : "tg"}">${nt} never tested</span> <span class="tag ${ov ? "tr" : "tg"}">${ov} review overdue</span></div>
    <div class="live"><b>Customers to notify (from the apps):</b> ${(D.customers || []).map(esc).join(", ") || "none found"}. Customers must be told of any interruption that affects their supply, as set in each plan below.</div>
    <div class="sc" style="max-height:none"><table><thead><tr><th>Sl no</th><th>Scenario</th><th>Risk (likelihood x severity)</th><th class="n">Recovery (h)</th><th>Responsible</th><th>Last test</th><th>Next review</th><th>Status</th></tr></thead><tbody>${S.sc.map((x, i) => { const r = rate(x), [bn, bc] = band(r); return `<tr><td>${i + 1}</td><td><b>${esc(x.name)}</b></td><td><span class="rt ${bc}">${bn}${r ? " " + r : ""}</span></td><td class="n">${esc(x.rec ?? "")}</td><td>${esc(x.owner || "")}</td><td>${esc(x.last_test || "never")}</td><td>${esc(x.next_review || "")}</td><td>${esc(x.status)}</td></tr>`; }).join("")}</tbody></table></div>
    <div class="mgrid" style="margin:10px 0"><label>Approved by (top management)<input id="appr" value="${esc(S.approved_by)}"></label><label>Revision<input id="rev" value="${esc(S.rev)}" style="max-width:100px"></label></div>
    <div id="cards">${S.sc.map(card).join("")}</div></div>`;
  }
  function grab() { document.querySelectorAll("#cards details.sc2").forEach((d) => { const x = S.sc[+d.dataset.i]; x.open = d.open; d.querySelectorAll("[data-f]").forEach((e) => { const k = e.dataset.f; x[k] = ["L", "S"].includes(k) ? +e.value : e.type === "number" ? (e.value === "" ? "" : +e.value) : e.value.trim(); }); }); if ($("#appr")) { S.approved_by = $("#appr").value.trim(); S.rev = $("#rev").value.trim() || "01"; } }
  async function load() {
    try { S.D = QP.DEMO ? demoD() : await call("kmr_cpl_data"); } catch (e) { say(e.message); S.D = {}; }
    if (!QP.DEMO) { const rows = (await call("kmr_qms_list", { p_app: "cpl", p_kind: "plan" })) || [], r = rows[0]; if (r) { S.id = r.id; const d = r.data || {}; S.sc = d.sc || []; S.approved_by = d.approved_by || ""; S.rev = d.rev || "01"; } }
    LIB.forEach((l) => { if (!S.sc.some((x) => x.key === l[0])) S.sc.push(mk(l)); });
    S.sc.forEach((x) => { const l = LIB.find((q) => q[0] === x.key); if (l) { x.threat = x.threat || l[2]; x.app = l[3]; } });
  }
  async function save(why) { grab(); if (QP.DEMO) { S.dirty = false; say("Saved for this sample view only."); draw(); return; } const r = await call("kmr_qms_save", { p_app: "cpl", p_kind: "plan", p: { id: S.id, ref: "CPL-SET", data: { sc: S.sc, approved_by: S.approved_by, rev: S.rev }, why: why || "Contingency plans updated" } }); S.id = S.id || (r && r.id); S.dirty = false; draw(); say("Saved. Every change is kept in the permanent history.", true); }
  async function task(x) {
    if (!x.next_review) { say("Pick the next review / test date first."); return; }
    try {
      let r; if (QP.DEMO) r = { no: "T-DEMO-1" };
      else { if (!S.people) S.people = await call("kmr_tsk_people"); r = await call("kmr_tsk_save", { p: { title: "Contingency plan test / review: " + x.name, detail: "Test or review the contingency plan for: " + x.name + "\nRisk " + (rate(x) || "not rated") + ", recovery target " + (x.rec || "-") + " h.\nStandard: IATF 16949 6.1.2.3.", assignee: (S.people.me && S.people.me.email) || "", priority: rate(x) >= 15 ? "high" : "normal", due: x.next_review, tags: "Contingency", source_app: "cpl", source_ref: x.key, source_label: "Contingency Plan", source_url: QP.appHref("cpl", { hash: "go=plans" }), source_key: "cpl-" + x.key + "-" + x.next_review } }); }
      say("Created in ActionTrack as " + (r.no || "a task") + (r.existing ? " (already existed)." : "."), true);
    } catch (e) { say(e.message); }
  }
  /* presentation */
  let P = 0;
  const slide = (t, std, inner) => `<section class="slide card"><h2>${t}</h2><div class="std">Standards: ${std}</div>${inner}</section>`;
  function build() {
    grab(); const D = S.D || {}, td = new Date().toISOString().slice(0, 10);
    const rows = S.sc.map((x, i) => { const r = rate(x), [bn, bc] = band(r); return `<tr><td>${i + 1}</td><td><b>${esc(x.name)}</b></td><td><span class="rt ${bc}">${bn}${r ? " " + r : ""}</span></td><td class="n">${esc(x.rec ?? "")}</td><td>${esc(x.owner || "")}</td><td>${esc(x.last_test || "never")}</td><td>${esc(x.next_review || "")}</td></tr>`; }).join("");
    const h = document.createElement("div"); h.id = "app2";
    h.innerHTML = slide("Contingency plans · risk and readiness", "IATF 16949 6.1.2.1, 6.1.2.3 · ISO 9001 6.1", `<div class="sc"><table><thead><tr><th>Sl no</th><th>Scenario</th><th>Risk</th><th class="n">Recovery (h)</th><th>Responsible</th><th>Last test</th><th>Next review</th></tr></thead><tbody>${rows}</tbody></table></div>`) +
      slide("Live facts from the apps", "IATF 16949 6.1.2.3, 7.1.3.1 · ISO 9001 8.4.1 · VDA 6.3 P5, P6", `<div class="kpis"><div class="kpi" style="--c:var(--r)"><span>Open breakdowns</span><b>${D.bd_open ?? "-"}</b></div><div class="kpi" style="--c:var(--a)"><span>Preventive maintenance overdue</span><b>${D.pm_overdue ?? "-"}</b></div><div class="kpi" style="--c:var(--a)"><span>Instruments overdue for calibration</span><b>${D.cal_overdue ?? "-"}</b></div><div class="kpi" style="--c:var(--r)"><span>Open customer complaints</span><b>${D.cmp_open ?? "-"}</b></div><div class="kpi" style="--c:var(--b2)"><span>Active employees</span><b>${D.staff ?? "-"}</b></div></div><p><b>Main suppliers:</b> ${(D.suppliers || []).map((s) => esc(s.n)).join(", ")}</p><p><b>Customers to notify:</b> ${(D.customers || []).map(esc).join(", ")}</p>`) +
      slide("Tests and reviews due", "IATF 16949 6.1.2.3 · ISO 9001 9.3.2 e", `<div class="sc"><table><thead><tr><th>Sl no</th><th>Scenario</th><th>Last test</th><th>Next review</th><th>Action</th></tr></thead><tbody>${S.sc.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.name)}</td><td>${esc(x.last_test || "never")}</td><td>${esc(x.next_review || "")}</td><td>${!x.last_test ? '<span class="tag tr">Test needed (KPI gap: never tested)</span>' : x.next_review && x.next_review < td ? '<span class="tag tr">Review overdue</span>' : '<span class="tag tg">On plan</span>'}</td></tr>`).join("")}</tbody></table></div>`);
    const o = $("#app2"); if (o) o.remove(); $("main").appendChild(h);
  }
  function show(i) { const sl = [...document.querySelectorAll("#app2 .slide")]; if (!sl.length) return; P = Math.max(0, Math.min(sl.length - 1, i)); sl.forEach((s, k) => s.classList.toggle("cur", k === P)); $("#pno").textContent = (P + 1) + " / " + sl.length; }
  function present() { build(); document.body.classList.add("pres"); show(0); if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); }
  function unpresent() { document.body.classList.remove("pres"); const a = $("#app2"); if (a) a.remove(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement) unpresent(); });
  document.addEventListener("keydown", (e) => { if (!document.body.classList.contains("pres")) return; if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); show(P + 1); } if (["ArrowLeft", "PageUp"].includes(e.key)) show(P - 1); if (e.key === "Escape") unpresent(); });

  async function tab(t) {
    if (t === "pres") { await tab("plans"); present(); return; }
    document.querySelectorAll("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.t === t));
    $("#stdhost").hidden = t !== "std"; $("#plansv").hidden = t !== "plans";
    if (t === "std") { const h = $("#stdhost"); if (!h.dataset.d && window.KMRStd) { KMRStd.draw(h, "cpl"); h.dataset.d = 1; } }
    if (t === "plans") draw();
    try { history.replaceState(null, "", "#go=" + t); } catch (e) {}
  }
  (async () => {
    try {
      if (!(await QP.init("cpl"))) return;
      const mob = matchMedia("(max-width: 820px)").matches; $("#home").href = mob ? "/it/m.html?co=" + encodeURIComponent(QP.slug) : "/it/app/" + encodeURIComponent(QP.slug);
      $("#ref").textContent = "CPL-" + new Date().toISOString().slice(0, 7).replace("-", "") + "-ALL";
      document.querySelectorAll("#tabs a").forEach((a) => (a.onclick = () => tab(a.dataset.t)));
      document.addEventListener("input", (e) => { if (e.target.closest("#plansv")) S.dirty = true; });
      document.addEventListener("click", async (e) => {
        if (e.target.closest("#pexit")) unpresent(); if (e.target.closest("#pnext")) show(P + 1); if (e.target.closest("#pprev")) show(P - 1);
        if (e.target.id === "save") { try { await save(); } catch (er) { say(er.message); } }
        if (e.target.id === "add") { grab(); const n = prompt("Name of the new scenario:"); if (n && n.trim()) { S.sc.push({ key: "x" + Date.now(), name: n.trim(), threat: "", L: 0, S: 0, status: "Draft" }); S.dirty = true; draw(); } }
        const b = e.target.closest("[data-act]"); if (!b) return; grab(); const x = S.sc[+b.closest("details").dataset.i];
        if (b.dataset.act === "task") await task(x);
        if (b.dataset.act === "del") { if (!confirm("Remove the scenario '" + x.name + "'?")) return; if (!confirm("Second warning: remove '" + x.name + "' and all its plan text? The change is kept in the permanent history.")) return; const why = prompt("Reason for removing (at least 3 characters):"); if (!why || why.trim().length < 3) { say("A reason is needed."); return; } S.sc.splice(S.sc.indexOf(x), 1); try { await save("Removed scenario " + x.name + ": " + why.trim()); } catch (er) { say(er.message); } }
      });
      window.addEventListener("beforeunload", (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ""; } });
      await load();
      tab(((location.hash.match(/go=(\w+)/) || [])[1]) || "std");
    } catch (e) { say(e.message); }
  })();
})();
