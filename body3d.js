/* 3D 人體經絡圖
   人形是用程式「放樣」出來的：每個部位是一串橢圓截面 [x, y, 半寬, 半厚, 前後偏移]，
   座標沿用 body.js 平面圖的那一套（中線 x=100、y 往下），所以平面圖上的穴位可以直接投到體表。
   只建身體一側（x>100），另一側鏡射。腳在平面圖上是垂下來的，最後再整個往前彎成站姿。 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const V3 = THREE.Vector3;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* ---------- 人形部位 ---------- */
const head = [];
for (let k = 0; k <= 16; k++) {
  const s = Math.sin(-Math.PI / 2 + Math.PI * k / 16), f = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 2.6)), 1 / 2.6);
  head.push([100, 38 + 26 * s, Math.max(.4, 20 * f), Math.max(.4, 23 * f), 0]);
}
const finger = (ax, ay, bx, by, r) => { const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy); return [[ax, ay, r, r * .85, 0], [bx, by, r * .92, r * .8, 0], [bx + dx / l * r * .7, by + dy / l * r * .7, r * .5, r * .45, 0]]; };
const PARTS = [
  { st: head },
  { st: [[100, 54, 10.5, 10, -1], [100, 78, 11, 10.5, -1], [100, 86, 14, 11, -1]] },
  { st: [[100, 80, 10, 9.5, 0], [100, 86, 24, 11, -.5], [100, 91, 37, 12.5, 0], [100, 98, 44, 14, 0], [100, 106, 43.5, 16, 1], [100, 120, 39.5, 17.5, 1.5], [100, 150, 33.5, 16, 1], [100, 192, 28, 14.5, .5], [100, 215, 33, 16, 0], [100, 244, 39, 18, -1], [100, 258, 38, 16.5, -1], [100, 268, 28, 11, 0], [100, 273, 10, 4, 0]] },
  { side: 1, st: [[145, 94, 6.5, 6.5, 0], [147, 102, 9.5, 9.5, 0], [153, 140, 8.5, 8.5, 0], [160.5, 180, 7.3, 7, 0]] },
  { side: 1, st: [[160.5, 178, 7.3, 6.8, 0], [163.5, 205, 7.5, 6.5, 0], [170, 256, 5.8, 4.2, 0]] },
  { side: 1, st: [[170, 254, 6, 3.8, 0], [173, 266, 7.8, 3.2, 0], [174.5, 278, 7.5, 2.6, 0], [175, 281, 5, 1.6, 0]] },
  { side: 1, st: finger(179, 262, 189, 279, 2.3) }, { side: 1, st: finger(181, 277, 185, 303, 1.9) }, { side: 1, st: finger(177, 279, 179, 308, 1.9) },
  { side: 1, st: finger(173, 280, 174, 305, 1.8) }, { side: 1, st: finger(169, 279, 168, 298, 1.6) },
  { side: 1, st: [[119, 236, 17, 16, 0], [120, 250, 19, 18, -.5], [121, 300, 17, 16.5, 0], [122.5, 361, 13, 13, 0]] },
  { side: 1, st: [[122.5, 359, 13, 13, 0], [122, 395, 12.5, 13, -1.5], [121, 440, 9.5, 9.5, -.5], [120, 478, 8, 8.5, 0]] },
  { side: 1, st: [[120, 476, 8, 8.5, 0], [122, 490, 10, 6.5, 0], [124.5, 505, 12.5, 4, 0], [125, 510, 10, 2.6, 0]] }
];
// 供投影用的線段清單
const SEGS = [];
PARTS.forEach(p => { for (let i = 0; i + 1 < p.st.length; i++) {
  const a = p.st[i], b = p.st[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  SEGS.push({ a, b, dx, dy, len, nx: dy / len, ny: -dx / len });
} });
const at = (s, t) => { const k = Math.min(1, Math.max(0, t)); return { w: s.a[2] + (s.b[2] - s.a[2]) * k, d: s.a[3] + (s.b[3] - s.a[3]) * k, zc: s.a[4] + (s.b[4] - s.a[4]) * k, k }; };

// 從正面（sign=1）或背面（sign=-1）把平面座標投到體表
function H(sign, x, y) {
  let best = null, bs = -1e9;
  for (const s of SEGS) {
    const t = ((x - s.a[0]) * s.dx + (y - s.a[1]) * s.dy) / (s.len * s.len); if (t < -.03 || t > 1.03) continue;
    const q = at(s, t), o = (x - s.a[0]) * s.nx + (y - s.a[1]) * s.ny; let u = o / q.w, z, sc;
    if (Math.abs(u) <= 1) { z = q.zc + sign * q.d * Math.sqrt(1 - u * u); sc = 1000 + sign * z; }
    else { sc = -(Math.abs(u) - 1) * q.w; u = Math.sign(u); z = q.zc; }
    if (sc > bs) { bs = sc; best = { s, q, u, z }; }
  }
  if (!best) return { p: [x - 100, -y, 0], n: [0, 0, sign] };
  return surf(best.s, best.q, best.u, best.z);
}
function surf(s, q, u, z) {
  const cx = s.a[0] + s.dx * q.k + u * q.w * s.nx, cy = s.a[1] + s.dy * q.k + u * q.w * s.ny, v = (z - q.zc) / q.d;
  const n = new V3(u / q.w * s.nx, -u / q.w * s.ny, v / q.d).normalize();
  return { p: [cx - 100, -cy, z], n: [n.x, n.y, n.z] };
}
// 把身體裡面的點沿截面往外推到體表（給跨正背面的連接段用）
function snap(X, Y, Z) {
  const x = X + 100, y = -Y; let best = null, br = 1e9;
  for (const s of SEGS) {
    const t = ((x - s.a[0]) * s.dx + (y - s.a[1]) * s.dy) / (s.len * s.len); if (t < -.05 || t > 1.05) continue;
    const q = at(s, t), u = ((x - s.a[0]) * s.nx + (y - s.a[1]) * s.ny) / q.w, v = (Z - q.zc) / q.d, r = Math.hypot(u, v);
    if (r < br) { br = r; best = { s, q, u, v }; }
  }
  if (!best || br < 1e-3 || br > 1.8) return { p: [X, Y, Z], n: [0, 0, 1] };
  return surf(best.s, best.q, best.u / br, best.q.zc + best.v / br * best.q.d);
}
// 腳踝以下往前彎成站姿
function deform(X, Y, Z) {
  const k = sm(468, 490, -Y); if (k <= 0) return new V3(X, Y, Z);
  const Yp = -478, Zp = -1; let dy = Y - Yp; const dz = Z - Zp; if (dy < 0) dy *= 1 + .75 * k;
  const a = k * 1.2, c = Math.cos(a), s = Math.sin(a);
  return new V3(X, Yp + dy * c + dz * s, Zp + dz * c - dy * s);
}
const place = (q, h) => deform(q.p[0] + q.n[0] * h, q.p[1] + q.n[1] * h, q.p[2] + q.n[2] * h);
const normalOf = q => place(q, 2).sub(place(q, 1)).normalize();

function loft(st, R = 20) {
  const pos = [], idx = [], n = st.length;
  for (let i = 0; i < n; i++) {
    const a = st[Math.max(0, i - 1)], b = st[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = dy / l, ny = -dx / l, s = st[i];
    for (let j = 0; j < R; j++) { const th = j / R * Math.PI * 2, v = deform(s[0] - 100 + s[2] * Math.cos(th) * nx, -(s[1] + s[2] * Math.cos(th) * ny), s[4] + s[3] * Math.sin(th)); pos.push(v.x, v.y, v.z); }
  }
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R, c = a + R, d = b + R; idx.push(a, b, c, b, d, c); }
  [0, n - 1].forEach(i => { const s = st[i], v = deform(s[0] - 100, -s[1], s[4]), c = pos.length / 3; pos.push(v.x, v.y, v.z); for (let j = 0; j < R; j++) idx.push(c, i * R + j, i * R + (j + 1) % R); });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const DETAIL = [[[92, 31], [97, 30.4]], [[103, 30.4], [108, 31]], [[92.5, 36], [97, 36]], [[103, 36], [107.5, 36]], [[96, 54], [100, 54.4], [104, 54]]];
const ORDER12 = ["lu", "li", "st", "sp", "ht", "si", "bl", "ki", "pc", "te", "gb", "lr"];
const JUNC = { lu: "在食指端交給大腸經", li: "在鼻翼旁交給胃經", st: "在足大趾內側交給脾經", sp: "在心中交給心經", ht: "在小指端交給小腸經", si: "在內眼角交給膀胱經", bl: "在足小趾端交給腎經", ki: "在胸中交給心包經", pc: "在無名指端交給三焦經", te: "在外眼角交給膽經", gb: "在足大趾交給肝經", lr: "在肺中交回肺經，周而復始" };
const VIEWS = { 正面: [0, 0, 1], 背面: [0, 0, -1], 左側: [1, 0, 0], 右側: [-1, 0, 0] };
const ZONES = { 全身: [0, -270, 0, 1010], 頭: [0, -42, 0, 250], 胸腹: [0, -165, 0, 470], 手臂: [60, -190, 0, 470], 手: [74, -280, 0, 190], 腿: [22, -370, 0, 560], 足: [22, -500, 14, 220] };

window.bodyMap3D = function (host, opts = {}) {
  const lay = bodyLayout(), byId = Object.fromEntries(MERIDIANS.map(m => [m.id, m]));
  host.classList.add("bmap", "b3");
  host.innerHTML = `<div class="bm-stage b3-stage"><div class="b3-labels"></div>
      <div class="b3-bar"><span>${Object.keys(VIEWS).map(k => `<button data-view="${k}">${k}</button>`).join("")}</span><span>${Object.keys(ZONES).map(k => `<button data-zone="${k}">${k}</button>`).join("")}</span><span><button data-zoom="0.8">＋</button><button data-zoom="1.25">－</button></span></div>
    </div><div class="bm-panel"></div>`;
  const stage = host.querySelector(".b3-stage"), panel = host.querySelector(".bm-panel"), labels = host.querySelector(".b3-labels");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const canvas = renderer.domElement; stage.prepend(canvas);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 10, 6000);
  camera.position.set(0, -270, 1010);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8f80, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(-.4, .6, 1); camera.add(sun); scene.add(camera);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, -270, 0); controls.enableDamping = true; controls.minDistance = 70; controls.maxDistance = 1900;
  // 滾輪預設留給頁面捲動；按住 ⌘／Ctrl（或觸控板兩指開合）才縮放
  stage.addEventListener("wheel", e => { if (!(e.ctrlKey || e.metaKey)) e.stopPropagation(); }, true);

  /* 人形 */
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const skin = new THREE.MeshStandardMaterial({ color: dark ? 0x9a9186 : 0xddd5c8, roughness: .9, metalness: 0, side: THREE.DoubleSide });
  const body = new THREE.Group(), sideBody = new THREE.Group(), occ = [];
  PARTS.forEach(p => { const m = new THREE.Mesh(loft(p.st, p.st === head ? 28 : 20), skin); (p.side ? sideBody : body).add(m); });
  const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), skin); ear.scale.set(2, 5.5, 3.4); ear.position.set(20.3, -40, -1); sideBody.add(ear);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), skin); nose.scale.set(2.6, 4.6, 3.4); nose.position.set(0, -43.5, 21.6); body.add(nose);
  const ink = new THREE.MeshBasicMaterial({ color: dark ? 0x3a3530 : 0x8c8274 });
  DETAIL.forEach(l => { const v = l.map(q => place(H(1, q[0], q[1]), .15)); body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v), 8, .32, 5), ink)); });
  [[100, 196], [118, 118], [82, 118]].forEach(q => { const d = new THREE.Mesh(new THREE.SphereGeometry(.8, 8, 6), ink); d.position.copy(place(H(1, q[0], q[1]), .1)); body.add(d); });
  const sideBody2 = sideBody.clone(); sideBody2.scale.x = -1; body.add(sideBody, sideBody2); scene.add(body);
  body.traverse(o => { if (o.isMesh && o.material === skin) occ.push(o); });

  /* 經絡線與穴位 */
  const M = {}, side = new THREE.Group(), mid = new THREE.Group(), dotG = new THREE.SphereGeometry(1, 12, 10);
  MERIDIANS.forEach(m => {
    const L = lay[m.id], mat = new THREE.MeshBasicMaterial({ color: m.color, transparent: true }), grp = m.id === "cv" || m.id === "gv" ? mid : side;
    const runs = []; let cur = [];
    L.segs.forEach((s, si) => {
      const sign = s.v === "F" ? 1 : -1, pts = [];
      if (s.p.length === 1) pts.push(H(sign, s.p[0][0], s.p[0][1]));
      for (let i = 0; i + 1 < s.p.length; i++) {
        const a = s.p[i], b = s.p[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5));
        for (let k = i ? 1 : 0; k <= n; k++) pts.push(H(sign, a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n));
      }
      if (cur.length && !s.nc) { // 跟上一段接起來，中間的點推回體表
        const a = cur[cur.length - 1].p, b = pts[0].p, n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 3);
        for (let k = 1; k < n; k++) cur.push(snap(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, a[2] + (b[2] - a[2]) * k / n));
      } else if (cur.length) { runs.push(cur); cur = []; }
      cur.push(...pts);
    });
    if (cur.length) runs.push(cur);
    const R = runs.filter(r => r.length > 1).map(r => {
      const curve = new THREE.CatmullRomCurve3(r.map(q => place(q, .55)), false, "centripetal"), geo = new THREE.TubeGeometry(curve, r.length, .95, 6);
      const mesh = new THREE.Mesh(geo, mat); mesh.userData = { m: m.id, tube: 1 }; grp.add(mesh);
      return { curve, geo, len: curve.getLength() };
    });
    L.order.forEach(p => {
      const q2 = L.pos[p]; if (!q2) return;
      const q = H(q2.v === "F" ? 1 : -1, q2.x, q2.y), d = new THREE.Mesh(dotG, mat), n = normalOf(q), key = L.key.has(p);
      d.position.copy(place(q, .9)); d.userData = { m: m.id, p, n: [n.x, n.y, n.z], key, r: key ? 1.45 : .95 }; d.scale.setScalar(d.userData.r); grp.add(d);
    });
    M[m.id] = { mat, runs: R, total: R.reduce((a, r) => a + r.len, 0), tubes: [], pts: [] };
  });
  const side2 = side.clone(); side2.scale.x = -1; side2.traverse(o => { if (o.userData.m) o.userData.mir = 1; });
  scene.add(side, side2, mid);
  [side, side2, mid].forEach(g => g.traverse(o => { if (!o.userData.m) return; (o.userData.tube ? M[o.userData.m].tubes : M[o.userData.m].pts).push(o); }));
  const allPts = MERIDIANS.flatMap(m => M[m.id].pts), allTubes = MERIDIANS.flatMap(m => M[m.id].tubes);
  const marker = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: dark ? 0xffffff : 0x2b2724, transparent: true, opacity: .32, depthTest: false })); marker.visible = false; scene.add(marker);
  const pulse = [0, 1].map(i => { const p = new THREE.Mesh(new THREE.SphereGeometry(3.4, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })); p.visible = false; scene.add(p); return p; });

  /* 狀態 */
  let sel = opts.sel || null, pick = null, hover = null, flow = null, fly = null, dead = false;
  const wpos = o => o.getWorldPosition(new V3());
  const wnorm = o => new V3(o.userData.mir ? -o.userData.n[0] : o.userData.n[0], o.userData.n[1], o.userData.n[2]);
  const neigh = id => { const i = ORDER12.indexOf(id); return i < 0 ? [] : [ORDER12[(i + 11) % 12], ORDER12[(i + 1) % 12]]; };

  function applyVis() {
    const act = flow ? ORDER12[flow.i] : sel, nb = !flow && sel ? neigh(sel) : [];
    MERIDIANS.forEach(m => {
      const o = M[m.id]; let op = 1, showPts = true, frac = 1;
      if (flow) { const k = ORDER12.indexOf(m.id); op = k < 0 ? .06 : k < flow.i ? .8 : k === flow.i ? 1 : .2; showPts = k === flow.i; }
      else if (sel) { op = m.id === sel ? 1 : nb.includes(m.id) ? .4 : .07; showPts = m.id === sel; }
      o.mat.opacity = op; o.mat.depthWrite = op > .3;
      o.pts.forEach(p => p.visible = showPts);
      o.runs.forEach(r => r.geo.setDrawRange(0, Infinity));
    });
    marker.visible = !!pick && !flow;
    if (pick) { marker.position.copy(wpos(pick)); marker.scale.setScalar(pick.userData.r * 2.3); }
  }
  function flyTo(target, dir, dist) {
    const d = dir ? dir.clone().normalize() : camera.position.clone().sub(controls.target).normalize();
    const D = dist || camera.position.distanceTo(controls.target);
    fly = { t0: performance.now(), p0: camera.position.clone(), q0: controls.target.clone(), p1: target.clone().addScaledVector(d, D), q1: target.clone() };
  }
  function choose(o, move) {
    if (flow) stopFlow();
    pick = o; sel = o.userData.m;
    if (move) flyTo(wpos(o), wnorm(o).multiplyScalar(1).add(new V3(0, .15, 0)), Math.min(330, Math.max(150, camera.position.distanceTo(controls.target))));
    applyVis(); render();
  }
  function startFlow() { pick = null; flow = { i: 0, d: 0, t: performance.now() }; pulse.forEach(p => p.visible = true); controls.autoRotate = true; controls.autoRotateSpeed = 3; applyVis(); render(); }
  function stopFlow() { if (flow) sel = ORDER12[flow.i]; flow = null; controls.autoRotate = false; pulse.forEach(p => p.visible = false); applyVis(); }

  /* 右側面板 */
  function render() {
    const act = flow ? ORDER12[flow.i] : sel, m = act && byId[act];
    let h = "";
    if (pick && !flow) {
      const pm = byId[pick.userData.m], p = pick.userData.p, k = pm.key.find(x => x.n === p);
      h += `<div class="bm-card" style="--mc:${pm.color}"><div class="bm-card-h"><h3>${p}</h3>${k ? `<code>${k.c}</code>` : ""}<span class="tag">${pm.name}</span></div>
        ${k ? `<dl><dt>怎麼找</dt><dd>${k.loc}</dd><dt>怎麼按</dt><dd>${k.press}</dd><dt>保養</dt><dd>${k.use}</dd></dl>` : `<p>這個穴位沒有列入重點穴位，位置請看影片示範。</p>`}
        <button class="btn" data-play="1">▶ 看位置影片</button></div>`;
    }
    h += `<div class="bm-h"><h3>3D 人體經絡圖</h3><span>拖曳旋轉・兩指或 ⌘/Ctrl＋滾輪縮放・點經絡線或穴位</span></div>
      <div class="b3-flow"><button class="btn${flow ? " on" : ""}" data-flow="1" style="--mc:var(--accent)">${flow ? "■ 停止" : "▶ 播放十二經流注"}</button>
        <small>${flow ? `第 ${flow.i + 1}／12 條：${m.name}${m.time !== "—" ? "（" + m.time + "）" : ""}，${JUNC[act]}。` : "氣血依序走完十二條經：肺 → 大腸 → 胃 → 脾 → 心 → 小腸 → 膀胱 → 腎 → 心包 → 三焦 → 膽 → 肝，再回到肺。"}</small></div>
      <div class="bm-legend">${MERIDIANS.map(x => `<button class="bm-name${x.id === act ? " on" : ""}" data-sel="${x.id}" style="--mc:${x.color}"><i></i>${x.short}</button>`).join("")}</div>`;
    if (m) {
      const nb = neigh(act), L = lay[act];
      h += `<div class="bm-m on" style="--mc:${m.color}"><div class="bm-m-h"><b>${m.name}</b><small>${m.flow}</small><a href="#/m/${act}">整條 ›</a></div><p>${m.summary}</p>
        ${nb.length ? `<div class="b3-chain"><button class="bm-name" data-sel="${nb[0]}" style="--mc:${byId[nb[0]].color}"><i></i>${byId[nb[0]].short}</button><span>→</span><b>${m.short}</b><span>→</span><button class="bm-name" data-sel="${nb[1]}" style="--mc:${byId[nb[1]].color}"><i></i>${byId[nb[1]].short}</button></div>
          <p>上一條的氣血從這裡接進來，走完後${JUNC[act]}。圖上淡色的兩條就是前後相接的經絡。</p>` : `<p>${act === "cv" ? "任脈走身體前正中線，總管全身的陰經。" : "督脈走身體後正中線，總管全身的陽經。"}任、督在會陰與口唇相接，合成一圈。</p>`}
        <div class="bm-chips">${L.order.map(p => `<button class="bchip${L.key.has(p) ? " key" : ""}${pick && pick.userData.m === act && pick.userData.p === p ? " on" : ""}" data-p="${p}" style="--mc:${m.color}">${p}</button>`).join("")}</div></div>`;
    }
    h += `<p class="bm-note">示意模型：人形是簡化的立體人偶，穴位是相對位置，兩側對稱。實際取穴請看影片與「怎麼找」的說明。</p>`;
    panel.innerHTML = h;
  }
  panel.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.flow) { flow ? stopFlow() : startFlow(); return render(); }
    if (b.dataset.sel) { if (flow) stopFlow(); sel = sel === b.dataset.sel && !opts.sel ? null : b.dataset.sel; if (pick && pick.userData.m !== sel) pick = null; applyVis(); return render(); }
    if (b.dataset.p) { const o = M[sel].pts.find(x => x.userData.p === b.dataset.p && !x.userData.mir); return o && choose(o, true); }
    if (b.dataset.play && pick) { const u = pick.userData; if (!opts.onPoint || opts.onPoint(u.m, u.p) === false) location.hash = `#/m/${u.m}?p=${encodeURIComponent(u.p)}`; }
  });
  stage.querySelector(".b3-bar").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.view) flyTo(controls.target, new V3(...VIEWS[b.dataset.view]));
    if (b.dataset.zone) { const z = ZONES[b.dataset.zone]; flyTo(new V3(z[0], z[1], z[2]), null, z[3]); }
    if (b.dataset.zoom) flyTo(controls.target, null, Math.min(1900, Math.max(70, camera.position.distanceTo(controls.target) * b.dataset.zoom)));
  });

  /* 點選與滑過 */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function hit(e) {
    const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    let cands = [];
    for (const o of allPts) {
      if (!o.visible || M[o.userData.m].mat.opacity < .3) continue;
      const w = wpos(o); if (wnorm(o).dot(camera.position.clone().sub(w)) <= 0) continue;
      const s = w.clone().project(camera), d = Math.hypot((s.x + 1) / 2 * r.width - px, (1 - s.y) / 2 * r.height - py);
      if (d < 13) cands.push({ o, d, w });
    }
    cands.sort((a, b) => a.d - b.d);
    for (const c of cands.slice(0, 4)) { // 被身體其他部位擋住的不算
      const dir = c.w.clone().sub(camera.position), dist = dir.length(); ray.set(camera.position, dir.normalize());
      const h = ray.intersectObjects(occ, false)[0]; if (!h || h.distance > dist - 4) return { pt: c.o };
    }
    ndc.set(px / r.width * 2 - 1, 1 - py / r.height * 2); ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(occ.concat(allTubes), false)[0];
    return h && h.object.userData.tube && M[h.object.userData.m].mat.opacity > .05 ? { line: h.object.userData.m } : null;
  }
  let down = null;
  canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; fly = null; });
  canvas.addEventListener("pointerup", e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; down = null;
    const h = hit(e); if (!h) return;
    if (h.pt) return choose(h.pt, false);
    if (flow) stopFlow(); if (sel !== h.line) pick = null; sel = h.line; applyVis(); render();
  });
  let lastMove = 0;
  canvas.addEventListener("pointermove", e => {
    if (e.buttons || performance.now() - lastMove < 40) return; lastMove = performance.now();
    const h = hit(e); hover = h && h.pt || null; canvas.style.cursor = h ? "pointer" : "grab";
    canvas.title = h && h.line ? byId[h.line].name : "";
  });

  /* 穴名標籤 */
  const pool = new Map();
  function drawLabels() {
    const act = flow ? ORDER12[flow.i] : sel, near = camera.position.distanceTo(controls.target) < 560, want = new Set();
    if (act) M[act].pts.forEach(o => { if (o.userData.key || near) want.add(o); });
    if (hover) want.add(hover); if (pick && !flow) want.add(pick);
    const w = canvas.clientWidth, h = canvas.clientHeight; let n = 0;
    pool.forEach((el, o) => { if (!want.has(o)) el.hidden = true; });
    want.forEach(o => {
      const p = wpos(o), facing = wnorm(o).dot(camera.position.clone().sub(p).normalize()) > .12, s = p.clone().project(camera);
      let el = pool.get(o);
      if (!facing || n > 90 || s.z > 1 || Math.abs(s.x) > 1 || Math.abs(s.y) > 1) { if (el) el.hidden = true; return; }
      if (!el) { el = document.createElement("span"); el.textContent = o.userData.p; labels.append(el); pool.set(o, el); }
      el.hidden = false; el.className = o === pick ? "on" : o.userData.key ? "key" : ""; n++;
      el.style.transform = `translate(${((s.x + 1) / 2 * w + 7).toFixed(1)}px, ${((1 - s.y) / 2 * h - 9).toFixed(1)}px)`;
    });
  }

  /* 主迴圈 */
  function size() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  const ro = new ResizeObserver(size); ro.observe(stage); size();
  function tick(now) {
    if (dead) return;
    if (!canvas.isConnected) { dead = true; ro.disconnect(); controls.dispose(); renderer.dispose(); renderer.forceContextLoss(); return; }
    requestAnimationFrame(tick);
    if (fly) { const k = Math.min(1, (now - fly.t0) / 520), e = 1 - Math.pow(1 - k, 3); camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.q0, fly.q1, e); if (k >= 1) fly = null; }
    if (flow) {
      const o = M[ORDER12[flow.i]], dur = Math.min(7, Math.max(3, o.total / 120)); flow.d += Math.min(.1, (now - flow.t) / 1000) / dur * o.total; flow.t = now;
      let rem = flow.d, head = null;
      o.runs.forEach(r => { const f = Math.min(1, Math.max(0, rem / r.len)); r.geo.setDrawRange(0, Math.floor(f * r.curve.points.length) * 36); if (f > 0 && f < 1 || (f === 1 && !head)) head = r.curve.getPointAt(f); rem -= r.len; });
      if (head) { pulse[0].position.copy(head); pulse[1].position.set(-head.x, head.y, head.z); }
      if (flow.d >= o.total + 30) { flow.i = (flow.i + 1) % 12; flow.d = 0; applyVis(); render(); }
    }
    controls.update(); renderer.render(scene, camera); drawLabels();
  }
  applyVis(); render(); requestAnimationFrame(tick);
};
window.dispatchEvent(new Event("body3d-ready"));
