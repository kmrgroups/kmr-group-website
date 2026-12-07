/* Factory Layout (lay) — draws the 1:1 machine layout of a unit as SVG and colours every machine block by the chosen view.
   LayoutApp.mount(el, GEO, DATA, opts)  GEO = geometry (metres), DATA = kmr_lay_data result, opts = { onPeriod(from,to), live }
   u = metres from the north-west wall towards south-east (x), v = metres from the north-east wall towards south-west (y). */
(function () {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = (v, d) => (v == null || !isFinite(v) ? "-" : (+v).toLocaleString("en-IN", { maximumFractionDigits: d || 0, minimumFractionDigits: d || 0 }));
  const COL = { "CNC Turning": ["#DBEAFE", "#1D4ED8"], "CNC Drilling": ["#CCFBF1", "#0F766E"], VMC: ["#FFEDD5", "#C2410C"], Grinding: ["#EDE9FE", "#6D28D9"],
    Conventional: ["#F5E6D3", "#8A5A2B"], PDC: ["#FCE7F3", "#BE185D"], MSA: ["#FEE2E2", "#B91C1C"], Sawing: ["#ECFCCB", "#4D7C0F"], Other: ["#F1F5F9", "#475569"] };
  const GNAME = { PDC: "PDC (pressure die casting)", MSA: "MSA (multi-spindle automat)", VMC: "VMC (vertical machining centre)" };
  const RC = { M: "Free capacity (no work loaded, holiday)", K: "Other reasons", J: "Layout change / setting", I: "Preventive maintenance", H: "Electrical problem", G: "Breakdown",
    A: "No operator", B: "No raw material", E: "Trials", F: "Code F", D: "Code D", N: "Code N", "0": "Code 0" };
  const VIEWS = [
    ["type", "Machine type / cell"], ["size", "Machine size (L × W) & operator side"], ["load", "Capacity load %"], ["util", "Utilisation %"], ["idle", "Idle %"], ["rej", "Rejection (pieces)"], ["power", "Power consumption (kWh)"]];
  const BAND = {
    load: { txt: "Capacity load % = produced quantity × ERP cycle time ÷ available hours", leg: [["≥ 85 % bottleneck", "#FCA5A5"], ["60–85 % high", "#FDE68A"], ["30–60 % normal", "#BBF7D0"], ["< 30 % spare capacity", "#BFDBFE"]],
      c: (v) => (v >= 85 ? "#FCA5A5" : v >= 60 ? "#FDE68A" : v >= 30 ? "#BBF7D0" : "#BFDBFE"), f: (v) => nf(v) + "%" },
    util: { txt: "Utilisation % = running hours ÷ available hours", leg: [["≥ 65 % good", "#BBF7D0"], ["40–65 % watch", "#FDE68A"], ["< 40 % act", "#FCA5A5"]],
      c: (v) => (v >= 65 ? "#BBF7D0" : v >= 40 ? "#FDE68A" : "#FCA5A5"), f: (v) => nf(v) + "%" },
    idle: { txt: "Idle % = available hours not running (free capacity + losses) ÷ available hours", leg: [["< 35 % good", "#BBF7D0"], ["35–60 % watch", "#FDE68A"], ["> 60 % act", "#FCA5A5"]],
      c: (v) => (v < 35 ? "#BBF7D0" : v <= 60 ? "#FDE68A" : "#FCA5A5"), f: (v) => nf(v) + "%" },
    rej: { txt: "Rejected pieces entered in the Rejection app against this machine", leg: [["0 pieces", "#BBF7D0"], ["1–10", "#FDE68A"], ["> 10", "#FCA5A5"]],
      c: (v) => (v <= 0 ? "#BBF7D0" : v <= 10 ? "#FDE68A" : "#FCA5A5"), f: (v) => nf(v) + " pcs" },
    power: { txt: "Power = kW × running hours (kW from the machine master, else the process master average for the machine type)", leg: [["< 10 MWh", "#E0F2FE"], ["10–30 MWh", "#7DD3FC"], ["30–50 MWh", "#38BDF8"], ["> 50 MWh", "#0284C7"]],
      c: (v) => (v < 10000 ? "#E0F2FE" : v < 30000 ? "#7DD3FC" : v < 50000 ? "#38BDF8" : "#0284C7"), f: (v) => nf(v / 1000, 1) + " MWh" } };

  function rank(p) {
    p = String(p || "").toLowerCase(); const t = (rx) => new RegExp(rx).test(p);
    const A = [["incoming|receiv", 5], ["saw|cut", 10], ["casting|pdc|die cast", 12], ["fettl|trim|shot", 14], ["msa", 16], ["1st|first", 20], ["2nd|second", 30], ["tmc|3rd|third", 35], ["facing", 38]];
    for (const [rx, v] of A) if (t(rx)) return v;
    if (t("turn|lathe|cnc") && !t("drill|vmc|grind")) return 25;
    const B = [["deep hole", 40], ["drill|tap|csk|ream", 45], ["vmc|mill|hmc", 50], ["chamfer|champer|punch|polygon|broach", 55], ["hob|spline|roll|knurl", 60], ["press|crimp", 62], ["mark", 66],
      ["grind", 70], ["deburr|burr|ecm", 75], ["wash|clean|oil", 85], ["leak", 88], ["gaug|inspect|final|check|pdi|visual|deb,", 95], ["pack", 99]];
    for (const [rx, v] of B) if (t(rx)) return v;
    return 65;
  }

  function face(m) {   // the side the operator works at (thick edge): [x1,y1,x2,y2]
    if (m.face === "u-") return [m.u, m.v, m.u, m.v + m.dv];
    return m.op[1] <= m.v ? [m.u, m.v, m.u + m.du, m.v] : [m.u, m.v + m.dv, m.u + m.du, m.v + m.dv];
  }
  function mount(el, GEO0, DATA, opts) {
    opts = opts || {};
    const OPTS = GEO0.options || null;
    const S = { view: "type", part: "", step: -1, sel: null, hpd: (OPTS ? OPTS[GEO0.default] : GEO0).hpd || 22, ops: true, pods: true, opt: OPTS ? GEO0.default : "" };
    let GEO, MS, POS;
    function setOpt(k) {
      GEO = OPTS ? OPTS[k] : GEO0; MS = GEO.machines; POS = {};
      MS.forEach((m, i) => (m.ks && m.ks.length ? m.ks : [m.k]).forEach((k2) => { if (k2) (POS[k2] = POS[k2] || []).push(i); }));
    }
    setOpt(S.opt);
    const kwM = {}; (DATA.master || []).forEach((m) => { if (m[3]) { kwM[m[1]] = +m[3]; if (m[4]) kwM[m[4]] = +m[3]; } });
    const parts = (DATA.parts || []).map((p) => ({ code: p.code, name: p.name, qty: +p.qty || 0, steps: (p.steps || []).map((s) => ({ proc: s[0] || "(no process name)", rk: s[1] != null ? +s[1] : rank(s[0]), mcs: s[2] || [], q: s[3] })).sort((a, b) => a.rk - b.rk) }));
    const LINES = { "LINE:DS": ["DS", "Drive shaft line (OP1 → OP7, current line layout)"], "LINE:DES": ["DES", "Drive-end shield line (OP1 → OP8, current line layout)"] };
    function partFor(code) {     // a part, or a whole line by its operation numbers; steps ordered by the line OP number where the machine has one
      if (LINES[code]) {
        const by = {}; MS.forEach((m) => { if (m.opno && m.opno[0] === LINES[code][0]) (by[m.opno[1]] = by[m.opno[1]] || []).push(m); });
        return { code, name: LINES[code][1], qty: 0, line: true, steps: Object.keys(by).map(Number).sort((a, b) => a - b).map((n) => ({ proc: "OP" + n + (n === 3 && LINES[code][0] === "DES" ? " · OP4 · OP5 (same bed)" : ""), rk: n, mcs: by[n].map((m) => [(m.ks && m.ks[0]) || m.k, 1]) })) };
      }
      const p = parts.find((x) => x.code === code); if (!p) return null;
      const key = (s) => { const b = s.mcs.find(([k]) => POS[k]); const m = b && MS[POS[b[0]][0]]; return m && m.opno && m.opno.length ? m.opno[1] * 10 + 5 : s.rk; };
      return Object.assign({}, p, { steps: p.steps.map((s) => Object.assign({}, s, { key: key(s) })).sort((a, b) => a.key - b.key) });
    }
    const madeOn = {}; parts.forEach((p) => p.steps.forEach((s) => s.mcs.forEach(([k, q]) => { (madeOn[k] = madeOn[k] || []).push([p, s.proc, +q]); })));

    function stat(m) {
      const ks = (m.ks && m.ks.length ? m.ks : [m.k]).filter((k) => (DATA.machines || {})[k]); let d = null;
      if (ks.length) { d = { reasons: {} }; ks.forEach((k) => { const x = DATA.machines[k]; ["run", "free", "loss", "qty", "std", "rej", "rejv"].forEach((f) => (d[f] = (d[f] || 0) + (+x[f] || 0))); d.days = Math.max(d.days || 0, +x.days || 0); Object.entries(x.reasons || {}).forEach(([c, h]) => (d.reasons[c] = (d.reasons[c] || 0) + +h)); });
        d.run /= ks.length; d.std /= ks.length; }
      const kw = kwM[m.k] != null ? kwM[m.k] : m.kw; const kwSrc = kwM[m.k] != null ? "machine master" : "type average";
      const AV = (+DATA.work_days || 0) * S.hpd;
      if (!d || !AV) return { has: false, kw, kwSrc, AV };
      const run = +d.run || 0;
      return { has: true, kw, kwSrc, AV, run, free: +d.free || 0, loss: +d.loss || 0, qty: +d.qty || 0, std: +d.std || 0, days: +d.days || 0, rej: +d.rej || 0, rejv: d.rejv, reasons: d.reasons || {},
        util: (run / AV) * 100, load: ((+d.std || 0) / AV) * 100, idle: Math.max(AV - run, 0), idlePc: (Math.max(AV - run, 0) / AV) * 100, kwh: kw ? kw * run : null };
    }
    function viewVal(st) {
      if (!st.has) return null;
      return { load: st.load, util: st.util, idle: st.idlePc, rej: st.rej, power: st.kwh }[S.view];
    }

    el.innerHTML = `
<div class="ly-bar">
  <label>View <select id="lyView">${VIEWS.map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join("")}</select></label>
  ${OPTS ? `<label>Layout option <select id="lyOpt">${Object.entries(OPTS).map(([k, o]) => `<option value="${k}"${k === S.opt ? " selected" : ""}>${esc(o.title)}${k === GEO0.default ? " – recommended" : ""} · ${nf(o.km)} km/year</option>`).join("")}</select></label>` : ""}
  <label>Part flow <select id="lyPart"><option value="">— pick a part or a line to see its material flow —</option><option value="LINE:DS">Drive shaft line (OP1 → OP7)</option><option value="LINE:DES">Drive-end shield line (OP1 → OP8)</option>${parts.filter((p) => p.steps.some((s) => s.mcs.some(([k]) => POS[k]))).map((p) => `<option value="${esc(p.code)}">${esc(p.code)} · ${esc(p.name)} (${nf(p.qty)} pcs)</option>`).join("")}</select></label>
  ${opts.live ? `<label>From <input type="month" id="lyF" value="${String(DATA.from).slice(0, 7)}"></label><label>to <input type="month" id="lyT" value="${String(DATA.to).slice(0, 7)}"></label><button class="ly-btn o" id="lyGo">Show</button>` : `<span class="ly-per">Period ${esc(DATA.from)} to ${esc(DATA.to)}</span>`}
  <label>Hours / day <input type="number" id="lyH" min="1" max="24" step="0.5" value="${S.hpd}" style="width:64px"></label>
  <label class="ly-ck"><input type="checkbox" id="lyOps" checked> Operators &amp; trays</label>
  <label class="ly-ck"><input type="checkbox" id="lyPods" checked> Multi-machine pods</label>
  <span style="flex:1"></span><button class="ly-btn" id="lyPrint">Print (A3)</button>
</div>
<div class="ly-wrap"><div class="ly-svg" id="lySvg"></div><aside class="ly-side" id="lySide"></aside></div>`;
    const $ = (s) => el.querySelector(s);

    function svg() {
      const W = [], add = (s) => W.push(s);
      const r = (u, v, du, dv, a) => `<rect x="${u}" y="${v}" width="${du}" height="${dv}" ${a || ""}/>`;
      const t = (u, v, s, fs, a) => `<text x="${u}" y="${v}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle" ${a || ""}>${esc(s)}</text>`;
      add(`<svg viewBox="-6 -7.2 56 40.4" xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI,Arial,sans-serif" id="lySvgEl">`);
      add(`<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="#DC2626"/></marker>
        <marker id="ao" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0L10,5L0,10z" fill="#0F172A"/></marker>
        <pattern id="hat" width="0.6" height="0.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.6" stroke="#64748B" stroke-width="0.12"/></pattern></defs>`);
      add(r(-5, -5, 54, 37, 'fill="#fff" stroke="#DC2626" stroke-width="0.08"'));
      add(r(44, -5, 5, 37, 'fill="#FDF2F8" stroke="#F9A8D4" stroke-width="0.04"') + r(-5, 27, 49, 5, 'fill="#FEF2F2" stroke="#FCA5A5" stroke-width="0.04"'));
      add(t(48.4, 13, "SE BAY – PDC", 0.55, 'fill="#BE185D" font-weight="700" transform="rotate(90 48.4 13)"') + t(20, 31.4, "SW BAY – MSA / BOSCH STUD LINE (in process order)", 0.55, 'fill="#B91C1C" font-weight="700"'));
      (GEO.gangways || []).forEach(([u, v, du, dv, lab]) => { add(r(u, v, du, dv, 'fill="#E0F2FE" stroke="#7DD3FC" stroke-width="0.03"')); const vert = dv > du; add(t(u + du / 2, v + dv / 2, lab, 0.42, `fill="#0369A1" font-style="italic"${vert ? ` transform="rotate(90 ${u + du / 2} ${v + dv / 2})"` : ""}`)); });
      // stores and rooms
      add(r(0, 6, 6, 21, 'fill="url(#hat)" stroke="#334155" stroke-width="0.06"') + r(0.9, 9.5, 4.2, 14, 'fill="#fff"'));
      add(t(3, 16.5, "STORES · raw material · work in progress · finished goods · tools · gauges", 0.5, 'fill="#1E293B" font-weight="600" transform="rotate(90 3 16.5)"'));
      add(`<polygon points="39,23.5 44,23.5 44,27 39,27" fill="url(#hat)" stroke="#334155" stroke-width="0.06"/><polygon points="42.5,22 44,22 44,23.5 42.5,23.5" fill="url(#hat)" stroke="#334155" stroke-width="0.06"/>`);
      const dz = GEO.dispatch; add(r(dz[0], dz[1], dz[2], dz[3], 'fill="#FEE2E2" stroke="#DC2626" stroke-width="0.05" stroke-dasharray="0.3 0.2"') + t(dz[0] + dz[2] / 2, dz[1] + dz[3] / 2 - 0.3, "DISPATCH · SCISSOR LIFT", 0.42, 'fill="#991B1B" font-weight="700"') + t(dz[0] + dz[2] / 2, dz[1] + dz[3] / 2 + 0.35, "keep clear – no inspection here", 0.36, 'fill="#991B1B"'));
      const fi = GEO.fi; add(r(fi.u0, fi.v0, fi.u1 - fi.u0, fi.v1 - fi.v0, 'fill="#FEF9C3" stroke="#A16207" stroke-width="0.07"') + t(9.25, 19.4, "FINAL", 0.42, 'fill="#713F12" font-weight="800"') + t(9.25, 19.9, "INSPECTION", 0.42, 'fill="#713F12" font-weight="800"'));
      add(r(8.75, 21.0, 0.9, 1.6, 'fill="#fff" stroke="#A16207" stroke-width="0.04"') + t(9.2, 21.8, "benches", 0.3, 'fill="#713F12"') + r(10.9, 21.6, 0.8, 0.8, 'fill="#DC2626"') + t(11.3, 22.0, "RED BIN", 0.22, 'fill="#fff" font-weight="700"') + r(10.9, 22.6, 0.8, 0.8, 'fill="#16A34A"') + t(11.3, 23.0, "OK", 0.3, 'fill="#fff" font-weight="700"'));
      (GEO.wip || []).forEach(([u, v, du, dv, lab]) => add(r(u, v, du, dv, 'fill="#F0FDF4" stroke="#16A34A" stroke-width="0.05" stroke-dasharray="0.3 0.2"') + t(u + du / 2, v + dv / 2, "CELL WIP RACK – " + lab, 0.36, `fill="#15803D" font-weight="700" transform="rotate(90 ${u + du / 2} ${v + dv / 2})"`)));
      (GEO.newm || []).forEach(([u, v, du, dv]) => add(r(u, v, du, dv, 'fill="#fff" stroke="#7C3AED" stroke-width="0.05" stroke-dasharray="0.25 0.15"') + t(u + du / 2, v + dv / 2 - 0.25, "NEW MACHINE", 0.32, 'fill="#6D28D9" font-weight="700"') + t(u + du / 2, v + dv / 2 + 0.25, nf(du, 1) + " m", 0.3, 'fill="#6D28D9"')));
      // walls with door gaps
      const D = GEO.doors, gaps = { NW: [], NE: [], SW: [] }; Object.entries(D).forEach(([n, [w, a, b]]) => gaps[w] && gaps[w].push([a, b, n]));
      const wall = (len, g) => { let p = 0; const o = []; g.sort((x, y) => x[0] - y[0]).forEach(([a, b]) => { o.push([p, a]); p = b; }); o.push([p, len]); return o; };
      const ln = (a, b, c, d) => add(`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#0F172A" stroke-width="0.2"/>`);
      wall(27, gaps.NW).forEach(([a, b]) => ln(0, a, 0, b)); wall(44, gaps.NE).forEach(([a, b]) => ln(a, 0, b, 0)); wall(44, gaps.SW).forEach(([a, b]) => ln(a, 27, b, 27)); ln(44, 0, 44, 27);
      gaps.NW.forEach(([a, b, n]) => add(t(-0.8, (a + b) / 2, "▼ " + n, 0.4, `fill="#B91C1C" font-weight="700" transform="rotate(90 -0.8 ${(a + b) / 2})"`)));
      gaps.NE.forEach(([a, b, n]) => add(t((a + b) / 2 + (a < 2 ? 1.2 : 0), -0.7, n + " ▼", 0.4, 'fill="#B91C1C" font-weight="700"')));
      gaps.SW.forEach(([a, b, n]) => add(t((a + b) / 2, 27.75, "▲ " + n, 0.4, 'fill="#B91C1C" font-weight="700"')));
      add(t(22, -5.9, "NORTH EAST", 0.6, 'fill="#15803D" font-weight="800"') + t(22, 32.7, "SOUTH WEST", 0.6, 'fill="#15803D" font-weight="800"') + t(-5.5, 13.5, "NORTH WEST", 0.6, 'fill="#15803D" font-weight="800" transform="rotate(-90 -5.5 13.5)"') + t(47, -5.9, "SOUTH EAST ►", 0.6, 'fill="#15803D" font-weight="800"'));
      add(t(22, -2.6, "44.0 m building", 0.45, 'fill="#0891B2"') + t(-2.6, 13.5, "27.0 m", 0.45, 'fill="#0891B2" transform="rotate(-90 -2.6 13.5)"'));

      Object.values(GEO.bands || {}).forEach((b) => add(`<text x="${b.u0 + 0.1}" y="${b.a0 + b.aw / 2 + 0.42}" font-size="0.34" font-weight="700" fill="#0C4A6E">${esc(b.name)} · operator aisle ${b.aw} m</text>`));
      // which machines belong to the chosen part
      const part = partFor(S.part); const used = {};
      if (part) part.steps.forEach((s, si) => s.mcs.forEach(([k, q]) => { if (POS[k]) (used[k] = used[k] || []).push(si); }));
      // pods
      if (S.pods) (GEO.pods || []).forEach((g, i) => {
        const B = g.map((j) => MS[j]); const u0 = Math.min(...B.map((m) => m.u)) - 0.12, u1 = Math.max(...B.map((m) => m.u + m.du)) + 0.12, v0 = Math.min(...B.map((m) => m.v)) - 0.12, v1 = Math.max(...B.map((m) => m.v + m.dv)) + 0.12;
        add(r(u0, v0, u1 - u0, v1 - v0, 'fill="none" stroke="#9333EA" stroke-width="0.06" stroke-dasharray="0.35 0.18"'));
        add(`<text x="${B[0].op[0] + 0.3}" y="${B[0].op[1]}" font-size="0.32" font-weight="700" fill="#7E22CE" dominant-baseline="middle"><title>Operator P${i + 1} runs ${g.length} machines</title>P${i + 1}</text>`);
      });
      MS.forEach((m, i) => {
        const st = stat(m); let fill = (COL[m.g] || COL.Other)[0]; const ec = (COL[m.g] || COL.Other)[1]; let val = "";
        if (S.view === "size") { val = m.assumed ? "size not measured" : nf(m.L, 1) + " × " + nf(m.W, 1) + " m"; fill = m.assumed ? "#FEF3C7" : fill; }
        else if (S.view !== "type") { const v = viewVal(st); if (v == null) { fill = "#F1F5F9"; val = "no data"; } else { fill = BAND[S.view].c(v); val = BAND[S.view].f(v); } }
        const dim = part && !used[m.k]; const hl = part && used[m.k] && (S.step < 0 || used[m.k].includes(S.step));
        const rot = m.dv > m.du * 1.1, along = rot ? m.dv : m.du, across = rot ? m.du : m.dv;
        const code = m.code.replace(" (no code)", "*"), fs = Math.max(0.26, Math.min(0.5, (along * 0.9) / (0.6 * code.length), across * 0.3));
        const ft = Math.max(0.2, Math.min(0.32, (along * 0.92) / (0.58 * m.type.length))); const fv = Math.max(0.28, Math.min(0.46, (along * 0.9) / (0.6 * Math.max(val.length, 1))));
        const cx = m.u + m.du / 2, cy = m.v + m.dv / 2, tr = rot ? ` transform="rotate(-90 ${cx} ${cy})"` : "";
        add(`<g class="ly-m${S.sel === i ? " sel" : ""}" data-i="${i}" opacity="${dim ? 0.3 : 1}"><title>${esc(m.code + " · " + m.name + " · " + m.type + (val ? " · " + val : ""))}</title>`);
        add(r(m.u, m.v, m.du, m.dv, `fill="${fill}" stroke="${hl ? "#DC2626" : S.sel === i ? "#0F172A" : ec}" stroke-width="${hl ? 0.14 : S.sel === i ? 0.12 : 0.05}"${m.assumed ? ' stroke-dasharray="0.2 0.12"' : ""}`));
        { const fe = face(m); add(`<line x1="${fe[0]}" y1="${fe[1]}" x2="${fe[2]}" y2="${fe[3]}" stroke="#0F172A" stroke-width="0.16"/>`); }
        const sz = m.assumed ? "size ?" : (+m.L).toString() + "×" + (+m.W).toString();
        const L = [[code, fs, 700, "#0F172A"], [m.type, ft, 500, ec]]; if (S.view !== "size") L.push([sz, Math.max(0.2, ft * 0.95), 500, "#334155"]); if (val) L.push([val, fv, 800, "#0F172A"]);
        if (L.reduce((a, l) => a + l[1] * 1.15, 0) > across * 0.95) L.splice(1, 1);
        const H = L.reduce((a, l) => a + l[1] * 1.15, 0); let off = -H / 2;
        L.forEach(([s, f, w, c]) => { const h = f * 1.15; off += h / 2; add(`<text x="${cx}" y="${cy + off}" font-size="${f}" font-weight="${w}" fill="${c}" text-anchor="middle" dominant-baseline="middle"${tr}>${esc(s)}</text>`); off += h / 2; });
        add("</g>");
      });
      if (S.ops) { const seen = {}; MS.forEach((m) => {
        const [ou, ov] = m.op, fe = face(m), s = 0.3;
        const tu = fe[0] === fe[2] ? fe[0] : Math.min(Math.max(ou, m.u + 0.15), m.u + m.du - 0.15), tv = fe[1] === fe[3] ? fe[1] : Math.min(Math.max(ov, m.v + 0.15), m.v + m.dv - 0.15);
        add(`<line x1="${ou}" y1="${ov}" x2="${tu + (ou - tu) * 0.12}" y2="${tv + (ov - tv) * 0.12}" stroke="#0F172A" stroke-width="0.035" marker-end="url(#ao)"/>`);
        const k = ou.toFixed(2) + "," + ov.toFixed(2); if (!seen[k]) { seen[k] = 1; add(`<circle cx="${ou}" cy="${ov}" r="0.17" fill="#FDE047" stroke="#0F172A" stroke-width="0.03"/>`); }
        let a, b; if (fe[1] === fe[3]) { const d = ov > fe[1] ? 0.22 : -0.22; a = [m.u + 0.2, fe[1] + d]; b = [m.u + m.du - 0.2, fe[1] + d]; } else { a = [fe[0] - 0.22, m.v + 0.2]; b = [fe[0] - 0.22, m.v + m.dv - 0.2]; }
        add(r(a[0] - s / 2, a[1] - s / 2, s, s, 'fill="#16A34A"') + r(b[0] - s / 2, b[1] - s / 2, s, s, 'fill="#2563EB"'));
      }); }
      // part flow
      if (part) {
        const pts = [GEO.stores_xy]; const nums = [];
        part.steps.forEach((s, si) => { const best = s.mcs.find(([k]) => POS[k]); if (!best) return; const m = MS[POS[best[0]][0]]; pts.push(m.op); nums.push([m.op, si]); });
        pts.push(GEO.fi_xy);
        const P2 = [pts[0]]; for (let j = 1; j < pts.length; j++) { P2.push([pts[j][0], pts[j - 1][1]]); P2.push(pts[j]); }
        add(`<polyline points="${P2.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#DC2626" stroke-width="0.14" stroke-linejoin="round" marker-end="url(#ah)" opacity="0.9"/>`);
        const dup = {}; nums.forEach((x) => { const k = x[0].join(","); dup[k] = (dup[k] || 0) + 1; x[0] = [x[0][0] + (dup[k] - 1) * 0.9, x[0][1]]; });
        nums.forEach(([p, si], n) => add(`<g class="ly-step" data-s="${si}"><circle cx="${p[0]}" cy="${p[1]}" r="0.42" fill="${S.step === si ? "#0F172A" : "#DC2626"}" stroke="#fff" stroke-width="0.06"/>${t(p[0], p[1] + 0.02, String(n + 1), 0.46, 'fill="#fff" font-weight="800"')}</g>`));
        add(t(GEO.stores_xy[0], GEO.stores_xy[1] - 0.6, "START (stores)", 0.36, 'fill="#DC2626" font-weight="800"'));
      }
      add("</svg>");
      return W.join("");
    }

    function legend() {
      if (S.view === "type") return `<h3>Machine type</h3>${Object.entries(COL).filter(([k]) => k !== "Other").map(([k, [f, e]]) => `<div class="lg"><i style="background:${f};border-color:${e}"></i>${esc(GNAME[k] || k)}</div>`).join("")}`;
      if (S.view === "size") return `<h3>Machine size & operator side</h3><p class="sm">Each block shows length × width in metres as physically measured. The thick black edge is the side the operator works at (L or W as marked on the working-direction sheet).</p><div class="lg"><i style="background:#FEF3C7"></i>Size not measured yet (1.2 × 1.2 m assumed)</div>`;
      const B = BAND[S.view]; return `<h3>${esc(VIEWS.find((v) => v[0] === S.view)[1])}</h3><p class="sm">${esc(B.txt)}</p>${B.leg.map(([t, c]) => `<div class="lg"><i style="background:${c}"></i>${esc(t)}</div>`).join("")}<div class="lg"><i style="background:#F1F5F9"></i>No record in the ERP production report</div>`;
    }
    function totals() {
      let run = 0, kwh = 0, n = 0, AV = 0, rej = 0; MS.forEach((m) => { const s = stat(m); if (s.has) { run += s.run; kwh += s.kwh || 0; rej += s.rej; n++; AV = s.AV; } });
      const util = n && AV ? (run / (n * AV)) * 100 : 0;
      return `<div class="kp"><div><b>${MS.length}</b><span>machines in layout</span></div><div><b>${n}</b><span>with ERP data</span></div><div><b>${nf(util)}%</b><span>average utilisation</span></div><div><b>${nf(kwh / 1000)}</b><span>MWh power in the period</span></div><div><b>${(GEO.pods || []).length}</b><span>multi-machine pods</span></div><div><b>${nf(rej)}</b><span>rejected pcs (machine named)</span></div></div>
        <p class="sm">Available hours per machine = ${nf(DATA.work_days)} working days × ${S.hpd} h = ${nf(DATA.work_days * S.hpd)} h.</p>`;
    }
    function partPanel() {
      const p = partFor(S.part); if (!p) return "";
      let dist = 0; const pts = [GEO.stores_xy]; p.steps.forEach((s) => { const b = s.mcs.find(([k]) => POS[k]); if (b) pts.push(MS[POS[b[0]][0]].op); }); pts.push(GEO.fi_xy);
      for (let j = 1; j < pts.length; j++) dist += Math.abs(pts[j][0] - pts[j - 1][0]) + Math.abs(pts[j][1] - pts[j - 1][1]);
      let n = 0;
      return `<h3>Process route – ${esc(p.name)}</h3><p class="sm">${p.line ? "Operation order as in the current line layout" : esc(p.code) + " · " + nf(p.qty) + " pcs in the period"} · travel ≈ <b>${nf(dist)} m</b> per batch (stores → final inspection). Click a step to light up its machines.</p>
        <table class="ly-t"><thead><tr><th>Sl no</th><th>Process</th><th>Machines (share of quantity)</th></tr></thead><tbody>${p.steps.map((s, si) => {
          const tot = s.mcs.reduce((a, x) => a + +x[1], 0) || 1; const inL = s.mcs.some(([k]) => POS[k]); if (inL) n++;
          return `<tr class="ly-sr${S.step === si ? " on" : ""}" data-s="${si}"><td>${inL ? n : "–"}</td><td>${esc(s.proc)}</td><td>${s.mcs.slice(0, 5).map(([k, q]) => `<span class="${POS[k] ? "" : "mut"}">${esc(POS[k] ? MS[POS[k][0]].code : k)} ${nf((q / tot) * 100)}%</span>`).join(", ")}${s.mcs.length > 5 ? " …" : ""}${inL ? "" : ' <span class="mut">(bench / not in layout – done in final inspection)</span>'}</td></tr>`; }).join("")}</tbody></table>`;
    }
    function machinePanel() {
      if (S.sel == null) return `<p class="sm">Click any machine to see its details.</p>`;
      const m = MS[S.sel], s = stat(m);
      const rs = s.has ? Object.entries(s.reasons).sort((a, b) => b[1] - a[1]).map(([c, h]) => `<li>${esc(RC[c] || "Code " + c)}: <b>${nf(h)} h</b></li>`).join("") : "";
      const mo = (m.ks && m.ks.length ? m.ks : [m.k]).flatMap((k) => madeOn[k] || []).sort((a, b) => b[2] - a[2]).slice(0, 8);
      return `<h3>${esc(m.code)} – ${esc(m.name)}</h3>
        <table class="ly-t kv"><tbody>
        <tr><th>Type · cell</th><td>${esc(m.type)} · ${esc(m.cell)}</td></tr><tr><th>Existing line</th><td>${esc(m.line)} (list Sl no ${esc(m.sl)})</td></tr>
        <tr><th>Size (L × W)</th><td>${m.assumed ? "not measured (1.2 × 1.2 m assumed)" : nf(m.L, 2) + " × " + nf(m.W, 2) + " m"}</td></tr><tr><th>Operator side</th><td>${m.side === "W" ? "W – width side" : "L – length side"} (thick edge)</td></tr>
        <tr><th>Connected load</th><td>${s.kw ? nf(s.kw, 1) + " kW (" + s.kwSrc + ")" : "not known"}</td></tr>
        ${s.has ? `<tr><th>Running hours</th><td>${nf(s.run)} h on ${nf(s.days)} days</td></tr><tr><th>Utilisation</th><td><b>${nf(s.util)}%</b></td></tr>
        <tr><th>Capacity load</th><td><b>${nf(s.load)}%</b> (${nf(s.std)} standard hours)</td></tr><tr><th>Idle</th><td>${nf(s.idle)} h (${nf(s.idlePc)}%) · entered in ERP: free ${nf(s.free)} h, losses ${nf(s.loss)} h</td></tr>
        <tr><th>Quantity</th><td>${nf(s.qty)} pcs</td></tr><tr><th>Rejection</th><td>${nf(s.rej)} pcs${s.rejv != null ? " · ₹" + nf(s.rejv) : ""}</td></tr><tr><th>Power</th><td>${s.kwh != null ? nf(s.kwh) + " kWh" : "-"}</td></tr>`
          : `<tr><th>ERP data</th><td>No record in the ERP production report for this period</td></tr>`}
        </tbody></table>${rs ? `<p class="sm" style="margin:6px 0 2px"><b>Idle hours entered by reason</b></p><ul class="sm">${rs}</ul>` : ""}
        ${mo.length ? `<p class="sm" style="margin:6px 0 2px"><b>Parts made on this machine</b></p><ul class="sm">${mo.map(([p, pr, q]) => `<li><a href="#" data-p="${esc(p.code)}">${esc(p.name)} ${esc(p.code)}</a> – ${esc(pr)}: ${nf(q)} pcs</li>`).join("")}</ul>` : ""}`;
    }
    function draw() {
      $("#lySvg").innerHTML = svg();
      $("#lySide").innerHTML = `<div class="card">${totals()}</div><div class="card">${legend()}<div class="lg"><i style="background:#FDE047;border-radius:50%"></i>Operator + working direction</div><div class="lg"><i style="background:#16A34A"></i>IN tray</div><div class="lg"><i style="background:#2563EB"></i>OUT tray</div><div class="lg"><i style="border:2px dashed #9333EA;background:none"></i>Machines run by one operator (P1, P2 …)</div><div class="lg"><i style="background:#0F172A;height:4px"></i>Operator side of the machine</div><div class="lg"><i style="background:#F0FDF4;border:2px dashed #16A34A"></i>Cell WIP (work in progress) rack</div><div class="lg"><i style="border:2px dashed #7C3AED;background:#fff"></i>Space for a new machine</div><div class="lg"><i style="background:#FEF9C3;border-color:#A16207"></i>Final inspection (red bin = rejected, OK = finished goods)</div></div>
        ${S.part ? `<div class="card">${partPanel()}</div>` : ""}<div class="card">${machinePanel()}</div>`;
    }
    $("#lyView").onchange = (e) => { S.view = e.target.value; draw(); };
    if ($("#lyOpt")) $("#lyOpt").onchange = (e) => { S.opt = e.target.value; S.sel = null; setOpt(S.opt); draw(); };
    $("#lyPart").onchange = (e) => { S.part = e.target.value; S.step = -1; draw(); };
    $("#lyH").onchange = (e) => { S.hpd = Math.max(1, Math.min(24, +e.target.value || 22)); draw(); };
    $("#lyOps").onchange = (e) => { S.ops = e.target.checked; draw(); };
    $("#lyPods").onchange = (e) => { S.pods = e.target.checked; draw(); };
    $("#lyPrint").onclick = () => window.print();
    if (opts.live && $("#lyGo")) $("#lyGo").onclick = () => { const f = $("#lyF").value, t = $("#lyT").value; if (f && t && opts.onPeriod) opts.onPeriod(f + "-01", t); };
    el.addEventListener("click", (e) => {
      const g = e.target.closest(".ly-m"); if (g && el.contains(g)) { S.sel = +g.dataset.i; draw(); return; }
      const st = e.target.closest(".ly-sr,.ly-step"); if (st) { const s = +st.dataset.s; S.step = S.step === s ? -1 : s; draw(); return; }
      const a = e.target.closest("a[data-p]"); if (a) { e.preventDefault(); S.part = a.dataset.p; S.step = -1; $("#lyPart").value = S.part; draw(); }
    });
    draw();
  }
  window.LayoutApp = { mount, rank };
})();
