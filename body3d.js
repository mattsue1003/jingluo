/* 3D 人體經絡圖
   人體模型 human.glb 由 Blender + MPFB（MakeHuman 開源人體）產生（tools/make_human.py）；
   經絡線與穴位在模型表面的位置由 tools/gen3d.js 事先算好，存在 body3d-data.json。
   這個檔只負責載入、顯示與互動。身體只算一側，另一側鏡射。 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const V3 = THREE.Vector3;
const assets = Promise.all([
  new GLTFLoader().loadAsync(new URL("human.glb", import.meta.url).href),
  fetch(new URL("body3d-data.json", import.meta.url)).then(r => { if (!r.ok) throw new Error("body3d-data.json " + r.status); return r.json(); })
]).then(([gltf, data]) => {
  const geos = []; gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => { if (o.isMesh) { const g = o.geometry.clone().applyMatrix4(o.matrixWorld); g.scale(data.scale, data.scale, data.scale); g.translate(0, -data.top * data.scale - 12, 0); geos.push(g); } });
  return { geos, data };
});
assets.catch(e => { console.warn("3D 人體模型載入失敗，改用平面圖", e); window.body3dFailed = 1; window.dispatchEvent(new Event("body3d-failed")); });

const esc = s => String(s);
const ORDER12 = ["lu", "li", "st", "sp", "ht", "si", "bl", "ki", "pc", "te", "gb", "lr"];
const JUNC = { lu: "在食指端交給大腸經", li: "在鼻翼旁交給胃經", st: "在足大趾內側交給脾經", sp: "在心中交給心經", ht: "在小指端交給小腸經", si: "在內眼角交給膀胱經", bl: "在足小趾端交給腎經", ki: "在胸中交給心包經", pc: "在無名指端交給三焦經", te: "在外眼角交給膽經", gb: "在足大趾交給肝經", lr: "在肺中交回肺經，周而復始" };
const VIEWS = { 正面: [0, 0, 1], 背面: [0, 0, -1], 左側: [1, 0, 0], 右側: [-1, 0, 0] };
window.bodyMap3D = function (host, opts = {}) {
  host.classList.add("bmap"); host.innerHTML = `<p class="bm-note">3D 人體模型載入中…</p>`;
  assets.then(a => { if (host.isConnected) build(host, opts, a); }, () => {});
};

function build(host, opts, { geos, data }) {
  const lay = bodyLayout(), byId = Object.fromEntries(MERIDIANS.map(m => [m.id, m])), ZONES = data.zones;
  host.classList.add("b3");
  host.innerHTML = `<div class="bm-stage b3-stage"><div class="b3-labels"></div>
      <div class="b3-bar"><span>${Object.keys(VIEWS).map(k => `<button data-view="${k}">${k}</button>`).join("")}</span><span>${Object.keys(ZONES).map(k => `<button data-zone="${k}">${k}</button>`).join("")}</span><span><button data-zoom="0.8">＋</button><button data-zoom="1.25">－</button></span></div>
    </div><div class="bm-panel"></div>`;
  const stage = host.querySelector(".b3-stage"), panel = host.querySelector(".bm-panel"), labels = host.querySelector(".b3-labels");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const canvas = renderer.domElement; stage.prepend(canvas);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 10, 6000), Z0 = ZONES["全身"];
  camera.position.set(Z0[0], Z0[1], Z0[3]);
  // 光源跟著鏡頭走，轉到哪個角度明暗色塊都在同一側，像手繪上色
  const sun = new THREE.DirectionalLight(0xffffff, Math.PI); sun.position.set(-1, .9, .85); camera.add(sun); scene.add(camera);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(Z0[0], Z0[1], Z0[2]); controls.enableDamping = true; controls.minDistance = 60; controls.maxDistance = 1900;
  // 滾輪預設留給頁面捲動；按住 ⌘／Ctrl（或觸控板兩指開合）才縮放
  stage.addEventListener("wheel", e => { if (!(e.ctrlKey || e.metaKey)) e.stopPropagation(); }, true);

  /* 人體 */
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  // 銅人畫風：不做平滑漸層，只用五階銅色色塊上色，再加深褐色描邊
  // 色階的切點是「受光程度」（0 背光～1 正對光源）：暗部、過渡、主色、亮面、高光
  const RAMP = [[.55, 0x7a3a10], [.67, 0xbd6a0e], [.86, 0xea9210], [.965, 0xf7b020], [1.01, 0xffd65e]], RN = 128, rp = new Uint8Array(RN * 4);
  for (let i = 0; i < RN; i++) { const c = RAMP.find(r => (i + .5) / RN < r[0])[1]; rp.set([c >> 16, c >> 8 & 255, c & 255, 255], i * 4); }
  const ramp = new THREE.DataTexture(rp, RN, 1); ramp.colorSpace = THREE.SRGBColorSpace; ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
  const skin = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: ramp });
  // three.js 的卡通材質只讀色階圖的紅色頻道，這裡改成讀整個顏色
  skin.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace("#include <gradientmap_pars_fragment>", THREE.ShaderChunk.gradientmap_pars_fragment.replace("vec3( texture2D( gradientMap, coord ).r )", "texture2D( gradientMap, coord ).rgb")); };
  const hull = (w, color = 0x3a1a08) => { // 描邊：把模型沿法線撐大一點，只畫背面
    const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, transparent: true });
    m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normalize(normal) * ${w.toFixed(2)};`); };
    m.customProgramCacheKey = () => "hull" + w; return m;
  };
  const edge = hull(1.1);
  const occ = geos.map(g => { const m = new THREE.Mesh(g, skin); scene.add(m, new THREE.Mesh(g, edge)); return m; });

  /* 經絡線與穴位 */
  const M = {}, side = new THREE.Group(), mid = new THREE.Group(), dotG = new THREE.SphereGeometry(1, 12, 10);
  MERIDIANS.forEach(m => {
    const L = lay[m.id], D = data.meridians[m.id], mat = new THREE.MeshBasicMaterial({ color: m.color, transparent: true }), omat = hull(.45), grp = m.id === "cv" || m.id === "gv" ? mid : side;
    const R = D.runs.map(flat => {
      const v = []; for (let i = 0; i < flat.length; i += 3) v.push(new V3(flat[i], flat[i + 1], flat[i + 2]));
      const curve = new THREE.CatmullRomCurve3(v, false, "centripetal"), geo = new THREE.TubeGeometry(curve, v.length, .9, 6);
      const mesh = new THREE.Mesh(geo, mat); mesh.userData = { m: m.id, tube: 1 }; grp.add(mesh, new THREE.Mesh(geo, omat));
      return { curve, geo, len: curve.getLength() };
    });
    L.order.forEach(p => {
      const q = D.pts[p]; if (!q) return;
      const d = new THREE.Mesh(dotG, mat), key = L.key.has(p);
      d.position.set(q[0], q[1], q[2]); d.userData = { m: m.id, p, n: [q[3], q[4], q[5]], key, r: key ? 1.25 : .85 }; d.scale.setScalar(d.userData.r); grp.add(d);
      const o = new THREE.Mesh(dotG, omat); o.position.copy(d.position); o.scale.copy(d.scale); o.userData = { ring: m.id }; grp.add(o);
    });
    M[m.id] = { mat, omat, rings: [], runs: R, total: R.reduce((a, r) => a + r.len, 0), tubes: [], pts: [] };
  });
  const side2 = side.clone(); side2.scale.x = -1; side2.traverse(o => { if (o.userData.m) o.userData.mir = 1; });
  scene.add(side, side2, mid);
  [side, side2, mid].forEach(g => g.traverse(o => { if (o.userData.ring) M[o.userData.ring].rings.push(o); if (!o.userData.m) return; (o.userData.tube ? M[o.userData.m].tubes : M[o.userData.m].pts).push(o); }));
  const allPts = MERIDIANS.flatMap(m => M[m.id].pts), allTubes = MERIDIANS.flatMap(m => M[m.id].tubes);
  const marker = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: dark ? 0xffffff : 0x2b2724, transparent: true, opacity: .32, depthTest: false })); marker.visible = false; scene.add(marker);
  const pulse = [0, 1].map(i => { const p = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })); p.visible = false; scene.add(p); return p; });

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
      o.mat.opacity = op; o.mat.depthWrite = op > .3; o.omat.opacity = op < .3 ? 0 : op; o.omat.depthWrite = op > .3;
      o.pts.forEach(p => p.visible = showPts); o.rings.forEach(p => p.visible = showPts);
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
    h += `<p class="bm-note">人體模型來自開源的 MakeHuman，上色是銅人畫風；經絡與穴位是依標誌點換算的相對位置，兩側對稱。實際取穴請看影片與「怎麼找」的說明。</p>`;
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

  /* 穴名標籤：彩色膠囊，顏色跟經絡走；放大到局部時，畫面裡所有經絡的穴位都標出來 */
  const pool = new Map();
  function drawLabels() {
    const act = flow ? ORDER12[flow.i] : sel, dist = camera.position.distanceTo(controls.target), want = new Set();
    if (act) M[act].pts.forEach(o => { if (o.userData.key || dist < 620) want.add(o); });
    else if (dist < 520) allPts.forEach(o => { if (o.userData.key || dist < 330) want.add(o); });
    if (hover) want.add(hover); if (pick && !flow) want.add(pick);
    const w = canvas.clientWidth, h = canvas.clientHeight, list = [], boxes = [];
    want.forEach(o => {
      const p = wpos(o), s = p.clone().project(camera);
      if (wnorm(o).dot(camera.position.clone().sub(p).normalize()) <= .12 || s.z > 1 || Math.abs(s.x) > 1 || Math.abs(s.y) > 1) return;
      list.push({ o, x: (s.x + 1) / 2 * w, y: (1 - s.y) / 2 * h, z: s.z, pr: o === pick ? 0 : o === hover ? 1 : o.userData.key ? 2 : 3 });
    });
    list.sort((a, b) => a.pr - b.pr || a.z - b.z);
    const shown = new Set();
    for (const l of list) { // 互相重疊的只留優先的那個；右邊放不下就放左邊
      const bw = l.o.userData.p.length * 12.5 + 14; let x = l.o.userData.mir ? l.x - bw - 6 : l.x + 6, y = l.y - 10;
      const clash = (x, y) => boxes.some(b => x < b[0] + b[2] + 2 && x + bw + 2 > b[0] && y < b[1] + 20 && y + 20 > b[1]);
      if (clash(x, y)) { x = l.o.userData.mir ? l.x + 6 : l.x - bw - 6; if (clash(x, y)) { if (l.pr > 1) continue; } }
      if (shown.size > 110) break;
      boxes.push([x, y, bw]); shown.add(l.o);
      let el = pool.get(l.o);
      if (!el) { el = document.createElement("span"); el.textContent = l.o.userData.p; el.style.setProperty("--mc", byId[l.o.userData.m].color); labels.append(el); pool.set(l.o, el); }
      el.hidden = false; el.className = l.o === pick ? "on" : l.o.userData.key ? "key" : "";
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    pool.forEach((el, o) => { if (!shown.has(o)) el.hidden = true; });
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
}
window.dispatchEvent(new Event("body3d-ready"));
