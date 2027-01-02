/* KMR Layout 3D Viewer — screens: Standards alignment · 3D layout (upload, angles, themes, lighting, items on one screen) ·
   Saved layouts · Pictures & report · Presentation (full screen) · Change log. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const r2 = (v) => Math.round((+v || 0) * 100) / 100;
  const say = (m, ok) => { const el = $("#msg"); el.innerHTML = m ? `<div class="msg${ok ? " ok" : ""}">${esc(m)}</div>` : ""; if (m && ok) setTimeout(() => { if (el.textContent === m) el.innerHTML = ""; }, 4000); };
  const when = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
  const TYPES = { machine: "Machine", rack: "Rack / storage", table: "Table / bench", desk: "Office desk", column: "Column", tank: "Tank", door: "Door / shutter", zone: "Floor zone (marked area)", box: "Other box" };

  /* the layout in work */
  const S = { id: null, ref: null, name: "", src: null, data: { width: 40, depth: 30, walls: [], items: [], picture: null }, opt: {}, shots: [], file: null, pdf: null, sel: null, loaded: false };
  let V = null;   // the 3D view

  /* ---------- sample (demo and "Try a sample factory") ---------- */
  function sample() {
    const W = 60, D = 36, walls = [[0, 0, W, 0], [W, 0, W, D], [W, D, 0, D], [0, D, 0, 0], [40, 0, 40, 14], [40, 20, 40, D], [40, 24, 60, 24]];
    const items = []; let n = 0;
    const m = (name, x, y, l, w, h, type, color, rot) => items.push({ name, type: type || "machine", x, y, l, w, h: h || 2.2, rot: rot || 0, color: color || "" });
    for (let k = 0; k < 6; k++) { m("VMC-" + (k + 1), 6 + k * 5.4, 27, 3.2, 2.4, 2.6); m("CNC lathe " + (k + 1), 6 + k * 5.4, 18, 3.6, 1.8, 1.9, "machine", "#c2402f"); }
    m("Washing machine", 8, 8, 4.5, 2.2, 2.2, "machine", "#2e8b57"); m("Final inspection", 18, 8, 3, 1.5, 0.9, "table"); m("Packing", 26, 8, 3, 1.5, 0.9, "table");
    for (let k = 0; k < 4; k++) m("Rack R" + (k + 1), 46 + k * 3.4, 8, 1, 6, 4.5, "rack", "", Math.PI / 2);
    for (let k = 0; k < 3; k++) { m("Desk " + (k + 1), 45 + k * 4, 30, 1.6, 0.8, 0.75, "desk"); }
    m("Coolant tank", 36, 30, 1.8, 1.8, 2.2, "tank");
    for (let i = 1; i < 4; i++) for (let j = 1; j < 3; j++) { n++; items.push({ name: "C" + n, type: "column", x: (i * 40) / 4, y: (j * D) / 3, l: 0.45, w: 0.45, h: 0, rot: 0 }); }
    m("Main shutter", 20, 0.2, 4, 0.2, 4.5, "door"); m("Dispatch shutter", 50, 0.2, 4, 0.2, 4.5, "door");
    m("Walkway", 20, 13, 38, 2.2, 0, "zone", "#f2c230");
    return { source: "Sample factory (60 × 36 m)", kind: "sample", width: W, depth: D, walls, items, picture: null };
  }

  /* ---------- reading the file ---------- */
  async function readFile(f) {
    say(""); S.file = f; S.pdf = null; $("#pdfopts").hidden = true;
    const ext = (f.name.split(".").pop() || "").toLowerCase();
    if (ext === "dwg") { say("DWG files cannot be read in the browser. In AutoCAD use Save As → DXF (or print to PDF) and upload that file."); return; }
    $("#srcinfo").textContent = "Reading " + f.name + " …";
    try {
      if (ext === "dxf") { S.src = L3DParse.readDXF(await f.text()); }
      else if (ext === "pdf") {
        const buf = await f.arrayBuffer(), info = await L3DParse.pdfInfo(buf); S.pdf = info.doc;
        $("#pg").innerHTML = Array.from({ length: info.pages }, (_, k) => `<option value="${k + 1}">Page ${k + 1}</option>`).join(""); $("#pdfopts").hidden = false;
        S.src = await L3DParse.readPDF(S.pdf, 1, +$("#sc").value || 100);
      } else if (/^(png|jpe?g|webp)$/.test(ext)) {
        const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
        const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
        const small = shrink(img, 3000); S.src = L3DParse.readPicture(small, img.naturalWidth, img.naturalHeight, +$("#rw").value || 50);
      } else { say("Please upload a DXF, PDF, JPG or PNG file."); $("#srcinfo").textContent = ""; return; }
      S.src.source = f.name;
      $("#rw").value = r2(S.src.width);
      build(true);
      if (!$("#nm").value) $("#nm").value = f.name.replace(/\.[^.]+$/, "");
    } catch (e) { console.error(e); say("Could not read " + f.name + ": " + (e.message || e)); $("#srcinfo").textContent = ""; }
  }
  function shrink(img, max) { const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.85); }
  /* work out walls + items from the file (or again after the real width / shortest wall changed) */
  function build(fresh) {
    const src = S.src; if (!src) return;
    const realW = +$("#rw").value || src.width, f = realW / (src.width || 1);
    const sc = (a) => a.map((v) => (typeof v === "number" ? v * f : v));
    const s2 = { kind: src.kind, width: src.width * f, depth: src.depth * f, lines: src.lines.map(sc), polys: src.polys.map((p) => Object.assign({}, p, { pts: p.pts.map((q) => [q[0] * f, q[1] * f]) })), circles: src.circles.map((c) => Object.assign({}, c, { x: c.x * f, y: c.y * f, r: c.r * f })), texts: src.texts.map((t) => ({ x: t.x * f, y: t.y * f, s: t.s })) };
    const det = L3DParse.detect(s2, { minWall: +$("#mw").value || 0 });
    S.data = { source: src.source, kind: src.kind, width: r2(s2.width), depth: r2(s2.depth), walls: det.walls.map((w) => w.map((v) => Math.round(v * 1000) / 1000)), items: det.items.map((i, k) => ({ name: i.name, type: i.type, x: r2(i.x), y: r2(i.y), l: r2(i.l), w: r2(i.w), h: r2(i.h), rot: Math.round((i.rot || 0) * 1000) / 1000, color: "", round: i.round || undefined, k })), picture: src.picture || null };
    if (!$("#mw").value) $("#mw").placeholder = "auto";
    const st = det.stats;
    $("#stats").innerHTML = [["Size", r2(S.data.width) + " × " + r2(S.data.depth) + " m"], ["Walls", st.walls], ["Items", st.items], ["Lines read", st.lines + st.shapes], ["Words", st.texts]].map((x) => `<span>${x[0]}: <b>${esc(x[1])}</b></span>`).join("");
    $("#srcinfo").innerHTML = `<b>${esc(src.source)}</b> — ${esc(src.unitNote || "")}.` + (src.kind === "pdf" && !st.items && !st.walls ? " This PDF looks like a scanned picture: it is laid on the floor; add machines in the Items table." : "") + (src.kind === "picture" ? " The picture is laid on the floor; add machines in the Items table below and tap the floor to place them." : "");
    if (fresh && src.kind === "picture" && $("#wh").value === "6") { /* keep the default */ }
    show(true);
  }
  /* ---------- 3D view ---------- */
  function optsNow() { return { wallH: +$("#wh").value || 6, wallT: +$("#wt").value || 0.23, glassWalls: $("#glass").checked, roof: $("#roof").checked, sketch: $("#sk").checked, sketchOp: +$("#sko").value, labels: $("#lab").checked, people: $("#ppl").checked, shadows: $("#sh").checked, sunAz: +$("#saz").value, sunEl: +$("#sel").value }; }
  function show(newView) {
    if (!V) return; $("#empty").hidden = true;
    if (newView) V.viewSet = false;
    V.set(S.data, optsNow()); rows(); S.loaded = true;
  }
  let tmr = null; const rebuild = () => { clearTimeout(tmr); tmr = setTimeout(() => show(false), 180); };
  function chips(host, list, cur, fn) {
    host.innerHTML = Object.entries(list).map(([k, v]) => `<button class="chip${k === cur ? " on" : ""}" data-k="${k}" type="button">${esc(v.name || v)}</button>`).join("");
    $$("button", host).forEach((b) => (b.onclick = () => { $$("button", host).forEach((x) => x.classList.toggle("on", x === b)); fn(b.dataset.k); }));
  }
  function initView() {
    const M = window.L3D3D;
    V = new M.View3D($("#vbox"), pick);
    chips($("#views"), M.VIEWS, "iso", (k) => { V.setView(k); $("#walk").classList.toggle("on", k === "walk"); $("#hint").textContent = k === "walk" ? "Walk: W A S D or arrow keys · drag to look around · wheel to step" : k === "tour" ? "Turning slowly · drag to stop and look" : "Drag to turn · right-drag to move · wheel to zoom · tap an item to select it"; });
    chips($("#themes"), M.THEMES, "factory", (k) => { V.opt.theme = k; show(false); });
    chips($("#lights"), M.LIGHTS, "day", (k) => { V.opt.light = k; $("#sel").value = M.LIGHTS[k].elev; V.opt.sunEl = M.LIGHTS[k].elev; V.setLight(k); });
    ["wh", "wt", "glass", "roof", "sk", "sko", "lab", "ppl"].forEach((id) => ($("#" + id).oninput = rebuild));
    $("#fx").checked = V.fx; $("#fx").onchange = () => { V.fx = $("#fx").checked; };
    ["saz", "sel", "sh"].forEach((id) => ($("#" + id).oninput = () => { Object.assign(V.opt, optsNow()); V.setLight(V.opt.light); }));
    $$("#walk button").forEach((b) => { let t = null; const go = () => { const m = b.dataset.m; if (m === "f") V.move(0.5, 0); if (m === "b") V.move(-0.5, 0); if (m === "l") V.move(0, 0, -0.08); if (m === "r") V.move(0, 0, 0.08); };
      b.onpointerdown = () => { go(); t = setInterval(go, 60); }; b.onpointerup = b.onpointerleave = () => clearInterval(t); });
    if (S.loaded || S.data.items.length || S.data.walls.length) show(true);
  }
  function pick(it, p) {
    if ($("#place").checked && S.sel && !it) { S.sel.x = r2(p.x); S.sel.y = r2(p.y); show(false); return; }
    if ($("#place").checked && S.sel && it && it !== S.sel) { /* tapped another item: select that one */ }
    S.sel = it || null; V.sel = S.sel; show(false);
    if (it) { const tr = $(`#rows tr[data-i="${S.data.items.indexOf(it)}"]`); if (tr) tr.scrollIntoView({ block: "nearest" }); }
  }
  /* ---------- items table (edit on the same screen) ---------- */
  function rows() {
    const its = S.data.items; $("#icount").textContent = "(" + its.length + ")";
    const num = (k, i, v, st) => `<input class="n" type="number" step="${st || 0.1}" data-i="${i}" data-k="${k}" value="${esc(v)}">`;
    $("#rows").innerHTML = its.map((it, i) => `<tr data-i="${i}" class="${it === S.sel ? "sel" : ""}"><td>${i + 1}</td>
      <td><input data-i="${i}" data-k="name" value="${esc(it.name)}"></td>
      <td><select data-i="${i}" data-k="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${k === it.type ? " selected" : ""}>${v}</option>`).join("")}</select></td>
      <td>${num("x", i, r2(it.x))}</td><td>${num("y", i, r2(it.y))}</td><td>${num("l", i, r2(it.l))}</td><td>${num("w", i, r2(it.w))}</td><td>${num("h", i, r2(it.h))}</td><td>${num("rotd", i, Math.round(((+it.rot || 0) * 180) / Math.PI), 5)}</td>
      <td><input type="color" data-i="${i}" data-k="color" value="${/^#[0-9a-f]{6}$/i.test(it.color || "") ? it.color : "#8899aa"}" title="Colour (leave as it is to follow the theme)"></td>
      <td><button class="btn o s" data-sel="${i}" type="button">Select</button> <button class="btn red s" data-del="${i}" type="button">Delete</button></td></tr>`).join("") || `<tr><td colspan="11" class="note">No items yet. Upload a sketch or press “+ Add item”.</td></tr>`;
    $$("#rows [data-k]").forEach((el) => (el.onchange = () => {
      const it = its[+el.dataset.i], k = el.dataset.k;
      if (k === "name") it.name = el.value; else if (k === "type") { it.type = el.value; if (!it.h || it.type === "column") it.h = L3DParse.defHeight(it.type, it.l, it.w); }
      else if (k === "color") it.color = el.value; else if (k === "rotd") it.rot = ((+el.value || 0) * Math.PI) / 180; else it[k] = +el.value || 0;
      S.dirty = true; rebuild();
    }));
    $$("#rows [data-sel]").forEach((b) => (b.onclick = () => { S.sel = its[+b.dataset.sel]; V.sel = S.sel; show(false); }));
    $$("#rows [data-del]").forEach((b) => (b.onclick = () => {
      const it = its[+b.dataset.del];
      if (!confirm("Delete “" + it.name + "” from this layout?")) return;
      if (!confirm("Are you sure? “" + it.name + "” will be removed. (The change is logged when you save the layout.)")) return;
      its.splice(+b.dataset.del, 1); S.delLog = (S.delLog || []).concat(it.name); if (S.sel === it) S.sel = null; S.dirty = true; show(false);
    }));
  }
  function addItem() {
    const D = S.data, it = { name: "New machine " + (D.items.length + 1), type: "machine", x: r2(D.width / 2), y: r2(D.depth / 2), l: 2.5, w: 1.8, h: 2.2, rot: 0, color: "" };
    D.items.push(it); S.sel = it; if (V) V.sel = it; $("#place").checked = true; show(!S.loaded); say("New item added in the middle. Tap the floor in the 3D view to place it, or type X and Y.", true);
  }

  /* ---------- pictures, report, presentation ---------- */
  const M3 = () => window.L3D3D;
  function addShot() {
    if (!V || !S.loaded) { say("Open a layout first."); return; }
    const M = M3(), o = V.opt;
    S.shots.push({ img: V.snapshot(1.5), title: (V.trace ? "Photo-real · " : "") + (M.VIEWS[V.view] || "3D view") + " · " + (M.THEMES[o.theme] || {}).name + " · " + (M.LIGHTS[o.light] || {}).name, view: V.view, at: new Date().toISOString() });
    say("Picture added to the report (" + S.shots.length + "). Open “Pictures & report” to see them.", true);
  }
  /* photo-real render (light tracing) */
  async function photo() {
    if (!V || !S.loaded) { say("Open a layout first."); return; }
    const big = !matchMedia("(max-width: 820px)").matches, target = big ? 500 : 200;
    $("#prog").hidden = false; $("#pshot").disabled = $("#psave").disabled = true; $("#pbar").style.width = "0"; $("#photo").disabled = true;
    const t0 = Date.now();
    const prog = (n, of, txt) => {
      if (n < 0) { $("#prog").hidden = true; $("#photo").disabled = false; return; }
      if (n === 0) { $("#ptxt").textContent = txt || "Preparing…"; return; }
      const pc = Math.min(100, Math.round((n / of) * 100)); $("#pbar").style.width = pc + "%"; $("#pshot").disabled = $("#psave").disabled = n < 12;
      const sec = (Date.now() - t0) / 1000, left = n > 3 ? Math.max(0, Math.round((sec / n) * (of - n))) : null;
      $("#ptxt").textContent = txt === "done" ? "✔ Photo-real picture ready" : "Photo-real render " + pc + "%" + (left != null ? " · about " + (left > 90 ? Math.round(left / 60) + " min" : left + " s") + " left" : "");
      $("#psub").textContent = txt === "done" ? "Add it to the report or save it. “Back to live view” to move the camera again." : "The picture gets clearer every second. You can save it at any time.";
    };
    try { await V.startPhoto(prog, target); } catch (e) { console.error(e); $("#prog").hidden = true; $("#photo").disabled = false; say("The photo-real render could not start on this device: " + (e.message || e)); }
  }
  function savePng() { if (!V) return; const a = document.createElement("a"); a.href = V.snapshot(2); a.download = (($("#nm").value || "layout").replace(/[^\w\- ]+/g, "") || "layout") + " 3D view.jpg"; a.click(); }
  const STD_SLIDE = { top: "ISO 9001 7.1.3 Infrastructure · APQP 2.13 Floor plan layout", walk: "ISO 9001 7.1.4 Environment for the operation of processes · VDA 6.3 P6.4 Workplace and storage", tour: "IATF 16949 7.1.3.1 Plant, facility and equipment planning", def: "IATF 16949 7.1.3.1 Plant, facility and equipment planning · ISO 9001 7.1.3 Infrastructure · APQP 3.5 Floor plan layout" };
  function report() {
    const D = S.data, logo = window.KMRReport && KMRReport.logoSrc ? KMRReport.logoSrc() : null;
    if (window.KMRReport) KMRReport.set({ key: "report", title: "Layout 3D view report — " + ($("#nm").value || "layout"), doc: S.ref || "" });
    const counts = {}; D.items.forEach((i) => (counts[i.type] = (counts[i.type] || 0) + 1));
    $("#repbody").innerHTML = `<div class="card noprint" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span class="note" style="flex:1">Pictures come from “📷 Add picture to report” on the 3D layout screen. Give each a caption, then print or save as PDF.</span><button class="btn" id="rprint" type="button">🖨 Print / save PDF</button><button class="btn o" id="rclear" type="button">Remove all pictures</button></div>
      <div class="card"><div style="display:flex;gap:14px;align-items:center">${logo ? `<img src="${esc(logo)}" style="max-height:52px;max-width:160px;object-fit:contain">` : ""}<div><h2 style="font-size:20px">Layout 3D view report</h2><div class="note">${esc(QP.ctx ? QP.ctx.company : "")}</div></div></div>
      <table style="margin-top:10px"><thead><tr><th>Sl no</th><th>Detail</th><th>Value</th></tr></thead><tbody>${[["Layout name", $("#nm").value || "—"], ["Layout reference", S.ref || "not saved yet"], ["Sketch file", D.source || "—"], ["Layout size", r2(D.width) + " m × " + r2(D.depth) + " m (" + Math.round(D.width * D.depth) + " m²)"], ["Walls", D.walls.length + " runs, " + (V ? V.opt.wallH : 6) + " m high"], ["Items", Object.entries(counts).map(([k, n]) => (TYPES[k] || k) + " " + n).join(", ") || "—"]].map((r, k) => `<tr><td>${k + 1}</td><td>${esc(r[0])}</td><td><b>${esc(r[1])}</b></td></tr>`).join("")}</tbody></table></div>
      <div class="card"><h2>3D pictures (${S.shots.length})</h2>${S.shots.length ? `<div class="shots">${S.shots.map((s, k) => `<div class="shot"><img src="${s.img}" alt=""><div><b>${k + 1}.</b> <input data-cap="${k}" value="${esc(s.title)}"><div class="std">${esc(STD_SLIDE[s.view] || STD_SLIDE.def)}</div><button class="btn red s noprint" data-rm="${k}" type="button" style="margin-top:6px">Remove</button></div></div>`).join("")}</div>` : `<p class="note">No pictures yet.</p>`}</div>
      <div class="card"><h2>Items</h2><table><thead><tr><th>Sl no</th><th>Name</th><th>Type</th><th>X (m)</th><th>Y (m)</th><th>Length × width × height (m)</th><th>Turn (°)</th></tr></thead><tbody>${D.items.map((i, k) => `<tr><td>${k + 1}</td><td>${esc(i.name)}</td><td>${esc(TYPES[i.type] || i.type)}</td><td>${r2(i.x)}</td><td>${r2(i.y)}</td><td>${r2(i.l)} × ${r2(i.w)} × ${r2(i.h)}</td><td>${Math.round(((+i.rot || 0) * 180) / Math.PI)}</td></tr>`).join("")}</tbody></table></div>
      <div class="card"><h2>Standards</h2><table><thead><tr><th>Sl no</th><th>Standard</th><th>Clause</th><th>Requirement</th></tr></thead><tbody>${(window.KMRStd ? KMRStd.rows("l3d") : []).map((r, k) => `<tr><td>${k + 1}</td><td>${esc(KMRStd.cat[r[0]][0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join("")}</tbody></table></div>`;
    $("#rprint").onclick = () => window.print();
    $("#rclear").onclick = () => { if (!S.shots.length) return; if (!confirm("Remove all " + S.shots.length + " pictures from the report?")) return; if (!confirm("Are you sure? The pictures cannot be brought back (you can take new ones).")) return; S.shots = []; report(); };
    $$("[data-cap]").forEach((i) => (i.onchange = () => (S.shots[+i.dataset.cap].title = i.value)));
    $$("[data-rm]").forEach((b) => (b.onclick = () => { if (!confirm("Remove this picture?")) return; if (!confirm("Are you sure?")) return; S.shots.splice(+b.dataset.rm, 1); report(); }));
  }
  let pi = 0;
  function pres() {
    if (!S.shots.length) { say("Add pictures first: on the 3D layout screen choose an angle, theme and lighting, then press “📷 Add picture to report”."); tab("view"); return; }
    pi = 0; $("#pres").classList.add("on"); const el = document.documentElement; if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {}); slide();
  }
  function slide() { const s = S.shots[pi]; $("#pimg").src = s.img; $("#ptit").textContent = ($("#nm").value ? $("#nm").value + " — " : "") + s.title; $("#pno").textContent = pi + 1 + " / " + S.shots.length; $("#pstd").textContent = "Standards: " + (STD_SLIDE[s.view] || STD_SLIDE.def) + (S.ref ? " · Layout " + S.ref : ""); }
  function presExit() { $("#pres").classList.remove("on"); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); tab("rep"); }

  /* ---------- save / open / delete / log ---------- */
  async function save() {
    if (!QP.canEdit) { say("You can view this app but not save. Ask your administrator for editor access."); return; }
    const name = $("#nm").value.trim(); if (!name) { say("Give the layout a name first."); $("#nm").focus(); return; }
    if (!S.data.walls.length && !S.data.items.length) { say("There is nothing to save yet — upload a sketch or add items."); return; }
    const data = Object.assign({}, S.data, { settings: V ? { theme: V.opt.theme, light: V.opt.light, ...optsNow() } : {}, shots: S.shots.slice(-12) });
    $("#save").disabled = true;
    try {
      const r = await QP.call("kmr_l3d_save", { p: { id: S.id, name, data, note: S.delLog && S.delLog.length ? "Deleted items: " + S.delLog.join(", ") : null } });
      S.id = r.id; S.ref = r.ref; S.delLog = []; S.dirty = false; $("#ref").textContent = r.ref; say("Saved as " + r.ref + ".", true);
    } catch (e) { say(e.message || String(e)); } finally { $("#save").disabled = false; }
  }
  async function list() {
    $("#lrows").innerHTML = `<tr><td colspan="8" class="note">Loading…</td></tr>`;
    try {
      const L = await QP.call("kmr_l3d_list", {});
      $("#lrows").innerHTML = L.map((x, k) => `<tr><td>${k + 1}</td><td><b>${esc(x.ref)}</b></td><td>${esc(x.name)}</td><td>${esc(x.source || "—")}</td><td>${x.items}</td><td>${esc(x.created_by || "")}</td><td>${when(x.updated_at)}<br><span class="note">${esc(x.updated_by || "")}</span></td>
        <td style="white-space:nowrap"><button class="btn s" data-open="${x.id}" type="button">Open in 3D</button> ${QP.canEdit ? `<button class="btn red s" data-del="${x.id}" data-n="${esc(x.name)}" data-r="${esc(x.ref)}" type="button">Delete</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="8" class="note">No saved layouts yet.</td></tr>`;
      $$("#lrows [data-open]").forEach((b) => (b.onclick = () => open(b.dataset.open)));
      $$("#lrows [data-del]").forEach((b) => (b.onclick = async () => {
        if (!confirm("Delete layout " + b.dataset.r + " “" + b.dataset.n + "”?")) return;
        if (!confirm("Are you sure? " + b.dataset.r + " will be deleted for everyone. This is written to the change log.")) return;
        try { await QP.call("kmr_l3d_delete", { p_id: b.dataset.del }); if (S.id === b.dataset.del) { S.id = null; S.ref = null; $("#ref").textContent = "not saved yet"; } say("Deleted.", true); list(); } catch (e) { say(e.message || String(e)); }
      }));
    } catch (e) { $("#lrows").innerHTML = ""; say(e.message || String(e)); }
  }
  async function open(id) {
    try {
      const r = await QP.call("kmr_l3d_get", { p_id: id }); if (!r) { say("Not found."); return; }
      S.id = r.id; S.ref = r.ref; $("#ref").textContent = r.ref; $("#nm").value = r.name; S.src = null; S.shots = (r.data.shots || []).slice();
      const st = r.data.settings || {}; S.data = Object.assign({ walls: [], items: [] }, r.data); delete S.data.settings; delete S.data.shots;
      for (const [k, id2] of [["wallH", "wh"], ["wallT", "wt"], ["sketchOp", "sko"], ["sunAz", "saz"], ["sunEl", "sel"]]) if (st[k] != null) $("#" + id2).value = st[k];
      for (const [k, id2] of [["glassWalls", "glass"], ["roof", "roof"], ["sketch", "sk"], ["labels", "lab"], ["people", "ppl"], ["shadows", "sh"]]) if (st[k] != null) $("#" + id2).checked = !!st[k];
      $("#rw").value = r2(S.data.width); $("#srcinfo").innerHTML = "<b>" + esc(S.data.source || r.name) + "</b> — saved layout " + esc(r.ref) + ". To read the sketch again, upload the file.";
      $("#stats").innerHTML = `<span>Size: <b>${r2(S.data.width)} × ${r2(S.data.depth)} m</b></span><span>Walls: <b>${S.data.walls.length}</b></span><span>Items: <b>${S.data.items.length}</b></span>`;
      tab("view");
      if (V) { if (st.theme) V.opt.theme = st.theme; if (st.light) V.opt.light = st.light; $$("#themes .chip").forEach((b) => b.classList.toggle("on", b.dataset.k === V.opt.theme)); $$("#lights .chip").forEach((b) => b.classList.toggle("on", b.dataset.k === V.opt.light)); show(true); }
    } catch (e) { say(e.message || String(e)); }
  }
  async function log() {
    $("#grows").innerHTML = `<tr><td colspan="6" class="note">Loading…</td></tr>`;
    try {
      const L = await QP.call("kmr_l3d_log_list", {}), W = { new: "New layout", edit: "Changed", delete: "Deleted" };
      $("#grows").innerHTML = L.map((x, k) => { const d = x.detail || {}; const det = [d.name ? "Name: " + d.name : "", d.source ? "Sketch: " + d.source : "", d.items_before != null ? "Items before: " + d.items_before : "", d.items_after != null ? "Items after: " + d.items_after : "", d.note || ""].filter(Boolean).join(" · ");
        return `<tr><td>${k + 1}</td><td>${when(x.at)}</td><td>${esc(x.ref || "")}</td><td><b>${esc(W[x.action] || x.action)}</b></td><td>${esc(x.by || "")}</td><td>${esc(det)}</td></tr>`; }).join("") || `<tr><td colspan="6" class="note">Nothing yet.</td></tr>`;
    } catch (e) { $("#grows").innerHTML = ""; say(e.message || String(e)); }
  }
  function fresh() {
    if (S.dirty && !confirm("Start a new layout? Changes not saved will be lost.")) return;
    Object.assign(S, { id: null, ref: null, src: null, shots: [], sel: null, dirty: false, delLog: [], loaded: false, data: { width: 40, depth: 30, walls: [], items: [], picture: null } });
    $("#ref").textContent = "not saved yet"; $("#nm").value = ""; $("#stats").innerHTML = ""; $("#srcinfo").textContent = ""; $("#rw").value = ""; $("#empty").hidden = false; if (V) { V.sel = null; V.set(S.data); } rows();
  }

  /* ---------- tabs ---------- */
  let T = "std";
  function tab(t) {
    T = t; $$("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.t === t));
    ["std", "view", "list", "rep", "log"].forEach((k) => ($("#t-" + k).hidden = k !== (t === "pres" ? "rep" : t)));
    if (t === "std") { const h = $("#stdhost"); if (!h.dataset.d && window.KMRStd) { KMRStd.draw(h, "l3d"); h.dataset.d = 1; } }
    if (t === "view") { if (!V) { if (window.L3D3D) initView(); else window.addEventListener("l3d3d-ready", initView, { once: true }); } else V.resize(); }
    if (t === "list") list();
    if (t === "rep") report();
    if (t === "pres") { report(); pres(); }
    if (t === "log") log();
    try { history.replaceState(null, "", location.pathname + location.search + "#" + t); } catch (e) { /* ignore */ }
  }

  /* ---------- sample mode (?demo=1): kept in this browser only ---------- */
  const MEM = { list: [], log: [] };
  window.QP_DEMO = {
    kmr_l3d_list: () => MEM.list.map((x) => ({ id: x.id, ref: x.ref, name: x.name, source: x.data.source, items: x.data.items.length, updated_at: x.at, updated_by: "sample", created_by: "sample" })),
    kmr_l3d_get: (a) => MEM.list.find((x) => x.id === a.p_id),
    kmr_l3d_save: (a) => { let x = MEM.list.find((y) => y.id === a.p.id); if (!x) { x = { id: "s" + Date.now(), ref: "L3D-2027-" + String(MEM.list.length + 1).padStart(4, "0") }; MEM.list.unshift(x); MEM.log.unshift({ at: new Date().toISOString(), ref: x.ref, action: "new", by: "sample", detail: { name: a.p.name } }); } else MEM.log.unshift({ at: new Date().toISOString(), ref: x.ref, action: "edit", by: "sample", detail: { name: a.p.name, note: a.p.note } }); Object.assign(x, { name: a.p.name, data: a.p.data, at: new Date().toISOString() }); return { id: x.id, ref: x.ref }; },
    kmr_l3d_delete: (a) => { const k = MEM.list.findIndex((x) => x.id === a.p_id); if (k >= 0) { MEM.log.unshift({ at: new Date().toISOString(), ref: MEM.list[k].ref, action: "delete", by: "sample", detail: { name: MEM.list[k].name } }); MEM.list.splice(k, 1); } return { ok: true }; },
    kmr_l3d_log_list: () => MEM.log
  };

  /* ---------- start ---------- */
  async function start() {
    try {
      if (!(await QP.init("l3d"))) return;
      const mob = matchMedia("(max-width: 820px)").matches; $("#home").href = QP.DEMO ? "/it/apps.html" : mob ? "/it/m.html?co=" + encodeURIComponent(QP.slug) : "/it/app/" + encodeURIComponent(QP.slug);
    } catch (e) { say(e.message || String(e)); return; }
    $$("#tabs a").forEach((a) => (a.onclick = () => tab(a.dataset.t)));
    const hh = () => { const h = document.querySelector("body>header"), st = h && getComputedStyle(h).position === "sticky"; document.documentElement.style.setProperty("--hh", (st ? h.offsetHeight : 0) + "px"); };   // the menu sits right under the title bar (or at the top on phones)
    hh(); window.addEventListener("resize", hh); new ResizeObserver(hh).observe(document.querySelector("body>header"));
    const drop = $("#drop"), fi = $("#file");
    drop.onclick = () => fi.click(); fi.onchange = () => { if (fi.files[0]) readFile(fi.files[0]); fi.value = ""; };
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("on"); }; drop.ondragleave = () => drop.classList.remove("on");
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove("on"); const f = e.dataTransfer.files[0]; if (f) readFile(f); };
    $("#rw").onchange = () => { if (S.src) build(); else if (S.data && (S.data.walls.length || S.data.items.length)) { const f = (+$("#rw").value || S.data.width) / S.data.width; S.data.width *= f; S.data.depth *= f; S.data.walls = S.data.walls.map((w) => w.map((v) => v * f)); S.data.items.forEach((i) => { i.x *= f; i.y *= f; i.l *= f; i.w *= f; }); show(true); } };
    $("#mw").onchange = $("#redetect").onclick = () => { if (S.src) build(); else say("Upload the sketch file to read it again."); };
    $("#sc").onchange = $("#pg").onchange = async () => { if (!S.pdf) return; try { S.src = await L3DParse.readPDF(S.pdf, +$("#pg").value, +$("#sc").value || 100); S.src.source = S.file.name; $("#rw").value = r2(S.src.width); build(true); } catch (e) { say(e.message || String(e)); } };
    $("#sample").onclick = () => { S.src = null; S.data = sample(); S.id = null; S.ref = null; $("#ref").textContent = "not saved yet"; $("#nm").value = "Sample factory"; $("#rw").value = S.data.width; $("#srcinfo").innerHTML = "<b>Sample factory</b> — 60 × 36 m machine shop with stores and office."; $("#stats").innerHTML = `<span>Walls: <b>${S.data.walls.length}</b></span><span>Items: <b>${S.data.items.length}</b></span>`; show(true); };
    $("#add").onclick = addItem; $("#save").onclick = save; $("#new").onclick = fresh; $("#shot").onclick = addShot; $("#png").onclick = savePng;
    $("#photo").onclick = photo; $("#pstop").onclick = () => V && V.stopPhoto(); $("#pshot").onclick = () => { addShot(); }; $("#psave").onclick = savePng;
    $("#full").onclick = () => { const b = $("#vbox"); if (document.fullscreenElement) document.exitFullscreen(); else if (b.requestFullscreen) b.requestFullscreen(); };
    document.addEventListener("fullscreenchange", () => { const on = document.fullscreenElement === $("#vbox"); $("#vbox").style.height = on ? "100vh" : ""; if (V) setTimeout(() => V.resize(), 60); });
    $("#pprev").onclick = () => { pi = (pi + S.shots.length - 1) % S.shots.length; slide(); }; $("#pnext").onclick = () => { pi = (pi + 1) % S.shots.length; slide(); }; $("#pexit").onclick = presExit;
    document.addEventListener("keydown", (e) => { if (!$("#pres").classList.contains("on")) return; if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") { e.preventDefault(); $("#pnext").click(); } if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); $("#pprev").click(); } if (e.key === "Escape") presExit(); });
    window.addEventListener("beforeunload", (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ""; } });
    if (QP.DEMO) { $("#sample").click(); }
    const h = (location.hash || "").slice(1); tab(["view", "list", "rep", "log"].includes(h) ? h : "std");
  }
  window.L3DApp = { readFile, get state() { return S; }, get view() { return V; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
