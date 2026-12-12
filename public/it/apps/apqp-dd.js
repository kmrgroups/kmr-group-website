/* APQP Planner - Design and development register and Product safety / preventive action register */
(function () {
  "use strict";
  const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  const prog = ["Not started", "In progress", "Complete"];
  const pt = { "Not started": "a", "In progress": "a", Complete: "g" };
  window.APQPDD = {
    app: "apqp", kind: "design_dev", prefix: "DD", format: "KMR/APQP/F-08",
    title: "Design and development register",
    intro: "One line for every product or process design: the plan, the design inputs, the design reviews, verification, validation and the prototype programme.",
    clauses: [["ISO", "8.3.1", "Design and development - general"], ["ISO", "8.3.3", "Design and development inputs"], ["ISO", "8.3.4", "Design and development controls"], ["IATF", "8.3.1.1", "Design and development - supplemental"], ["IATF", "8.3.3.1", "Product design input"], ["IATF", "8.3.4.1", "Monitoring"], ["IATF", "8.3.4.2", "Design and development validation"], ["IATF", "8.3.4.3", "Prototype programme"]],
    sample: [{ project: "Drive Flange DP-1101 (SEG Automotive)", stage: "Verification", plan: "Design and process development plan approved; owner Design head; review at every APQP phase gate.", inputs: "Customer drawing rev C, special characteristics, material EN8, legal and recycling requirements.", review_date: "2026-11-20", review_result: "Accepted with actions", verification: "In progress", validation: "Not started", prototype: "In progress", actions: "Close gauge R&R before validation." }],
    fields: [
      { k: "project", label: "Part / programme", type: "text", req: true },
      { k: "stage", label: "Stage", type: "select", opts: ["Planning", "Inputs fixed", "Design review", "Verification", "Validation", "Released"], req: true },
      { k: "plan", label: "Development plan, stages and responsibilities", type: "area", hideInList: true },
      { k: "inputs", label: "Design inputs", type: "area", hideInList: true, help: "Customer requirements, special characteristics, statutory and regulatory needs, lessons from earlier programmes." },
      { k: "review_date", label: "Design review date", type: "date" },
      { k: "review_result", label: "Review result", type: "select", opts: ["Accepted", "Accepted with actions", "Repeat review"], tone: { Accepted: "g", "Accepted with actions": "a", "Repeat review": "r" } },
      { k: "verification", label: "Design verification", type: "select", opts: prog, tone: pt, def: "Not started" },
      { k: "validation", label: "Design validation", type: "select", opts: prog, tone: pt, def: "Not started" },
      { k: "prototype", label: "Prototype programme", type: "select", opts: ["Not required", "Planned", "In progress", "Complete"], tone: { "Not required": "x", Planned: "a", "In progress": "a", Complete: "g" }, def: "Planned" },
      { k: "actions", label: "Open actions", type: "area", hideInList: true }
    ],
    summary: (rows) => `<span class="chip b">${rows.length} design${rows.length === 1 ? "" : "s"}</span> <span class="chip a">${rows.filter((r) => r.stage !== "Released").length} in progress</span> <span class="chip g">${rows.filter((r) => r.validation === "Complete").length} validated</span> <span class="chip r">${rows.filter((r) => r.review_result === "Repeat review").length} review to repeat</span>`
  };
  window.APQPSP = {
    app: "apqp", kind: "safety_prevent", prefix: "SP", format: "KMR/APQP/F-09",
    title: "Product safety and preventive action register",
    intro: "Product safety: parts and characteristics that affect the safety of people or the law, and how they are controlled. Preventive action: a possible problem found early and the action taken before it happens.",
    clauses: [["IATF", "4.4.1.2", "Product safety"], ["IATF", "6.1.2.2", "Preventive action"]],
    sample: [{ type: "Product safety", project: "Pump housing F000BV1AE5", description: "Leak-tight wall at the pressure port is a safety characteristic.", control: "100% leak test, special characteristic marked on drawing and control plan, records kept 15 years.", owner: "Quality head", due: "2026-12-31", status: "Open" }],
    fields: [
      { k: "type", label: "Type", type: "select", opts: ["Product safety", "Preventive action"], req: true },
      { k: "project", label: "Part / process", type: "text", req: true },
      { k: "description", label: "Safety characteristic or possible problem", type: "area", req: true, hideInList: true },
      { k: "control", label: "Control or preventive action", type: "area", hideInList: true },
      { k: "owner", label: "Owner", type: "text" },
      { k: "due", label: "Due date", type: "date" },
      { k: "status", label: "Status", type: "select", opts: ["Open", "Done", "Effectiveness checked"], tone: { Open: "a", Done: "g", "Effectiveness checked": "g" }, def: "Open" }
    ],
    summary: (rows) => { const t = today(); return `<span class="chip b">${rows.length} record${rows.length === 1 ? "" : "s"}</span> <span class="chip g">${rows.filter((r) => r.type === "Product safety").length} product safety</span> <span class="chip a">${rows.filter((r) => r.type === "Preventive action" && r.status === "Open").length} preventive actions open</span> <span class="chip r">${rows.filter((r) => r.status === "Open" && r.due && r.due < t).length} late</span>`; }
  };
})();
