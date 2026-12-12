/* QMS records - one shared screen for the quality-system clauses that need a register (supplier approval, competence, design review ...).
   Each app opens it with a short configuration (QMSRec.draw(element, config)); the clause it answers is written on the screen itself.
   Saved in the database through kmr_qms_save / kmr_qms_list; every add, edit and delete is written to a permanent log (who, when, before / after, reason).
   Rules kept: Sl no is the first column, the heading row stays frozen, the table fits the screen, a delete asks twice and for a reason, the printout carries the customer logo, a reference number and the format revision. */
(function () {
  "use strict";
  const HAS = !!window.QP;
  const $ = HAS ? QP.$ : (q) => document.querySelector(q);
  const esc = HAS ? QP.esc : (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const DEMO = () => (HAS ? !!QP.DEMO : /[?&]demo=1(&|$)/.test(location.search));
  const CAN = () => (HAS ? !!QP.canEdit : true); /* without the shared page core, the database itself refuses a user who may not edit */
  const say = HAS ? QP.say : (m) => { let t = document.getElementById("qr_toast"); if (!t) { t = document.createElement("div"); t.id = "qr_toast"; t.style.cssText = "position:fixed;left:50%;bottom:70px;transform:translateX(-50%);background:#0f172a;color:#fff;padding:10px 16px;border-radius:10px;z-index:99999;max-width:90vw;font:14px system-ui"; document.body.append(t); } t.textContent = m; t.style.display = "block"; clearTimeout(t._h); t._h = setTimeout(() => (t.style.display = "none"), 4500); };
  let _sb = null;
  async function client() {
    if (window.KMR_SB) return window.KMR_SB; if (_sb) return _sb;
    const c = window.COMPANY_CONFIG || {}; let url = c.supabaseUrl || "https://dehlcusptkzfhqvpfyjh.supabase.co", key = c.supabaseAnonKey || sessionStorage.getItem("kmr_pub_key") || "";
    if (!key) { const r = await fetch("/it/console/api/public-config"); if (r.ok) { const j = await r.json(); key = j.key; if (j.url) url = j.url; sessionStorage.setItem("kmr_pub_key", key); } }
    _sb = window.supabase.createClient(url, key); return _sb;
  }
  const slugOf = () => { const q = new URLSearchParams(location.search).get("co"); if (q) return q.toLowerCase(); try { const kp = JSON.parse(localStorage.getItem("kmr-portal") || "null"); if (kp && kp.slug) return String(kp.slug).toLowerCase(); } catch (e) { /* ignore */ } return ""; };
  const call = HAS ? QP.call : async (fn, args) => { const sb = await client(); const { data, error } = await sb.rpc(fn, Object.assign({ p_slug: slugOf() }, args || {})); if (error) throw new Error(error.message); return data; };
  const Dlg = { yes: async (t) => (window.KMRDlg ? KMRDlg.yes(t) : window.confirm(t)), ask: async (t, d) => (window.KMRDlg ? KMRDlg.ask(t, d) : window.prompt(t, d || "")) };
  const dmy = (s) => (s ? String(s).slice(0, 10).split("-").reverse().join("/") : "");
  const stamp = (s) => { try { return new Date(s).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return String(s || ""); } };
  const mem = {}; /* sample (demo) mode keeps records in this page only */
  const st = document.createElement("style");
  st.textContent = ".qr-sc{overflow:auto;max-height:68vh;border:1px solid var(--line,#e5e9f2);border-radius:10px;background:var(--card,#fff);margin:8px 0}.qr-sc table{min-width:0;table-layout:auto;width:100%}.qr-sc thead th{position:sticky;top:0;background:var(--bg,#f4f6fb);z-index:2}.qr-sc td{word-break:break-word}" +
    ".qr-f{border:1px solid var(--line,#e5e9f2);border-radius:12px;padding:12px;margin:10px 0;background:var(--bg,#f4f6fb)}.qr-cl{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 10px}.qr-cl span{font-size:12px;border:1px solid var(--line,#e5e9f2);border-radius:99px;padding:2px 10px;background:var(--card,#fff)}" +
    ".qr-tag{font-size:11px;font-weight:700;border-radius:99px;padding:2px 9px;color:#fff;background:#94a3b8;display:inline-block}.qr-tag.g{background:#16a34a}.qr-tag.a{background:#f59e0b}.qr-tag.r{background:#dc2626}";
  document.head.append(st);

  const st2 = document.createElement("style");
  st2.textContent = ".qrx{color:inherit;font:14px/1.45 system-ui,sans-serif}.qrx *{box-sizing:border-box}" +
    ".qrx .btn{border:0;border-radius:9px;padding:8px 14px;font-weight:700;color:#fff;background:linear-gradient(90deg,var(--b1,#0891b2),var(--b2,#7c3aed));cursor:pointer;font:inherit;font-weight:700}.qrx .btn.o{background:none;color:var(--b1,#0891b2);border:1px solid var(--b1,#0891b2)}.qrx .btn.sm{padding:4px 9px;font-size:12px}" +
    ".qrx .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px}.qrx .grow{flex:1}.qrx .mut{color:var(--mut,#64748b)}.qrx .note{font-size:12px;color:var(--mut,#64748b);margin:8px 0}" +
    ".qrx .chip{display:inline-block;padding:2px 9px;border-radius:99px;font-size:11px;font-weight:700;color:#fff;background:#94a3b8}.qrx .chip.b{background:#0891b2}.qrx .chip.g{background:#16a34a}.qrx .chip.a{background:#f59e0b}.qrx .chip.r{background:#dc2626}.qrx .chip.x{background:#94a3b8}" +
    ".qrx input,.qrx select,.qrx textarea{font:inherit;color:inherit;padding:7px 8px;border:1px solid var(--line,#e5e9f2);border-radius:8px;background:var(--card,#fff);width:100%;min-width:0}" +
    ".qrx .frm{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}.qrx .frm label{font-size:12px;color:var(--mut,#64748b);font-weight:600;display:block;margin-bottom:2px}" +
    ".qrx table{border-collapse:collapse}.qrx th,.qrx td{padding:7px 8px;border-bottom:1px solid var(--line,#e5e9f2);text-align:left;vertical-align:top}.qrx th{font-size:11px;text-transform:uppercase;color:var(--mut,#64748b)}.qrx h2{margin:0 0 4px}";
  document.head.append(st2);
  const toneOf = (cfg, row) => { const f = (cfg.fields || []).find((x) => x.tone); return f && f.tone[row[f.k]] ? [row[f.k], f.tone[row[f.k]]] : null; };
  const cell = (cfg, f, row) => {
    const v = row[f.k]; if (v == null || v === "") return '<span class="mut">—</span>';
    if (f.type === "date") return esc(dmy(v));
    if (f.tone && f.tone[v]) return `<span class="qr-tag ${f.tone[v]}">${esc(v)}</span>`;
    return esc(v).replace(/\n/g, "<br>");
  };
  const optsOf = async (f) => (typeof f.opts === "function" ? await f.opts() : f.opts || []);

  async function load(cfg) {
    if (DEMO()) return (mem[cfg.app + "/" + cfg.kind] = mem[cfg.app + "/" + cfg.kind] || (cfg.sample || []).map((d, i) => ({ id: "d" + i, ref: cfg.prefix + "-" + String(i + 1).padStart(3, "0"), data: d, updated_by: "sample", updated_at: new Date().toISOString() })));
    return (await call("kmr_qms_list", { p_app: cfg.app, p_kind: cfg.kind })) || [];
  }

  async function draw(el, cfg) {
    const S = { rows: [], q: "", edit: null, log: false };
    const canEdit = () => CAN() || DEMO();
    const ids = { f: "qrf_" + cfg.kind };
    async function refresh() { try { S.rows = await load(cfg); } catch (e) { say(e.message); S.rows = []; } paint(); }
    function paint() {
      const shown = S.rows.filter((r) => !S.q || JSON.stringify(r.data).toLowerCase().includes(S.q.toLowerCase()) || String(r.ref || "").toLowerCase().includes(S.q.toLowerCase()));
      const sumHtml = cfg.summary ? cfg.summary(S.rows.map((r) => r.data)) : `<span class="chip b">${S.rows.length} record${S.rows.length === 1 ? "" : "s"}</span>`;
      el.innerHTML = `<div class="rep qrx"><h2 style="margin:0 0 4px">${esc(cfg.title)}</h2><p class="mut" style="margin:0 0 6px">${esc(cfg.intro || "")}</p>
        <div class="qr-cl">${(cfg.clauses || []).map((c) => `<span title="${esc(c[2] || "")}"><b>${esc(c[0])} ${esc(c[1])}</b>${c[2] ? " · " + esc(c[2]) : ""}</span>`).join("")}</div>
        <div class="row noprint"><span>${sumHtml}</span><span class="grow"></span><input id="${ids.f}_q" style="max-width:220px" placeholder="Search…" value="${esc(S.q)}">
          ${canEdit() ? `<button class="btn sm" id="${ids.f}_new">+ Add</button>` : ""}<button class="btn sm o" id="${ids.f}_log">History</button><button class="btn sm o" id="${ids.f}_pr">Print</button></div>
        <div id="${ids.f}_form"></div>
        <div class="qr-sc"><table><thead><tr><th style="width:44px">Sl no</th><th>Ref</th>${cfg.fields.filter((f) => !f.hideInList).map((f) => `<th>${esc(f.label)}</th>`).join("")}${canEdit() ? '<th class="noprint" style="width:120px">Action</th>' : ""}</tr></thead><tbody>
        ${shown.length ? shown.map((r, i) => `<tr><td>${i + 1}</td><td style="white-space:nowrap"><b>${esc(r.ref || "")}</b></td>${cfg.fields.filter((f) => !f.hideInList).map((f) => `<td>${cell(cfg, f, r.data)}</td>`).join("")}${canEdit() ? `<td class="noprint"><button class="btn sm o" data-e="${esc(r.id)}">Edit</button> <button class="btn sm o" data-d="${esc(r.id)}" style="color:#b91c1c;border-color:#b91c1c">Delete</button></td>` : ""}</tr>`).join("") : `<tr><td colspan="${cfg.fields.length + 3}" class="mut">No record yet.${canEdit() ? " Use + Add." : ""}</td></tr>`}</tbody></table></div>
        <div id="${ids.f}_hist"></div><p class="note">Every add, edit and delete is kept in a permanent history with the user, date, time and reason.</p></div>`;
      $("#" + ids.f + "_q").oninput = (e) => { S.q = e.target.value; const p = e.target.selectionStart; paint(); const q = $("#" + ids.f + "_q"); q.focus(); q.setSelectionRange(p, p); };
      const nb = $("#" + ids.f + "_new"); if (nb) nb.onclick = () => form(null);
      $("#" + ids.f + "_log").onclick = history; $("#" + ids.f + "_pr").onclick = print;
      el.querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => form(S.rows.find((r) => String(r.id) === b.dataset.e))));
      el.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => del(S.rows.find((r) => String(r.id) === b.dataset.d))));
    }
    async function form(row) {
      S.edit = row; const box = $("#" + ids.f + "_form"), d = row ? row.data : {};
      const fs = await Promise.all(cfg.fields.map(async (f) => {
        const v = d[f.k] != null ? d[f.k] : f.def != null ? f.def : "", id = ids.f + "_" + f.k; let inp;
        if (f.type === "select") { const o = await optsOf(f); inp = `<select id="${id}"><option value="">— choose —</option>${o.map((x) => `<option${String(x) === String(v) ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>`; }
        else if (f.type === "area") inp = `<textarea id="${id}" rows="3">${esc(v)}</textarea>`;
        else inp = `<input id="${id}" type="${f.type === "date" ? "date" : f.type === "num" ? "number" : "text"}" ${f.type === "num" ? 'step="any"' : ""} value="${esc(v)}">`;
        return `<div style="${f.type === "area" ? "grid-column:1/-1" : ""}"><label>${esc(f.label)}${f.req ? " *" : ""}</label>${inp}${f.help ? `<div class="note" style="margin:2px 0 0">${esc(f.help)}</div>` : ""}</div>`;
      }));
      box.innerHTML = `<div class="qr-f"><b>${row ? "Edit " + esc(row.ref || "") : "New record"}</b><div class="frm" style="margin-top:8px">${fs.join("")}</div><div class="row" style="margin:10px 0 0"><button class="btn sm" id="${ids.f}_ok">Save</button><button class="btn sm o" id="${ids.f}_no">Cancel</button></div></div>`;
      $("#" + ids.f + "_no").onclick = () => (box.innerHTML = "");
      $("#" + ids.f + "_ok").onclick = save; box.scrollIntoView({ block: "nearest" });
    }
    async function save() {
      const data = {}; for (const f of cfg.fields) { let v = $("#" + ids.f + "_" + f.k).value.trim(); if (f.req && !v) return say(f.label + " is required."); if (f.type === "num" && v !== "") v = Number(v); data[f.k] = v; }
      let why = null; if (S.edit) { why = await Dlg.ask("Reason for this change (required):", ""); if (why === null || why.trim().length < 3) return say("A reason is required. Nothing was changed."); why = why.trim(); }
      try {
        if (DEMO()) { const a = mem[cfg.app + "/" + cfg.kind]; if (S.edit) S.edit.data = data; else a.push({ id: "d" + Date.now(), ref: cfg.prefix + "-" + String(a.length + 1).padStart(3, "0"), data, updated_by: "sample", updated_at: new Date().toISOString() }); }
        else await call("kmr_qms_save", { p_app: cfg.app, p_kind: cfg.kind, p: { id: S.edit ? S.edit.id : null, ref: S.edit ? S.edit.ref : cfg.prefix + "-" + String(S.rows.length + 1).padStart(3, "0"), data, why } });
        say("Saved."); await refresh();
      } catch (e) { say(e.message); }
    }
    async function del(row) {
      if (!row) return;
      if (!await Dlg.yes("DELETE this record?\n" + (row.ref || "") + "\nIt cannot be brought back.")) return;
      if (!await Dlg.yes("FINAL WARNING: are you really sure?\nThe deletion is kept in the permanent history with your name, date and time.")) return;
      const why = await Dlg.ask("Reason for deleting (required):", ""); if (why === null || why.trim().length < 3) return say("A reason is required. Nothing was deleted.");
      try { if (DEMO()) { const a = mem[cfg.app + "/" + cfg.kind]; a.splice(a.indexOf(row), 1); } else await call("kmr_qms_delete", { p_app: cfg.app, p_kind: cfg.kind, p_id: row.id, p_why: why.trim() }); say("Deleted."); await refresh(); } catch (e) { say(e.message); }
    }
    async function history() {
      const box = $("#" + ids.f + "_hist"); if (box.innerHTML) { box.innerHTML = ""; return; }
      let L = []; try { L = DEMO() ? [] : (await call("kmr_qms_log", { p_app: cfg.app, p_kind: cfg.kind })) || []; } catch (e) { return say(e.message); }
      const A = { add: "Added", edit: "Edited", delete: "Deleted" };
      box.innerHTML = `<h3 style="margin:14px 0 4px">History (permanent log)</h3><div class="qr-sc"><table><thead><tr><th style="width:44px">Sl no</th><th>Date and time</th><th>User</th><th>Action</th><th>Reason / details</th></tr></thead><tbody>${L.length ? L.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(stamp(x.at))}</td><td>${esc(x.by || "")}</td><td>${A[x.action] || esc(x.action)}</td><td>${esc(((x.after || {})._reason) || ((x.after && x.action === "add") ? Object.values(x.after).filter(Boolean).slice(0, 3).join(" · ") : ""))}</td></tr>`).join("") : '<tr><td colspan="5" class="mut">No history yet.</td></tr>'}</tbody></table></div>`;
    }
    function print() {
      if (window.KMRReport) KMRReport.set({ title: cfg.title, doc: cfg.title, format: cfg.format, rev: "01", date: "2026-12-12", land: true });
      window.print();
    }
    await refresh();
  }
  window.QMSRec = { draw };
})();
