/* PPC (Production Planning and Control) - sample data for the demo (?demo=1). */
(function () {
  "use strict";
  const st = (n, name, ct, mk, made) => ({ seq: n, name, op_no: String(n * 10), type: "in", ct, machine: "", to_make: mk, made: made || 0, book: 0 });
  const route = (mk) => [st(1, "CNC TURNING", 40, mk, 2000), st(2, "GRINDING", 60, mk, 800), { seq: 3, name: "HEAT TREATMENT", op_no: "30", type: "supplier", ct: 0, machine: "", to_make: mk, made: 0, book: 0 }, st(4, "FINAL INSPECTION", 20, mk, 0)];
  const parts = [
    { part: "DEMO-100", name: "Sample drive shaft", sched: 12000, desp: 4000, fg: 800, first: 7200, balance: 8000, buyers: "Sample customer", stages: route(7200), no_route: false },
    { part: "DEMO-200", name: "Sample spacer", sched: 8000, desp: 8000, fg: 0, first: 0, balance: 0, buyers: "Sample customer", stages: route(0), no_route: false },
    { part: "DEMO-300", name: "Sample pin (no route yet)", sched: 3000, desp: 300, fg: 0, first: 2700, balance: 2700, buyers: "Sample customer", stages: [], no_route: true }
  ];
  const d = (a) => ({ month: a.p_month, oee: 0.85, cand: { "CNC TURNING": ["CNC-01", "CNC-02"], "GRINDING": ["GRD-01"] }, std: { hoursPerDay: 21, oee: 85 }, holidays: [], hist: [], avail_hours: 334.6, warn_pct: 85, today: new Date().toISOString().slice(0, 10), parts, gaps: [{ op: "30 Blank cutting", part: "DEMO-300", issue: "Not linked to Tool master", life_text: "As per blade life", tool_text: "Bandsaw blade" }],
    tools: [{ tool: "T-101", name: "Boring insert", life: 300, pcs: 7200, need: 24, on_hand: 10, min: 5, to_buy: 19, rate: 150, cost: 2850, used_for: "DEMO-100 / CNC turning" }],
    materials: [{ code: "RM-001", name: "RM-001", need: 9000, on_hand: 4000, on_order: 0, to_buy: 5000, order_qty: 5000, rate: 156, value: 780000, supplier: "Sample steels", lead_days: 7, used_by: "DEMO-100" }],
    bud: [{ head: "rm", actual: 640000, basis: "bought (GRN)" }, { head: "tool", actual: 21000, basis: "bought (GRN)" }, { head: "pwr", actual: 46000, basis: "estimate (run hours)" }] });
  window.QP_DEMO = { kmr_ppc_context() { return { role: "admin", company: "Demo Engineering (sample data)" }; }, kmr_ppc_data: d };

  /* editable masters (sample copied from Planning_sample.xlsx), kept in memory for the demo */
  const MO = new Date(Date.now() + 19800000).toISOString().slice(0, 7), pr = (id, part, o, n, mc, mn, set, prog, ct) => ({ id, cust: "Customer -1", part, opno: String(o), pname: n, mc, mcname: mn, set: String(set), prog: String(prog), ct: String(ct), rem: "" });
  const store = { part: [], proc: [], tool: [], cfg: [] }, mstore = {};
  store.part.push({ id: "p1", cust: "Customer -1", part: "Cust-001", name: "Part-1", price: "450", hsn: "8708", cgst: "9", sgst: "9", igst: "18", rm: "RM-001", rmper: "0.0156", uom: "Kgs", rmprice: "156" }, { id: "p2", cust: "Customer -1", part: "Cust-002", name: "Part-2", price: "320", hsn: "8708", cgst: "9", sgst: "9", igst: "18", rm: "RM-002", rmper: "0.021", uom: "Kgs", rmprice: "148" });
  [[10, "Process-1", "MC-01", "Machine-1", 900, 65, 75], [20, "Process-2", "MC-02", "Machine-2", 1200, 72, 85], [30, "Process-3", "MC-03", "Machine-3", 1800, 36, 50], [40, "Process-4", "MC-04", "Machine-4", 3600, 98, 125], [50, "Process-5", "MC-05", "Machine-5", 1500, 75, 100], [60, "Process-6 (Supplier Process)", "-", "-", "", "", ""], [70, "Process-7", "MC-06", "Machine-6", 2100, 120, 135], [80, "Process-8", "MC-07", "Machine-7", 720, 180, 200]].forEach((r, i) => store.proc.push(pr("q" + i, "Cust-001", r[0], r[1], r[2], r[3], r[4], r[5], r[6])));
  [[10, "Process-1", "MC-01", "Machine-1", 600, 40, 60], [20, "Process-2", "MC-02", "Machine-2", 900, 55, 70], [30, "Process-3", "MC-03", "Machine-3", 600, 30, 45]].forEach((r, i) => store.proc.push(pr("w" + i, "Cust-002", r[0], r[1], r[2], r[3], r[4], r[5], r[6])));
  store.tool.push({ id: "q0", code: "T-101", name: "Boring insert", cost: "150", edges: "4", life: "300", rem: "" });
  mstore["sales|" + MO] = [{ id: "s1", cust: "Customer -1", part: "Cust-001", price: "450", qty: "10000", deliv: MO + "-26", t1: "2000", t2: "3000" }, { id: "s2", cust: "Customer -1", part: "Cust-002", price: "320", qty: "4000", deliv: MO + "-24", t1: "", t2: "" }];
  mstore["ext|" + MO] = [2100, 550, 1500, 200, 300, 550, 800, 3000].map((v, i) => ({ id: "plan|q" + i, stock: String(v) })).concat([{ id: "rm|s1", avail: "5.2" }, { id: "plan|w0", stock: "300" }]);
  mstore["sact|" + MO] = [{ id: "s1", d1: "400", d2: "350", d3: "500" }];
  mstore["pact|" + MO] = [{ id: "q0", d1: "300", d2: "280" }, { id: "q1", d1: "250" }];
  const log = [];
  const diff = (k, old, nw, who) => { const o = {}; old.forEach((x) => (o[x.id] = x)); const n = {}; nw.forEach((x) => (n[x.id] = x)); nw.forEach((x) => { if (!o[x.id]) log.unshift({ at: new Date().toISOString(), by: who, kind: k, month: "", action: "add", ref: x.id, detail: { new: x } }); else if (JSON.stringify(o[x.id]) !== JSON.stringify(x)) log.unshift({ at: new Date().toISOString(), by: who, kind: k, month: "", action: "edit", ref: x.id, detail: { old: o[x.id], new: x } }); }); old.forEach((x) => { if (!n[x.id]) log.unshift({ at: new Date().toISOString(), by: who, kind: k, month: "", action: "delete", ref: x.id, detail: { old: x } }); }); };
  const mon = { sales: 1, ext: 1, sact: 1, pact: 1 };
  window.PPC_DEMO_SAVES = [];
  window.PPC_MASTER_SAVES = [];
  window.QP_DEMO.kmr_ppc_masters = () => ({ machines: [{ code: "MC-01", name: "Master Machine One" }, { code: "MC-02", name: "Master Machine Two" }], parts: [{ code: "Cust-001", name: "Master Part One", cust: "Customer -1", mat: "RM-001" }], customers: ["Customer -1"], rms: [{ code: "RM-001", name: "RM-001", spec: "RM-001", rate: 160 }], tools: [], pm: [] });
  window.PPC_TP_SAVES = [];
  window.QP_DEMO.kmr_ppc_toolplan = () => ({ tools: [{ code: "T-101", name: "Boring bar", rate: 850, life: 1200 }, { code: "T-202", name: "Insert", rate: 120, life: 400 }], plan: [{ part: "Cust-001", op: "20", code: "T-101", qty: 1 }], wi: [{ part: "Cust-001", op: "10", code: "W-1", name: "Drill 8 mm", life: 500, mc: "B-1" }] });
  window.QP_DEMO.kmr_ppc_toolplan_save = (a) => { window.PPC_TP_SAVES.push(a); return { ok: true }; };
  window.QP_DEMO.kmr_ppc_master_save = (a) => { window.PPC_MASTER_SAVES.push(a); return { ok: true }; };
  window.QP_DEMO.kmr_ppc_seed_b = () => ({ desp: [{ part: "Cust-001", day: "2026-12-02", qty: 200 }], rmstock: [] });
  window.QP_DEMO.kmr_ppc_seed = () => ({ sales: [{ part: "Cust-001", price: 99, qty: 10000, deliv: "2026-12-30" }], rm: [{ part: "Cust-001", mat: "EN8 bar", per: 0.52, rate: 78, onhand: 5.2 }], machines: { "MC-01": "Machine-1" } });
  window.QP_DEMO.kmr_ppc_load = (a) => { const recs = []; ["part", "proc", "tool", "cfg"].forEach((k) => store[k].forEach((x) => recs.push({ kind: k, month: "", data: x }))); Object.keys(mon).forEach((k) => (mstore[k + "|" + a.p_month] || []).forEach((x) => recs.push({ kind: k, month: a.p_month, data: x }))); return { recs }; };
  window.QP_DEMO.kmr_ppc_save = (a) => { const rows = JSON.parse(JSON.stringify(a.p_rows || [])); window.PPC_DEMO_SAVES.push(a.p_kind); if (mon[a.p_kind]) { const key = a.p_kind + "|" + a.p_month; diff(a.p_kind, mstore[key] || [], rows, "demo"); mstore[key] = rows; } else { diff(a.p_kind, store[a.p_kind], rows, "demo"); store[a.p_kind] = rows; } return { rows: rows.length }; };
  window.QP_DEMO.kmr_ppc_log = () => log;
})();
