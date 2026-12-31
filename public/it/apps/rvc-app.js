/* Review Calendar - every department's daily, weekly, monthly, quarterly and yearly review in one app.
   Each check point shows its live figure (kmr_rvc_data) and opens the screen behind it with one click.
   Held reviews are saved in console.qms_records (app rvc, kind held) with a permanent history; Not OK points can go to ActionTrack. */
(function () {
  "use strict";
  const { $, esc, say, call } = QP;
  const FQ = { D: "Daily", W: "Weekly", M: "Monthly", Q: "Quarterly", H: "Half-yearly", Y: "Yearly" };
  const DAYS = { D: 1, W: 7, M: 30, Q: 91, H: 182, Y: 365 };
  const PATH = { rej: "/it/rejection.html", idl: "/it/idle.html", jwk: "/it/jobwork.html" };
  const href = (app, hash) => {
    if (!app) return "";
    if (PATH[app]) { const p = new URLSearchParams(); if (QP.DEMO) p.set("demo", "1"); else { p.set("kmr", "1"); p.set("co", QP.slug); } return PATH[app] + "?" + p + (hash ? "#" + hash : ""); }
    return QP.appHref(app, hash ? { hash } : {});
  };
  const inr = (v) => { v = +v || 0; const a = Math.abs(v); return (v < 0 ? "-" : "") + "₹" + (a >= 1e7 ? (a / 1e7).toFixed(2) + " Cr" : a >= 1e5 ? (a / 1e5).toFixed(2) + " lakh" : Math.round(a).toLocaleString("en-IN")); };
  const n = (v) => (v == null ? "–" : (+v).toLocaleString("en-IN"));
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
  const dmy = (d) => (d ? String(d).slice(8, 10) + "-" + String(d).slice(5, 7) + "-" + String(d).slice(0, 4) : "");
  // a live figure: [text, state] state: ok (green) / bad (red) / in (information, blue)
  const lo = (v, max, txt) => [txt != null ? txt : n(v), v == null ? "in" : v <= max ? "ok" : "bad"];
  const hi = (v, min, txt) => [txt != null ? txt : n(v), v == null ? "in" : v >= min ? "ok" : "bad"];
  const info = (txt) => [txt, "in"];
  const P = (text, target, live, app, hash) => ({ text, target, live, app, hash });   // live = (D) => [text, state] or null (checked by hand)

  /* ---------- company goals and the department drivers that make them (policy deployment) ----------
     Every driver has a live value, a target (editable on the Targets & links tab) and the review where it is checked.
     Review points that use a driver show the same figure and the same target, so correcting a department point moves its goal. */
  const pctOf = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
  const GOALS = [
    { g: "sales", name: "Sales", icon: "₹", unit: "Sales this month vs target" },
    { g: "quality", name: "Quality", icon: "✔", unit: "Customer complaints, rejection cost, audits" },
    { g: "newbiz", name: "New business", icon: "★", unit: "Enquiries, quotations, new parts" }];
  const DRV = [
    // sales
    { k: "sales_mtd", g: "sales", top: 1, dept: "Sales", name: "Sales this month (ERP net sales)", val: (D) => D.sales_mtd, fmt: inr, dir: "hi", def: 30000000, tfmt: inr, app: "inv", rv: "m-sales" },
    { k: "desp_pct", g: "sales", dept: "Sales & despatch", name: "Despatch vs sales plan (month to date)", val: (D) => pctOf(D.desp_mtd, D.plan_mtd), fmt: (v) => (v == null ? "–" : v + " %"), dir: "hi", def: 100, tfmt: (v) => v + " %", app: "sales", hash: "go=dash", rv: "d-sales" },
    { k: "sales_yday", g: "sales", dept: "Sales & despatch", name: "Sales of the last working day", val: (D) => D.sales_yday, fmt: inr, dir: "hi", def: 1000000, tfmt: inr, app: "inv", rv: "d-sales" },
    { k: "prod_idle_h", g: "sales", dept: "Production", name: "Idle hours (last entered day)", val: (D) => D.prod_idle_h, fmt: (v) => n(v) + " h", dir: "lo", def: 20, tfmt: (v) => v + " h", app: "mmd", hash: "go=dash", rv: "d-prod" },
    { k: "idle_now", g: "sales", dept: "Production", name: "Machines idle right now", val: (D) => D.idle_now, fmt: n, dir: "lo", def: 0, tfmt: n, app: "idl", rv: "d-prod" },
    { k: "present_pct", g: "sales", dept: "HR (Human Resources)", name: "Manpower present today", val: (D) => pctOf(D.punched_today, D.staff_active), fmt: (v) => (v == null ? "–" : v + " %"), dir: "hi", def: 95, tfmt: (v) => v + " %", app: "hrms", hash: "go=dash", rv: "d-prod" },
    { k: "bd_open", g: "sales", dept: "Maintenance", name: "Machines under breakdown", val: (D) => D.bd_open, fmt: n, dir: "lo", def: 0, tfmt: n, app: "mnt", rv: "d-bd" },
    { k: "pm_overdue", g: "sales", dept: "Maintenance", name: "Preventive maintenance overdue", val: (D) => D.pm_overdue, fmt: n, dir: "lo", def: 0, tfmt: n, app: "mnt", rv: "m-mnt" },
    { k: "po_open", g: "sales", dept: "Purchase", name: "Purchase orders open (last 90 days)", val: (D) => D.po_open, fmt: n, dir: "lo", def: 500, tfmt: n, app: "dcg", rv: "m-pur" },
    { k: "dc_overdue", g: "sales", dept: "Purchase", name: "Delivery challans past return date", val: (D) => D.dc_overdue, fmt: n, dir: "lo", def: 0, tfmt: n, app: "dcg", rv: "m-pur" },
    { k: "tsk_overdue", g: "sales", dept: "All departments", name: "Overdue actions in ActionTrack", val: (D) => D.tsk_overdue, fmt: n, dir: "lo", def: 0, tfmt: n, app: "tsk", hash: "go=dash", rv: "w-ops" },
    // quality
    { k: "cmp_open", g: "quality", top: 1, dept: "Quality — customer", name: "Customer complaints open", val: (D) => D.cmp_open, fmt: n, dir: "lo", def: 0, tfmt: n, app: "d8", rv: "w-qcu" },
    { k: "cmp_late", g: "quality", dept: "Quality — customer", name: "Customer complaints past due date", val: (D) => D.cmp_late, fmt: n, dir: "lo", def: 0, tfmt: n, app: "d8", rv: "w-qcu" },
    { k: "rej_mtd_cost", g: "quality", dept: "Quality — cost", name: "Rejection and rework cost this month", val: (D) => D.rej_mtd_cost, fmt: inr, dir: "lo", def: 200000, tfmt: inr, app: "rej", rv: "m-copq" },
    { k: "rej_qty", g: "quality", dept: "Quality — in-process", name: "Rejection quantity (last entered day)", val: (D) => D.rej_qty, fmt: (v) => n(v) + " pcs", dir: "lo", def: 100, tfmt: (v) => v + " pcs", app: "rej", rv: "d-qip" },
    { k: "cal_overdue", g: "quality", dept: "Quality — calibration", name: "Gauges in use overdue for calibration", val: (D) => D.cal_overdue, fmt: n, dir: "lo", def: 0, tfmt: n, app: "calib", rv: "m-cal" },
    { k: "sup_cmp_open", g: "quality", dept: "Quality — supplier", name: "Supplier complaints open", val: (D) => D.sup_cmp_open, fmt: n, dir: "lo", def: 0, tfmt: n, app: "d8", rv: "m-qsup" },
    { k: "nc_late", g: "quality", dept: "QMS (Quality Management System)", name: "Audit findings past due date", val: (D) => D.nc_late, fmt: n, dir: "lo", def: 0, tfmt: n, app: "aud", rv: "m-qms" },
    // new business
    { k: "quotes_won", g: "newbiz", top: 1, dept: "Marketing", name: "Quotations won (last 3 months)", val: (D) => D.quotes_won, fmt: n, dir: "hi", def: 3, tfmt: n, app: "crm", rv: "m-mkt" },
    { k: "rfq_mtd", g: "newbiz", dept: "Marketing", name: "RFQs (Requests for Quotation) received this month", val: (D) => D.rfq_mtd, fmt: n, dir: "hi", def: 5, tfmt: n, app: "crm", rv: "m-mkt" },
    { k: "quotes_mtd", g: "newbiz", dept: "Marketing", name: "Quotations sent this month", val: (D) => D.quotes_mtd, fmt: n, dir: "hi", def: 5, tfmt: n, app: "crm", rv: "m-mkt" },
    { k: "leads_open", g: "newbiz", dept: "Marketing", name: "Enquiries being followed up", val: (D) => D.leads_open, fmt: n, dir: "hi", def: 10, tfmt: n, app: "crm", rv: "m-mkt" },
    { k: "apqp_open", g: "newbiz", dept: "NPD (New Product Development)", name: "New part projects running (APQP)", val: (D) => D.apqp_open, fmt: n, dir: "hi", def: 2, tfmt: n, app: "apqp", rv: "w-npd" }];
  const TG = {};   // targets typed by the company (Targets & links tab); falls back to the default
  const tgt = (d) => (TG[d.k] != null && TG[d.k] !== "" ? +TG[d.k] : d.def);
  function dv(k) { const d = DRV.find((x) => x.k === k); if (!d) return null; let v = null; try { v = d.val(S.D); } catch (e) { v = null; } const t = tgt(d);
    const ok = v == null ? null : d.dir === "lo" ? v <= t : v >= t; return { d, v, t, ok, txt: d.fmt(v), ttxt: (d.dir === "lo" ? "≤ " : "≥ ") + d.tfmt(t) }; }
  // a review point driven by a company goal driver: same live figure and same target everywhere
  const DP = (k, text, app, hash) => { const d = DRV.find((x) => x.k === k);
    return { k, text: text || d.name, get target() { const r = dv(k); return r ? r.ttxt : ""; }, live: () => { const r = dv(k); return r ? [r.txt, r.ok == null ? "in" : r.ok ? "ok" : "bad"] : null; }, app: app || d.app, hash: hash != null ? hash : d.hash || "" }; };
  const goalOfK = (k) => { const d = DRV.find((x) => x.k === k); return d ? d.g : null; };

  /* ---------- the reviews: frequency, department, check points mapped to live data ---------- */
  const R = [
    // ----- daily -----
    { id: "d-prod", f: "D", dept: "Production", name: "Daily production review", when: "Mon–Sat, 9:30 AM", chair: "Unit in-charge", pts: [
      P("Production quantity of the last entered day", "As per plan", (D) => info(n(D.prod_qty) + " pcs · " + dmy(D.prod_day)), "mmd", "go=dash"),
      DP("prod_idle_h"),
      DP("idle_now"),
      DP("present_pct", "Manpower present today (% of active)"),
      P("Material or tool shortage for today", "No line stopped", null, "rmp", ""),
      P("Safety incidents / near misses yesterday", "0", null, "", "")] },
    { id: "d-sales", f: "D", dept: "Sales & despatch", name: "Daily sales & despatch review", when: "Mon–Sat, 11:00 AM", chair: "Sales in-charge", pts: [
      P("Invoices made on the last working day", "As per schedule", (D) => info(n(D.inv_yday) + " invoices · " + dmy(D.yday)), "inv", ""),
      DP("sales_yday"),
      DP("desp_pct"),
      P("Today's customer schedule vs stock ready", "100 % covered", null, "sales", "go=daily"),
      P("ASN (Advance Shipping Notice), e-invoice and e-way bill done", "100 %", null, "inv", "")] },
    { id: "d-bd", f: "D", dept: "Maintenance & breakdowns", name: "Daily breakdown review", when: "Mon–Sat, 9:45 AM", chair: "Maintenance head", pts: [
      P("Breakdowns in the last 24 hours", "0", (D) => lo(D.bd_24h, 0), "mnt", ""),
      DP("bd_open"),
      P("Spares needed for open breakdowns", "Ordered", null, "mnt", "")] },
    { id: "d-qip", f: "D", dept: "Quality — in-process", name: "Daily in-process quality review", when: "Mon–Sat, 10:00 AM", chair: "QA (Quality Assurance) head", pts: [
      DP("rej_qty"),
      P("Top defects this month (Pareto)", "Action on each", (D) => info((D.rej_top || []).map((x) => x.d + " " + n(x.q)).join(" · ") || "None"), "rej", ""),
      DP("cal_overdue"),
      P("First-piece approvals and SPC (Statistical Process Control) charts", "All OK", null, "spc", "")] },
    { id: "d-qfi", f: "D", dept: "Quality — final", name: "Final inspection review", when: "Mon–Sat, 10:15 AM", chair: "QA head", pts: [
      P("Lots inspected and passed yesterday", "100 % of despatch lots", null, "", ""),
      P("Defects found at final inspection", "0", null, "rej", ""),
      P("Packing and labelling checks", "All OK", null, "", "")] },
    // ----- weekly -----
    { id: "w-ops", f: "W", dept: "All departments", name: "Weekly operations review", when: "Monday, 3:00 PM", chair: "CEO / GM", pts: [
      DP("sales_mtd"), DP("desp_pct"),
      DP("tsk_overdue"),
      DP("cmp_open"),
      P("Top 3 problems and actions", "Owner and date", null, "tsk", "go=all")] },
    { id: "w-npd", f: "W", dept: "NPD (New Product Development)", name: "NPD / APQP review", when: "Thursday, 3:00 PM", chair: "NPD head", pts: [
      DP("apqp_open"),
      P("Samples and PPAP (Production Part Approval Process) due", "On time", null, "ppap", ""),
      P("Tooling and fixtures for new parts", "Ready on time", null, "tlp", "")] },
    { id: "w-ppc", f: "W", dept: "PPC (Production Planning & Control)", name: "Weekly production plan review", when: "Saturday, 11:00 AM", chair: "PPC head", pts: [
      P("This month's sales plan value", "Plan ready", (D) => info(inr(D.plan_mtd)), "sales", "go=plan"),
      P("Next week's plan vs customer schedule", "100 % covered", null, "ppl", ""),
      P("Machine loading / capacity", "≤ 85 %", null, "mlp", ""),
      P("Raw material available for the plan", "No shortage", null, "rmp", "")] },
    { id: "w-qin", f: "W", dept: "Quality — incoming", name: "Incoming inspection review", when: "Monday, 11:00 AM", chair: "QA head", pts: [
      P("Goods received (GRN – Goods Receipt Note) this month", "All inspected", (D) => info(n(D.grn_mtd) + " GRNs"), "dcg", ""),
      DP("sup_cmp_open"),
      P("Material on hold at incoming", "Decision in 48 h", null, "", "")] },
    { id: "w-qcu", f: "W", dept: "Quality — customer", name: "Customer quality review", when: "Monday, 4:00 PM", chair: "QA head", pts: [
      DP("cmp_open"),
      DP("cmp_late"),
      P("All 8D (8 Disciplines) reports open", "Closed on time", (D) => info(n(D.d8_open)), "d8", ""),
      P("Customer PPM (parts per million) vs target", "Below target", null, "kpi", "")] },
    { id: "w-hr", f: "W", dept: "HR (Human Resources)", name: "Weekly HR review", when: "Wednesday, 3:00 PM", chair: "HR head", pts: [
      P("Absenteeism today", "≤ 5 %", (D) => lo(D.staff_active ? 100 - pct(D.punched_today, D.staff_active) : null, 5, D.staff_active ? (100 - pct(D.punched_today, D.staff_active)) + " %" : "–"), "hrms", "go=dash"),
      P("People left this month", "Retention up 5 %", (D) => info(n(D.left_mtd) + " left · " + n(D.joined_mtd) + " joined"), "hrms", "go=dash"),
      P("Employees inactive (not punching)", "Follow up each", (D) => info(n(D.inactive)), "hrms", ""),
      P("Overtime hours and training done", "Within limit / plan", null, "hrms", "")] },
    { id: "w-5s", f: "W", dept: "Safety & 5S", name: "5S and safety walk", when: "Saturday, 10:00 AM", chair: "Unit in-charge", pts: [
      P("5S (Sort, Set in order, Shine, Standardise, Sustain) in each area", "≥ 80 %", null, "aud", ""),
      P("Unsafe acts / conditions and accidents", "0", null, "", ""),
      P("Fire, first aid and PPE (Personal Protective Equipment) checks", "All OK", null, "", "")] },
    // ----- monthly -----
    { id: "m-mkt", f: "M", dept: "Marketing", name: "Marketing & new business review", when: "1st Saturday", chair: "Managing Director", pts: [
      DP("leads_open", "Enquiries being followed up (CRM – Customer Relationship Management)"),
      DP("rfq_mtd"),
      DP("quotes_mtd"), DP("quotes_won"),
      P("Customer visits done", "As per plan", null, "", "")] },
    { id: "m-sales", f: "M", dept: "Sales", name: "Monthly sales review", when: "5th of the month", chair: "CEO / GM", pts: [
      DP("sales_mtd"),
      DP("desp_pct"),
      P("Invoices this month", "–", (D) => info(n(D.inv_mtd)), "inv", ""),
      P("Money to receive (overdue)", "Within credit days", null, "pnl", "")] },
    { id: "m-pur", f: "M", dept: "Purchase & suppliers", name: "Purchase & supplier review", when: "10th of the month", chair: "Purchase head", pts: [
      DP("po_open"),
      DP("dc_overdue"),
      P("Rate contracts expiring in 30 days", "Renewed in time", (D) => lo(D.rc_expiring, 0), "ops", "ops"),
      P("Supplier on-time delivery", "≥ 95 %", null, "dcg", "")] },
    { id: "m-store", f: "M", dept: "Stores & inventory", name: "Stores & inventory review", when: "3rd of the month", chair: "Stores in-charge", pts: [
      P("Raw material stock (in / out ledger)", "Within min–max", null, "rmp", ""),
      P("Job-work material at suppliers", "Within 30 days", null, "jwk", ""),
      P("Physical stock vs system stock", "Matching", null, "mmd", ""),
      P("Slow-moving / dead stock", "Action on each", null, "", "")] },
    { id: "m-prod", f: "M", dept: "Production", name: "Monthly production review", when: "4th of the month", chair: "CEO / GM", pts: [
      P("Production quantity this month", "As per plan", (D) => info(n(D.prod_mtd) + " pcs"), "mmd", "go=dash"),
      P("OEE (Overall Equipment Effectiveness)", "≥ 75 %", null, "kpi", ""),
      P("Productivity and overtime hours", "Improving", null, "hrms", "")] },
    { id: "m-mnt", f: "M", dept: "Maintenance & breakdowns", name: "Monthly maintenance review", when: "6th of the month", chair: "Maintenance head", pts: [
      P("Breakdowns this month", "≤ 5", (D) => lo(D.bd_mtd, 5), "mnt", ""),
      DP("pm_overdue"),
      P("MTTR (Mean Time To Repair) / MTBF (Mean Time Between Failures)", "MTTR ≤ 3 h", null, "kpi", ""),
      P("Repeat breakdowns", "Root cause found", null, "mnt", "")] },
    { id: "m-tool", f: "M", dept: "Tool room & tooling", name: "Tooling review", when: "6th of the month", chair: "Tool room in-charge", pts: [
      P("Tool life vs standard and tool cost per piece", "Within standard", null, "tlp", ""),
      P("Consumables plan vs actual", "Within ± 5 %", null, "csp", ""),
      P("Fixtures and tools due for repair", "Done in time", null, "tlp", "")] },
    { id: "m-qsup", f: "M", dept: "Quality — supplier", name: "Supplier quality review", when: "10th of the month", chair: "QA head", pts: [
      DP("sup_cmp_open"),
      P("Supplier PPM and audits plan vs done", "Below target / 100 %", null, "aud", "")] },
    { id: "m-cal", f: "M", dept: "Quality — calibration", name: "Calibration & MSA review", when: "15th of the month", chair: "QA head", pts: [
      DP("cal_overdue"),
      P("Gauges due in the next 30 days", "Planned", (D) => info(n(D.cal_due30)), "calib", ""),
      P("MSA (Measurement System Analysis) studies due", "Done on time", null, "msa", "")] },
    { id: "m-copq", f: "M", dept: "Quality — cost", name: "Cost of poor quality review", when: "5th of the month", chair: "CEO / GM", pts: [
      DP("rej_mtd_cost"),
      P("Top defects (Pareto)", "Action on each", (D) => info((D.rej_top || []).map((x) => x.d + " " + n(x.q)).join(" · ") || "None"), "rej", "")] },
    { id: "m-qms", f: "M", dept: "QMS (Quality Management System)", name: "QMS & audit review", when: "20th of the month", chair: "Management representative", pts: [
      P("Audit findings open", "Closed on time", (D) => info(n(D.nc_open)), "aud", ""),
      DP("nc_late"),
      P("4M (Man, Machine, Material, Method) changes approved", "All before use", null, "qms", ""),
      P("Control plans / PFMEA updated after changes", "Updated", null, "pd", "")] },
    { id: "m-fin", f: "M", dept: "Finance & budget", name: "Monthly budget & finance review", when: "7th of the month", chair: "Managing Director", pts: [
      DP("sales_mtd"),
      P("Expense budget vs actual", "Actual ≤ budget (−2 %)", null, "bud", ""),
      P("Profit and loss", "Improving", null, "pnl", "")] },
    { id: "m-it", f: "M", dept: "IT & digital", name: "Digital systems review", when: "25th of the month", chair: "Rajavelu R", pts: [
      P("Open tasks in ActionTrack", "Moving every week", (D) => info(n(D.tsk_open)), "tsk", "go=dash"),
      P("Machines connected (IoT – Internet of Things) and cameras online", "As per plan", null, "cctv", ""),
      P("Data entered on time in every app", "Daily", null, "", "")] },
    { id: "m-tgt", f: "M", dept: "All departments", name: "Monthly targets review", when: "Last Saturday", chair: "CEO / GM", pts: [
      P("Targets due this month: assigned / completed / pending", "Pending 0 by month end", (D) => { const t = D.tgt_month || {}; return [n(t.a) + " / " + n(t.c) + " / " + n(t.p), t.p ? "bad" : "ok"]; }, "tsk", "go=dash"),
      DP("tsk_overdue")] },
    // ----- quarterly -----
    { id: "q-mr", f: "Q", dept: "Top management", name: "Management review", when: "First week of Jan, Apr, Jul, Oct", chair: "Managing Director", pts: [
      DP("sales_mtd"),
      DP("cmp_open"), DP("rej_mtd_cost"), DP("quotes_won"),
      P("Audit findings open", "0", (D) => lo(D.nc_open, 0), "aud", ""),
      P("Quality objectives and KPIs met", "All", null, "kpi", ""),
      P("Risks, resources and decisions (IATF 16949 clause 9.3)", "Recorded", null, "cpl", "")] },
    { id: "q-cust", f: "Q", dept: "Quality — customer", name: "Customer scorecard review", when: "First week of Jan, Apr, Jul, Oct", chair: "CEO / GM", pts: [
      P("Customer scorecards (Bosch, SEG, Advik …)", "Green rating", null, "kpi", ""),
      P("Customer portal issues and escalations", "0", null, "d8", "")] },
    { id: "q-risk", f: "Q", dept: "Top management", name: "Risk & contingency review", when: "First week of Jan, Apr, Jul, Oct", chair: "CEO / GM", pts: [
      P("Contingency plans tested", "All tested", null, "cpl", ""),
      P("PFMEA high-risk items", "Actions closed", null, "pd", "")] },
    // ----- half-yearly and yearly -----
    { id: "h-aud", f: "H", dept: "QMS (Quality Management System)", name: "Internal audit review", when: "First week of Jan and Jul", chair: "Management representative", pts: [
      P("Audit findings open", "0", (D) => lo(D.nc_open, 0), "aud", ""),
      P("Process and product audits plan vs done", "100 %", null, "aud", "")] },
    { id: "y-bp", f: "Y", dept: "Top management", name: "Yearly business plan review", when: "First week of January", chair: "Managing Director", pts: [
      P("Last year's results vs targets", "Reviewed", null, "mrv", ""),
      P("This year's targets (₹42 Cr) and budget", "Approved", null, "bud", ""),
      P("Training and investment plan", "Approved", null, "hrms", "")] }];

  const S = { D: {}, held: [], points: [], open: null };
  const lastOf = (id) => S.held.filter((h) => h.data.rid === id).sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)))[0];
  const today = () => (S.D.today || new Date().toISOString().slice(0, 10));
  const addD = (d, k) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + k); if (t.getUTCDay() === 0) t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
  function status(r) {
    const h = lastOf(r.id), td = today();
    if (!h) return { k: "ns", t: "Not held yet", due: td, last: null };
    const due = addD(h.data.date, DAYS[r.f]);
    return due < td ? { k: "od", t: "Overdue", due, last: h.data.date } : due === td ? { k: "dt", t: "Due today", due, last: h.data.date } : { k: "ok", t: "Done", due, last: h.data.date };
  }
  const liveOf = (p) => { if (!p.live) return null; try { return p.live(S.D); } catch (e) { return ["–", "in"]; } };

  async function loadAll() {
    S.D = QP.DEMO ? demo() : (await call("kmr_rvc_data")) || {};
    if (!QP.DEMO) { S.held = (await call("kmr_qms_list", { p_app: "rvc", p_kind: "held" })) || []; S.points = ((await call("kmr_qms_list", { p_app: "rvc", p_kind: "point" })) || []).filter((x) => !x.data.removed); }
    if (!QP.DEMO) { const t = ((await call("kmr_qms_list", { p_app: "rvc", p_kind: "target" })) || []).pop(); S.tgRec = t || null; Object.keys(TG).forEach((k) => delete TG[k]); if (t) Object.assign(TG, t.data.t || {}); }
  }
  function demo() { return { today: new Date().toISOString().slice(0, 10), yday: "", prod_qty: 31447, prod_idle_h: 27.9, idle_now: 3, staff_active: 147, punched_today: 113, inv_yday: 11, sales_yday: 657904, desp_mtd: 27066088, plan_mtd: 32681857, sales_mtd: 27066088, bd_24h: 1, bd_open: 1, rej_qty: 79, rej_top: [{ d: "Plating problem", q: 2204 }], cal_overdue: 4, tsk_overdue: 4, tsk_open: 59, cmp_open: 9, cmp_late: 6, d8_open: 9 }; }

  /* ---------- goal strip (top of every tab) and the Targets & links tab ---------- */
  function goalState(g) { const ds = DRV.filter((d) => d.g === g).map((d) => dv(d.k)); const top = ds.find((x) => x.d.top); return { top, ds, off: ds.filter((x) => x.ok === false) }; }
  function goalStrip() {
    return `<div class="goals">${GOALS.map((G) => { const st = goalState(G.g), t = st.top;
      return `<a href="#" class="goal ${t && t.ok === false ? "bad" : "ok"}" data-go="tree"><span class="gi">${G.icon}</span><span><b>${G.name}</b><br><span class="big">${t ? esc(t.txt) : "–"}</span> <span class="mut">target ${t ? esc(t.ttxt) : ""}</span><br>
        <span class="${st.off.length ? "lv-bad" : "lv-ok"}">${st.off.length ? st.off.length + " department point" + (st.off.length > 1 ? "s" : "") + " pulling it down" : "All department points on target"}</span></span></a>`; }).join("")}</div>`;
  }
  const goalsOfReview = (r) => [...new Set(r.pts.map((p) => p.k && goalOfK(p.k)).filter(Boolean))];
  const GN = { sales: "Sales", quality: "Quality", newbiz: "New business" };
  function drawTree() {
    const td = today(), dleft = (() => { const d = new Date(td + "T00:00:00Z"), e = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)); let c = 0; for (let x = new Date(d); x <= e; x.setUTCDate(x.getUTCDate() + 1)) if (x.getUTCDay() !== 0) c++; return c; })();
    const sm = dv("sales_mtd"), need = sm ? Math.max(sm.t - (sm.v || 0), 0) : 0;
    $("#view").innerHTML = goalStrip() + `<div class="warn">How it links: the company goals (<b>Sales</b>, <b>Quality</b>, <b>New business</b>) are stepped down to department points. Each point below is checked in the review shown against it. When a department corrects its point in the review, its figure turns green here and the goal above moves with it.${QP.canEdit ? " Change a target in the yellow box and press <b>Save targets</b> — the same target is used in every review." : ""}</div>
      ${GOALS.map((G) => { const st = goalState(G.g);
        return `<div class="card"><h2>${G.icon} ${G.name} <span class="mut" style="font-size:13px;font-weight:400">· ${esc(G.unit)}</span></h2>
        ${G.g === "sales" && sm ? `<p class="note">Sales gap this month: <b class="${need ? "lv-bad" : "lv-ok"}">${inr(need)}</b>${need ? " · needed per remaining working day (" + dleft + " days): <b>" + inr(need / Math.max(dleft, 1)) + "</b>" : " · target reached"} · Yearly target ₹42 Cr.</p>` : ""}
        <div class="sc"><table style="table-layout:fixed;width:100%"><colgroup><col style="width:44px"><col style="width:15%"><col style="width:25%"><col style="width:14%"><col style="width:14%"><col style="width:11%"><col></colgroup><thead><tr><th>Sl no</th><th>Department</th><th>Department point (driver)</th><th>Live figure (tap to open)</th><th>Target</th><th>Status</th><th>Checked in review</th></tr></thead><tbody>
        ${st.ds.map((x, i) => { const r = R.find((y) => y.id === x.d.rv), url = href(x.d.app, x.d.hash);
          return `<tr class="${x.ok === false ? "bad" : ""}"><td>${i + 1}</td><td>${esc(x.d.dept)}</td><td><b>${esc(x.d.name)}</b>${x.d.top ? ' <span class="tag">goal</span>' : ""}</td>
          <td class="live"><a href="${esc(url)}" class="lv-${x.ok == null ? "in" : x.ok ? "ok" : "bad"}">${esc(x.txt)} ↗</a></td>
          <td>${QP.canEdit ? `${x.d.dir === "lo" ? "≤" : "≥"} <input class="tgin" data-tg="${x.d.k}" value="${esc(String(x.t))}" inputmode="decimal">` : esc(x.ttxt)}</td>
          <td>${x.ok == null ? '<span class="st ns">No data</span>' : x.ok ? '<span class="st ok">On target</span>' : '<span class="st od">Off target</span>'}</td>
          <td>${r ? `<a href="#" data-open="${r.id}"><span class="fq ${r.f}">${FQ[r.f]}</span> ${esc(r.name)}</a>` : ""}</td></tr>`; }).join("")}</tbody></table></div></div>`; }).join("")}
      ${QP.canEdit ? '<p><button class="btn" id="savetg">Save targets</button> <span class="mut">Money in rupees (for example 30000000 = ₹3 Cr); percentages as numbers.</span></p>' : ""}`;
    const b = $("#savetg"); if (b) b.onclick = saveTargets;
  }
  async function saveTargets() {
    const t = {}; document.querySelectorAll("[data-tg]").forEach((i) => { const v = i.value.trim().replace(/,/g, ""); if (v !== "" && !isNaN(+v)) t[i.dataset.tg] = +v; });
    if (QP.DEMO) { Object.assign(TG, t); drawTree(); return say("Targets changed for this sample view only.", true); }
    try { await call("kmr_qms_save", { p_app: "rvc", p_kind: "target", p: S.tgRec ? { id: S.tgRec.id, why: "Targets updated", ref: "RVC-TARGETS", data: { t } } : { ref: "RVC-TARGETS", data: { t } } });
      await loadAll(); drawTree(); say("Targets saved. Every review now uses these targets.", true); } catch (e) { say(e.message); }
  }

  /* ---------- one simple table per tab, one row per review (like the Excel) ---------- */
  const extra = (id) => S.points.filter((x) => x.data.rid === id);
  function pointsCell(r) {
    const base = r.pts.map((p) => {
      const lv = liveOf(p), url = href(p.app, p.hash), cls = lv ? "lv-" + lv[1] : "";
      const fig = lv ? (url ? `<a href="${esc(url)}" class="${cls}" title="Open the screen behind this figure">${esc(lv[0])} ↗</a>` : `<b class="${cls}">${esc(lv[0])}</b>`)
                     : (url ? `<a href="${esc(url)}" title="Open the app to check">open ↗</a>` : "");
      return `<li class="${lv && lv[1] === "bad" ? "bad" : ""}">${esc(p.text)}${fig ? " — " + fig : ""} <span class="mut">(target: ${esc(p.target)})</span>${p.k ? ` <span class="gchip ${goalOfK(p.k)}">${GN[goalOfK(p.k)]}</span>` : ""}</li>`;
    });
    const own = extra(r.id).map((x) => `<li>${esc(x.data.text)}${x.data.target ? ` <span class="mut">(target: ${esc(x.data.target)})</span>` : ""}${QP.canEdit ? ` <a href="#" data-delpt="${x.id}" title="Remove this point" style="color:#b91c1c;text-decoration:none">✕</a>` : ""}</li>`);
    return `<ol class="pts">${base.concat(own).join("")}</ol>` + (QP.canEdit ? `<div class="addpt"><input data-npt="${r.id}" placeholder="Add a check point…"><input data-ntg="${r.id}" placeholder="Target" style="width:90px"><button class="btn o s" data-addpt="${r.id}">+ Add</button></div>` : "");
  }
  // one screen like the Excel: every review in one table, grouped Daily / Weekly / Monthly / Quarterly / Half-yearly / Yearly
  const FCOL = { D: "#166534", W: "#1e40af", M: "#9a3412", Q: "#5b21b6", H: "#92400e", Y: "#991b1b" }, FBG = { D: "#dcfce7", W: "#dbeafe", M: "#ffedd5", Q: "#ede9fe", H: "#fef3c7", Y: "#fee2e2" };
  function drawFreq(fs, jump) {
    const ed = QP.canEdit, groups = Object.keys(FQ).filter((f) => fs.includes(f));
    const all = R.filter((r) => fs.includes(r.f)), od = all.filter((r) => ["od", "ns"].includes(status(r).k)).length;
    let sl = 0;
    const body = groups.map((f) => { const list = R.filter((r) => r.f === f); if (!list.length) return "";
      const god = list.filter((r) => ["od", "ns"].includes(status(r).k)).length;
      return `<tr class="grp" id="grp-${f}"><td colspan="${ed ? 11 : 10}" style="background:${FBG[f]};color:${FCOL[f]}"><b>${FQ[f].toUpperCase()} REVIEWS</b> · ${list.length} review${list.length > 1 ? "s" : ""}${god ? ` · <span class="lv-bad">${god} overdue / not held</span>` : " · all up to date"}</td></tr>` +
        list.map((r) => { const s = status(r), h = lastOf(r.id); sl++;
          return `<tr id="rv-${r.id}"><td>${sl}</td><td>${esc(r.dept)}</td><td><b>${esc(r.name)}</b><div>${goalsOfReview(r).map((g) => `<span class="gchip ${g}">→ ${GN[g]}</span>`).join(" ")}</div></td>
            <td><span class="fq ${r.f}">${FQ[r.f]}</span></td><td>${esc(r.when)}</td><td>${esc(r.chair)}</td><td>${pointsCell(r)}</td>
            <td>${s.last ? dmy(s.last) : "–"}</td><td>${dmy(s.due)}</td><td><span class="st ${s.k}">${s.t}</span></td>
            ${ed ? `<td><textarea data-nt="${r.id}" rows="3" placeholder="What we reviewed, decisions…"></textarea><input data-ac="${r.id}" placeholder="Action → ActionTrack (optional)" style="margin-top:3px">
              <div style="display:flex;gap:4px;margin-top:3px"><input type="date" data-dt="${r.id}" value="${today()}" style="flex:1;min-width:0"><button class="btn s" data-save="${r.id}">Save</button></div>
              ${h && h.data.remarks ? `<div class="mut" style="font-size:11px;margin-top:2px">Last: ${esc(h.data.remarks).slice(0, 120)}</div>` : ""}</td>` : `<td>${h ? esc(h.data.remarks || "") : "–"}</td>`}</tr>`; }).join(""); }).join("");
    $("#view").innerHTML = goalStrip() + `<div class="card" style="padding:10px 12px"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><b>Review calendar 2027</b><span class="mut">· ${all.length} reviews · <span class="${od ? "lv-bad" : "lv-ok"}">${od} overdue / not held</span></span><span style="flex:1"></span>
        ${groups.map((f) => `<a href="#" class="fq ${f}" data-jump="${f}" style="text-decoration:none">${FQ[f]}</a>`).join(" ")}</div>
        <p class="note" style="margin:6px 0 0">After each review: write <b>what we reviewed</b> (and an action if needed), check the date, press <b>Save</b>. Next due and Status fill in by themselves. Tap a figure to open the screen behind it · red = off target.</p></div>
      <div class="sc rvt" style="max-height:none"><table class="xl" style="table-layout:fixed;width:100%"><colgroup><col style="width:38px"><col style="width:9%"><col style="width:11%"><col style="width:72px"><col style="width:8%"><col style="width:8%"><col><col style="width:74px"><col style="width:74px"><col style="width:80px">${ed ? '<col style="width:19%">' : '<col style="width:15%">'}</colgroup>
      <thead><tr><th>Sl no</th><th>Department</th><th>Review</th><th>How often</th><th>When</th><th>Chaired by</th><th>What to check (live figures)</th><th>Last held</th><th>Next due</th><th>Status</th><th>${ed ? "Remarks / actions" : "Last remarks"}</th></tr></thead><tbody>${body}</tbody></table></div>`;
    if (jump) { const g = document.getElementById("grp-" + jump); if (g) setTimeout(() => g.scrollIntoView({ block: "start" }), 50); }
  }
  async function saveRec(id) {
    const r = R.find((x) => x.id === id); if (!r) return;
    const q = (a) => document.querySelector(`[${a}="${id}"]`);
    const date = q("data-dt").value, remarks = q("data-nt").value.trim(), action = q("data-ac").value.trim();
    if (!date) return say("Enter the review date.");
    if (!remarks) return say("Write what was reviewed before saving.");
    const pts = r.pts.map((p) => { const lv = liveOf(p); return { text: p.text, target: p.target, live: lv ? lv[0] : "", off: !!(lv && lv[1] === "bad") }; })
      .concat(extra(id).map((x) => ({ text: x.data.text, target: x.data.target || "", live: "" })));
    const data = { rid: r.id, name: r.name, dept: r.dept, f: r.f, date, remarks, action, pts };
    if (QP.DEMO) { S.held.push({ data }); say("Saved for this sample view only.", true); route(); return; }
    try {
      const ref = "RVC-" + date.replace(/-/g, "") + "-" + r.id.toUpperCase();
      await call("kmr_qms_save", { p_app: "rvc", p_kind: "held", p: { ref, data } });
      let t = "";
      if (action) {
        try { await call("kmr_tsk_save", { p: { title: (r.name + ": " + action).slice(0, 190), detail: "From review " + ref + " held on " + dmy(date) + ".\nWhat was reviewed: " + remarks, due: addD(date, 7), priority: "high", tags: "Review Calendar", source_app: "rvc", source_ref: ref, source_label: r.name, source_key: ref + "-" + Date.now() } }); t = " The action was added to ActionTrack."; }
        catch (e) { t = " The action could not go to ActionTrack (" + e.message + ")."; }
      }
      await loadAll(); route(); say("Review saved (" + ref + ")." + t, true);
    } catch (e) { say(e.message); }
  }
  async function addPoint(id) {
    const t = document.querySelector(`[data-npt="${id}"]`).value.trim(), g = document.querySelector(`[data-ntg="${id}"]`).value.trim();
    if (!t) return say("Type the check point first.");
    try { if (!QP.DEMO) await call("kmr_qms_save", { p_app: "rvc", p_kind: "point", p: { data: { rid: id, text: t, target: g } } }); else S.points.push({ id: "x" + Date.now(), data: { rid: id, text: t, target: g } });
      await loadAll(); route(); say("Check point added.", true); } catch (e) { say(e.message); }
  }
  async function delPoint(pid) {
    const x = S.points.find((p) => p.id === pid); if (!x) return;
    if (!confirm("Remove the check point “" + x.data.text + "”?")) return;
    if (!confirm("Are you sure? This check point will no longer be shown in this review (it stays in the history).")) return;
    try { if (!QP.DEMO) await call("kmr_qms_save", { p_app: "rvc", p_kind: "point", p: { id: pid, why: "Check point removed", data: Object.assign({}, x.data, { removed: true }) } }); else x.data.removed = true;
      await loadAll(); route(); say("Check point removed.", true); } catch (e) { say(e.message); }
  }

  /* ---------- dashboard ---------- */
  function drawDash() {
    const by = Object.keys(FQ).map((f) => { const l = R.filter((r) => r.f === f); return { f, n: l.length, od: l.filter((r) => ["od", "ns"].includes(status(r).k)).length, ok: l.filter((r) => status(r).k === "ok").length, dt: l.filter((r) => status(r).k === "dt").length }; }).filter((x) => x.n);
    const reds = []; R.forEach((r) => r.pts.forEach((p) => { const l = liveOf(p); if (l && l[1] === "bad") reds.push([r, p, l]); }));
    const late = R.filter((r) => ["od", "ns", "dt"].includes(status(r).k));
    const m0 = today().slice(0, 7), heldM = S.held.filter((h) => String(h.data.date).slice(0, 7) === m0).length;
    $("#view").innerHTML = goalStrip() + `<div class="kpis"><div class="kpi" style="--c:var(--b2)"><span>Reviews in the calendar</span><b>${R.length}</b></div><div class="kpi" style="--c:var(--r)"><span>Overdue / not held</span><b>${R.filter((r) => ["od", "ns"].includes(status(r).k)).length}</b></div>
      <div class="kpi" style="--c:var(--a)"><span>Due today</span><b>${R.filter((r) => status(r).k === "dt").length}</b></div><div class="kpi" style="--c:var(--g)"><span>Reviews held this month</span><b>${heldM}</b></div><div class="kpi" style="--c:var(--r)"><span>Live check points off target</span><b>${reds.length}</b></div></div>
      <div class="grid"><div class="card"><h2>By frequency</h2><p class="note">Tap a row to open those reviews.</p><table><thead><tr><th>Sl no</th><th>Frequency</th><th class="n">Reviews</th><th class="n">Done</th><th class="n">Due today</th><th class="n">Overdue / not held</th></tr></thead><tbody>
        ${by.map((x, i) => `<tr style="cursor:pointer" data-go="${x.f === "H" ? "Y" : x.f}"><td>${i + 1}</td><td><span class="fq ${x.f}">${FQ[x.f]}</span></td><td class="n">${x.n}</td><td class="n">${x.ok}</td><td class="n">${x.dt}</td><td class="n" style="color:${x.od ? "#b91c1c" : "inherit"};font-weight:800">${x.od}</td></tr>`).join("")}</tbody></table></div>
      <div class="card"><h2>Live check points off target</h2><p class="note">Tap a figure to open the screen behind it.</p><div class="sc"><table><thead><tr><th>Sl no</th><th>Review</th><th>Check point</th><th>Live figure</th><th>Target</th></tr></thead><tbody>
        ${reds.map(([r, p, l], i) => `<tr><td>${i + 1}</td><td><span class="fq ${r.f}">${FQ[r.f][0]}</span> ${esc(r.name)}</td><td>${esc(p.text)}</td><td class="live"><a class="lv-bad" href="${esc(href(p.app, p.hash))}">${esc(l[0])} ↗</a></td><td>${esc(p.target)}</td></tr>`).join("") || '<tr><td colspan="5" class="mut">All live points are on target.</td></tr>'}</tbody></table></div></div></div>
      <div class="card"><h2>Reviews due or overdue</h2><div class="sc"><table><thead><tr><th>Sl no</th><th>Frequency</th><th>Department</th><th>Review</th><th>Chaired by</th><th>Last held</th><th>Next due</th><th>Status</th></tr></thead><tbody>
        ${late.map((r, i) => { const s = status(r); return `<tr style="cursor:pointer" data-open="${r.id}"><td>${i + 1}</td><td><span class="fq ${r.f}">${FQ[r.f]}</span></td><td>${esc(r.dept)}</td><td><b>${esc(r.name)}</b></td><td>${esc(r.chair)}</td><td>${s.last ? dmy(s.last) : "–"}</td><td>${dmy(s.due)}</td><td><span class="st ${s.k}">${s.t}</span></td></tr>`; }).join("") || '<tr><td colspan="8" class="mut">Every review is up to date.</td></tr>'}</tbody></table></div></div>`;
  }

  /* ---------- history ---------- */
  function drawHist() {
    const rows = S.held.slice().sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)));
    $("#view").innerHTML = `<div class="card"><h2>Review history</h2><p class="note">Every review saved here, newest first. Changes are kept in the permanent history.</p><div class="sc" style="max-height:72vh"><table><thead><tr><th>Sl no</th><th>Date</th><th>Ref</th><th>Frequency</th><th>Department</th><th>Review</th><th>What was reviewed / decisions</th><th>Action</th><th>Figures off target at the review</th><th>Saved by</th></tr></thead><tbody>
      ${rows.map((h, i) => { const d = h.data, off = (d.pts || []).filter((p) => p.off || p.res === "Not OK");
        return `<tr><td>${i + 1}</td><td>${dmy(d.date)}</td><td>${esc(h.ref || "")}</td><td><span class="fq ${d.f}">${FQ[d.f] || ""}</span></td><td>${esc(d.dept || "")}</td><td><b>${esc(d.name || "")}</b></td><td style="white-space:pre-wrap">${esc(d.remarks || "")}</td><td>${esc(d.action || "")}</td>
        <td style="font-size:12.5px">${off.map((p) => esc(p.text) + (p.live ? ": <b class='lv-bad'>" + esc(p.live) + "</b>" : "")).join("<br>")}</td><td style="font-size:12px">${esc(h.created_by || "")}</td></tr>`; }).join("") || '<tr><td colspan="10" class="mut">No review saved yet. Open the Daily / Weekly / Monthly tab, write what was reviewed and press Save.</td></tr>'}</tbody></table></div></div>`;
  }

  /* ---------- presentation (stays full screen, one slide per frequency) ---------- */
  let PI = 0;
  const STD = { D: "IATF 16949 9.1.1.1, 8.5.1, 9.1.2.1 · ISO 9001 9.1.1", W: "IATF 16949 9.1.3, 8.5.1.5, 7.2 · ISO 9001 9.1.3", M: "IATF 16949 9.1.3.1, 9.3.2.1, 7.1.5, 8.4.2.4 · ISO 9001 9.1.3", Q: "IATF 16949 9.3, 9.3.2.1, 6.1.2.3 · ISO 9001 9.3", H: "IATF 16949 9.2.2 · ISO 9001 9.2", Y: "IATF 16949 6.2, 9.3.1.1 · ISO 9001 6.2" };
  function present() {
    const sl = [];
    const reds = []; R.forEach((r) => r.pts.forEach((p) => { const l = liveOf(p); if (l && l[1] === "bad") reds.push([r, p, l]); }));
    sl.push(`<section class="slide card"><h2>Review calendar summary · ${esc(QP.ctx && QP.ctx.company || "")}</h2><div class="std">Standards: IATF 16949 9.1.3, 9.3.1.1, 9.3.2.1 · ISO 9001 9.1.3, 9.3</div>
      <div class="kpis" style="margin-top:12px">${Object.keys(FQ).map((f) => { const l = R.filter((r) => r.f === f); return l.length ? `<div class="kpi" style="--c:var(--b2)"><span>${FQ[f]} reviews</span><b>${l.length}</b><i>${l.filter((r) => ["od", "ns"].includes(status(r).k)).length} overdue / not held</i></div>` : ""; }).join("")}</div>
      <h3>Live check points off target — KPI gaps that need an action plan</h3><table><thead><tr><th>Sl no</th><th>Review</th><th>KPI gap (check point)</th><th>Live figure</th><th>Target</th></tr></thead><tbody>${reds.map(([r, p, l], i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${esc(p.text)}</td><td class="lv-bad"><b>${esc(l[0])}</b></td><td>${esc(p.target)}</td></tr>`).join("") || '<tr><td colspan="5">All on target.</td></tr>'}</tbody></table></section>`);
    GOALS.forEach((G) => { const st = goalState(G.g);
      sl.push(`<section class="slide card"><h2>${G.icon} ${G.name} — goal and the department points behind it</h2><div class="std">Standards: IATF 16949 6.2.2 (quality objectives), 9.1.3, 9.3.2.1 · ISO 9001 6.2</div>
        <table style="margin-top:10px"><thead><tr><th>Sl no</th><th>Department</th><th>Point (KPI)</th><th>Live</th><th>Target</th><th>Status</th><th>Action plan needed for KPI gap</th></tr></thead><tbody>${st.ds.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.d.dept)}</td><td>${esc(x.d.name)}</td><td class="lv-${x.ok == null ? "in" : x.ok ? "ok" : "bad"}"><b>${esc(x.txt)}</b></td><td>${esc(x.ttxt)}</td><td>${x.ok == null ? "No data" : x.ok ? "On target" : "Off target"}</td><td>${x.ok === false ? "Yes — gap on " + esc(x.d.name) : ""}</td></tr>`).join("")}</tbody></table></section>`); });
    Object.keys(FQ).forEach((f) => { const l = R.filter((r) => r.f === f); if (!l.length) return;
      sl.push(`<section class="slide card"><h2>${FQ[f]} reviews</h2><div class="std">Standards: ${STD[f]}</div><table style="margin-top:10px"><thead><tr><th>Sl no</th><th>Department</th><th>Review</th><th>Live figures</th><th>Last held</th><th>Status</th></tr></thead><tbody>
        ${l.map((r, i) => { const s = status(r); return `<tr><td>${i + 1}</td><td>${esc(r.dept)}</td><td><b>${esc(r.name)}</b></td><td style="font-size:12.5px">${r.pts.map((p) => { const lv = liveOf(p); return lv ? `<span class="lv-${lv[1]}">${esc(p.text)}: <b>${esc(lv[0])}</b></span>` : ""; }).filter(Boolean).join("<br>") || "Checked by hand"}</td><td>${s.last ? dmy(s.last) : "–"}</td><td><span class="st ${s.k}">${s.t}</span></td></tr>`; }).join("")}</tbody></table></section>`); });
    const host = document.createElement("div"); host.id = "app2"; host.innerHTML = sl.join(""); $("main").appendChild(host);
    document.body.classList.add("pres"); show(0); if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  }
  function show(i) { const sl = [...document.querySelectorAll("#app2 .slide")]; if (!sl.length) return; PI = Math.max(0, Math.min(sl.length - 1, i)); sl.forEach((s, k) => s.classList.toggle("cur", k === PI)); $("#pno").textContent = (PI + 1) + " / " + sl.length; }
  function unpresent() { document.body.classList.remove("pres"); const a = $("#app2"); if (a) a.remove(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && document.body.classList.contains("pres")) unpresent(); });
  document.addEventListener("keydown", (e) => { if (!document.body.classList.contains("pres")) return; if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); show(PI + 1); } if (["ArrowLeft", "PageUp"].includes(e.key)) show(PI - 1); });

  /* ---------- tabs ---------- */
  let T = "std";
  function route() {
    document.querySelectorAll("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.t === T));
    $("#stdhost").hidden = T !== "std"; $("#view").hidden = T === "std";
    if (T === "std") { const h = $("#stdhost"); if (!h.dataset.d && window.KMRStd) { KMRStd.draw(h, "rvc"); h.dataset.d = 1; } }
    else if (T === "dash") drawDash(); else if (T === "tree") drawTree(); else if (T === "hist") drawHist(); else drawFreq(Object.keys(FQ), S.jump), S.jump = null;
    try { history.replaceState(null, "", "#go=" + T); } catch (e) { /* ignore */ }
  }
  function tab(t) { if (t === "pres") { present(); return; } T = t; S.open = null; route(); window.scrollTo(0, 0); }
  (async () => {
    try {
      if (!(await QP.init("rvc"))) return;
      const mob = matchMedia("(max-width: 820px)").matches; $("#home").href = mob ? "/it/m.html?co=" + encodeURIComponent(QP.slug) : "/it/app/" + encodeURIComponent(QP.slug);
      document.querySelectorAll("#tabs a").forEach((a) => (a.onclick = () => tab(a.dataset.t)));
      document.addEventListener("click", (e) => {
        const ap = e.target.closest("[data-addpt]"); if (ap) { addPoint(ap.dataset.addpt); return; }
        const dp = e.target.closest("[data-delpt]"); if (dp) { e.preventDefault(); delPoint(dp.dataset.delpt); return; }
        const sv = e.target.closest("[data-save]"); if (sv) { saveRec(sv.dataset.save); return; }
        const jp = e.target.closest("[data-jump]"); if (jp) { e.preventDefault(); const x = document.getElementById("grp-" + jp.dataset.jump); if (x) x.scrollIntoView({ block: "start" }); return; }
        const g = e.target.closest("[data-go]"); if (g) { e.preventDefault(); const v = g.dataset.go; if (["D", "W", "M", "Q", "Y", "H"].includes(v)) { S.jump = v; tab("cal"); } else tab(v); return; }
        const o = e.target.closest("[data-open]"); if (o) { const r = R.find((x) => x.id === o.dataset.open); if (r) { T = "cal"; S.open = null; route(); const c = document.getElementById("rv-" + r.id); if (c) c.scrollIntoView({ block: "start" }); } return; }
        if (e.target.closest("#pexit")) unpresent(); if (e.target.closest("#pnext")) show(PI + 1); if (e.target.closest("#pprev")) show(PI - 1);
      });
      await loadAll();
      $("#ref").textContent = "RVC-" + today().replace(/-/g, "");
      const g = ((location.hash.match(/go=(\w+)/) || [])[1]) || "std";
      if (["D", "W", "M", "Q", "Y", "H"].includes(g)) { S.jump = g; tab("cal"); } else tab(["std", "dash", "tree", "cal", "hist"].includes(g) ? g : "std");
    } catch (e) { say(e.message); }
  })();
})();
