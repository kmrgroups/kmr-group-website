/* Process Documents - QMS records (processes, documents, changes) and Release records (process design input, job set-up, release, appearance, acceptance criteria) */
(function () {
  "use strict";
  window.PDQ1 = {
    app: "pd", kind: "qms_docs", prefix: "QD", format: "KMR/PD/F-12",
    title: "QMS processes, documents and changes register",
    intro: "The processes of the quality system and how they follow each other, the controlled documents of the quality system, and every change to customer or product requirements.",
    clauses: [["ISO", "4.4", "Quality management system and its processes"], ["ISO", "8.2.4", "Changes to requirements for products and services"], ["IATF", "7.5.1.1", "Quality management system documentation"]],
    sample: [{ type: "Process description", title: "Machining process", doc_no: "QP-07 rev 02", detail: "Inputs: approved raw material and route sheet. Outputs: machined part. Sequence: after Incoming inspection, before Final inspection. Measures: rejection %, OEE.", owner: "Production head", date: "2026-11-02", status: "Current" }],
    fields: [
      { k: "type", label: "Type", type: "select", opts: ["Process description", "Quality manual / procedure", "Change of requirements"], req: true },
      { k: "title", label: "Title", type: "text", req: true },
      { k: "doc_no", label: "Document no. and revision", type: "text" },
      { k: "detail", label: "Inputs, outputs, sequence, measures, or the change and who was told", type: "area", hideInList: true },
      { k: "owner", label: "Owner", type: "text" },
      { k: "date", label: "Date", type: "date" },
      { k: "status", label: "Status", type: "select", opts: ["Current", "Under review", "Superseded"], tone: { Current: "g", "Under review": "a", Superseded: "x" }, def: "Current" }
    ],
    summary: (rows) => `<span class="chip b">${rows.length} record${rows.length === 1 ? "" : "s"}</span> <span class="chip g">${rows.filter((r) => r.type === "Process description").length} processes</span> <span class="chip b">${rows.filter((r) => r.type === "Quality manual / procedure").length} documents</span> <span class="chip a">${rows.filter((r) => r.type === "Change of requirements").length} requirement changes</span>`
  };
  window.PDQ2 = {
    app: "pd", kind: "release_checks", prefix: "RC", format: "KMR/PD/F-13",
    title: "Process design input and release records",
    intro: "Per part: the manufacturing process design input, the job set-up verification, the release of the product, appearance items and the acceptance criteria.",
    clauses: [["IATF", "8.3.3.2", "Manufacturing process design input"], ["IATF", "8.5.1.3", "Verification of job set-ups"], ["IATF", "8.6.1", "Release of products and services - supplemental"], ["IATF", "8.6.3", "Appearance items"], ["IATF", "8.6.6", "Acceptance criteria"]],
    sample: [{ part: "F000 BV1 AE5 Pump housing", type: "Job set-up verification", detail: "First-piece checked on all special characteristics with calibrated gauges before the batch starts.", criteria: "All dimensions within drawing tolerance; Cpk 1.67 on special characteristics.", by: "Quality inspector", date: "2026-12-04", result: "Accepted" }],
    fields: [
      { k: "part", label: "Part", type: "text", req: true },
      { k: "type", label: "Type", type: "select", opts: ["Manufacturing process design input", "Job set-up verification", "Release of product", "Appearance item", "Acceptance criteria"], req: true },
      { k: "detail", label: "Detail", type: "area", hideInList: true },
      { k: "criteria", label: "Criteria / standard", type: "text", hideInList: true },
      { k: "by", label: "Done by", type: "text" },
      { k: "date", label: "Date", type: "date" },
      { k: "result", label: "Result", type: "select", opts: ["Accepted", "Rejected", "Pending"], tone: { Accepted: "g", Rejected: "r", Pending: "a" }, def: "Pending" }
    ],
    summary: (rows) => `<span class="chip b">${rows.length} record${rows.length === 1 ? "" : "s"}</span> <span class="chip g">${rows.filter((r) => r.result === "Accepted").length} accepted</span> <span class="chip a">${rows.filter((r) => r.result === "Pending").length} pending</span> <span class="chip r">${rows.filter((r) => r.result === "Rejected").length} rejected</span>`
  };
})();
