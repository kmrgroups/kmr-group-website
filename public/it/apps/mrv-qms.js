/* Management Review - ONE entry screen: review details, every point of the standards (status + finding), and the actions.
   ISO 9001:2015 9.3.1-9.3.3 · IATF 16949:2016 9.3.1.1, 9.3.2.1 a-k, 9.3.3.1 · VDA 6.3 P2, P5, P6, P7.
   Statements are plain-word summaries, not the standards' own text. */
(function () {
  "use strict";
  const R = [
    ["ISO 9001","9.3.1","Top management reviews the quality system at planned intervals."],
    ["ISO 9001","9.3.1","The review checks the system is still suitable, adequate, effective and in line with the company direction."],
    ["ISO 9001","9.3.2 a","Status of actions from earlier management reviews is considered."],
    ["ISO 9001","9.3.2 b","Changes in external and internal issues that matter to the quality system are considered."],
    ["ISO 9001","9.3.2 c1","Customer satisfaction and feedback from interested parties."],
    ["ISO 9001","9.3.2 c2","Extent to which the quality objectives have been met."],
    ["ISO 9001","9.3.2 c3","Process performance and conformity of products and services.","qual"],
    ["ISO 9001","9.3.2 c4","Nonconformities and corrective actions."],
    ["ISO 9001","9.3.2 c5","Monitoring and measurement results."],
    ["ISO 9001","9.3.2 c6","Audit results."],
    ["ISO 9001","9.3.2 c7","Performance of external providers (suppliers)."],
    ["ISO 9001","9.3.2 d","Adequacy of resources.","res"],
    ["ISO 9001","9.3.2 e","Effectiveness of actions taken on risks and opportunities."],
    ["ISO 9001","9.3.2 f","Opportunities for improvement."],
    ["ISO 9001","9.3.3 a","Output: decisions on opportunities for improvement."],
    ["ISO 9001","9.3.3 b","Output: any need for changes to the quality system."],
    ["ISO 9001","9.3.3 c","Output: resource needs."],
    ["ISO 9001","9.3.3","Documented information is kept as evidence of the review results."],
    ["IATF 16949","9.3.1.1","Review is held at least once a year."],
    ["IATF 16949","9.3.1.1","Frequency is increased when risk to customer requirements, internal or external changes, or performance issues call for it."],
    ["IATF 16949","9.3.2.1 a","Cost of poor quality (internal and external failure cost).","qual"],
    ["IATF 16949","9.3.2.1 b","Measures of process effectiveness."],
    ["IATF 16949","9.3.2.1 c","Measures of process efficiency for product realization processes.","eff"],
    ["IATF 16949","9.3.2.1 d","Product conformance.","qual"],
    ["IATF 16949","9.3.2.1 e","Changes to the quality system and manufacturing feasibility assessments."],
    ["IATF 16949","9.3.2.1 f","Customer satisfaction against the objectives."],
    ["IATF 16949","9.3.2.1 g","Performance to maintenance objectives.","mnt"],
    ["IATF 16949","9.3.2.1 h","Warranty performance, where applicable."],
    ["IATF 16949","9.3.2.1 i","Customer scorecards and portals, where applicable."],
    ["IATF 16949","9.3.2.1 j","Potential field failures found by risk analysis such as FMEA."],
    ["IATF 16949","9.3.2.1 k","Actual field failures and their impact on safety or the environment."],
    ["IATF 16949","9.3.3.1","Action plan is made and carried out when customer performance targets are not met."],
    ["VDA 6.3","P2","Project management results (schedules, resources, change control) are looked at."],
    ["VDA 6.3","P5","Supplier management results (selection, monitoring, development) are looked at."],
    ["VDA 6.3","P6","Process analysis in production: process results, rejection, capability and monitoring.","eff"],
    ["VDA 6.3","P7","Customer care, customer satisfaction, service and field failure analysis."]];
  const ST = ["Not reviewed", "Conforming", "Partly", "Not conforming", "Not applicable"], TN = { "Not reviewed": "tn", Conforming: "tg", Partly: "ta", "Not conforming": "tr", "Not applicable": "tn" };
  const TYPES = ["Opportunity for improvement", "Change to the quality system", "Resource need", "Customer target action plan"], AST = ["Open", "In progress", "Done", "Effect checked"];
  const HEAD = [["review_date", "Review date", "date"], ["period", "Period reviewed", "text", "e.g. Dec-25 to Nov-26"], ["chair", "Chaired by (top management)", "text"], ["status", "Status", "sel", ["Planned", "Held", "Minutes issued", "Actions closed"]], ["next_review", "Next review planned on", "date"], ["approved_by", "Approved by", "text"]];
  const AREA = [["attendees", "Attendees (name and role)"], ["interval", "Why this review interval (at least once a year; more often by risk, changes or performance)"], ["conclusion", "Conclusion: is the quality system suitable, adequate, effective and in line with the company direction?"]];
  const k2 = (i) => "p" + String(i + 1).padStart(2, "0");

  window.MRVSCR = { async draw(el, opt) {
    opt = opt || {}; const esc = QP.esc, demo = QP.DEMO, say = QP.say, yr = new Date().getFullYear();
    let rows = [], cur = null, mem = []; // cur: draft {id, ref, h, c, a}
    const blank = () => ({ id: null, ref: "MR-" + yr + "-" + String(rows.length + 1).padStart(2, "0"), h: { status: "Planned" }, c: {}, a: [] });
    const load = async () => { rows = demo ? mem : (await QP.call("kmr_qms_list", { p_app: "mrv", p_kind: "review2" })) || []; };
    try { await load(); } catch (e) { say(e.message); }
    const pick = (id) => { const r = rows.find((x) => x.id === id); if (!r) return blank(); const d = r.data || {}; return { id: r.id, ref: r.ref, h: d.h || {}, c: d.c || {}, a: (d.a || []).map((x) => Object.assign({}, x)) }; };
    cur = rows.length ? pick(rows[rows.length - 1].id) : blank();
    const sel = (opts, v, cls) => `<select class="${cls}">${opts.map((o) => `<option${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    const draw = () => {
      const hints = (opt.hints && opt.hints()) || {};
      const n = (s) => R.filter((r, i) => ((cur.c[k2(i)] || {}).status || "Not reviewed") === s).length;
      const last = rows.map((r) => (r.data && r.data.h && r.data.h.review_date) || "").filter(Boolean).sort().pop(), days = last ? Math.floor((Date.now() - new Date(last)) / 864e5) : null;
      const open = cur.a.filter((x) => x.status !== "Done" && x.status !== "Effect checked"), t = new Date().toISOString().slice(0, 10);
      el.innerHTML = `<div class="card mrv" style="padding:14px">
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px">
        <b style="font-size:16px">Management review</b>
        <select id="mrsel">${rows.map((r) => `<option value="${r.id}"${r.id === cur.id ? " selected" : ""}>${esc(r.ref)} · ${esc((r.data && r.data.h && r.data.h.review_date) || "no date")}</option>`).join("")}${cur.id ? "" : `<option selected>${esc(cur.ref)} (new)</option>`}</select>
        <button class="btn o" id="mrnew">+ New review</button><span style="flex:1"></span>
        <button class="btn" id="mrsave">Save review</button><button class="btn o" onclick="window.print()">Print / PDF</button>${cur.id ? '<button class="btn o" id="mrdel" style="color:#991b1b">Delete</button>' : ""}
      </div>
      <p class="note" style="margin:0 0 8px">Enter everything for one review on this screen, top to bottom, then press <b>Save review</b>. Reference <b>${esc(cur.ref)}</b> · Report format F-MR-REV-01 Rev 01. ${days == null || days > 365 ? '<span class="tag tr">review due: at least once a year</span>' : `<span class="tag tg">last review ${days} days ago</span>`}</p>
      <h2 style="font-size:15px;margin:10px 0 6px">1 · Review details</h2>
      <div class="mgrid">${HEAD.map(([k, l, ty, x]) => `<label>${esc(l)}${ty === "sel" ? sel(x, cur.h[k] || x[0], "hd") : `<input class="hd" type="${ty}" value="${esc(cur.h[k] || "")}" placeholder="${esc(x || "")}">`}</label>`).join("").replace(/class="hd"/g, (m, o) => m)}
      ${AREA.map(([k, l]) => `<label class="wide">${esc(l)}<textarea class="ha" data-k="${k}" rows="2">${esc(cur.h[k] || "")}</textarea></label>`).join("")}</div>
      <h2 style="font-size:15px;margin:14px 0 4px">2 · Every point of the standards <span class="note" style="font-weight:400">(ISO 9001 clause 9.3 · IATF 16949 clauses 9.3.1.1, 9.3.2.1, 9.3.3.1 · VDA 6.3)</span></h2>
      <div style="margin-bottom:6px">${ST.map((s) => `<span class="tag ${TN[s]}">${s}: ${n(s)}</span>`).join(" ")}</div>
      <div class="sc" style="max-height:60vh"><table style="table-layout:fixed;width:100%"><colgroup><col style="width:46px"><col style="width:84px"><col style="width:84px"><col style="width:30%"><col style="width:18%"><col style="width:130px"><col></colgroup>
      <thead><tr><th>Sl no</th><th>Standard</th><th>Clause</th><th>Requirement (summary)</th><th>Live figure from the apps</th><th>Status</th><th>Finding / evidence</th></tr></thead><tbody>
      ${R.map((r, i) => { const x = cur.c[k2(i)] || {}; return `<tr data-i="${i}"><td>${i + 1}</td><td>${esc(r[0])}</td><td><b>${esc(r[1])}</b></td><td>${esc(r[2])}</td><td style="font-size:12.5px;color:#475569">${r[3] && hints[r[3]] ? hints[r[3]] : ""}</td><td>${sel(ST, x.status || "Not reviewed", "cs")}</td><td><textarea class="cf" rows="1" style="width:100%">${esc(x.finding || "")}</textarea></td></tr>`; }).join("")}</tbody></table></div>
      <h2 style="font-size:15px;margin:14px 0 4px">3 · Outputs and actions <span class="note" style="font-weight:400">(ISO 9.3.3, IATF 9.3.3.1) · ${open.length} open, ${open.filter((x) => x.due && x.due < t).length} late</span></h2>
      <div class="sc" style="max-height:50vh"><table style="table-layout:fixed;width:100%"><colgroup><col style="width:46px"><col style="width:190px"><col><col style="width:20%"><col style="width:120px"><col style="width:130px"><col style="width:130px"><col style="width:40px"></colgroup>
      <thead><tr><th>Sl no</th><th>Output type</th><th>Action</th><th>KPI gap it closes</th><th>Owner</th><th>Due date</th><th>Status</th><th></th></tr></thead><tbody>
      ${cur.a.map((x, i) => `<tr data-a="${i}"><td>${i + 1}</td><td>${sel(TYPES, x.type || TYPES[0], "at")}</td><td><textarea class="aa" rows="1" style="width:100%">${esc(x.action || "")}</textarea></td><td><textarea class="ag" rows="1" style="width:100%">${esc(x.gap || "")}</textarea></td><td><input class="ao" style="width:100%" value="${esc(x.owner || "")}"></td><td><input class="ad" type="date" value="${esc(x.due || "")}"></td><td>${sel(AST, x.status || "Open", "as")}</td><td><button class="btn o arm" title="Remove this row">✕</button></td></tr>`).join("") || '<tr><td colspan="8" style="color:#64748b">No actions yet. Use + Add action.</td></tr>'}</tbody></table></div>
      <button class="btn o" id="mradd" style="margin-top:8px">+ Add action</button></div>`;
      el.querySelectorAll("textarea.cf,textarea.aa,textarea.ag").forEach((t) => { const f = () => { t.style.height = "auto"; t.style.height = Math.max(34, t.scrollHeight) + "px"; }; f(); t.oninput = f; });
    };
    const grab = () => { // read the screen into cur
      const hd = el.querySelectorAll(".mgrid .hd"); HEAD.forEach(([k], i) => { cur.h[k] = hd[i].value.trim(); });
      el.querySelectorAll(".ha").forEach((t) => { cur.h[t.dataset.k] = t.value.trim(); });
      el.querySelectorAll("tr[data-i]").forEach((tr) => { const i = +tr.dataset.i, s = tr.querySelector(".cs").value, f = tr.querySelector(".cf").value.trim(); if (s !== "Not reviewed" || f) cur.c[k2(i)] = { status: s, finding: f }; else delete cur.c[k2(i)]; });
      cur.a = [...el.querySelectorAll("tr[data-a]")].map((tr) => ({ type: tr.querySelector(".at").value, action: tr.querySelector(".aa").value.trim(), gap: tr.querySelector(".ag").value.trim(), owner: tr.querySelector(".ao").value.trim(), due: tr.querySelector(".ad").value, status: tr.querySelector(".as").value }));
    };
    draw();
    el.onchange = (e) => { if (e.target.id === "mrsel") { grab(); cur = pick(e.target.value); draw(); } };
    el.onclick = async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.id === "mrnew") { cur = blank(); draw(); }
      if (b.id === "mradd") { grab(); cur.a.push({ type: TYPES[0], status: "Open" }); draw(); }
      if (b.classList.contains("arm")) { grab(); cur.a.splice(+b.closest("tr").dataset.a, 1); draw(); }
      if (b.id === "mrsave") {
        grab(); if (!cur.h.review_date || !cur.h.chair) { say("Enter the review date and who chaired the review."); return; }
        if (cur.a.some((x) => !x.action || !x.owner || !x.due)) { say("Each action needs the action text, an owner and a due date."); return; }
        try {
          const data = { h: cur.h, c: cur.c, a: cur.a };
          if (demo) { const o = rows.find((x) => x.id === cur.id); if (o) o.data = data; else { cur.id = "d" + Date.now(); rows.push({ id: cur.id, ref: cur.ref, data }); } }
          else { const r = await QP.call("kmr_qms_save", { p_app: "mrv", p_kind: "review2", p: { id: cur.id, ref: cur.ref, data, why: "Updated on the review screen" } }); await load(); cur = pick(cur.id || (r && r.id)); }
          draw(); say(demo ? "Saved for this sample view only." : "Saved. Every change is kept in the permanent history.");
        } catch (err) { say(err.message); }
      }
      if (b.id === "mrdel") {
        if (!confirm("Delete review " + cur.ref + "? This removes all its entries.")) return;
        if (!confirm("Second warning: this cannot be undone from the screen (it stays in the permanent history). Delete " + cur.ref + "?")) return;
        const why = prompt("Reason for deleting (at least 3 characters):"); if (!why || why.trim().length < 3) { say("A reason is needed to delete."); return; }
        try { if (demo) rows.splice(rows.findIndex((x) => x.id === cur.id), 1); else { await QP.call("kmr_qms_delete", { p_app: "mrv", p_kind: "review2", p_id: cur.id, p_why: why.trim() }); await load(); } cur = rows.length ? pick(rows[rows.length - 1].id) : blank(); draw(); say("Deleted."); } catch (err) { say(err.message); }
      }
    };
    return { redraw: () => { grab(); draw(); } };
  } };
})();
