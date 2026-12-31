/* KMR Apps — Data Master (company administrators): each app's data — JSON download, JSON upload (restore) and
   Flush all data (a JSON backup is downloaded automatically first). Logins, users and access are never removed. */
(function () {
  "use strict";
  const APPS = {
    msa: { name: "MSA Studies", color: "#0F766E", what: "Gage R&R, bias, linearity, stability and attribute agreement studies with readings, results, decision and finalise status." },
    d8: { name: "8D Problem Solving", color: "#B91C1C", what: "8D reports from D0 to D8 with team, problem description, containment, root causes, corrective and preventive actions, closure and an activity log." },
    off: { name: "KMR Office Suite", color: "#4F46E5", what: "Documents, spreadsheets and presentations saved per company, with revisions, numbering and Word, Excel and PowerPoint file support." },
    aud: { name: "Internal Audit", color: "#0F766E", what: "Audit programme with system, process, product and supplier audits, checklists with ratings, findings, actions with owner and due date, effectiveness checks, scores and an activity log." },
    crm: { name: "CRM & RFQ", color: "#BE185D", what: "Customers and suppliers with contacts, leads, follow-ups, RFQs with parts and costing sheets, supplier prices and numbered quotations with revisions." },
    spc: { name: "SPC Charts", color: "#0891B2", what: "Control charts with the readings behind them, signals with cause and action notes, and the latest capability result." },
    rvc: { name: "Review Calendar", color: "#1E40AF", what: "Department reviews (daily to yearly) with live check points and the record of every review held." },
    kpi: { name: "KPI Tracker", color: "#0F766E", what: "Customer satisfaction and internal performance KPIs for 12 months with targets and action plans linked to ActionTrack." },
    cpl: { name: "Organization Context & Contingency", color: "#B91C1C", what: "Issues, interested parties, SWOT, risks and contingency plans on one screen, with live facts from the other KMR apps." },
    ppc: { name: "PPC", color: "#4C1D95", what: "Production planning and control: one run from the sales schedule gives every plan." },
    mrv: { name: "Management Review", color: "#1D4ED8", what: "Management review of revenue and expenses for all units, worked out live from the other KMR apps." },
    tsk: { name: "ActionTrack", color: "#4F46E5", what: "Tasks with owner, due date, priority, checklist, comments, notifications and links to the meeting or sales entry they came from." },
    hrms: { name: "HRM & Payroll", color: "#0D9488", what: "Employees, shifts, holidays, leave, attendance, machine punches, payroll runs and payslips." },
    balloon: { name: "Balloon Inspector", color: "#A855F7", what: "Ballooned drawings and inspection reports (drawing files are kept so a restore brings them back)." },
    pd: { name: "Process Documents", color: "#F59E0B", what: "Projects (PFD, PFMEA, control plan, SOP …) and the workspace’s own lists." },
    capacity: { name: "Capacity Planner", color: "#10B981", what: "Monthly plans (quantities, due dates, machine days) and saved versions." },
    sales: { name: "Sales Flow", color: "#E11D48", what: "Monthly plan lines, daily despatch, loss reasons and action plans." },
    apqp: { name: "APQP Planner", color: "#0891B2", what: "APQP programmes and their phase deliverables, owners, due dates and gate sign-offs." },
    ppap: { name: "PPAP Submissions", color: "#B45309", what: "PPAP submissions: level, the 18 elements and the Part Submission Warrant." },
    cad: { name: "KMR CAD Draft", color: "#0369A1", what: "Drawings with every revision, status, history, layers, blocks and the geometry (a restore brings the drawings back exactly)." },
    mom: { name: "Minutes Of Meetings", color: "#7C3AED", what: "Meetings with attendees, discussion points made from the voice or typed text, owners, target dates and translations." },
    mnt: { name: "Maintenance", color: "#EA580C", what: "Breakdowns, preventive maintenance plans and records, and machine history entries." },
    mmd: { name: "Material Movement", color: "#2563EB", what: "Route sheets, QR tags, stage entries, supplier DC / GRN, rejection & rework lines and loss hours." },
    rmp: { name: "Raw Material Planning", color: "#0D9488", what: "Stock, bill-of-material overrides, parts to start and supplier orders." },
    calib: { name: "Calibration Hub", color: "#6366F1", what: "Instruments, calibration records, gauge history, out-of-tolerance cases and MSA studies." },
    ops: { name: "Operations Master", color: "#0EA5E9", what: "Parts, customers, suppliers, machines, gauges, tools, consumables, cycle times, CFT, standards and documents." },
  };
  const LABEL = {
    employees: "employees", attendance_days: "attendance days", leave_requests: "leave requests", payroll_runs: "payroll months", loans: "loans",
    id_cards: "ID cards", onboarding_invites: "onboarding", bi_reports: "reports", pd_projects: "projects", pd_masters: "own lists",
    cp_plans: "plan", cp_history: "saved versions", ops_records: "records",
    sf_lines: "plan lines", sf_despatch: "despatch days", sf_actions: "action plans",
    off_files: "files", off_versions: "revisions", off_settings: "setup", off_counters: "number counters", aud_audits: "audits", aud_actions: "actions", aud_log: "activity log", aud_settings: "setup", aud_counters: "number counters", d8_reports: "8D reports", d8_actions: "actions", d8_log: "activity log", d8_settings: "setup", d8_counters: "number counters", crm_parties: "companies", crm_contacts: "contacts", crm_leads: "leads", crm_activities: "follow-ups", crm_rfqs: "RFQs", crm_rfq_items: "RFQ parts", crm_supplier_quotes: "supplier prices", crm_quotes: "quotations", crm_settings: "setup", crm_counters: "number counters", msa_studies: "studies", msa_counters: "number counters", spc_charts: "charts", spc_points: "readings", spc_counters: "number counters", tsk_tasks: "tasks", tsk_comments: "comments", tsk_notifications: "notifications", tsk_push_subs: "alert devices", tsk_counters: "number counters", cad_drawings: "drawings", cad_counters: "number counters", apqp_projects: "programmes", apqp_items: "deliverables", ppap_submissions: "submissions", rmp_bom: "BOM lines", rmp_stock: "stock records", rmp_demand: "parts to start", rmp_orders: "orders", mmd_route_sheets: "route sheets", mmd_tags: "QR tags", mmd_entries: "stage entries", mmd_dcs: "delivery challans", mmd_grns: "goods receipts", mmd_defects: "rejection & rework lines", mmd_loss: "loss entries", mmd_counters: "numbering counters", mom_meetings: "meetings", mom_points: "discussion points", mom_segments: "transcript lines", mom_counters: "numbering counters", mnt_breakdowns: "breakdowns", mnt_pm_plans: "PM plans", mnt_pm_log: "PM records", mnt_events: "history entries", mnt_counters: "numbering counters", cal_instruments: "instruments", cal_records: "calibrations", cal_events: "history events", cal_oot: "OOT cases", cal_msa: "MSA studies",
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const stamp = () => { const d = new Date(), z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`; };
  function save(json, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(json)], { type: "application/json" }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  window.KMR_DATA = {
    /** ctx: { sb, slug, main, dialog } */
    async overview(ctx, note) {
      ctx.main.innerHTML = `<h1>Data Master</h1><p class="sub">Every app’s data in one place: download a JSON copy, restore one, or flush an app clean. Logins, users and access are never removed.</p><p class="msg">Loading…</p>`;
      const { data, error } = await ctx.sb.rpc("kmr_data_overview", { p_slug: ctx.slug });
      if (error) { ctx.main.querySelector(".msg").textContent = error.message; return; }
      const list = (data || []).filter((a) => APPS[a.app]);
      ctx.main.innerHTML = `<h1>Data Master</h1><p class="sub">Every app’s data in one place: download a JSON copy, restore one, or flush an app clean. Logins, users and access are never removed.</p>
        ${note ? `<div class="card" style="border-color:#1E7B4A;background:#E7F8EF;margin-bottom:14px">${note}</div>` : ""}
        <div class="cards">${list.map((a) => {
          const M = APPS[a.app], det = Object.entries(a.detail || {}).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${LABEL[k] || k.replace(/_/g, " ")}`).join(" · ");
          return `<div class="card" style="--c:${M.color}">
            <h3>${esc(M.name)}</h3><p>${esc(M.what)}</p>
            <div class="kpis"><div><b>${a.records}</b><small>records</small></div></div>
            <p style="font-size:12.5px;color:var(--muted);min-height:18px">${esc(det || "No data")}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:auto">
              <button class="btn ghost" data-dl="${a.app}" style="height:38px">Download JSON</button>
              <button class="btn ghost" data-yb="${a.app}" style="height:38px" title="Backup by financial year: JSON + Excel">Year-wise backup</button>
              <label class="btn ghost" style="height:38px;cursor:pointer">Upload JSON<input type="file" accept=".json,application/json" data-up="${a.app}" hidden></label>
              <button class="btn ghost" data-flush="${a.app}" style="height:38px;color:#B00E28" ${a.records ? "" : "disabled"}>Flush all data</button>
            </div></div>`;
        }).join("")}</div>
        <p class="sub" style="margin-top:18px">Flush always downloads a JSON backup first, then removes the data. Upload that file here to bring everything back.</p>`;
      ctx.main.querySelectorAll("[data-dl]").forEach((b) => (b.onclick = () => this.download(ctx, b.dataset.dl, b)));
      ctx.main.querySelectorAll("[data-yb]").forEach((b) => (b.onclick = () => window.KMR_YB ? window.KMR_YB.open(ctx, { app: b.dataset.yb, back: "data" }) : alert("Year-wise backup is not available yet.")));
      ctx.main.querySelectorAll("[data-up]").forEach((i) => (i.onchange = (e) => this.upload(ctx, i.dataset.up, e.target.files[0], i)));
      ctx.main.querySelectorAll("[data-flush]").forEach((b) => (b.onclick = () => this.confirmFlush(ctx, b.dataset.flush, list.find((x) => x.app === b.dataset.flush))));
      window.scrollTo(0, 0);
    },
    async backup(ctx, app) {
      const { data, error } = await ctx.sb.rpc("kmr_data_export", { p_slug: ctx.slug, p_app: app });
      if (error) throw error;
      const name = `${ctx.slug}-${app}-backup-${stamp()}.json`;
      save(data, name);
      return name;
    },
    async download(ctx, app, btn) {
      const t = btn.textContent; btn.disabled = true; btn.textContent = "Preparing…";
      try { await this.backup(ctx, app); } catch (e) { alert(e.message || e); }
      btn.disabled = false; btn.textContent = t;
    },
    confirmFlush(ctx, app, info) {
      const M = APPS[app];
      ctx.dialog(`Flush all data — ${M.name}`, `
        <p><b>${info ? info.records : ""} records</b> will be removed: ${esc(M.what)}</p>
        <p>First a JSON backup is <b>downloaded to this computer</b>; then the data is removed. Keep the file — uploading it here restores everything.</p>
        <label class="f">Type FLUSH to confirm<div class="in"><input id="dmConfirm" autocomplete="off" placeholder="FLUSH"></div></label><span class="msg" id="dmMsg"></span>`,
        `<button class="btn" id="dmGo" style="background:#B00E28">Download backup &amp; flush</button>`);
      const go = document.getElementById("dmGo");
      go.onclick = async () => {
        const m = document.getElementById("dmMsg");
        if ((document.getElementById("dmConfirm").value || "").trim().toUpperCase() !== "FLUSH") { m.textContent = "Type FLUSH to confirm."; return; }
        go.disabled = true; go.textContent = "Downloading backup…";
        let file;
        try { file = await this.backup(ctx, app); } catch (e) { go.disabled = false; go.textContent = "Download backup & flush"; m.textContent = `Backup failed, nothing was removed: ${e.message || e}`; return; }
        go.textContent = "Flushing…";
        const setup = false;
        const { data, error } = await ctx.sb.rpc("kmr_data_flush", { p_slug: ctx.slug, p_app: app, p_hrm_setup: setup });
        if (error) { go.disabled = false; go.textContent = "Download backup & flush"; m.textContent = `Backup saved (${file}), but the flush failed: ${error.message}`; return; }
        document.querySelectorAll(".veil").forEach((v) => v.remove());
        const n = data && (data.removed ?? data.employees);
        this.overview(ctx, `<b>${esc(M.name)} flushed.</b> ${n != null ? `${n} records removed.` : ""} Backup downloaded: <b>${esc(file)}</b>. Upload it here to restore.`);
      };
    },
    async upload(ctx, app, file, input) {
      if (!file) return;
      const M = APPS[app];
      try {
        let json; try { json = JSON.parse(await file.text()); } catch { throw new Error("That file is not valid JSON."); }
        if (json.format !== "kmr-app-data") throw new Error("This is not a Data Master backup file.");
        if (json.app !== app) throw new Error(`This file is a backup of ${APPS[json.app] ? APPS[json.app].name : json.app}, not ${M.name}.`);
        if (!confirm(`Replace ALL current ${M.name} data with the backup from ${String(json.exported_at || "").slice(0, 16).replace("T", " ")}?\n\nTip: download a JSON copy first if you may need what is there now.`)) { input.value = ""; return; }
        const { data, error } = await ctx.sb.rpc("kmr_data_import", { p_slug: ctx.slug, p_app: app, p_data: json });
        if (error) throw error;
        const r = data && data.restored;
        const n = typeof r === "number" ? r : r && typeof r === "object" ? Object.values(r).reduce((s, v) => s + Number(v || 0), 0) : "";
        this.overview(ctx, `<b>${esc(M.name)} restored</b> from ${esc(file.name)}${n !== "" ? ` — ${n} records` : ""}.`);
      } catch (e) { alert(e.message || e); }
      if (input) input.value = "";
    },
  };
})();
