/* Capacity Planner - Production scheduling record (IATF 16949 8.5.1.7) */
(function () {
  "use strict";
  window.CAPSCHED = {
    app: "capacity", kind: "schedule_release", prefix: "PS", format: "KMR/CAP/F-04",
    title: "Production scheduling record",
    intro: "Every production schedule that is issued: the period, what it is based on (customer orders or demand), who released it, what changed afterwards and how well the shop floor followed it.",
    clauses: [["IATF", "8.5.1.7", "Production scheduling"]],
    sample: [{ period: "Dec 2026 - week 50", area: "Unit-2 machining", basis: "Customer orders", released_on: "2026-12-07", released_by: "Planning head", changes: "Two orders moved up on 9 Dec after a customer pull.", adherence: 94, status: "Released" }],
    fields: [
      { k: "period", label: "Schedule period", type: "text", req: true },
      { k: "area", label: "Plant / area", type: "text", req: true },
      { k: "basis", label: "Based on", type: "select", opts: ["Customer orders", "Customer demand forecast", "Stock replenishment", "Mixed"], req: true },
      { k: "released_on", label: "Released on", type: "date", req: true },
      { k: "released_by", label: "Released by", type: "text", req: true },
      { k: "changes", label: "Changes after release", type: "area", hideInList: true },
      { k: "adherence", label: "Schedule adherence %", type: "num" },
      { k: "status", label: "Status", type: "select", opts: ["Draft", "Released", "Closed"], tone: { Draft: "a", Released: "g", Closed: "x" }, def: "Released" }
    ],
    summary: (rows) => { const a = rows.filter((r) => r.adherence !== "" && r.adherence != null); const avg = a.length ? Math.round(a.reduce((x, r) => x + Number(r.adherence), 0) / a.length) : null; return `<span class="chip b">${rows.length} schedule${rows.length === 1 ? "" : "s"}</span> <span class="chip g">${rows.filter((r) => r.status === "Released").length} released</span> <span class="chip ${avg != null && avg < 90 ? "r" : "g"}">${avg == null ? "no adherence yet" : "average adherence " + avg + "%"}</span>`; }
  };
})();
