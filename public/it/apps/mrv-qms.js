/* Management Review - the review meeting record and its actions.
   ISO 9001:2015 9.3.1, 9.3.2 (a-f), 9.3.3 · IATF 16949:2016 9.3.1.1, 9.3.2.1 (a-k), 9.3.3.1 · VDA 6.3 (P2, P5, P6.7, P7 evidence) */
(function () {
  "use strict";
  const A = (k, label, help) => ({ k, label, type: "area", hideInList: true, help });
  window.MRVREV = {
    app: "mrv", kind: "review", prefix: "MR", format: "KMR/MRV/F-01",
    title: "Management review meeting record",
    intro: "One record for every management review. Top management reviews the quality system at planned intervals (at least once a year; more often when customer performance or changes call for it). Fill each input from the figures on the Dashboards tab and the apps named in the box above, then write the outputs.",
    clauses: [["ISO", "9.3.1", "Management review - general"], ["IATF", "9.3.1.1", "Management review - supplemental"], ["ISO", "9.3.2", "Management review inputs"], ["IATF", "9.3.2.1", "Management review inputs - supplemental"], ["ISO", "9.3.3", "Management review outputs"], ["IATF", "9.3.3.1", "Management review outputs - supplemental"]],
    fields: [
      { k: "review_date", label: "Review date", type: "date", req: true },
      { k: "period", label: "Period reviewed", type: "text", req: true, help: "For example Dec-25 to Nov-26" },
      { k: "chair", label: "Chaired by (top management)", type: "text", req: true },
      { k: "status", label: "Status", type: "select", opts: ["Planned", "Held", "Minutes issued", "Actions closed"], tone: { Planned: "a", Held: "b", "Minutes issued": "g", "Actions closed": "g" }, def: "Planned" },
      { k: "next_review", label: "Next review planned on", type: "date" },
      A("attendees", "Attendees (name and role)", "Top management and the heads of the processes reviewed"),
      A("interval", "Why this review interval (IATF 9.3.1.1)", "At least once a year. Say why it is more often if customer targets are missed, issues changed or performance dropped."),
      A("suitability", "Is the quality system suitable, adequate, effective and in line with the company direction? (ISO 9.3.1)", "Top management's conclusion"),
      /* ISO 9001 9.3.2 inputs */
      A("in_a", "ISO 9.3.2 a · Status of actions from previous reviews", "Each earlier action: done, open or late. The Review actions tab lists them."),
      A("in_b", "ISO 9.3.2 b · Changes in external and internal issues that matter to the quality system", "Customers, laws, market, technology, people, plant, interested parties (see Policy & objectives in Minutes Of Meetings)"),
      A("in_c1", "ISO 9.3.2 c1 · Customer satisfaction and feedback from interested parties (trend)", "Complaints, scorecards, audits by customers, feedback"),
      A("in_c2", "ISO 9.3.2 c2 · Extent to which the quality objectives are met (trend)", "Each objective: target, actual, trend"),
      A("in_c3", "ISO 9.3.2 c3 · Process performance and conformity of products and services (trend)", "Rejection, scrap, PPM, delivery, process results (VDA 6.3 P6.7)"),
      A("in_c4", "ISO 9.3.2 c4 · Nonconformities and corrective actions (trend)", "8D problems opened, closed, repeated"),
      A("in_c5", "ISO 9.3.2 c5 · Monitoring and measurement results (trend)", "Calibration status, SPC, MSA, inspection results"),
      A("in_c6", "ISO 9.3.2 c6 · Audit results (trend)", "System, process (VDA 6.3), product and supplier audits"),
      A("in_c7", "ISO 9.3.2 c7 · Performance of external providers (trend)", "Supplier quality, delivery, certificates, development (VDA 6.3 P5)"),
      A("in_d", "ISO 9.3.2 d · Adequacy of resources", "People, machines, tools, gauges, space, money"),
      A("in_e", "ISO 9.3.2 e · Effectiveness of actions taken on risks and opportunities", "Risk register, FMEA actions, contingency plans"),
      A("in_f", "ISO 9.3.2 f · Opportunities for improvement", "Ideas and improvements proposed"),
      /* IATF 16949 9.3.2.1 supplemental inputs */
      A("iatf_a", "IATF 9.3.2.1 a · Cost of poor quality (internal and external failure cost)", "Rejection and scrap cost, rework, warranty, sorting; see the Dashboards tab"),
      A("iatf_b", "IATF 9.3.2.1 b · Measures of process effectiveness", "How well each process reaches its planned result"),
      A("iatf_c", "IATF 9.3.2.1 c · Measures of process efficiency for product realization processes", "OEE, running vs idle hours, set-up time, yield"),
      A("iatf_d", "IATF 9.3.2.1 d · Product conformance", "First-time quality, PPM, customer returns"),
      A("iatf_e", "IATF 9.3.2.1 e · Manufacturing feasibility assessments for changes and new facilities or products", "Results of feasibility reviews (APQP)"),
      A("iatf_f", "IATF 9.3.2.1 f · Customer satisfaction against the objectives", "Targets and actual (IATF 9.1.2)"),
      A("iatf_g", "IATF 9.3.2.1 g · Performance to maintenance objectives", "MTBF, MTTR, planned maintenance done, breakdown hours"),
      A("iatf_h", "IATF 9.3.2.1 h · Warranty performance (where applicable)", "Warranty and service claims"),
      A("iatf_i", "IATF 9.3.2.1 i · Customer scorecards (where applicable)", "Each customer's rating and the gap to target"),
      A("iatf_j", "IATF 9.3.2.1 j · Potential field failures found by risk analysis (for example FMEA)", "High-severity items and their actions"),
      A("iatf_k", "IATF 9.3.2.1 k · Actual field failures and their impact on safety or the environment", "Failures at the customer or in use"),
      /* outputs */
      A("out_improve", "ISO 9.3.3 · Output: opportunities for improvement", "Decisions taken; each one goes to the Review actions tab"),
      A("out_change", "ISO 9.3.3 · Output: any need for changes to the quality system", "Policy, processes, documents, organisation"),
      A("out_resource", "ISO 9.3.3 · Output: resource needs", "People, machines, training, money, with who approves"),
      A("out_customer", "IATF 9.3.3.1 · Output: action plan when customer performance targets are not met", "For each missed target: the plan, owner and date"),
      { k: "approved_by", label: "Approved by (top management)", type: "text" }
    ],
    summary: (rows) => {
      const t = (new Date()).toISOString().slice(0, 10), last = rows.map((r) => r.review_date).filter(Boolean).sort().pop();
      const days = last ? Math.floor((new Date(t) - new Date(last)) / 86400000) : null;
      return `<span class="chip b">${rows.length} review${rows.length === 1 ? "" : "s"}</span> <span class="chip ${days == null || days > 365 ? "r" : "g"}">${last ? "last review " + days + " days ago" : "no review recorded yet"}</span> <span class="chip ${days == null || days > 365 ? "r" : "g"}">${days == null || days > 365 ? "review due: at least once a year" : "within the yearly limit"}</span>`;
    }
  };
  window.MRVACT = {
    app: "mrv", kind: "action", prefix: "MA", format: "KMR/MRV/F-02",
    title: "Management review actions (outputs)",
    intro: "Every output of a management review as an action with an owner and a date: improvement, a change to the quality system, a resource need, or an action plan for a missed customer target. The status of these actions is the first input of the next review.",
    clauses: [["ISO", "9.3.3", "Management review outputs"], ["IATF", "9.3.3.1", "Management review outputs - supplemental"], ["ISO", "9.3.2", "Input a: status of actions from previous reviews"], ["ISO", "10.1", "Improvement - general"]],
    fields: [
      { k: "review_ref", label: "Review (MR number or date)", type: "text", req: true },
      { k: "type", label: "Output type", type: "select", opts: ["Opportunity for improvement", "Change to the quality system", "Resource need", "Customer target action plan"], req: true },
      { k: "action", label: "Action", type: "text", req: true },
      { k: "gap", label: "KPI gap it closes", type: "text", help: "Which measure is short of target, and by how much" },
      { k: "owner", label: "Owner", type: "text", req: true },
      { k: "due", label: "Due date", type: "date", req: true },
      { k: "status", label: "Status", type: "select", opts: ["Open", "In progress", "Done", "Effect checked"], tone: { Open: "a", "In progress": "a", Done: "b", "Effect checked": "g" }, def: "Open" },
      { k: "effect", label: "Effect seen / how it was checked", type: "area", hideInList: true }
    ],
    summary: (rows) => { const t = (new Date()).toISOString().slice(0, 10); const open = rows.filter((r) => r.status === "Open" || r.status === "In progress"); return `<span class="chip b">${rows.length} action${rows.length === 1 ? "" : "s"}</span> <span class="chip a">${open.length} open</span> <span class="chip r">${open.filter((r) => r.due && r.due < t).length} late</span> <span class="chip g">${rows.filter((r) => r.status === "Effect checked").length} effect checked</span>`; }
  };
})();
