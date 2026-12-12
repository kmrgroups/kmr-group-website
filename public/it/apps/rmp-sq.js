/* Raw Material & Packing - Supplier quality register (IATF 16949: 4.4.1.1, 8.4.1.1, 8.4.1.3, 8.4.2.2, 8.4.2.3, 8.4.2.3.1, 8.4.2.5, 8.4.3.1, 8.6.4, 8.6.5) */
(function () {
  "use strict";
  const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  const soon = () => new Date(Date.now() + 19800000 + 60 * 864e5).toISOString().slice(0, 10);
  window.RMPSQ = function (suppliers) {
    return {
      app: "rmp", kind: "supplier_quality", prefix: "SQ", format: "KMR/RMP/F-07",
      title: "Supplier quality register",
      intro: "One line for every supplier of raw material and packing: is the supplier approved, how its quality system and legal compliance are shown, how each lot is accepted, and what development is planned.",
      clauses: [["IATF", "4.4.1.1", "Conformance of products and processes"], ["IATF", "8.4.1.1", "Externally provided products - general"], ["IATF", "8.4.1.3", "Customer-directed sources"], ["IATF", "8.4.2.2", "Statutory and regulatory requirements"], ["IATF", "8.4.2.3", "Supplier quality system development"], ["IATF", "8.4.2.3.1", "Embedded software"], ["IATF", "8.4.2.5", "Supplier development"], ["IATF", "8.4.3.1", "Information for suppliers"], ["IATF", "8.6.4", "Acceptance of purchased items"], ["IATF", "8.6.5", "Statutory and regulatory conformity"]],
      sample: [
        { supplier: "Coimbatore Steels", approval: "Approved", source: "Own choice", qms: "IATF 16949 certified", cert_valid: "2027-08-31", accept: "Test certificate review", evidence: "Material test certificate with heat number for every lot", statutory: "Compliant", software: "Not applicable", info: "Drawing, material specification, packing instruction", dev_action: "", dev_due: "" },
        { supplier: "Rajkot Forgings", approval: "Conditional", source: "Customer-directed (directed buy)", directed_by: "SEG Automotive", qms: "ISO 9001 certified", cert_valid: "2026-12-31", accept: "Incoming inspection", evidence: "Test certificate and first-piece report", statutory: "Being checked", software: "Not applicable", info: "Drawing and PPAP level 3 request", dev_action: "Move to IATF 16949 certification", dev_due: "2027-06-30" }],
      fields: [
        { k: "supplier", label: "Supplier", type: "select", req: true, opts: () => (suppliers() || []).map((s) => s.name || s.code) },
        { k: "approval", label: "Approval status", type: "select", opts: ["Approved", "Conditional", "Under evaluation", "Not approved"], tone: { Approved: "g", Conditional: "a", "Under evaluation": "a", "Not approved": "r" }, req: true },
        { k: "source", label: "Source", type: "select", opts: ["Own choice", "Customer-directed (directed buy)"], def: "Own choice" },
        { k: "directed_by", label: "Customer who directs (directed buy only)", type: "text", hideInList: true },
        { k: "qms", label: "Quality system of the supplier", type: "select", opts: ["IATF 16949 certified", "ISO 9001 certified", "Second-party audit accepted by customer", "In development", "Not certified"], tone: { "IATF 16949 certified": "g", "ISO 9001 certified": "g", "Second-party audit accepted by customer": "a", "In development": "a", "Not certified": "r" }, req: true },
        { k: "cert_valid", label: "Certificate valid till", type: "date" },
        { k: "evidence", label: "Evidence needed with every lot", type: "text", hideInList: true, help: "For example material test certificate with heat number, analysis report." },
        { k: "accept", label: "How each lot is accepted", type: "select", opts: ["Test certificate review", "Incoming inspection", "Sample inspection", "Test certificate and inspection", "Second-party audit"], req: true },
        { k: "statutory", label: "Legal / statutory requirements met", type: "select", opts: ["Compliant", "Being checked", "Not compliant"], tone: { Compliant: "g", "Being checked": "a", "Not compliant": "r" }, req: true },
        { k: "software", label: "Product with embedded software", type: "select", opts: ["Not applicable", "Yes - controlled", "Yes - not yet controlled"], def: "Not applicable" },
        { k: "info", label: "Information sent to the supplier", type: "area", hideInList: true, help: "Drawing, specification, packing instruction, PPAP level, special characteristics." },
        { k: "dev_action", label: "Supplier development action", type: "area", hideInList: true },
        { k: "dev_due", label: "Development action due", type: "date" }
      ],
      summary: (rows) => {
        const n = (f) => rows.filter(f).length, t = today(), s = soon();
        return `<span class="chip b">${rows.length} supplier${rows.length === 1 ? "" : "s"}</span> <span class="chip g">${n((r) => r.approval === "Approved")} approved</span> <span class="chip a">${n((r) => r.cert_valid && r.cert_valid >= t && r.cert_valid <= s)} certificate ends in 60 days</span> <span class="chip r">${n((r) => r.cert_valid && r.cert_valid < t)} certificate expired</span> <span class="chip r">${n((r) => r.statutory === "Not compliant")} not compliant</span> <span class="chip r">${n((r) => r.dev_due && r.dev_due < t && r.dev_action)} development late</span>`;
      }
    };
  };
})();
