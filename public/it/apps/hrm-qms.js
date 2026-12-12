/* HRM & Payroll - Competence and training register; Responsibility, authority and policy register */
(function () {
  "use strict";
  window.HRMCOMP = {
    app: "hrms", kind: "competence", prefix: "CP", format: "KMR/HRM/F-10",
    title: "Competence and training register",
    intro: "For every person and job: the competence needed, whether the person is competent, the on-the-job training given and the check that the training worked. People who audit suppliers or customers (second-party auditors) are listed with their qualification.",
    clauses: [["IATF", "7.2.1", "Competence - supplemental"], ["IATF", "7.2.2", "Competence - on-the-job training"], ["IATF", "7.2.4", "Second-party auditor competency"]],
    sample: [{ person: "Operator, CNC turning", role: "CNC turning operator", needed: "Set-up check, first-piece inspection, gauge use, reaction plan.", status: "Competent", ojt: "Done", ojt_date: "2026-10-05", trainer: "Shift in-charge", effect_date: "2026-11-05", auditor: "No", auditor_qual: "", qual_valid: "" }],
    fields: [
      { k: "person", label: "Person", type: "text", req: true },
      { k: "role", label: "Job / activity", type: "text", req: true },
      { k: "needed", label: "Competence needed", type: "area", hideInList: true, help: "Skills, knowledge, tests and customer requirements for this job." },
      { k: "status", label: "Competence", type: "select", opts: ["Competent", "Training in progress", "Not yet competent"], tone: { Competent: "g", "Training in progress": "a", "Not yet competent": "r" }, req: true },
      { k: "ojt", label: "On-the-job training", type: "select", opts: ["Not needed", "Planned", "In progress", "Done"], tone: { "Not needed": "x", Planned: "a", "In progress": "a", Done: "g" }, def: "Planned" },
      { k: "ojt_date", label: "Training date", type: "date" },
      { k: "trainer", label: "Trainer", type: "text", hideInList: true },
      { k: "effect_date", label: "Effectiveness check date", type: "date", help: "The day you checked that the training worked." },
      { k: "auditor", label: "Second-party auditor", type: "select", opts: ["No", "Yes"], def: "No" },
      { k: "auditor_qual", label: "Auditor qualification", type: "text", hideInList: true, help: "For example IATF 16949 / VDA 6.3 auditor certificate, years of audit experience." },
      { k: "qual_valid", label: "Qualification valid till", type: "date" }
    ],
    summary: (rows) => { const t = new Date(Date.now() + 19800000).toISOString().slice(0, 10); return `<span class="chip b">${rows.length} record${rows.length === 1 ? "" : "s"}</span> <span class="chip g">${rows.filter((r) => r.status === "Competent").length} competent</span> <span class="chip a">${rows.filter((r) => r.status === "Training in progress").length} in training</span> <span class="chip r">${rows.filter((r) => r.status === "Not yet competent").length} not yet competent</span> <span class="chip b">${rows.filter((r) => r.auditor === "Yes").length} second-party auditors</span> <span class="chip r">${rows.filter((r) => r.qual_valid && r.qual_valid < t).length} qualification expired</span>`; }
  };
  window.HRMRESP = {
    app: "hrms", kind: "responsibility", prefix: "RA", format: "KMR/HRM/F-11",
    title: "Responsibility, authority and policy register",
    intro: "Who owns each process, who has the authority for product requirements and corrective actions, and which policies (quality policy, code of conduct, anti-bribery, whistle-blowing) were told to which people and when.",
    clauses: [["ISO", "5.2.2", "Communicating the quality policy"], ["IATF", "5.1.1.1", "Corporate responsibility"], ["IATF", "5.1.1.3", "Process owners"], ["IATF", "5.3.2", "Responsibility and authority for product requirements and corrective actions"]],
    sample: [{ type: "Process owner", item: "Machining process", person: "Production head", authority: "Owns process performance, reacts to out-of-control signals, approves changes.", told_to: "Production team", told_on: "2026-11-02", review_due: "2027-11-01", status: "Current" }],
    fields: [
      { k: "type", label: "Type", type: "select", opts: ["Process owner", "Authority for product requirements", "Authority for corrective action", "Quality policy", "Code of conduct", "Anti-bribery policy", "Whistle-blowing and escalation"], req: true },
      { k: "item", label: "Process or policy", type: "text", req: true },
      { k: "person", label: "Person responsible", type: "text", req: true },
      { k: "authority", label: "Responsibility and authority", type: "area", hideInList: true },
      { k: "told_to", label: "Communicated to", type: "text" },
      { k: "told_on", label: "Communicated on", type: "date" },
      { k: "review_due", label: "Review due", type: "date" },
      { k: "status", label: "Status", type: "select", opts: ["Current", "Review due", "Withdrawn"], tone: { Current: "g", "Review due": "a", Withdrawn: "x" }, def: "Current" }
    ],
    summary: (rows) => { const t = new Date(Date.now() + 19800000).toISOString().slice(0, 10); return `<span class="chip b">${rows.length} record${rows.length === 1 ? "" : "s"}</span> <span class="chip g">${rows.filter((r) => r.type === "Process owner").length} process owners</span> <span class="chip g">${rows.filter((r) => /policy|conduct|escalation/i.test(r.type || "")).length} policies communicated</span> <span class="chip r">${rows.filter((r) => r.review_due && r.review_due < t && r.status !== "Withdrawn").length} review overdue</span>`; }
  };
})();
