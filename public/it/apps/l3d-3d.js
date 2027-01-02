/* KMR Layout 3D Viewer — the 3D scene (three.js). Real-looking floor, walls, machines, racks, tanks, columns,
   design themes (materials), lighting (day, morning, evening, overcast, night with LED lights, studio),
   camera angles, walk-through, auto tour and pictures. Loaded as a module; it tells the page with window.L3D3D. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { Sky } from "three/addons/objects/Sky.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

/* ---------- textures drawn in the browser (no downloads) ---------- */
const TX = {};
function canvasTex(key, size, draw, repeatM) {
  if (TX[key]) return TX[key];
  const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d"); draw(g, size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.m = repeatM || 4;
  TX[key] = t; return t;
}
function noise(g, s, base, amp, n) { g.fillStyle = base; g.fillRect(0, 0, s, s); for (let i = 0; i < n; i++) { const v = (Math.random() - 0.5) * amp; g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; const r = Math.random() * 2.2 + 0.4; g.fillRect(Math.random() * s, Math.random() * s, r, r); } }
const TEX = {
  epoxy: (col) => canvasTex("epoxy" + col, 512, (g, s) => { noise(g, s, col, 0.10, 9000); g.strokeStyle = "rgba(0,0,0,.18)"; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2); }, 6),
  concrete: () => canvasTex("concrete", 512, (g, s) => { noise(g, s, "#a7a39b", 0.16, 16000); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; g.beginPath(); g.arc(Math.random() * s, Math.random() * s, Math.random() * 60 + 10, 0, 7); g.fill(); } g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2); }, 6),
  white: () => canvasTex("white", 256, (g, s) => { noise(g, s, "#eef1f4", 0.04, 2500); g.strokeStyle = "rgba(0,0,0,.08)"; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2); }, 1.2),
  wood: () => canvasTex("wood", 512, (g, s) => { const n = 8, h = s / n; for (let i = 0; i < n; i++) { const off = (i % 2) * s / 2; for (let k = -1; k < 2; k++) { const l = 96 + Math.random() * 40; g.fillStyle = `hsl(${28 + Math.random() * 6},${42 + Math.random() * 10}%,${46 + Math.random() * 10}%)`; g.fillRect(k * s / 2 + off, i * h, s / 2, h); for (let j = 0; j < 14; j++) { g.strokeStyle = `rgba(60,30,10,${Math.random() * 0.15})`; g.beginPath(); const y = i * h + Math.random() * h; g.moveTo(k * s / 2 + off, y); g.lineTo(k * s / 2 + off + s / 2, y + (Math.random() - 0.5) * 6); g.stroke(); } g.strokeStyle = "rgba(40,20,5,.35)"; g.strokeRect(k * s / 2 + off, i * h, s / 2, h); void l; } } }, 2.4),
  asphalt: () => canvasTex("asphalt", 512, (g, s) => noise(g, s, "#4a4d52", 0.18, 22000), 5),
  grass: () => canvasTex("grass", 512, (g, s) => { noise(g, s, "#5f8a45", 0.2, 26000); }, 4),
  cladding: (col) => canvasTex("clad" + col, 256, (g, s) => { g.fillStyle = col; g.fillRect(0, 0, s, s); for (let x = 0; x < s; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, "rgba(0,0,0,.10)"); gr.addColorStop(0.5, "rgba(255,255,255,.10)"); gr.addColorStop(1, "rgba(0,0,0,.14)"); g.fillStyle = gr; g.fillRect(x, 0, 16, s); } }, 2),
  brick: () => canvasTex("brick", 512, (g, s) => { g.fillStyle = "#c9c4bb"; g.fillRect(0, 0, s, s); const bh = s / 16, bw = s / 4; for (let r = 0; r < 16; r++) for (let c = -1; c < 5; c++) { g.fillStyle = `hsl(${10 + Math.random() * 10},${45 + Math.random() * 15}%,${36 + Math.random() * 10}%)`; g.fillRect(c * bw + (r % 2) * bw / 2 + 2, r * bh + 2, bw - 4, bh - 4); } }, 2.2),
  plaster: () => canvasTex("plaster", 256, (g, s) => noise(g, s, "#ecebe6", 0.05, 5000), 2),
  blueprint: () => canvasTex("blueprint", 256, (g, s) => { g.fillStyle = "#173a6b"; g.fillRect(0, 0, s, s); g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 1; for (let i = 0; i <= s; i += s / 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); } g.strokeStyle = "rgba(255,255,255,.35)"; g.strokeRect(0.5, 0.5, s - 1, s - 1); }, 4)
};
const rep = (t, w, d) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(w / t.userData.m, d / t.userData.m); return c; };
const NT = new Map();
function normalOf(t, strength) {   // surface relief from the picture's light and dark (like a real bump map)
  if (NT.has(t)) return NT.get(t);
  const src = t.image, s = src.width, g = src.getContext("2d"), d = g.getImageData(0, 0, s, s).data, c = document.createElement("canvas"); c.width = c.height = s;
  const o = c.getContext("2d"), out = o.createImageData(s, s), H = (x, y) => { x = (x + s) % s; y = (y + s) % s; const i = (y * s + x) * 4; return (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; }, k = strength || 2.5;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * s + x) * 4;
    out.data[i] = ((-dx / l) * 0.5 + 0.5) * 255; out.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255; out.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  o.putImageData(out, 0, 0);
  const n = new THREE.CanvasTexture(c); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.anisotropy = 8; n.userData.m = t.userData.m; NT.set(t, n); return n;
}
const surf = (t, w, d, k) => (t ? { map: rep(t, w, d), normalMap: rep(normalOf(t, k), w, d) } : {});

