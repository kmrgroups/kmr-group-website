/* Maintenance - Verification after shutdown; MMD - Process effectiveness and efficiency review; 8D - Service feedback and warranty register */
(function () {
  "use strict";
  const T = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  window.MNTSD = {
    app: "mnt", kind: "post_shutdown", prefix: "SD", format: "KMR/MNT/F-05",
    title: "Verification after shutdown",
    intro: "After a machine or line has stopped (planned maintenance, breakdown, long holiday, power failure) it is checked before production restarts: set-up verified, first piece approved, and the result recorded.",
    clauses: [["IATF", "8.5.1.4", "Verification after shutdown"]],
    sample: [{ machine: "CNC Turning 05", reason: "Planned maintenance", stopped_on: "2026-12-06", restarted_on: "2026-12-08", checks: "Axis reference, tool offsets, coolant level, first-piece dimensions measured on all special characteristics.", by: "Shift in-charge", result: "Accepted" }],
    fields: [
      { k: "machine", label: "Machine / line", type: "text", req: true },
      { k: "reason", label: "Reason for shutdown", type: "select", opts: ["Planned maintenance", "Breakdown", "Long holiday", "Power failure", "Other"], req: true },
      { k: "stopped_on", label: "Stopped on", type: "date" },
      { k: "restarted_on", label: "Restart date", type: "date", req: true },
      { k: "checks", label: "Checks done before restart", type: "area", hideInList: true, help: "Set-up verification, first-piece approval, special characteristics measured." },
      { k: "by", label: "Verified by", type: "text", req: true },
      { k: "result", label: "Result", type: "select", opts: ["Accepted", "Adjusted and accepted", "Not released"], tone: { Accepted: "g", "Adjusted and accepted": "a", "Not released": "r" }, req: true }
    ],
    summary: (rows) => `<span class="chip b">${rows.length} verification${rows.length === 1 ? "" : "s"}</span> <span class="chip g">${rows.filter((r) => r.result === "Accepted").length} accepted</span> <span class="chip a">${rows.filter((r) => r.result === "Adjusted and accepted").length} adjusted</span> <span class="chip r">${rows.filter((r) => r.result === "Not released").length} not released</span>`
  };
  window.MMDPE = {
    app: "mmd", kind: "process_review", prefix: "PE", format: "KMR/MMD/F-08",
    title: "Process effectiveness and efficiency review",
    intro: "Top management reviews how effective and efficient each manufacturing process is: the measure, the target, the actual and the action taken when the target is missed.",
    clauses: [["IATF", "5.1.1.2", "Process effectiveness and efficiency"]],
    sample: [{ process: "CNC machining - Unit-2", measure: "OEE (overall equipment effectiveness)", target: 75, actual: 68, review_date: "2026-12-05", gap_action: "Reduce set-up time with a quick-change fixture; review again in January.", owner: "Production head", status: "Action open" }],
    fields: [
      { k: "process", label: "Process / area", type: "text", req: true },
      { k: "measure", label: "Measure", type: "select", opts: ["OEE (overall equipment effectiveness)", "Efficiency %", "Utilisation %", "Rejection %", "Rework %", "On-time delivery %", "Other"], req: true },
      { k: "target", label: "Target", type: "num", req: true },
      { k: "actual", label: "Actual", type: "num", req: true },
      { k: "review_date", label: "Reviewed on", type: "date", req: true },
      { k: "gap_action", label: "Action for the gap", type: "area", hideInList: true },
      { k: "owner", label: "Owner", type: "text" },
      { k: "status", label: "Status", type: "select", opts: ["Target met", "Action open", "Action done"], tone: { "Target met": "g", "Action open": "a", "Action done": "g" }, def: "Action open" }
    ],
    summary: (rows) => `<span class="chip b">${rows.length} review${rows.length === 1 ? "" : "s"}</span> <span class="chip g">${rows.filter((r) => r.status === "Target met").length} target met</span> <span class="chip a">${rows.filter((r) => r.status === "Action open").length} action open</span>`
  };
  window.D8SW = {
    app: "d8", kind: "service_warranty", prefix: "SW", format: "KMR/8D/F-07",
    title: "Service feedback and warranty register",
    intro: "Information coming back from the customer or the field (returns, service reports, failures) and every warranty claim: what happened, who it was passed to, the cost and the action.",
    clauses: [["IATF", "8.5.5.1", "Feedback of information from service"], ["IATF", "10.2.5", "Warranty management systems"]],
    sample: [{ type: "Warranty claim", customer: "SEG Automotive", part: "F000 BV1 AE5 Pump housing", qty: 12, received_on: "2026-11-18", info: "Leak at the pressure port found in the customer's final test.", passed_to: "Quality", cost: 18500, action: "8D opened; 100% leak test added until the root cause is closed.", status: "Under analysis" }],
    fields: [
      { k: "type", label: "Type", type: "select", opts: ["Service feedback", "Warranty claim"], req: true },
      { k: "customer", label: "Customer", type: "text", req: true },
      { k: "part", label: "Part", type: "text", req: true },
      { k: "qty", label: "Quantity", type: "num" },
      { k: "received_on", label: "Received on", type: "date", req: true },
      { k: "info", label: "What was reported", type: "area", hideInList: true },
      { k: "passed_to", label: "Passed to", type: "select", opts: ["Quality", "Production", "Design", "Purchase", "Management"] },
      { k: "cost", label: "Cost (₹)", type: "num" },
      { k: "action", label: "Action taken", type: "area", hideInList: true },
      { k: "status", label: "Status", type: "select", opts: ["Received", "Under analysis", "Closed"], tone: { Received: "a", "Under analysis": "a", Closed: "g" }, def: "Received" }
    ],
    summary: (rows) => `<span class="chip b">${rows.length} record${rows.length === 1 ? "" : "s"}</span> <span class="chip a">${rows.filter((r) => r.type === "Warranty claim").length} warranty claims</span> <span class="chip b">₹${rows.filter((r) => r.type === "Warranty claim").reduce((a, r) => a + Number(r.cost || 0), 0).toLocaleString("en-IN")} warranty cost</span> <span class="chip a">${rows.filter((r) => r.status !== "Closed").length} not closed</span>`
  };
  window.TSKIMP = {
    app: "tsk", kind: "improvement", prefix: "CI", format: "KMR/TSK/F-03",
    title: "Continual improvement register",
    intro: "Every improvement the company decides to make: where the idea came from, the expected benefit, who does it, by when, and whether the benefit was checked afterwards.",
    clauses: [["ISO", "10.1", "Improvement - general"], ["IATF", "10.3.1", "Continual improvement - supplemental"]],
    sample: [{ title: "Quick-change fixture for CNC turning set-up", source: "Process performance data", area: "CNC machining - Unit-2", detail: "Set-up time is the biggest loss in the OEE review.", benefit: "Set-up time reduced by 30 minutes per change", owner: "Production head", due: "2027-01-31", status: "In progress", result: "" }],
    fields: [
      { k: "title", label: "Improvement", type: "text", req: true },
      { k: "source", label: "Where it came from", type: "select", opts: ["Customer feedback", "Audit finding", "Management review", "Process performance data", "Employee suggestion", "Other"], req: true },
      { k: "area", label: "Process / area", type: "text" },
      { k: "detail", label: "What will be improved", type: "area", hideInList: true },
      { k: "benefit", label: "Expected benefit", type: "text" },
      { k: "owner", label: "Owner", type: "text", req: true },
      { k: "due", label: "Due date", type: "date" },
      { k: "status", label: "Status", type: "select", opts: ["Idea", "Planned", "In progress", "Done", "Benefit checked"], tone: { Idea: "x", Planned: "a", "In progress": "a", Done: "g", "Benefit checked": "g" }, def: "Idea" },
      { k: "result", label: "Result seen", type: "area", hideInList: true }
    ],
    summary: (rows) => `<span class="chip b">${rows.length} improvement${rows.length === 1 ? "" : "s"}</span> <span class="chip a">${rows.filter((r) => r.status === "Planned" || r.status === "In progress").length} in progress</span> <span class="chip g">${rows.filter((r) => r.status === "Benefit checked").length} benefit checked</span> <span class="chip r">${rows.filter((r) => r.due && r.due < T() && r.status !== "Done" && r.status !== "Benefit checked").length} late</span>`
  };
})();
