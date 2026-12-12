/* CRM & RFQ - Customer requirements register; Minutes of Meetings - Context, policy, scope and objectives register */
(function () {
  "use strict";
  const T = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  window.CRMREQ = {
    app: "crm", kind: "customer_req", prefix: "CR", format: "KMR/CRM/F-05",
    title: "Customer requirements and agreements register",
    intro: "What each customer needs and has agreed: customer-specific requirements, legal needs, how we communicate, service agreements, and actions to keep the customer satisfied.",
    clauses: [["ISO", "4.2", "Needs of interested parties"], ["ISO", "5.1.2", "Customer focus"], ["IATF", "4.3.2", "Customer-specific requirements"], ["IATF", "8.2.1.1", "Customer communication - supplemental"], ["IATF", "8.2.2.1", "Determining requirements - supplemental"], ["IATF", "8.5.5.2", "Service agreement with customer"]],
    sample: [{ customer: "SEG Automotive", type: "Customer-specific requirement", requirement: "Use the customer's PPAP workbook; ship with the label standard in the customer manual; report a quality alert within 24 hours.", ref: "SEG CSR rev 4", owner: "Quality head", agreed_on: "2026-09-15", review_due: "2027-09-14", status: "Agreed" }],
    fields: [
      { k: "customer", label: "Customer / interested party", type: "text", req: true },
      { k: "type", label: "Type", type: "select", opts: ["Customer-specific requirement", "Statutory and regulatory requirement", "Interested party and its needs", "Communication agreement", "Service agreement", "Customer focus action"], req: true },
      { k: "requirement", label: "Requirement or agreement", type: "area", req: true, hideInList: true, help: "Written in plain words. For communication: language, contact person, format, response time." },
      { k: "ref", label: "Customer document / reference", type: "text" },
      { k: "owner", label: "Owner", type: "text" },
      { k: "agreed_on", label: "Agreed on", type: "date" },
      { k: "review_due", label: "Review due", type: "date" },
      { k: "status", label: "Status", type: "select", opts: ["Open", "Agreed", "Under review", "Closed"], tone: { Open: "a", Agreed: "g", "Under review": "a", Closed: "x" }, def: "Open" }
    ],
    summary: (rows) => `<span class="chip b">${rows.length} record${rows.length === 1 ? "" : "s"}</span> <span class="chip g">${rows.filter((r) => r.type === "Customer-specific requirement").length} customer-specific requirements</span> <span class="chip b">${rows.filter((r) => r.type === "Service agreement").length} service agreements</span> <span class="chip a">${rows.filter((r) => r.status === "Open").length} open</span> <span class="chip r">${rows.filter((r) => r.review_due && r.review_due < T() && r.status !== "Closed").length} review overdue</span>`
  };
  window.MOMCTX = {
    app: "mom", kind: "qms_context", prefix: "QC", format: "KMR/MOM/F-04",
    title: "Context, quality policy, scope and objectives register",
    intro: "The matters decided in management meetings that shape the quality system: issues that affect the company, the quality policy, the scope of the quality system and the quality objectives with their targets.",
    clauses: [["ISO", "4.1", "Context of the organisation"], ["ISO", "4.3", "Scope of the quality system"], ["ISO", "5.2.1", "Establishing the quality policy"], ["IATF", "4.3.1", "Scope - supplemental"], ["IATF", "6.2.2.1", "Quality objectives - supplemental"]],
    sample: [{ type: "Quality objective", title: "Customer rejection below 500 ppm", detail: "Reduce customer rejection to below 500 parts per million by March.", measure: "ppm = rejected / delivered x 1,000,000", target: "< 500 ppm", meeting: "Management review, Nov 2026", owner: "Quality head", due: "2027-03-31", status: "On track" }],
    fields: [
      { k: "type", label: "Type", type: "select", opts: ["Internal or external issue", "Quality policy", "Scope of the quality system", "Quality objective"], req: true },
      { k: "title", label: "Title", type: "text", req: true },
      { k: "detail", label: "Detail", type: "area", hideInList: true, help: "For the scope: products, processes, sites and anything left out with its reason." },
      { k: "measure", label: "How it is measured", type: "text", hideInList: true },
      { k: "target", label: "Target", type: "text" },
      { k: "meeting", label: "Decided in meeting", type: "text" },
      { k: "owner", label: "Owner", type: "text" },
      { k: "due", label: "Due / review date", type: "date" },
      { k: "status", label: "Status", type: "select", opts: ["On track", "At risk", "Achieved", "Review due"], tone: { "On track": "g", "At risk": "r", Achieved: "g", "Review due": "a" }, def: "On track" }
    ],
    summary: (rows) => `<span class="chip b">${rows.length} record${rows.length === 1 ? "" : "s"}</span> <span class="chip g">${rows.filter((r) => r.type === "Quality objective").length} quality objectives</span> <span class="chip b">${rows.filter((r) => r.type === "Quality policy").length} policy</span> <span class="chip r">${rows.filter((r) => r.status === "At risk").length} at risk</span> <span class="chip a">${rows.filter((r) => r.due && r.due < T() && r.status !== "Achieved").length} past date</span>`
  };
})();