/* ---------- design themes ---------- */
export const THEMES = {
  factory: { name: "Modern factory", floor: () => TEX.epoxy("#7f9a86"), floorR: 0.38, wall: () => TEX.cladding("#d8dde3"), wallC: "#ffffff", outside: () => TEX.asphalt(), outR: 0.9, mach: ["#2f6fb5", "#e2e6ea", "#38424f"], rack: "#e8772e", aisle: "#f2c230", edges: false },
  warehouse: { name: "Warehouse", floor: () => TEX.concrete(), floorR: 0.55, wall: () => TEX.cladding("#8ea4bf"), wallC: "#ffffff", outside: () => TEX.asphalt(), outR: 0.9, mach: ["#3a8f5c", "#e4e4e0", "#333"], rack: "#1f5fa8", aisle: "#f2c230", edges: false },
  clean: { name: "Clean room", floor: () => TEX.white(), floorR: 0.18, wall: () => TEX.plaster(), wallC: "#ffffff", outside: () => TEX.grass(), outR: 1, mach: ["#f4f6f8", "#8fb8de", "#5b6b7c"], rack: "#b8c3cf", aisle: "#46a0e8", edges: false },
  office: { name: "Office", floor: () => TEX.wood(), floorR: 0.5, wall: () => TEX.plaster(), wallC: "#ffffff", outside: () => TEX.grass(), outR: 1, mach: ["#6b4f3a", "#f0ece4", "#2b2b2b"], rack: "#8b8f96", aisle: "#c9a227", edges: false },
  brick: { name: "Brick building", floor: () => TEX.concrete(), floorR: 0.6, wall: () => TEX.brick(), wallC: "#ffffff", outside: () => TEX.grass(), outR: 1, mach: ["#c2402f", "#ece7df", "#3b3b3b"], rack: "#2b6cb0", aisle: "#f2c230", edges: false },
  clay: { name: "White model", floor: () => null, floorC: "#f2f2f0", floorR: 0.85, wall: () => null, wallC: "#fafafa", outside: () => null, outC: "#e9e9e6", outR: 1, mach: ["#ffffff", "#f3f3f3", "#dedede"], rack: "#f0f0f0", aisle: "#d6d6d6", edges: false },
  blueprint: { name: "Blueprint", floor: () => TEX.blueprint(), floorR: 0.9, wall: () => null, wallC: "#9cc3f0", outside: () => null, outC: "#0f2a52", outR: 1, mach: ["#cfe3ff", "#9cc3f0", "#6b93c6"], rack: "#9cc3f0", aisle: "#ffffff", edges: true, glass: true }
};
/* ---------- lighting ---------- */
export const LIGHTS = {
  day: { atm: [2, 1.2, 0.005, 0.8], name: "Daylight", sky: ["#8fbcec", "#e4f0fb"], sun: "#fff4e5", sunI: 3.2, elev: 55, hemi: ["#cfe4ff", "#7d7465", 0.9], env: 0.55, exposure: 1.0, fog: "#dbe8f5" },
  morning: { atm: [3, 2.2, 0.008, 0.85], name: "Morning", sky: ["#f2b98a", "#fde7cf"], sun: "#ffd1a0", sunI: 2.6, elev: 18, hemi: ["#ffe1c4", "#6d5f52", 0.7], env: 0.45, exposure: 1.05, fog: "#f5d9bd" },
  evening: { atm: [6, 3.2, 0.012, 0.9], name: "Evening", sky: ["#3c3b6e", "#f0875a"], sun: "#ff9156", sunI: 2.0, elev: 7, hemi: ["#ffb38a", "#3b3340", 0.55], env: 0.3, exposure: 1.1, fog: "#c88a78" },
  overcast: { atm: [20, 0.6, 0.1, 0.7], name: "Cloudy", sky: ["#aeb7c1", "#dfe3e7"], sun: "#ffffff", sunI: 0.7, elev: 60, hemi: ["#f0f2f5", "#8a8a88", 1.6], env: 0.7, exposure: 1.0, fog: "#d5dadf" },
  night: { name: "Night · LED lights", sky: ["#04070f", "#142038"], sun: "#9fb4ff", sunI: 0.12, elev: 40, hemi: ["#3b4a78", "#111", 0.15], env: 0.08, exposure: 1.25, fog: "#0b1222", led: true },
  studio: { name: "Studio (bright)", sky: ["#ffffff", "#f1f3f6"], sun: "#ffffff", sunI: 2.4, elev: 65, hemi: ["#ffffff", "#c9c9c9", 1.3], env: 0.9, exposure: 1.0, fog: "#f4f5f7" }
};
export const VIEWS = { iso: "3D corner (south-west)", iso2: "3D corner (south-east)", iso3: "3D corner (north-east)", iso4: "3D corner (north-west)", top: "Top (plan)", front: "Front", back: "Back", left: "Left side", right: "Right side", bird: "Bird's eye (low)", walk: "Walk-through (eye level)", tour: "Auto tour (turning)" };

