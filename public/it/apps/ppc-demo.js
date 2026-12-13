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
})();
