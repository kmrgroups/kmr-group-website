/* Organization Context and Contingency Plan - ONE entry screen.
   1 Scope and direction (ISO 9001 4.3)  2 Internal and external issues (4.1)  3 Interested parties (4.2)
   4 SWOT analysis and strategies (6.1)  5 Risks and contingency plans (6.1, IATF 16949 6.1.2.1 to 6.1.2.3)
   Live facts come from kmr_cpl_data (maintenance, calibration, 8D, HRM, goods receipts, customers).
   Saved in console.qms_records (app cpl, kind ctx) with a permanent history. Statements are summaries, not the standard's text. */
(function () {
  "use strict";
  const { $, esc, say, call } = QP;
  const TYPES = ["External · Political / legal", "External · Economic / market", "External · Customer", "External · Supplier / supply chain", "External · Technology", "External · Social / environment", "Internal · People / skills", "Internal · Machines / technology", "Internal · Processes / quality", "Internal · Finance", "Internal · Culture / knowledge"];
  const EFFECT = ["Opportunity", "Risk", "Both"];
  const PARTIES = [["Customers", "On-time delivery, quality, price, traceability, customer-specific requirements", "Scorecards, complaints, audits"], ["Employees", "Safe workplace, fair pay, training, job security", "Attendance, safety incidents, feedback"], ["External providers (suppliers)", "Clear orders, timely payment, long-term business", "Supplier performance, payment ageing"], ["Owners / top management", "Profit, growth, compliance, reputation", "Management review, financial results"], ["Statutory and regulatory bodies", "Compliance with labour, tax, environment, safety laws", "Audits, returns, licences"], ["Certification body", "Conformity with ISO 9001 and IATF 16949, closed findings", "Audit reports, finding closure"], ["Banks and lenders", "Repayment, financial discipline", "Financial reports"], ["Local community", "Safe, clean operation, local employment", "Complaints, incidents"]];
  const SCEN = [["equip", "Key equipment failure", "mnt"], ["supply", "Interruption of external supply", "dcg"], ["quality", "Measuring equipment and calibration failure", "calib"], ["disaster", "Natural disaster (flood, storm, earthquake)", ""], ["fire", "Fire", ""], ["utility", "Utility interruption (power, water, air)", ""], ["cyber", "Cyber attack, IT failure and data loss", ""], ["labour", "Labour shortage (strike, absenteeism, key people)", "hrms"], ["field", "Field returns and customer complaints", "d8"]];
  const SW = [["S", "Strengths (internal, helpful)"], ["W", "Weaknesses (internal, harmful)"], ["O", "Opportunities (external, helpful)"], ["T", "Threats (external, harmful)"]];
  const STRAT = ["SO: use strengths to take opportunities", "WO: fix weaknesses to take opportunities", "ST: use strengths against threats", "WT: reduce weaknesses and avoid threats"];
  const D0 = () => ({ scope: "", direction: "", issues: TYPES.slice(0, 11).map((t) => ({ type: t, issue: "", effect: "Risk", monitor: "" })), parties: PARTIES.map((p) => ({ party: p[0], needs: p[1], monitor: p[2] })), swot: { S: "", W: "", O: "", T: "" }, strat: [], risks: SCEN.map((s) => ({ key: s[0], name: s[1], app: s[2], L: 0, S: 0, rec: "", resp: "", owner: "", last: "", next: "" })), approved_by: "", rev: "01", reviewed_on: "", next_review: "" });
  let X = D0(), D = null, id = null, dirty = false, ppl = null;
  const rate = (r) => (r.L || 0) * (r.S || 0), band = (v) => (v >= 15 ? ["High", "rh"] : v >= 8 ? ["Medium", "rm"] : v > 0 ? ["Low", "rl"] : ["Not rated", "rl"]);
  const demoD = () => ({ machines: [{ m: "VMC-04", n: "VMC 04", c: 6, h: 41.5 }], bd_open: 1, pm_overdue: 2, pm_plans: 24, cal_overdue: 3, cal_total: 120, cmp_open: 4, cmp_late: 1, staff: 120, customers: ["Sample customer A", "Sample customer B"], suppliers: [{ n: "Sample Forgings", c: 40 }, { n: "Sample Heat Treaters", c: 33 }] });
  const lnk = (c, l) => (c ? ` <a href="${QP.appHref(c, {})}">${l}</a>` : "");
  const sel = (o, v, cls, extra) => `<select class="${cls}" ${extra || ""}>${o.map((x) => `<option${x === v ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>`;

  function liveOf(k) {
    const d = D || {};
    if (k === "equip") return `Breakdowns (12 months): ${(d.machines || []).map((m) => esc(m.n || m.m) + " " + m.c + "× " + m.h + " h").join("; ") || "none"}; open now ${d.bd_open ?? "-"}; preventive maintenance overdue ${d.pm_overdue ?? "-"} of ${d.pm_plans ?? "-"}.`;
    if (k === "supply") return "Main suppliers: " + ((d.suppliers || []).map((s) => esc(s.n) + " (" + s.c + ")").join(", ") || "none") + ".";
    if (k === "quality") return `Instruments overdue for calibration: ${d.cal_overdue ?? "-"} of ${d.cal_total ?? "-"}.`;
    if (k === "labour") return `Active employees: ${d.staff ?? "-"}.`;
    if (k === "field") return `Open customer complaints: ${d.cmp_open ?? "-"} (${d.cmp_late ?? "-"} past due).`;
    return "";
  }
  const thead = (cols) => `<thead><tr>${cols.map((c) => `<th${c[1] ? ` style="width:${c[1]}"` : ""}>${c[0]}</th>`).join("")}</tr></thead>`;
  const rm = '<button class="btn o rmv" title="Remove this row">✕</button>';

  function draw() {
    const td = new Date().toISOString().slice(0, 10), hi = X.risks.filter((r) => rate(r) >= 15).length, nt = X.risks.filter((r) => !r.last).length, ov = X.risks.filter((r) => r.next && r.next < td).length;
    const ta = (cls, v, i) => `<textarea class="${cls}" data-i="${i}" rows="1">${esc(v || "")}</textarea>`;
    $("#plansv").innerHTML = `<div class="card ctx" style="padding:14px">
    <div class="bar" style="margin-bottom:6px"><b style="font-size:16px">Organization context and contingency plan</b><span style="flex:1"></span><button class="btn" id="save">Save</button><button class="btn o" onclick="window.print()">Print / PDF</button></div>
    <p class="note">Fill this one screen top to bottom, then press <b>Save</b>. It is an input to the management review (changes in issues, risks and opportunities). ${dirty ? '<span class="tag ta">unsaved changes</span>' : ""}</p>
    <div class="mgrid"><label>Reviewed on<input type="date" id="rvd" value="${esc(X.reviewed_on)}"></label><label>Next review<input type="date" id="nrv" value="${esc(X.next_review)}"></label><label>Approved by (top management)<input id="apr" value="${esc(X.approved_by)}"></label><label>Revision<input id="rvn" value="${esc(X.rev)}"></label></div>

    <h2>1 · Scope and direction <span class="note" style="font-weight:400">(ISO 9001 4.3, IATF 16949 4.3.1)</span></h2>
    <div class="mgrid"><label class="wide">Scope of the quality management system (products, processes, sites, exclusions)<textarea id="scope" rows="2">${esc(X.scope)}</textarea></label><label class="wide">Strategic direction of the organization (where we want to be, in a few lines)<textarea id="dirn" rows="2">${esc(X.direction)}</textarea></label></div>

    <h2>2 · Internal and external issues <span class="note" style="font-weight:400">(ISO 9001 4.1)</span></h2>
    <div class="sc" style="max-height:none"><table style="table-layout:fixed;width:100%">${thead([["Sl no", "46px"], ["Type", "230px"], ["Issue (what is happening or may happen)"], ["Effect", "120px"], ["How it is monitored", "24%"], ["", "40px"]])}<tbody>${X.issues.map((r, i) => `<tr data-k="issues" data-i="${i}"><td>${i + 1}</td><td>${sel(TYPES, r.type, "f", 'data-f="type"')}</td><td>${ta("f", r.issue, i).replace('class="f"', 'class="f" data-f="issue"')}</td><td>${sel(EFFECT, r.effect, "f", 'data-f="effect"')}</td><td>${ta("f", r.monitor, i).replace('class="f"', 'class="f" data-f="monitor"')}</td><td>${rm}</td></tr>`).join("")}</tbody></table></div><button class="btn o add" data-k="issues">+ Add issue</button>

    <h2>3 · Interested parties and their needs <span class="note" style="font-weight:400">(ISO 9001 4.2)</span></h2>
    <div class="live"><b>From the apps:</b> customers: ${((D || {}).customers || []).map(esc).join(", ") || "none found"} · main suppliers: ${((D || {}).suppliers || []).map((s) => esc(s.n)).join(", ") || "none"} · employees: ${(D || {}).staff ?? "-"}.</div>
    <div class="sc" style="max-height:none"><table style="table-layout:fixed;width:100%">${thead([["Sl no", "46px"], ["Interested party", "220px"], ["Needs and expectations (requirements we must meet)"], ["How it is monitored", "26%"], ["", "40px"]])}<tbody>${X.parties.map((r, i) => `<tr data-k="parties" data-i="${i}"><td>${i + 1}</td><td><input class="f" data-f="party" value="${esc(r.party)}" style="width:100%"></td><td>${ta("f", r.needs, i).replace('class="f"', 'class="f" data-f="needs"')}</td><td>${ta("f", r.monitor, i).replace('class="f"', 'class="f" data-f="monitor"')}</td><td>${rm}</td></tr>`).join("")}</tbody></table></div><button class="btn o add" data-k="parties">+ Add party</button>

    <h2>4 · SWOT analysis and strategies <span class="note" style="font-weight:400">(ISO 9001 6.1.1; one point on each line)</span></h2>
    <div class="sw">${SW.map(([k, l]) => `<div style="border-color:${k === "S" || k === "O" ? "#16a34a" : "#dc2626"}"><b>${l}</b><textarea class="swt" data-sw="${k}" rows="5">${esc(X.swot[k])}</textarea></div>`).join("")}</div>
    <div class="sc" style="max-height:none;margin-top:8px"><table style="table-layout:fixed;width:100%">${thead([["Sl no", "46px"], ["Type", "250px"], ["Strategy / action", ""], ["Owner", "130px"], ["Due", "130px"], ["", "150px"]])}<tbody>${X.strat.map((r, i) => `<tr data-k="strat" data-i="${i}"><td>${i + 1}</td><td>${sel(STRAT, r.type, "f", 'data-f="type"')}</td><td>${ta("f", r.action, i).replace('class="f"', 'class="f" data-f="action"')}</td><td><input class="f" data-f="owner" value="${esc(r.owner || "")}" style="width:100%"></td><td><input class="f" data-f="due" type="date" value="${esc(r.due || "")}"></td><td><button class="btn o tsk" data-i="${i}">To ActionTrack</button> ${rm}</td></tr>`).join("") || '<tr><td colspan="6" style="color:#64748b">No strategy yet. Use + Add strategy.</td></tr>'}</tbody></table></div><button class="btn o add" data-k="strat">+ Add strategy</button>

    <h2>5 · Risks and contingency plans <span class="note" style="font-weight:400">(ISO 9001 6.1, IATF 16949 6.1.2.1 to 6.1.2.3)</span></h2>
    <div style="margin-bottom:6px"><span class="tag tr">${hi} high risk</span> <span class="tag ${nt ? "ta" : "tg"}">${nt} never tested</span> <span class="tag ${ov ? "tr" : "tg"}">${ov} review overdue</span> <span class="note">Risk = likelihood (1 to 5) × severity on customer supply (1 to 5): 15 and above high, 8 to 14 medium.</span></div>
    <div class="sc" style="max-height:none"><table style="table-layout:fixed;width:100%">${thead([["Sl no", "46px"], ["Scenario and live facts"], ["Likeli-hood", "76px"], ["Sever-ity", "76px"], ["Risk", "90px"], ["Contingency plan: trigger, response, alternate arrangement, who tells the customer", "30%"], ["Recovery (h)", "78px"], ["Owner", "110px"], ["Last test", "128px"], ["Next review", "128px"], ["", "40px"]])}<tbody>${X.risks.map((r, i) => { const v = rate(r), [bn, bc] = band(v), lf = liveOf(r.key); return `<tr data-k="risks" data-i="${i}"><td>${i + 1}</td><td><b>${esc(r.name)}</b>${lf ? `<div style="font-size:12px;color:#0369a1;margin-top:3px">${lf}${lnk(r.app, "Open app")}</div>` : ""}</td><td>${sel(["0", "1", "2", "3", "4", "5"], String(r.L || 0), "f", 'data-f="L"')}</td><td>${sel(["0", "1", "2", "3", "4", "5"], String(r.S || 0), "f", 'data-f="S"')}</td><td><span class="rt ${bc}">${bn}${v ? " " + v : ""}</span></td><td>${ta("f", r.resp, i).replace('class="f"', 'class="f" data-f="resp"')}</td><td><input class="f" data-f="rec" type="number" min="0" value="${esc(r.rec ?? "")}" style="width:100%"></td><td><input class="f" data-f="owner" value="${esc(r.owner || "")}" style="width:100%"></td><td><input class="f" data-f="last" type="date" value="${esc(r.last || "")}"></td><td><input class="f" data-f="next" type="date" value="${esc(r.next || "")}"></td><td>${r.custom ? rm : ""}</td></tr>`; }).join("")}</tbody></table></div><button class="btn o add" data-k="risks">+ Add scenario</button> <span class="note">Set the next review date, then <button class="btn o" id="rtask">schedule all tests in ActionTrack</button></span></div>`;
    document.querySelectorAll("#plansv textarea").forEach((t) => { const f = () => { t.style.height = "auto"; t.style.height = Math.max(34, t.scrollHeight) + "px"; }; f(); t.oninput = f; });
  }
  function grab() {
    if (!$("#scope")) return;
    X.scope = $("#scope").value.trim(); X.direction = $("#dirn").value.trim(); X.reviewed_on = $("#rvd").value; X.next_review = $("#nrv").value; X.approved_by = $("#apr").value.trim(); X.rev = $("#rvn").value.trim() || "01";
    document.querySelectorAll(".swt").forEach((t) => (X.swot[t.dataset.sw] = t.value.trim()));
    document.querySelectorAll("#plansv tr[data-k]").forEach((tr) => { const r = X[tr.dataset.k][+tr.dataset.i]; tr.querySelectorAll("[data-f]").forEach((e) => { const k = e.dataset.f; r[k] = k === "L" || k === "S" ? +e.value : e.type === "number" ? (e.value === "" ? "" : +e.value) : e.value.trim(); }); });
  }
  async function load() {
    try { D = QP.DEMO ? demoD() : await call("kmr_cpl_data"); } catch (e) { say(e.message); D = {}; }
    if (!QP.DEMO) { const rows = (await call("kmr_qms_list", { p_app: "cpl", p_kind: "ctx" })) || [], r = rows[0]; if (r) { id = r.id; const d = r.data || {}, b = D0(); X = Object.assign(b, d); X.swot = Object.assign(b.swot, d.swot || {}); } }
    SCEN.forEach((s) => { if (!X.risks.some((r) => r.key === s[0])) X.risks.push({ key: s[0], name: s[1], app: s[2], L: 0, S: 0 }); }); X.risks.forEach((r) => { const s = SCEN.find((q) => q[0] === r.key); if (s) r.app = s[2]; else r.custom = true; });
  }
  async function save(why) { grab(); if (QP.DEMO) { dirty = false; say("Saved for this sample view only."); draw(); return; } const r = await call("kmr_qms_save", { p_app: "cpl", p_kind: "ctx", p: { id, ref: "CTX-SET", data: X, why: why || "Organization context updated" } }); id = id || (r && r.id); dirty = false; draw(); say("Saved. Every change is kept in the permanent history.", true); }
  async function mkTask(o) {
    if (QP.DEMO) return { no: "T-DEMO-1" };
    if (!ppl) ppl = await call("kmr_tsk_people");
    return call("kmr_tsk_save", { p: Object.assign({ assignee: (ppl.me && ppl.me.email) || "", tags: "Context", source_app: "cpl", source_label: "Organization Context", source_url: QP.appHref("cpl", { hash: "go=plans" }) }, o) });
  }
  const blank = { issues: () => ({ type: TYPES[0], issue: "", effect: "Risk", monitor: "" }), parties: () => ({ party: "", needs: "", monitor: "" }), strat: () => ({ type: STRAT[0], action: "", owner: "", due: "" }), risks: () => ({ key: "x" + Date.now(), name: prompt("Name of the new scenario:") || "", L: 0, S: 0, custom: true }) };
  const hasText = (r) => Object.entries(r).some(([k, v]) => !["type", "effect", "key", "L", "S", "custom", "app"].includes(k) && v);

  /* presentation */
  let P = 0;
  const slide = (t, std, inner) => `<section class="slide card"><h2>${t}</h2><div class="std">Standards: ${std}</div>${inner}</section>`;
  const tb = (cols, rows) => `<div class="sc"><table>${thead(cols.map((c) => [c]))}<tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  function build() {
    grab(); const h = document.createElement("div"); h.id = "app2";
    h.innerHTML = slide("Scope and direction", "ISO 9001 4.3, 4.4 · IATF 16949 4.3.1", `<p><b>Scope:</b> ${esc(X.scope) || "-"}</p><p><b>Direction:</b> ${esc(X.direction) || "-"}</p><p>Reviewed ${esc(X.reviewed_on) || "-"} · next review ${esc(X.next_review) || "-"} · approved by ${esc(X.approved_by) || "-"} · revision ${esc(X.rev)}</p>`) +
      slide("Internal and external issues", "ISO 9001 4.1, 9.3.2 b", tb(["Sl no", "Type", "Issue", "Effect", "Monitored by"], X.issues.filter((r) => r.issue).map((r) => [esc(r.type), esc(r.issue), esc(r.effect), esc(r.monitor)]))) +
      slide("Interested parties and their needs", "ISO 9001 4.2", tb(["Sl no", "Party", "Needs and expectations", "Monitored by"], X.parties.map((r) => [esc(r.party), esc(r.needs), esc(r.monitor)]))) +
      slide("SWOT analysis and strategies", "ISO 9001 6.1.1, 6.1.2 · IATF 16949 6.1.2.2", `<div class="sw" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${SW.map(([k, l]) => `<div><b>${l}</b><div style="white-space:pre-line;font-size:13px">${esc(X.swot[k]) || "-"}</div></div>`).join("")}</div>` + tb(["Sl no", "Strategy type", "Action", "Owner", "Due"], X.strat.map((r) => [esc(r.type), esc(r.action), esc(r.owner), esc(r.due)]))) +
      slide("Risks and contingency plans", "ISO 9001 6.1 · IATF 16949 6.1.2.1, 6.1.2.3 · VDA 6.3 P5, P6", tb(["Sl no", "Scenario", "Risk", "Recovery (h)", "Owner", "Last test", "Next review / KPI gap"], X.risks.map((r) => { const v = rate(r), [bn, bc] = band(v); return [esc(r.name), `<span class="rt ${bc}">${bn}${v ? " " + v : ""}</span>`, esc(r.rec ?? ""), esc(r.owner || ""), esc(r.last || "never tested"), r.next ? esc(r.next) : '<span class="tag tr">Review date not set</span>']; })));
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
      document.addEventListener("input", (e) => { if (e.target.closest("#plansv")) dirty = true; });
      document.addEventListener("change", (e) => { if (e.target.matches('#plansv [data-f="L"],#plansv [data-f="S"]')) { grab(); draw(); } });
      document.addEventListener("click", async (e) => {
        if (e.target.closest("#pexit")) unpresent(); if (e.target.closest("#pnext")) show(P + 1); if (e.target.closest("#pprev")) show(P - 1);
        if (e.target.id === "save") { try { await save(); } catch (er) { say(er.message); } return; }
        const a = e.target.closest(".add"); if (a) { grab(); const r = blank[a.dataset.k](); if (a.dataset.k === "risks" && !r.name.trim()) return; X[a.dataset.k].push(r); dirty = true; draw(); return; }
        const rv = e.target.closest(".rmv"); if (rv) { grab(); const tr = rv.closest("tr"), k = tr.dataset.k, r = X[k][+tr.dataset.i];
          if (hasText(r)) { if (!confirm("Remove this row?")) return; if (!confirm("Second warning: the row and its text will be removed when you press Save (the old text stays in the permanent history). Remove it?")) return; }
          X[k].splice(+tr.dataset.i, 1); dirty = true; draw(); return; }
        const tk = e.target.closest(".tsk"); if (tk) { grab(); const r = X.strat[+tk.dataset.i]; if (!r.action || !r.due) { say("Write the action and pick a due date first."); return; } try { const o = await mkTask({ title: "SWOT strategy: " + r.action.slice(0, 90), detail: r.type + "\n" + r.action + "\nStandard: ISO 9001 6.1", due: r.due, assignee: undefined, priority: "normal", source_ref: "swot-" + tk.dataset.i, source_key: "cpl-swot-" + r.action.slice(0, 40) + "-" + r.due }); say("Created in ActionTrack as " + (o.no || "a task") + ".", true); } catch (er) { say(er.message); } return; }
        if (e.target.id === "rtask") { grab(); let n = 0; try { for (const r of X.risks) { if (!r.next) continue; await mkTask({ title: "Contingency plan test / review: " + r.name, detail: "Test or review the contingency plan: " + r.name + "\nRisk " + (rate(r) || "not rated") + ", recovery target " + (r.rec || "-") + " h.\nStandard: IATF 16949 6.1.2.3.", due: r.next, priority: rate(r) >= 15 ? "high" : "normal", source_ref: r.key, source_key: "cpl-" + r.key + "-" + r.next }); n++; } say(n ? n + " test / review task(s) are in ActionTrack." : "Set the next review date on the scenarios first.", !!n); } catch (er) { say(er.message); } }
      });
      window.addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
      await load();
      tab(((location.hash.match(/go=(\w+)/) || [])[1]) || "std");
    } catch (e) { say(e.message); }
  })();
})();
