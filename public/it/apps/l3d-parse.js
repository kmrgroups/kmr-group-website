/* KMR Layout 3D Viewer — reads a layout sketch and finds what to build in 3D.
   DXF (from AutoCAD, LibreCAD, DraftSight, KMR CAD Draft …) · PDF (vector drawings and scanned sketches) · JPG / PNG pictures.
   Result (all sizes in metres, plan x to the right, y up):
     { source, kind, width, depth, lines:[[x1,y1,x2,y2,layer]], rects:[{x,y,w,d,rot,layer,name}], circles:[{x,y,r,layer}], texts:[{x,y,s}], picture?, note }
   The walls and items are then worked out by L3DParse.detect(). */
(function () {
  "use strict";
  const D2R = Math.PI / 180;

  /* ---------------- DXF ---------------- */
  function readDXF(text) {
    if (/^AutoCAD Binary DXF/.test(text.slice(0, 22))) throw new Error("This is a binary DXF. In your CAD program save it again as an ASCII (text) DXF and upload that.");
    const L = text.replace(/\r/g, "").split("\n"), P = [];
    for (let i = 0; i + 1 < L.length; i += 2) P.push([parseInt(L[i].trim(), 10), L[i + 1].trim()]);
    let i = 0, insunits = 0;
    const blocks = {}, top = [];
    const grab = () => { const g = { list: [] }; i++; while (i < P.length && P[i][0] !== 0) { const [c, v] = P[i]; g.list.push([c, v]); if (g[c] === undefined) g[c] = v; i++; } return g; };
    const n = (g, c, d = 0) => (g[c] === undefined ? d : parseFloat(g[c]));
    // header: drawing units
    for (let k = 0; k < P.length - 2; k++) if (P[k][0] === 9 && P[k][1] === "$INSUNITS") { insunits = parseInt(P[k + 1][1], 10) || 0; break; }
    function ents(dest, stop) {
      while (i < P.length) {
        const [c, v] = P[i]; if (c !== 0) { i++; continue; }
        if (v === stop || v === "ENDSEC") return;
        if (v === "POLYLINE") {
          const g = grab(), fl = parseInt(g[70] || 0, 10), pts = [];
          while (i < P.length && P[i][1] === "VERTEX") { const vg = grab(); if (!(parseInt(vg[70] || 0, 10) & 128 && !(parseInt(vg[70] || 0, 10) & 64))) pts.push([n(vg, 10), n(vg, 20)]); }
          if (i < P.length && P[i][1] === "SEQEND") grab();
          if (!(fl & 16) && !(fl & 64)) dest.push({ t: "pl", layer: String(g[8] || "0"), pts, closed: !!(fl & 1) });
          continue;
        }
        const g = grab(), lay = String(g[8] || "0");
        switch (v) {
          case "LINE": dest.push({ t: "ln", layer: lay, a: [n(g, 10), n(g, 20)], b: [n(g, 11), n(g, 21)] }); break;
          case "LWPOLYLINE": {
            const xs = g.list.filter((x) => x[0] === 10).map((x) => +x[1]), ys = g.list.filter((x) => x[0] === 20).map((x) => +x[1]);
            dest.push({ t: "pl", layer: lay, pts: xs.map((x, k) => [x, ys[k]]), closed: !!(parseInt(g[70] || 0, 10) & 1) }); break; }
          case "CIRCLE": dest.push({ t: "ci", layer: lay, c: [n(g, 10), n(g, 20)], r: n(g, 40) }); break;
          case "ARC": { const c0 = [n(g, 10), n(g, 20)], r = n(g, 40); let a0 = n(g, 50) * D2R, a1 = n(g, 51) * D2R; if (a1 < a0) a1 += 2 * Math.PI;
            const k = Math.max(2, Math.ceil((a1 - a0) / (Math.PI / 12))), pts = []; for (let j = 0; j <= k; j++) { const a = a0 + (a1 - a0) * j / k; pts.push([c0[0] + r * Math.cos(a), c0[1] + r * Math.sin(a)]); }
            dest.push({ t: "pl", layer: lay, pts, closed: false, arc: true }); break; }
          case "TEXT": dest.push({ t: "tx", layer: lay, p: [n(g, 10), n(g, 20)], s: clean(g[1] || "") }); break;
          case "MTEXT": { const s = g.list.filter((x) => x[0] === 3).map((x) => x[1]).join("") + (g[1] || ""); dest.push({ t: "tx", layer: lay, p: [n(g, 10), n(g, 20)], s: clean(s.replace(/\\P/g, " ").replace(/\\[A-Za-z][^;]*;/g, "").replace(/[{}]/g, "")) }); break; }
          case "INSERT": dest.push({ t: "in", layer: lay, name: String(g[2] || ""), p: [n(g, 10), n(g, 20)], sx: n(g, 41, 1), sy: n(g, 42, 1), rot: n(g, 50) * D2R,
            cols: parseInt(g[70] || 1, 10), rows: parseInt(g[71] || 1, 10), cs: n(g, 44), rs: n(g, 45) }); break;
          case "SOLID": case "3DFACE": { const q = [[n(g, 10), n(g, 20)], [n(g, 11), n(g, 21)], [n(g, 13, n(g, 12)), n(g, 23, n(g, 22))], [n(g, 12), n(g, 22)]]; dest.push({ t: "pl", layer: lay, pts: q, closed: true, solid: true }); break; }
          default: break;
        }
      }
    }
    while (i < P.length) {
      const [c, v] = P[i];
      if (c === 0 && v === "SECTION") {
        i++; const name = P[i] && P[i][1]; i++;
        if (name === "BLOCKS") {
          while (i < P.length && !(P[i][0] === 0 && P[i][1] === "ENDSEC")) {
            if (P[i][0] === 0 && P[i][1] === "BLOCK") { const g = grab(); const b = { base: [n(g, 10), n(g, 20)], ents: [] }; ents(b.ents, "ENDBLK"); blocks[String(g[2] || "")] = b; if (i < P.length && P[i][1] === "ENDBLK") grab(); }
            else i++;
          }
        } else if (name === "ENTITIES") ents(top, "ENDSEC");
        continue;
      }
      i++;
    }
    // flatten blocks (with scale, rotation, arrays; nested up to 6 deep)
    const out = { lines: [], polys: [], circles: [], texts: [], blocks: 0 };
    function emit(list, M, depth, blockName) {
      for (const e of list) {
        const tp = (p) => [M[0] * p[0] + M[2] * p[1] + M[4], M[1] * p[0] + M[3] * p[1] + M[5]];
        if (e.t === "ln") out.lines.push([...tp(e.a), ...tp(e.b), e.layer]);
        else if (e.t === "pl") { if (e.pts.length > 1) out.polys.push({ pts: e.pts.map(tp), closed: e.closed, layer: e.layer, arc: e.arc, block: blockName }); }
        else if (e.t === "ci") { const c = tp(e.c), s = Math.hypot(M[0], M[1]); out.circles.push({ x: c[0], y: c[1], r: e.r * s, layer: e.layer, block: blockName }); }
        else if (e.t === "tx") { if (e.s) { const p = tp(e.p); out.texts.push({ x: p[0], y: p[1], s: e.s }); } }
        else if (e.t === "in" && depth < 6) {
          const B = blocks[e.name]; if (!B || /^\*(D|A|T)/i.test(e.name)) continue;   // skip dimension / hatch pattern blocks
          if (depth === 0) out.blocks++;
          for (let r = 0; r < Math.max(1, e.rows); r++) for (let k = 0; k < Math.max(1, e.cols); k++) {
            const co = Math.cos(e.rot), si = Math.sin(e.rot), ox = k * e.cs, oy = r * e.rs;
            // local: (p - base) * scale, then rotate, then move to insertion point (+ array offset, rotated)
            const L1 = [co * e.sx, si * e.sx, -si * e.sy, co * e.sy, 0, 0];
            L1[4] = e.p[0] + co * ox - si * oy - (L1[0] * B.base[0] + L1[2] * B.base[1]);
            L1[5] = e.p[1] + si * ox + co * oy - (L1[1] * B.base[0] + L1[3] * B.base[1]);
            const N = [M[0] * L1[0] + M[2] * L1[1], M[1] * L1[0] + M[3] * L1[1], M[0] * L1[2] + M[2] * L1[3], M[1] * L1[2] + M[3] * L1[3], M[0] * L1[4] + M[2] * L1[5] + M[4], M[1] * L1[4] + M[3] * L1[5] + M[5]];
            emit(B.ents, N, depth + 1, depth === 0 ? e.name : blockName);
          }
        }
      }
    }
    emit(top, [1, 0, 0, 1, 0, 0], 0, null);
    // units: $INSUNITS 1 inch, 2 feet, 4 mm, 5 cm, 6 m; 0 = not set → guess from the size
    const ext = extent(out);
    let f = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1 }[insunits];
    let unitNote = f ? ({ 1: "inches", 2: "feet", 4: "millimetres", 5: "centimetres", 6: "metres" }[insunits] + " (from the drawing)") : "";
    if (!f) { const big = Math.max(ext.w, ext.h); f = big > 2000 ? 0.001 : big > 300 ? 0.01 : 1; unitNote = ({ 0.001: "millimetres", 0.01: "centimetres", 1: "metres" }[f]) + " (guessed from the drawing size — check the real width below)"; }
    return Object.assign(scaleOut(out, f, ext), { kind: "dxf", unitNote });
  }
  const clean = (s) => String(s).replace(/\\U\+([0-9A-Fa-f]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/%%[cC]/g, "Ø").replace(/%%[dD]/g, "°").replace(/%%[pP]/g, "±").replace(/%%[uUoO]/g, "").trim();
  function extent(o) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (x, y) => { if (!isFinite(x) || !isFinite(y)) return; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
    for (const l of o.lines) { add(l[0], l[1]); add(l[2], l[3]); }
    for (const p of o.polys) for (const q of p.pts) add(q[0], q[1]);
    for (const c of o.circles) { add(c.x - c.r, c.y - c.r); add(c.x + c.r, c.y + c.r); }
    if (!isFinite(x0)) { x0 = y0 = 0; x1 = y1 = 1; }
    // ignore far-away stray objects: use the 1st–99th percentile of line ends when there are many
    const xs = [], ys = []; for (const l of o.lines) { xs.push(l[0], l[2]); ys.push(l[1], l[3]); } for (const p of o.polys) for (const q of p.pts) { xs.push(q[0]); ys.push(q[1]); }
    if (xs.length > 400) { xs.sort((a, b) => a - b); ys.sort((a, b) => a - b); const q = (a, t) => a[Math.floor(t * (a.length - 1))]; const px0 = q(xs, 0.005), px1 = q(xs, 0.995), py0 = q(ys, 0.005), py1 = q(ys, 0.995); const pad = 0.08 * Math.max(px1 - px0, py1 - py0); x0 = Math.max(x0, px0 - pad); x1 = Math.min(x1, px1 + pad); y0 = Math.max(y0, py0 - pad); y1 = Math.min(y1, py1 + pad); }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }
  /* move to the origin and make metres */
  function scaleOut(o, f, ext) {
    const X = (x) => (x - ext.x0) * f, Y = (y) => (y - ext.y0) * f, inside = (x, y) => x >= -0.5 && y >= -0.5 && x <= ext.w * f + 0.5 && y <= ext.h * f + 0.5;
    const r = { width: ext.w * f, depth: ext.h * f, lines: [], polys: [], circles: [], texts: [], blocks: o.blocks || 0 };
    for (const l of o.lines) { const a = [X(l[0]), Y(l[1]), X(l[2]), Y(l[3])]; if (inside(a[0], a[1]) || inside(a[2], a[3])) r.lines.push([...a, l[4]]); }
    for (const p of o.polys) { const pts = p.pts.map((q) => [X(q[0]), Y(q[1])]); if (pts.some((q) => inside(q[0], q[1]))) r.polys.push(Object.assign({}, p, { pts })); }
    for (const c of o.circles) { if (inside(X(c.x), Y(c.y))) r.circles.push(Object.assign({}, c, { x: X(c.x), y: Y(c.y), r: c.r * f })); }
    for (const t of o.texts) { if (inside(X(t.x), Y(t.y))) r.texts.push({ x: X(t.x), y: Y(t.y), s: t.s }); }
    return r;
  }

  /* ---------------- PDF (pdf.js) ---------------- */
  let pdfLib = null;
  async function lib() {
    if (pdfLib) return pdfLib;
    pdfLib = await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs");
    pdfLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
    return pdfLib;
  }
  async function pdfInfo(buf) { const L = await lib(); const doc = await L.getDocument({ data: buf.slice(0) }).promise; return { pages: doc.numPages, doc }; }
  /* scale: drawing scale 1:N (paper mm → real metres = mm * N / 1000) */
  async function readPDF(doc, pageNo, scaleN) {
    const L = await lib(), page = await doc.getPage(pageNo || 1), vp = page.getViewport({ scale: 1 }), OPS = L.OPS;
    const W = vp.width, H = vp.height, M = (25.4 / 72) * (scaleN || 100) / 1000;   // 1 PDF point on paper → metres in real life
    const ops = await page.getOperatorList();
    const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
    let ctm = [1, 0, 0, 1, 0, 0]; const stack = [];
    const lines = [], polys = [], rectsRaw = [];
    const tp = (x, y) => { const px = ctm[0] * x + ctm[2] * y + ctm[4], py = ctm[1] * x + ctm[3] * y + ctm[5]; const v = vp.convertToViewportPoint(px, py); return [v[0] * M, (H - v[1]) * M]; };
    let segCount = 0;
    const fn = ops.fnArray, ar = ops.argsArray;
    for (let k = 0; k < fn.length; k++) {
      const f = fn[k], a = ar[k];
      if (f === OPS.save) stack.push(ctm.slice());
      else if (f === OPS.restore) ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
      else if (f === OPS.transform) ctm = mul(ctm, a);
      else if (f === OPS.paintFormXObjectBegin) { stack.push(ctm.slice()); if (a && a[0]) ctm = mul(ctm, a[0]); }
      else if (f === OPS.paintFormXObjectEnd) ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
      else if (f === OPS.constructPath) {
        const sub = a[0], co = a[1]; let j = 0, cur = null, start = null, path = [];
        const flush = (closed) => { if (path.length > 1) { if (path.length === 2 && !closed) lines.push([path[0][0], path[0][1], path[1][0], path[1][1], "pdf"]); else polys.push({ pts: path, closed, layer: "pdf" }); } path = []; };
        for (const s of sub) {
          if (segCount > 250000) break;
          if (s === OPS.moveTo) { flush(false); cur = tp(co[j], co[j + 1]); start = cur; path = [cur]; j += 2; }
          else if (s === OPS.lineTo) { cur = tp(co[j], co[j + 1]); path.push(cur); j += 2; segCount++; }
          else if (s === OPS.curveTo) { cur = tp(co[j + 4], co[j + 5]); path.push(cur); j += 6; segCount++; }
          else if (s === OPS.curveTo2 || s === OPS.curveTo3) { cur = tp(co[j + 2], co[j + 3]); path.push(cur); j += 4; segCount++; }
          else if (s === OPS.closePath) { if (start && path.length > 2) flush(true); else flush(false); }
          else if (s === OPS.rectangle) {
            flush(false); const x = co[j], y = co[j + 1], w = co[j + 2], h = co[j + 3]; j += 4; segCount += 4;
            rectsRaw.push([tp(x, y), tp(x + w, y), tp(x + w, y + h), tp(x, y + h)]);
          }
        }
        flush(false);
      }
    }
    // words on the drawing (machine names)
    const texts = [];
    try { const tc = await page.getTextContent(); for (const it of tc.items) { const s = String(it.str || "").trim(); if (!s) continue; const v = vp.convertToViewportPoint(it.transform[4], it.transform[5]); texts.push({ x: v[0] * M, y: (H - v[1]) * M, s }); } } catch (e) { /* no text layer */ }
    for (const q of rectsRaw) polys.push({ pts: q, closed: true, layer: "pdf" });
    // picture of the page for the floor (the sketch itself)
    const pic = await renderPage(page);
    const raw = { lines, polys, circles: [], texts, blocks: 0 };
    // the page itself is the extent (so the picture lines up with the lines)
    const out = { width: W * M, depth: H * M, lines: raw.lines, polys: raw.polys, circles: [], texts, blocks: 0, kind: "pdf", picture: pic, vectors: segCount,
      unitNote: "PDF page " + Math.round(W * 25.4 / 72) + " × " + Math.round(H * 25.4 / 72) + " mm at scale 1:" + (scaleN || 100) };
    return out;
  }
  async function renderPage(page) {
    const vp1 = page.getViewport({ scale: 1 }), s = Math.min(4, 3600 / Math.max(vp1.width, vp1.height)), vp = page.getViewport({ scale: s });
    const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: vp }).promise;
    return c.toDataURL("image/jpeg", 0.82);
  }
  /* picture (JPG / PNG): the sketch is laid on the floor; items are added in the Items table or placed by clicking */
  function readPicture(dataUrl, wPx, hPx, realWidth) {
    const W = realWidth || 50, D = W * hPx / wPx;
    return { kind: "picture", width: W, depth: D, lines: [], polys: [], circles: [], texts: [], blocks: 0, picture: dataUrl, unitNote: "Picture " + wPx + " × " + hPx + " px — set the real width of the layout below" };
  }

  /* ---------------- work out walls and items ---------------- */
  const WALL = /wall|wand|bldg|build|outline|a-wal|struct|shed|boundary|compound|partition/i;
  const COL = /col(umn)?\b|pillar|column/i;
  function rectOf(pts) {
    // a closed shape with 4 corners (5 with the repeat) that is close to a rectangle → centre, size, angle
    let P = pts.slice(); if (P.length > 4 && Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 1e-6) P.pop();
    // drop points on a straight line
    P = P.filter((p, k) => { const a = P[(k + P.length - 1) % P.length], b = P[(k + 1) % P.length]; return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 1e-6 * (1 + Math.hypot(b[0] - a[0], b[1] - a[1])); });
    if (P.length !== 4) return null;
    const e = (k) => [P[(k + 1) % 4][0] - P[k][0], P[(k + 1) % 4][1] - P[k][1]], len = (v) => Math.hypot(v[0], v[1]);
    for (let k = 0; k < 4; k++) { const u = e(k), v = e((k + 1) % 4), c = (u[0] * v[0] + u[1] * v[1]) / (len(u) * len(v) || 1); if (Math.abs(c) > 0.08) return null; }
    const u = e(0), w = len(u), d = len(e(1)); let rot = Math.atan2(u[1], u[0]);
    const cx = (P[0][0] + P[1][0] + P[2][0] + P[3][0]) / 4, cy = (P[0][1] + P[1][1] + P[2][1] + P[3][1]) / 4;
    // keep the angle small (−45…45°) by swapping sides
    let W = w, Dd = d; while (rot > Math.PI / 4) { rot -= Math.PI / 2; [W, Dd] = [Dd, W]; } while (rot < -Math.PI / 4) { rot += Math.PI / 2; [W, Dd] = [Dd, W]; }
    return { x: cx, y: cy, w: W, d: Dd, rot };
  }
  function bbox(pts) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }; }
  function area(pts) { let s = 0; for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s / 2); }

  /* opts: { minWall (m), maxItems } → { walls:[[x1,y1,x2,y2]], items:[…] , stats } */
  function detect(src, opts) {
    opts = opts || {};
    const W = src.width, D = src.depth, site = W * D, minWall = opts.minWall || Math.max(0.8, Math.min(W, D) / 60);
    const walls = [], items = [], seen = new Set();
    const hasWallLayer = src.lines.some((l) => WALL.test(l[4])) || src.polys.some((p) => WALL.test(p.layer));
    const key = (r) => [Math.round(r.x * 20), Math.round(r.y * 20), Math.round(r.w * 20), Math.round(r.d * 20)].join(",");
    const addWall = (a, b) => { if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= Math.min(minWall, 0.3) ) walls.push([a[0], a[1], b[0], b[1]]); };
    const polyWalls = (pts, closed) => { for (let k = 0; k + 1 < pts.length; k++) addWall(pts[k], pts[k + 1]); if (closed && pts.length > 2) addWall(pts[pts.length - 1], pts[0]); };
    // 1. closed shapes → items (or the building outline → walls)
    const polys = src.polys.slice().sort((a, b) => area(b.pts) - area(a.pts));
    let outline = false;
    for (const p of polys) {
      if (p.arc) { if (hasWallLayer ? WALL.test(p.layer) : false) polyWalls(p.pts, false); continue; }
      const b = bbox(p.pts), A = p.closed || p.solid ? area(p.pts) : 0;
      const isWallLayer = WALL.test(p.layer);
      if (src.kind === "pdf" && p.closed && b.w > 0.85 * W && b.h > 0.85 * D) continue;   // the sheet border / drawing frame
      if (p.closed && (A > 0.35 * site || (isWallLayer && A > 4))) { polyWalls(p.pts, true); outline = true; continue; }
      if (isWallLayer) { polyWalls(p.pts, p.closed); continue; }
      if (p.closed || p.solid || (p.pts.length >= 4 && Math.hypot(p.pts[0][0] - p.pts[p.pts.length - 1][0], p.pts[0][1] - p.pts[p.pts.length - 1][1]) < 0.02)) {
        const r = rectOf(p.pts);
        if (r && r.w > 0.25 && r.d > 0.25 && r.w * r.d < 0.35 * site) {
          const k = key(r); if (seen.has(k)) continue; seen.add(k);
          // a rectangle inside a bigger rectangle (details of the same machine): keep only the outer one
          if (items.some((o) => Math.abs(o.rot - r.rot) < 0.05 && Math.abs(r.x - o.x) + r.w / 2 <= o.l / 2 + 0.05 && Math.abs(r.y - o.y) + r.d / 2 <= o.w / 2 + 0.05)) continue;
          const type = COL.test(p.layer) || (r.w < 0.9 && r.d < 0.9 && Math.abs(r.w - r.d) < 0.15) ? "column" : guessType(r.w, r.d, p.layer, p.block);
          items.push({ name: p.block && !/^\*/.test(p.block) ? p.block : "", type, x: r.x, y: r.y, l: r.w, w: r.d, h: 0, rot: r.rot, layer: p.layer });
        } else if (!r && b.w > 0.3 && b.h > 0.3 && A > 0.2 && A < 0.35 * site) {
          // odd shape (L-shaped machine, round table …): its box
          const k = key({ x: b.x0 + b.w / 2, y: b.y0 + b.h / 2, w: b.w, d: b.h }); if (seen.has(k)) continue; seen.add(k);
          if (b.w > minWall * 4 && b.h > minWall * 4 && A < 0.3 * b.w * b.h) { polyWalls(p.pts, true); continue; }   // thin L / U outline = walls
          items.push({ name: p.block || "", type: guessType(b.w, b.h, p.layer, p.block), x: b.x0 + b.w / 2, y: b.y0 + b.h / 2, l: b.w, w: b.h, h: 0, rot: 0, layer: p.layer });
        }
      } else if (p.pts.length >= 2) {
        // open polyline: wall run if long enough
        let len = 0; for (let k = 0; k + 1 < p.pts.length; k++) len += Math.hypot(p.pts[k + 1][0] - p.pts[k][0], p.pts[k + 1][1] - p.pts[k][1]);
        if (len >= minWall * 2 && !hasWallLayer) polyWalls(p.pts, false);
      }
      if (items.length >= (opts.maxItems || 900)) break;
    }
    // 2. lines → walls (on wall layers; with no wall layer, the long ones)
    let L = src.lines.map((l) => [l[0], l[1], l[2], l[3], l[4], Math.hypot(l[2] - l[0], l[3] - l[1])]);
    L = hasWallLayer ? L.filter((l) => WALL.test(l[4]) && l[5] >= 0.2) : L.filter((l) => l[5] >= minWall);
    // 4 lines that make a rectangle (machine drawn with LINE): look for them first when there is no wall layer
    L.sort((a, b) => b[5] - a[5]);
    for (const l of L.slice(0, 8000)) addWall([l[0], l[1]], [l[2], l[3]]);
    // 3. circles → columns (small) or tanks (big)
    for (const c of src.circles) {
      if (c.r < 0.08 || c.r * c.r * Math.PI > 0.2 * site) continue;
      const k = key({ x: c.x, y: c.y, w: c.r, d: c.r }); if (seen.has(k)) continue; seen.add(k);
      if (items.some((o) => Math.abs(c.x - o.x) < o.l / 2 && Math.abs(c.y - o.y) < o.w / 2)) continue;   // a circle on a machine (spindle, chuck) is a detail
      items.push({ name: c.block || "", type: c.r < 0.45 ? "column" : "tank", x: c.x, y: c.y, l: 2 * c.r, w: 2 * c.r, h: 0, rot: 0, layer: c.layer, round: true });
    }
    // 4. names from the words on the drawing (the word inside the item)
    for (const t of src.texts) {
      const s = t.s.replace(/\s+/g, " ").trim(); if (!s || s.length > 40 || /^[\d.,\s\-+x×]+$/.test(s)) continue;
      let best = null, bs = Infinity;
      for (const o of items) { const dx = t.x - o.x, dy = t.y - o.y, co = Math.cos(-o.rot), si = Math.sin(-o.rot), lx = co * dx - si * dy, ly = si * dx + co * dy;
        if (Math.abs(lx) <= o.l / 2 + 0.3 && Math.abs(ly) <= o.w / 2 + 0.3) { const a = o.l * o.w; if (a < bs) { bs = a; best = o; } } }
      if (best) best.name = !best.name ? s : (best.name.length < 30 && !best.name.includes(s) ? best.name + " " + s : best.name);
    }
    // heights and names
    let mc = 0;
    for (const o of items) { if (!o.h) o.h = defHeight(o.type, o.l, o.w); if (!o.name) { mc++; o.name = ({ column: "Column", tank: "Tank", rack: "Rack", table: "Table", machine: "Machine", desk: "Desk", box: "Item" }[o.type] || "Item") + " " + mc; } }
    // keep at most N walls (the longest) so the 3D stays fast on any laptop
    walls.sort((a, b) => Math.hypot(b[2] - b[0], b[3] - b[1]) - Math.hypot(a[2] - a[0], a[3] - a[1]));
    const wallsOut = walls.slice(0, 6000);
    return { walls: wallsOut, items, stats: { lines: src.lines.length, shapes: src.polys.length, circles: src.circles.length, texts: src.texts.length, walls: wallsOut.length, items: items.length, outline, wallLayer: hasWallLayer } };
  }
  function guessType(a, b, layer, block) {
    const s = (layer || "") + " " + (block || "");
    if (/rack|shelf|storage|bin/i.test(s)) return "rack";
    if (/table|bench|wb\b|work ?bench|insp/i.test(s)) return "table";
    if (/desk|office|chair|cabin/i.test(s)) return "desk";
    if (/tank|silo/i.test(s)) return "tank";
    if (/door|shutter|gate/i.test(s)) return "door";
    const L = Math.max(a, b), S = Math.min(a, b);
    if ((S < 0.9 && L > 2.2) || (S <= 1.25 && L / S >= 3.5)) return "rack";
    return "machine";
  }
  function defHeight(type, l, w) {
    const A = l * w;
    return { column: 0, tank: Math.min(6, Math.max(1.5, Math.sqrt(A) * 1.3)), rack: 3.5, table: 0.85, desk: 0.75, door: 0, box: 1.2 }[type] ?? Math.round(Math.min(3.2, 1.4 + 0.28 * Math.sqrt(A)) * 10) / 10;
  }

  window.L3DParse = { readDXF, pdfInfo, readPDF, readPicture, detect, defHeight };
})();