export class View3D {
  constructor(host, onPick) {
    this.host = host; this.onPick = onPick;
    const R = this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    R.toneMapping = THREE.ACESFilmicToneMapping; R.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(R.domElement); R.domElement.style.display = "block"; R.domElement.style.width = "100%"; R.domElement.style.height = "100%";
    this.labels = new CSS2DRenderer(); Object.assign(this.labels.domElement.style, { position: "absolute", inset: "0", pointerEvents: "none" }); host.appendChild(this.labels.domElement);
    this.scene = new THREE.Scene();
    this.pm = new THREE.PMREMGenerator(R); this.roomEnv = this.pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environment = this.roomEnv;
    // real sky (atmosphere scattering with the sun) → background, and the light and reflections it gives
    this.sky = new Sky(); this.sky.scale.setScalar(10000); this.skyScene = new THREE.Scene(); this.skyScene.add(this.sky);
    this.skyRT = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.skyCam = new THREE.CubeCamera(1, 20000, this.skyRT);
    this.fx = !matchMedia("(max-width: 820px)").matches;   // realistic effects (soft contact shadows, glow) — on for computers, off for phones
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 5000);
    this.orbit = new OrbitControls(this.camera, R.domElement); this.orbit.enableDamping = true; this.orbit.maxPolarAngle = Math.PI * 0.495; this.orbit.screenSpacePanning = false;
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.hemi = new THREE.HemisphereLight(); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(); this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.scene.add(this.sun, this.sun.target);
    this.opt = { theme: "factory", light: "day", wallH: 6, wallT: 0.23, roof: false, labels: true, shadows: true, sketch: true, sketchOp: 0.55, sunAz: 225, sunEl: null, glassWalls: false, people: true, wallOp: 1 };
    this.data = { width: 40, depth: 30, walls: [], items: [], picture: null };
    this.mode = "orbit"; this.keys = {}; this.yaw = 0; this.pitch = 0; this.sel = null;
    this.ray = new THREE.Raycaster(); this.mouse = new THREE.Vector2();
    this.makeComposer();
    const ro = new ResizeObserver(() => this.resize()); ro.observe(host); this.resize();
    this.bindInput();
    const loop = () => { this.raf = requestAnimationFrame(loop); this.tick(); }; loop();
  }
  resize() { const w = this.host.clientWidth || 800, h = this.host.clientHeight || 500; this.renderer.setSize(w, h, false); this.labels.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); }
    if (this.trace) this.stopPhoto(); }
  makeComposer() {
    const R = this.renderer, w = this.host.clientWidth || 800, h = this.host.clientHeight || 500;
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
    const C = this.composer = new EffectComposer(R, rt);
    C.addPass(new RenderPass(this.scene, this.camera));
    this.ao = new GTAOPass(this.scene, this.camera, w, h); this.ao.output = GTAOPass.OUTPUT.Default; this.ao.blendIntensity = 1;
    try { this.ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.2, thickness: 1.5, scale: 1.1, samples: 16 }); this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 }); } catch (e) { /* older three */ }
    C.addPass(this.ao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.25, 0.5, 0.92); C.addPass(this.bloom);
    C.addPass(new OutputPass());
  }
  /* ---------- build ---------- */
  set(data, opt) { if (data) this.data = data; if (opt) Object.assign(this.opt, opt); this.build(); }
  clear() { const dispose = (o) => { o.traverse((c) => { if (c.geometry) c.geometry.dispose(); if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => { if (m.map && !Object.values(TX).includes(m.map) && m.map.source && m.map.userData && !m.map.userData.keep) m.map.dispose(); m.dispose(); }); if (c.isCSS2DObject && c.element) c.element.remove(); }); };
    dispose(this.root); this.scene.remove(this.root); this.root = new THREE.Group(); this.scene.add(this.root); this.pickables = []; this.leds = []; }
  mat(col, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.55, metalness: 0.1 }, o || {})); }
  build() {
    if (this.trace) this.stopPhoto();
    this.clear();
    const T = THEMES[this.opt.theme] || THEMES.factory, D = this.data, W = Math.max(1, D.width), Dp = Math.max(1, D.depth), o = this.opt;
    const cx = W / 2, cz = Dp / 2; this.center = new THREE.Vector3(cx, 0, -cz);
    const P = (x, y) => new THREE.Vector3(x, 0, -y);   // plan (x right, y up) → 3D (x right, z towards the viewer)
    this.P = P;
    // outside ground
    const big = Math.max(W, Dp) * 4 + 80, ot = T.outside();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(big, big), this.mat(ot ? "#ffffff" : T.outC, Object.assign({ roughness: T.outR }, surf(ot, big, big, 3))));
    ground.rotation.x = -Math.PI / 2; ground.position.set(cx, -0.02, -cz); ground.receiveShadow = true; this.root.add(ground); ground.userData.floor = true; this.pickables.push(ground);
    // building floor
    const ft = T.floor(), fm = this.mat(ft ? "#ffffff" : T.floorC, Object.assign({ roughness: T.floorR, metalness: 0.05, envMapIntensity: 1.2 }, surf(ft, W, Dp, 1.6)));
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.15, Dp), fm); floor.position.set(cx, -0.075 + 0.0, -cz); floor.receiveShadow = true; this.root.add(floor); floor.userData.floor = true; this.pickables.push(floor);
    // the sketch laid on the floor
    if (D.picture && o.sketch) {
      const img = new Image(); img.src = D.picture; const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; img.onload = () => { tex.needsUpdate = true; };
      const sk = new THREE.Mesh(new THREE.PlaneGeometry(W, Dp), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: o.sketchOp, depthWrite: false, toneMapped: false }));
      sk.rotation.x = -Math.PI / 2; sk.position.set(cx, 0.012, -cz); sk.renderOrder = 1; this.root.add(sk);
    }
    // walls (one mesh)
    const wg = [], H = o.wallH, t = o.wallT;
    for (const w of D.walls || []) {
      const a = P(w[0], w[1]), b = P(w[2], w[3]), len = a.distanceTo(b); if (len < 0.05) continue;
      const g = new THREE.BoxGeometry(len + t, H, t); g.rotateY(-Math.atan2(b.z - a.z, b.x - a.x)); g.translate((a.x + b.x) / 2, H / 2, (a.z + b.z) / 2);
      // wall texture in metres
      const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (len + t) / 3, uv.getY(k) * H / 3);
      wg.push(g);
    }
    if (wg.length) {
      const wt = T.wall(), glass = T.glass || o.glassWalls;
      const wm = glass ? new THREE.MeshPhysicalMaterial({ color: T.wallC, roughness: 0.08, transmission: 0.0, transparent: true, opacity: 0.32, metalness: 0, side: THREE.DoubleSide, depthWrite: false })
        : this.mat(T.wallC, { ...(wt ? { map: rep(wt, wt.userData.m, wt.userData.m), normalMap: rep(normalOf(wt, 4), wt.userData.m, wt.userData.m) } : {}), roughness: 0.75, transparent: o.wallOp < 1, opacity: o.wallOp });
      const mesh = new THREE.Mesh(mergeGeometries(wg, false), wm); mesh.castShadow = !glass; mesh.receiveShadow = true; this.root.add(mesh);
      if (T.edges) this.root.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 20), new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8 })));
      wg.forEach((g) => g.dispose());
    }
    // roof (light sheets + trusses) — see-through so the inside stays visible
    if (o.roof) {
      const rf = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.08, Dp + 0.6), new THREE.MeshStandardMaterial({ color: "#c7ccd2", roughness: 0.6, metalness: 0.4, transparent: true, opacity: 0.35, depthWrite: false }));
      rf.position.set(cx, H + 0.6, -cz); this.root.add(rf);
      const tm = this.mat("#8a8f96", { metalness: 0.6, roughness: 0.4 }), n = Math.max(2, Math.round(W / 8));
      for (let k = 0; k <= n; k++) { const tr = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, Dp), tm); tr.position.set((W * k) / n, H + 0.3, -cz); tr.castShadow = true; this.root.add(tr); }
    }
    // LED high-bay lights (night)
    this.ledGroup = new THREE.Group(); this.root.add(this.ledGroup); this.makeLeds();
    // items
    for (const it of D.items || []) this.root.add(this.item(it, T));
    // people for scale
    if (o.people && (D.items || []).length) this.addPeople(D, T);
    this.setLight(o.light);
    if (!this.viewSet) { this.setView("iso"); this.viewSet = true; }
  }
  item(it, T) {
    const g = new THREE.Group(), l = Math.max(0.1, +it.l || 1), w = Math.max(0.1, +it.w || 1), h = Math.max(0.05, +it.h || 1), col = it.color || null;
    const M = (c, o2) => this.mat(c, o2), cast = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
    const type = it.type || "machine";
    if (type === "machine") {
      const body = col || T.mach[0], panel = T.mach[1], dark = T.mach[2];
      const base = cast(new THREE.Mesh(new THREE.BoxGeometry(l, 0.12, w), M(dark, { roughness: 0.7 }))); base.position.y = 0.06; g.add(base);
      const bh = Math.max(0.3, h - 0.12), bd = cast(new THREE.Mesh(new RoundedBoxGeometry(l * 0.98, bh, w * 0.96, 3, Math.min(0.08, l * 0.05, w * 0.05)), M(body, { roughness: 0.42, metalness: 0.25 })));
      bd.position.y = 0.12 + bh / 2; g.add(bd);
      // light coloured upper half (typical CNC look)
      const up = cast(new THREE.Mesh(new RoundedBoxGeometry(l * 0.99, bh * 0.45, w * 0.97, 3, Math.min(0.08, l * 0.05, w * 0.05)), M(panel, { roughness: 0.4, metalness: 0.2 }))); up.position.y = 0.12 + bh * 0.775; g.add(up);
      // window on the front
      const win = new THREE.Mesh(new THREE.BoxGeometry(l * 0.5, bh * 0.32, 0.02), new THREE.MeshPhysicalMaterial({ color: "#1d2a36", roughness: 0.05, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.85 }));
      win.position.set(-l * 0.1, 0.12 + bh * 0.62, w * 0.485 + 0.012); g.add(win);
      // control panel on the right front
      const cp = cast(new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.55, l * 0.22), Math.min(0.75, bh * 0.45), 0.12), M(dark, { roughness: 0.5 }))); cp.position.set(l * 0.36, 0.12 + bh * 0.6, w * 0.49 + 0.06); g.add(cp);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(0.4, l * 0.16), Math.min(0.3, bh * 0.18)), new THREE.MeshBasicMaterial({ color: "#5ad1ff", toneMapped: false })); scr.position.set(l * 0.36, 0.12 + bh * 0.66, w * 0.49 + 0.125); g.add(scr);
      // stack light
      const sl = new THREE.Group(), cols = ["#e53935", "#fbc02d", "#43a047"]; sl.position.set(l * 0.42, h, -w * 0.38);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.25), M("#444")); pole.position.y = 0.12; sl.add(pole);
      cols.forEach((c, k) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 16), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k === 2 ? 1.6 : 0.15 })); m.position.y = 0.28 + k * 0.085; sl.add(m); });
      if (l > 0.8 && w > 0.6) g.add(sl);
    } else if (type === "rack") {
      const uc = col || T.rack, lv = Math.max(2, Math.round(h / 1.2)), bays = Math.max(1, Math.round(l / 2.7)), um = M(uc, { metalness: 0.5, roughness: 0.45 }), bm = M("#f2a33a", { metalness: 0.4 });
      for (let k = 0; k <= bays; k++) for (const s of [-1, 1]) { const u = cast(new THREE.Mesh(new THREE.BoxGeometry(0.08, h, 0.08), um)); u.position.set(-l / 2 + (l * k) / bays, h / 2, s * (w / 2 - 0.04)); g.add(u); }
      const box = ["#c8a27a", "#b98f62", "#d8b98f", "#7a8fa6"];
      for (let j = 1; j <= lv; j++) {
        const y = (h * j) / (lv + 0.3);
        for (const s of [-1, 1]) { const be = cast(new THREE.Mesh(new THREE.BoxGeometry(l, 0.1, 0.06), bm)); be.position.set(0, y - 0.05, s * (w / 2 - 0.04)); g.add(be); }
        if (j < lv + 1) for (let k = 0; k < bays; k++) { if (Math.random() < 0.18) continue; const bw = l / bays * 0.85, bx = cast(new THREE.Mesh(new THREE.BoxGeometry(bw, Math.min(0.9, h / (lv + 1) * 0.7), w * 0.8), M(box[(j + k) % 4], { roughness: 0.85 }))); bx.position.set(-l / 2 + l / bays * (k + 0.5), y + Math.min(0.9, h / (lv + 1) * 0.7) / 2, 0); g.add(bx); }
      }
      { const y = 0.02; const pl = cast(new THREE.Mesh(new THREE.BoxGeometry(l, 0.04, w), M("#777", { metalness: 0.6 }))); pl.position.y = y; g.add(pl); }
    } else if (type === "table" || type === "desk") {
      const top = cast(new THREE.Mesh(new THREE.BoxGeometry(l, 0.05, w), M(col || (type === "desk" ? "#c7a27c" : "#8d99a6"), { roughness: 0.5, metalness: type === "desk" ? 0 : 0.5 }))); top.position.y = h - 0.025; g.add(top);
      const lm = M("#3c4048", { metalness: 0.6 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const lg = cast(new THREE.Mesh(new THREE.BoxGeometry(0.05, h - 0.05, 0.05), lm)); lg.position.set(sx * (l / 2 - 0.06), (h - 0.05) / 2, sz * (w / 2 - 0.06)); g.add(lg); }
      if (type === "desk") { // chair + screen
        const ch = cast(new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.08, 0.5, 2, 0.03), M("#2d3748"))); ch.position.set(0, 0.47, w / 2 + 0.35); g.add(ch);
        const bk = cast(new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.55, 0.06, 2, 0.03), M("#2d3748"))); bk.position.set(0, 0.78, w / 2 + 0.58); g.add(bk);
        const mon = cast(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.03), M("#111"))); mon.position.set(0, h + 0.27, -w * 0.25); g.add(mon);
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.29), new THREE.MeshBasicMaterial({ color: "#6fa8dc", toneMapped: false })); scr.position.set(0, h + 0.27, -w * 0.25 + 0.016); g.add(scr);
      } else { const sh = cast(new THREE.Mesh(new THREE.BoxGeometry(l * 0.96, 0.03, w * 0.9), lm)); sh.position.y = 0.2; g.add(sh); }
    } else if (type === "column") {
      const ch = this.opt.wallH + (this.opt.roof ? 0.6 : 0), cm = M(col || "#b9b5ad", Object.assign({ roughness: 0.8 }, surf(TEX.concrete(), 1, 3, 3)));
      const c = cast(new THREE.Mesh(it.round ? new THREE.CylinderGeometry(l / 2, l / 2, ch, 24) : new THREE.BoxGeometry(l, ch, w), cm)); c.position.y = ch / 2; g.add(c);
      const band = new THREE.Mesh(it.round ? new THREE.CylinderGeometry(l / 2 + 0.01, l / 2 + 0.01, 1.2, 24) : new THREE.BoxGeometry(l + 0.02, 1.2, w + 0.02), new THREE.MeshStandardMaterial({ color: "#f2c230", roughness: 0.6 })); band.position.y = 0.6; g.add(band);
    } else if (type === "tank") {
      const r = Math.min(l, w) / 2, tm = M(col || "#cfd6dd", { metalness: 0.85, roughness: 0.25 });
      const c = cast(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h * 0.85, 40), tm)); c.position.y = h * 0.425 + 0.3; g.add(c);
      const d = cast(new THREE.Mesh(new THREE.SphereGeometry(r, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), tm)); d.scale.y = 0.35; d.position.y = h * 0.85 + 0.3; g.add(d);
      for (let k = 0; k < 4; k++) { const lg = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3), M("#555"))); const a = (k * Math.PI) / 2 + 0.6; lg.position.set(Math.cos(a) * r * 0.75, 0.15, Math.sin(a) * r * 0.75); g.add(lg); }
    } else if (type === "door") {
      const dh = Math.min(this.opt.wallH - 0.3, h > 0.5 ? h : 4.5);
      const sh = cast(new THREE.Mesh(new THREE.BoxGeometry(l, dh, Math.max(0.08, Math.min(w, 0.3))), M(col || "#9aa4ae", { metalness: 0.6, roughness: 0.35, map: rep(TEX.cladding("#b5bdc6"), l, dh) }))); sh.position.y = dh / 2; g.add(sh);
      const mk = new THREE.Mesh(new THREE.PlaneGeometry(l, 1.5), new THREE.MeshStandardMaterial({ color: "#f2c230", transparent: true, opacity: 0.85 })); mk.rotation.x = -Math.PI / 2; mk.position.set(0, 0.015, 0.9); g.add(mk);
    } else if (type === "zone") {
      const z = new THREE.Mesh(new THREE.PlaneGeometry(l, w), new THREE.MeshStandardMaterial({ color: col || "#f2c230", transparent: true, opacity: 0.35, depthWrite: false })); z.rotation.x = -Math.PI / 2; z.position.y = 0.02; g.add(z);
      const ed = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(l, w)), new THREE.LineBasicMaterial({ color: col || "#f2c230" })); ed.rotation.x = -Math.PI / 2; ed.position.y = 0.025; g.add(ed);
    } else {
      const b = cast(new THREE.Mesh(new RoundedBoxGeometry(l, h, w, 2, Math.min(0.05, l * 0.05, w * 0.05)), M(col || T.mach[1]))); b.position.y = h / 2; g.add(b);
    }
    if (T.edges) g.traverse((m) => { if (m.isMesh && m.geometry && !m.material.transparent) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 25), new THREE.LineBasicMaterial({ color: "#ffffff" })); e.position.copy(m.position); e.rotation.copy(m.rotation); e.scale.copy(m.scale); g.add(e); } });
    const p = this.P(+it.x || 0, +it.y || 0); g.position.set(p.x, 0, p.z); g.rotation.y = (+it.rot || 0);
    g.userData.item = it; g.traverse((m) => { if (m.isMesh) { m.userData.item = it; this.pickables.push(m); } });
    // name label
    if (this.opt.labels && it.name && type !== "column" && type !== "zone") {
      const d = document.createElement("div"); d.className = "l3d-lab"; d.textContent = it.name;
      const lab = new CSS2DObject(d); lab.position.set(0, (type === "door" ? 4.6 : h) + 0.45, 0); g.add(lab);
    }
    if (this.sel === it) this.highlight(g);
    return g;
  }
  highlight(g) { const b = new THREE.Box3().setFromObject(g), s = new THREE.Vector3(), c = new THREE.Vector3(); b.getSize(s); b.getCenter(c); const h = new THREE.Box3Helper(b, new THREE.Color("#ff3d00")); this.root.add(h); }
  addPeople(D, T) {
    const skin = ["#c68642", "#8d5524", "#e0ac69"], shirt = ["#1f5fa8", "#d35400", "#2e7d32", "#5e35b1"], pts = [];
    const its = (D.items || []).filter((i) => i.type === "machine").slice(0, 8);
    for (const it of its) { const d = +it.w / 2 + 0.7, r = +it.rot || 0; pts.push([+it.x + Math.sin(r) * d, +it.y - Math.cos(r) * d]); }   // in front of the machine (its window side)
    pts.forEach((p, k) => {
      const g = new THREE.Group(), m = (c) => this.mat(c, { roughness: 0.8 });
      const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.7, 4, 8), m("#27313d")); legs.position.y = 0.5; g.add(legs);
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.45, 4, 10), m(shirt[k % 4])); body.position.y = 1.18; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), m(skin[k % 3])); head.position.y = 1.62; g.add(head);
      const hat = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m("#f2c230")); hat.position.y = 1.66; g.add(hat);
      g.traverse((x) => { if (x.isMesh) x.castShadow = true; });
      const v = this.P(p[0], p[1]); g.position.set(v.x, 0, v.z); g.rotation.y = Math.random() * 6; this.root.add(g);
    });
  }
  makeLeds() {
    const g = this.ledGroup; if (!g) return; while (g.children.length) { const c = g.children.pop(); if (c.geometry) c.geometry.dispose(); }
    const L = LIGHTS[this.opt.light] || LIGHTS.day; if (!L.led) return;
    const W = this.data.width, D = this.data.depth, H = this.opt.wallH - 0.5, nx = Math.max(1, Math.min(6, Math.round(W / 12))), nz = Math.max(1, Math.min(4, Math.round(D / 12)));
    const fm = new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#fff6e0", emissiveIntensity: 9, toneMapped: false });
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = ((i + 0.5) * W) / nx, y = ((j + 0.5) * D) / nz, p = this.P(x, y);
      const fx = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.12, 20), fm); fx.position.set(p.x, H, p.z); g.add(fx);
      const l = new THREE.PointLight("#fff1d6", 60 * Math.max(1, (W / nx) * (D / nz) / 80), Math.max(W / nx, D / nz) * 2.2, 1.6); l.position.set(p.x, H - 0.3, p.z); g.add(l);
    }
  }
  setLight(key) {
    this.opt.light = key; const L = LIGHTS[key] || LIGHTS.day, R = this.renderer, W = this.data.width, D = this.data.depth, S = Math.max(W, D);
    const el = ((this.opt.sunEl ?? L.elev) * Math.PI) / 180, az = (this.opt.sunAz * Math.PI) / 180, dist = S * 1.6 + 30;
    const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), -Math.sin(az) * Math.cos(el));
    if (this.bgTex) { this.bgTex.dispose(); this.bgTex = null; }
    if (this.skyEnv) { this.skyEnv.dispose(); this.skyEnv = null; }
    if (L.atm) {
      const u = this.sky.material.uniforms; u.turbidity.value = L.atm[0]; u.rayleigh.value = L.atm[1]; u.mieCoefficient.value = L.atm[2]; u.mieDirectionalG.value = L.atm[3]; u.sunPosition.value.copy(dir);
      const ex = R.toneMappingExposure; R.toneMappingExposure = 0.5; this.skyCam.update(R, this.skyScene); R.toneMappingExposure = ex;
      this.scene.background = this.skyRT.texture; this.scene.backgroundIntensity = 1;
      this.skyEnv = this.pm.fromScene(this.skyScene, 0, 1, 20000); this.scene.environment = this.skyEnv.texture;
      this.scene.fog = null;
    } else {
      // night: dark sky with a glow near the ground; studio: soft light room
      const c = document.createElement("canvas"); c.width = 4; c.height = 256; const g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, L.sky[0]); gr.addColorStop(0.5, L.sky[0]); gr.addColorStop(1, L.sky[1]); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
      const bt = this.bgTex = new THREE.CanvasTexture(c); bt.colorSpace = THREE.SRGBColorSpace; bt.mapping = THREE.EquirectangularReflectionMapping; this.scene.background = bt;
      this.scene.environment = this.roomEnv; this.scene.fog = L.led ? new THREE.Fog(L.fog, S * 1.5, S * 6 + 150) : null;
    }
    this.hemi.color.set(L.hemi[0]); this.hemi.groundColor.set(L.hemi[1]); this.hemi.intensity = L.atm ? L.hemi[2] * 0.35 : L.hemi[2];
    this.sun.color.set(L.sun); this.sun.intensity = L.sunI; this.sun.castShadow = this.opt.shadows && L.sunI > 0.3;
    this.sun.position.copy(this.center).addScaledVector(dir, dist); this.sun.target.position.copy(this.center);
    const sc = this.sun.shadow.camera, half = S * 0.75 + 5; sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 1; sc.far = dist * 2.5; sc.updateProjectionMatrix();
    this.sun.shadow.radius = 3; this.sun.shadow.blurSamples = 16;
    this.scene.environmentIntensity = L.atm ? L.env * 0.9 : L.env; R.toneMappingExposure = L.exposure; R.shadowMap.enabled = this.opt.shadows;
    if (this.bloom) { this.bloom.strength = L.led ? 0.7 : 0.12; this.bloom.threshold = L.led ? 3 : 6; this.bloom.radius = L.led ? 0.55 : 0.3; }   // only the lamps, screens and signal lights glow (light values are above 1 before tone mapping)
    this.makeLeds();
    this.root.traverse((m) => { if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => (x.needsUpdate = true)); });
    if (this.trace) this.stopPhoto();
  }
  /* ---------- cameras ---------- */
  setView(v) {
    if (this.trace) this.stopPhoto();
    this.mode = v === "walk" ? "walk" : "orbit"; this.tour = v === "tour"; this.view = v;
    const W = this.data.width, D = this.data.depth, S = Math.max(W, D), c = this.center, cam = this.camera, O = this.orbit;
    O.enabled = this.mode === "orbit"; O.autoRotate = this.tour; O.autoRotateSpeed = 0.8; cam.fov = this.mode === "walk" ? 70 : 50; cam.updateProjectionMatrix();
    const set = (x, y, z) => { cam.position.set(c.x + x, y, c.z + z); O.target.copy(c); cam.lookAt(c); O.update(); };
    const k = S * 0.85 + 6;
    switch (v) {
      case "top": set(0.001, S * 1.35 + 10, 0.001); break;
      case "front": set(0, S * 0.28 + 3, k * 1.15); break;
      case "back": set(0, S * 0.28 + 3, -k * 1.15); break;
      case "left": set(-k * 1.15, S * 0.28 + 3, 0); break;
      case "right": set(k * 1.15, S * 0.28 + 3, 0); break;
      case "iso2": set(k * 0.8, k * 0.62, k * 0.8); break;
      case "iso3": set(k * 0.8, k * 0.62, -k * 0.8); break;
      case "iso4": set(-k * 0.8, k * 0.62, -k * 0.8); break;
      case "bird": set(-k * 0.55, S * 0.22 + 4, k * 0.75); break;
      case "walk": { const p = this.P(W * 0.08 + 1, D * 0.5); cam.position.set(p.x, 1.65, p.z); this.yaw = -Math.PI / 2; this.pitch = -0.05; this.applyLook(); break; }
      case "tour": set(-k * 0.75, k * 0.45, k * 0.75); break;
      default: set(-k * 0.8, k * 0.62, k * 0.8);
    }
  }
  applyLook() { const d = new THREE.Vector3(Math.cos(this.pitch) * Math.cos(this.yaw), Math.sin(this.pitch), Math.cos(this.pitch) * Math.sin(this.yaw)); this.camera.lookAt(this.camera.position.clone().add(d)); }
  move(f, s, turn) {   // walk-through steps (buttons on screen and keys)
    if (this.mode !== "walk") return; if (turn) { this.yaw += turn; this.applyLook(); return; }
    const dir = new THREE.Vector3(Math.cos(this.yaw), 0, Math.sin(this.yaw)), side = new THREE.Vector3(-dir.z, 0, dir.x);
    this.camera.position.addScaledVector(dir, f).addScaledVector(side, s); this.applyLook();
  }
  bindInput() {
    const el = this.renderer.domElement; let down = null, moved = false;
    el.addEventListener("pointerdown", (e) => { if (this.trace) return; down = [e.clientX, e.clientY]; moved = false; el.setPointerCapture(e.pointerId); });
    el.addEventListener("pointermove", (e) => { if (!down) return; const dx = e.clientX - down[0], dy = e.clientY - down[1]; if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      if (this.mode === "walk" && moved) { this.yaw += dx * 0.004; this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch - dy * 0.004)); this.applyLook(); down = [e.clientX, e.clientY]; } });
    el.addEventListener("pointerup", (e) => { if (down && !moved) this.pick(e); down = null; });
    el.addEventListener("wheel", (e) => { if (this.mode === "walk") { e.preventDefault(); this.move(-Math.sign(e.deltaY) * 1.2, 0); } }, { passive: false });
    window.addEventListener("keydown", (e) => { if (/input|textarea|select/i.test(e.target.tagName)) return; this.keys[e.key.toLowerCase()] = true; });
    window.addEventListener("keyup", (e) => { this.keys[e.key.toLowerCase()] = false; });
  }
  pick(e) {
    const r = this.renderer.domElement.getBoundingClientRect(); this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.mouse, this.camera); const hit = this.ray.intersectObjects(this.pickables || [], false)[0];
    if (!hit) return; const it = hit.object.userData.item, p = hit.point;
    if (this.onPick) this.onPick(it || null, { x: p.x, y: -p.z });
  }
  tick() {
    if (this.mode === "walk") { const sp = this.keys.shift ? 0.35 : 0.14; const k = this.keys;
      if (k.w || k.arrowup) this.move(sp, 0); if (k.s || k.arrowdown) this.move(-sp, 0); if (k.a) this.move(0, -sp); if (k.d) this.move(0, sp); if (k.arrowleft || k.q) this.move(0, 0, -0.025); if (k.arrowright || k.e) this.move(0, 0, 0.025); }
    else this.orbit.update();
    if (this.trace) { this.traceStep(); return; }
    if (this.fx && this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  }
  /* picture of the view (labels drawn in) */
  snapshot(scale) {
    const R = this.renderer, c0 = R.domElement, w = c0.width, h = c0.height; let s = scale || 1;
    if (this.trace) s = 1;   // the photo-real picture is already on the screen
    if (s !== 1) { const pr = R.getPixelRatio(); R.setPixelRatio(pr * s); this.resize(); if (this.fx && this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera); }
    const out = document.createElement("canvas"); out.width = c0.width; out.height = c0.height; const g = out.getContext("2d"); g.drawImage(c0, 0, 0);
    if (this.opt.labels) { const k = out.width / (this.host.clientWidth || 1); g.font = `600 ${Math.round(12 * k)}px system-ui,Segoe UI,sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      this.root.traverse((o) => { if (!o.isCSS2DObject || !o.element.textContent) return; const v = new THREE.Vector3(); o.getWorldPosition(v); v.project(this.camera); if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return;
        const x = (v.x + 1) / 2 * out.width, y = (1 - v.y) / 2 * out.height, t = o.element.textContent, tw = g.measureText(t).width + 12 * k;
        g.fillStyle = "rgba(12,26,58,.78)"; g.beginPath(); g.roundRect(x - tw / 2, y - 10 * k, tw, 20 * k, 6 * k); g.fill(); g.fillStyle = "#fff"; g.fillText(t, x, y); }); }
    const url = out.toDataURL("image/jpeg", 0.9);
    if (s !== 1) { R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); this.resize(); }
    void w; void h; return url;
  }
  /* ---------- photo-real render: traces light rays (bounced light, soft shadows, reflections, glass) ---------- */
  async startPhoto(onProgress, target) {
    if (this.trace) return;
    if (!this.PT) { const m = await import("three-gpu-pathtracer"); this.PT = m; }
    this.orbit.autoRotate = false; this.tour = false;
    const R = this.renderer, pt = this.pt || (this.pt = new this.PT.WebGLPathTracer(R));
    pt.tiles.set(2, 2); pt.bounces = 6; pt.transmissiveBounces = 6; pt.filterGlossyFactor = 0.5; pt.minSamples = 1; pt.renderDelay = 0; pt.fadeDuration = 0; pt.dynamicLowRes = false; pt.renderScale = 1; pt.rasterizeScene = false; pt.multipleImportanceSampling = true;
    // the sky for the rays: the real sky cube (or the night / studio background); the soft room light only for studio
    this.savedEnv = this.scene.environment; this.savedEnvI = this.scene.environmentIntensity;
    const L = LIGHTS[this.opt.light] || LIGHTS.day;
    if (L.atm) { this.scene.environment = this.skyRT.texture; this.scene.environmentIntensity = 0.55; }
    else if (L.led) { this.scene.environment = this.bgTex; this.scene.environmentIntensity = 0.4; }
    this.hemi.visible = false;   // the sky itself lights the scene now
    this.labels.domElement.style.visibility = "hidden";
    this.onProgress = onProgress; this.target = target || 400; this.trace = "building";
    onProgress && onProgress(0, this.target, "Preparing the scene for photo-real render…");
    await new Promise((r) => setTimeout(r, 60));   // let the screen show the message first
    try { pt.setScene(this.scene, this.camera); }
    catch (e) { this.stopPhoto(); throw e; }
    if (!this.trace) return;
    pt.reset(); this.trace = "on"; this.orbit.enabled = false;
  }
  traceStep() {
    if (this.trace !== "on") { this.renderer.render(this.scene, this.camera); return; }
    const pt = this.pt; if (pt.samples < this.target) pt.renderSample();
    if (this.onProgress) this.onProgress(Math.floor(pt.samples), this.target, pt.samples >= this.target ? "done" : "");
  }
  stopPhoto() {
    if (!this.trace) return; this.trace = null;
    if (this.savedEnv !== undefined) { this.scene.environment = this.savedEnv; this.scene.environmentIntensity = this.savedEnvI; this.savedEnv = undefined; }
    this.hemi.visible = true; this.labels.domElement.style.visibility = "";
    this.orbit.enabled = this.mode === "orbit";
    if (this.onProgress) this.onProgress(-1, 0, "stopped");
  }
  dispose() { cancelAnimationFrame(this.raf); this.clear(); this.renderer.dispose(); }
}
window.L3D3D = { View3D, THEMES, LIGHTS, VIEWS };
window.dispatchEvent(new Event("l3d3d-ready"));
