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
  const lay = bodyLayout(), byId = Object.fromEntries(MERIDIANS.map(m => [m.id, m])), ZONES = { ...data.zones, 全身: [0, -300, 0, 1260] }; // 全身視角往下留空間給底部按鈕列
  host.classList.add("b3");
  host.innerHTML = `<div class="bm-stage b3-stage"><div class="b3-labels"></div>
      <div class="b3-bar"><span>${Object.keys(VIEWS).map(k => `<button data-view="${k}">${k}</button>`).join("")}</span><span>${Object.keys(ZONES).map(k => `<button data-zone="${k}">${k}</button>`).join("")}</span><span><button data-zoom="0.8" aria-label="放大">＋</button><button data-zoom="1.25" aria-label="縮小">－</button><button data-reset="1">⟲ 還原</button></span></div><div class="b3-tip" hidden></div><button class="b3-play" hidden></button>
    </div><div class="bm-panel"></div>`;
  const stage = host.querySelector(".b3-stage"), panel = host.querySelector(".bm-panel"), labels = host.querySelector(".b3-labels"), playBtn = host.querySelector(".b3-play");
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const canvas = renderer.domElement; stage.prepend(canvas);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 10, 6000), Z0 = ZONES["全身"];
  camera.position.set(Z0[0], Z0[1], Z0[3]);
  // 光源跟著鏡頭走，轉到哪個角度明暗色塊都在同一側，像手繪上色
  const sun = new THREE.DirectionalLight(0xffffff, Math.PI); sun.position.set(-1, .9, .85); camera.add(sun); scene.add(camera);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(Z0[0], Z0[1], Z0[2]); controls.enableDamping = true; controls.minDistance = 60; controls.maxDistance = 1900;
  /* 縮放：觸控兩指開合交給 OrbitControls；滾輪與觸控板手勢在這裡處理。
     觸控板兩指開合（或 ⌘／Ctrl＋滾輪）一律縮放；一般滾輪要先在圖上按過一下才縮放，
     游標移出圖外就恢復成捲動頁面，免得捲頁面時被圖卡住。 */
  const coarse = matchMedia("(pointer: coarse)").matches;
  let active = false;
  const camDist = () => camera.position.distanceTo(controls.target);
  const setDist = d => { fly = null; if (flow) flow.dist = Math.min(1900, Math.max(60, d)); const v = camera.position.clone().sub(controls.target).normalize(); camera.position.copy(controls.target).addScaledVector(v, Math.min(1900, Math.max(60, d))); };
  stage.addEventListener("wheel", e => {
    e.stopPropagation(); const pinch = e.ctrlKey || e.metaKey; if (!pinch && !active) return;
    e.preventDefault(); setDist(camDist() * Math.exp(e.deltaY * (e.deltaMode ? .05 : e.ctrlKey ? .012 : .0018)));
  }, { capture: true, passive: false });
  stage.addEventListener("pointerdown", () => active = true); stage.addEventListener("pointerleave", () => active = false);
  if (!navigator.maxTouchPoints) { // 桌面版 Safari 的觸控板開合不走滾輪事件
    let g0 = 0;
    stage.addEventListener("gesturestart", e => { e.preventDefault(); g0 = camDist(); });
    stage.addEventListener("gesturechange", e => { e.preventDefault(); setDist(g0 / e.scale); });
  }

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
  // 讓材質能沿法線「長胖」：描邊用它撐大後只畫背面；選中的經絡用它把線加粗
  const fat = (m, w) => {
    m.userData.w = { value: w };
    m.onBeforeCompile = sh => { sh.uniforms.uW = m.userData.w; sh.vertexShader = "uniform float uW;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n transformed += normalize(normal) * uW;"); };
    m.customProgramCacheKey = () => "fat"; return m;
  };
  const hull = (w, color = 0x3a1a08) => fat(new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, transparent: true }), w);
  const edge = hull(1.1);
  const occ = geos.map(g => { const m = new THREE.Mesh(g, skin); scene.add(m, new THREE.Mesh(g, edge)); return m; });

  /* 經絡線與穴位 */
  const M = {}, side = new THREE.Group(), mid = new THREE.Group(), dotG = new THREE.SphereGeometry(1, 12, 10);
  MERIDIANS.forEach(m => {
    const L = lay[m.id], D = data.meridians[m.id], mat = fat(new THREE.MeshBasicMaterial({ color: m.color, transparent: true }), 0), omat = hull(.45), grp = m.id === "cv" || m.id === "gv" ? mid : side;
    const R = D.runs.map(flat => {
      const v = []; for (let i = 0; i < flat.length; i += 3) v.push(new V3(flat[i], flat[i + 1], flat[i + 2]));
      const curve = new THREE.CatmullRomCurve3(v, false, "centripetal"), geo = new THREE.TubeGeometry(curve, v.length, .9, 6);
      const mesh = new THREE.Mesh(geo, mat); mesh.userData = { m: m.id, tube: 1 }; grp.add(mesh, new THREE.Mesh(geo, omat));
      const len = curve.getLength(); return { curve, geo, len, samples: curve.getSpacedPoints(Math.max(8, Math.ceil(len / 2.5))) };
    });
    // 每個穴位在這條經上的「里程」：流注動畫的光點走到這個距離時，穴位才出現
    const arc = P => { let best = 1e9, at = 0, off = 0; R.forEach(r => { r.samples.forEach((q, i) => { const d = q.distanceToSquared(P); if (d < best) { best = d; at = off + i / (r.samples.length - 1) * r.len; } }); off += r.len; }); return at; };
    L.order.forEach(p => {
      const q = D.pts[p]; if (!q) return;
      const d = new THREE.Mesh(dotG, mat), key = L.key.has(p);
      d.position.set(q[0], q[1], q[2]); d.userData = { m: m.id, p, n: [q[3], q[4], q[5]], key, r: key ? 1.25 : .85, s: arc(new V3(q[0], q[1], q[2])) }; d.scale.setScalar(d.userData.r); grp.add(d);
      const o = new THREE.Mesh(dotG, omat); o.position.copy(d.position); o.scale.copy(d.scale); o.userData = { ring: m.id, s: d.userData.s, r: d.userData.r }; grp.add(o);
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
  let ptK = 1;
  // 這條經主要在身體正面還是背面（1 正面、-1 背面）：選到背面的經絡時，把人轉過去
  const face = id => { const ps = M[id].pts.filter(p => !p.userData.mir); return ps.reduce((a, p) => a + p.userData.n[2], 0) / ps.length < -.15 ? -1 : 1; };
  const turnTo = id => { const f = face(id), d = camera.position.clone().sub(controls.target).normalize(); if (d.z * f < .15) flyTo(controls.target, new V3(d.x * .35, 0, f)); };
  let sel = opts.sel || null, pick = null, hover = null, hoverLine = null, flow = null, fly = null, dead = false;
  const wpos = o => o.getWorldPosition(new V3());
  const wnorm = o => new V3(o.userData.mir ? -o.userData.n[0] : o.userData.n[0], o.userData.n[1], o.userData.n[2]);
  const neigh = id => { const i = ORDER12.indexOf(id); return i < 0 ? [] : [ORDER12[(i + 11) % 12], ORDER12[(i + 1) % 12]]; };

  function applyVis() {
    const nb = !flow && sel ? neigh(sel) : [], fi = flow ? ORDER12.indexOf(flow.id) : -1;
    MERIDIANS.forEach(m => {
      const o = M[m.id]; let op = 1, showPts = true;
      if (flow) {
        if (flow.single) op = m.id === flow.id ? 1 : .22;
        else { const k = ORDER12.indexOf(m.id); op = k < 0 ? .06 : k < fi ? .8 : k === fi ? 1 : .2; }
        showPts = m.id === flow.id;
      }
      else if (sel) { op = m.id === sel ? 1 : m.id === hoverLine ? .9 : nb.includes(m.id) ? .55 : .42; showPts = m.id === sel; } // 其他經絡變淡但仍看得到、點得到
      o.mat.opacity = op; o.mat.depthWrite = op > .3; o.omat.opacity = op < .6 ? 0 : op; o.omat.depthWrite = op > .3;
      const big = (flow ? flow.id : sel) === m.id ? .7 : m.id === hoverLine ? .4 : 0; o.mat.userData.w.value = big; o.omat.userData.w.value = big + .45; // 選中的線加粗
      const seen = p => showPts && (!flow || p.userData.s <= flow.d + 1); // 播放時只顯示光點已經走過的穴位
      o.pts.forEach(p => p.visible = seen(p)); o.rings.forEach(p => p.visible = seen(p));
      if (!flow || m.id !== flow.id) o.runs.forEach(r => r.geo.setDrawRange(0, Infinity));
    });
    marker.visible = !!pick && (!flow || flow.paused);
    if (pick) { marker.position.copy(wpos(pick)); marker.scale.setScalar(pick.userData.r * 2.3 * ptK); }
  }
  function flyTo(target, dir, dist) {
    const d = dir ? dir.clone().normalize() : camera.position.clone().sub(controls.target).normalize();
    const D = dist || camera.position.distanceTo(controls.target);
    fly = { t0: performance.now(), p0: camera.position.clone(), q0: controls.target.clone(), p1: target.clone().addScaledVector(d, D), q1: target.clone() };
  }
  function choose(o, move) {
    if (flow && o.userData.m === flow.id) { flow.paused = true; flow.d = Math.max(flow.d, o.userData.s); } // 播放中點穴位：停下來看，不結束播放
    else if (flow) stopFlow();
    pick = o; sel = o.userData.m;
    if (move) flyTo(wpos(o), wnorm(o).multiplyScalar(1).add(new V3(0, .15, 0)), Math.min(330, Math.max(150, camera.position.distanceTo(controls.target))));
    applyVis(); render();
  }
  // 流注播放：id 有給就只播那一條，沒給就從肺經開始依序播十二條
  function startFlow(id) { pick = null; fly = null; flow = { id: id || ORDER12[0], single: !!id, dist: 430, d: 0, t: performance.now(), paused: false, done: false, n: -1, dir: null }; pulse.forEach(p => p.visible = true); controls.autoRotate = false; applyVis(); render(); }
  function pauseFlow(p) {
    if (!flow) return; flow.paused = p; flow.t = performance.now();
    if (!p) { pick = null; flow.dir = null; if (flow.done) { flow.d = 0; flow.done = false; flow.n = -1; pulse.forEach(q => q.visible = true); } }
    applyVis(); render();
  }
  function reset() { if (flow) stopFlow(); sel = opts.sel || null; pick = null; flyTo(new V3(Z0[0], Z0[1], Z0[2]), new V3(0, 0, sel ? face(sel) : 1), Z0[3]); applyVis(); render(); }
  function stopFlow() { if (flow) sel = flow.id; flow = null; controls.autoRotate = false; pulse.forEach(p => p.visible = false); applyVis(); }
  const flowStat = () => {
    const m = byId[flow.id], pts = M[flow.id].pts.filter(p => !p.userData.mir), seen = pts.filter(p => p.userData.s <= flow.d + 1), last = seen[seen.length - 1];
    return `${flow.single ? "" : `第 ${ORDER12.indexOf(flow.id) + 1}／12 條：`}${m.name}${m.time !== "—" ? "（" + m.time + "）" : ""}・已經過 ${seen.length}／${pts.length} 穴${last ? "，剛到「" + last.userData.p + "」" : ""}。`
      + (flow.done ? "這條走完了。" + (JUNC[flow.id] ? "接下來" + JUNC[flow.id] + "。" : "") : flow.paused ? "已暫停，可以旋轉、放大，點穴位看說明。" : "按「暫停」或直接點穴位，可以停下來看。");
  };
  const playLabel = () => flow.done ? "↻ 重播" : flow.paused ? "▶ 繼續" : "⏸ 暫停";

  /* 我的最愛：存在這台裝置的瀏覽器裡 */
  const favs = () => { try { return JSON.parse(localStorage.getItem("jl.fav")) || []; } catch { return []; } };
  const favKey = o => o.userData.m + ":" + o.userData.p;
  function toggleFav(k) { const f = favs(), i = f.indexOf(k); i < 0 ? f.push(k) : f.splice(i, 1); try { localStorage.setItem("jl.fav", JSON.stringify(f)); } catch { /* 無痕模式略過 */ } }

  /* 右側面板 */
  function render() {
    const act = flow ? flow.id : sel, m = act && byId[act];
    let h = ""; const F = favs().filter(k => { const [a, p] = k.split(":"); return byId[a] && lay[a].pos[p]; });
    playBtn.hidden = !flow; if (flow) { playBtn.textContent = playLabel() + "　" + m.short; playBtn.style.background = m.color; }
    if (pick && (!flow || flow.paused)) {
      const pm = byId[pick.userData.m], p = pick.userData.p, k = pm.key.find(x => x.n === p);
      h += `<div class="bm-card" style="--mc:${pm.color}"><div class="bm-card-h"><h3>${p}</h3>${k ? `<code>${k.c}</code>` : ""}<span class="tag">${pm.name}</span></div>
        ${k ? `<dl><dt>怎麼找</dt><dd>${k.loc}</dd><dt>怎麼按</dt><dd>${k.press}</dd><dt>保養</dt><dd>${k.use}</dd></dl>` : `<p>這個穴位沒有列入重點穴位，位置請看影片示範。</p>`}
        <div class="b3-acts"><button class="btn" data-play="1">▶ 看位置影片</button><button class="btn b3-fav${F.includes(favKey(pick)) ? " on" : ""}" data-favtog="1">${F.includes(favKey(pick)) ? "★ 已加入最愛" : "☆ 加入我的最愛"}</button></div></div>`;
    }
    h += `<div class="bm-h"><h3>3D 人體經絡圖</h3><span>${coarse ? "一指拖曳旋轉・兩指開合縮放・點兩下放大該處・點經絡線切換" : "拖曳旋轉・觸控板兩指開合或滾輪縮放・點兩下放大該處・點經絡線切換、點空白處顯示全部"}</span></div>
      <div class="b3-flow">${flow
        ? `<button class="btn on" data-pause="1" style="--mc:${m.color}">${playLabel()}</button><button class="btn" data-flow="1" style="--mc:var(--accent)">■ 停止</button><small class="b3-stat">${flowStat()}</small>`
        : `<button class="btn" data-flow="1" style="--mc:var(--accent)">▶ 播放十二經流注</button>${m ? `<button class="btn" data-flow1="${act}" style="--mc:${m.color}">▶ 只播放${m.short}</button>` : ""}
           <small>${m ? "播放時鏡頭會跟著氣血走，經過的穴位逐一出現，可以隨時暫停。" : "氣血依序走完十二條經：肺 → 大腸 → 胃 → 脾 → 心 → 小腸 → 膀胱 → 腎 → 心包 → 三焦 → 膽 → 肝。先選一條經絡，就能只播放那一條。"}</small>`}</div>
      ${F.length ? `<div class="b3-favs"><b>★ 我的最愛</b>${F.map(k => { const [a, p] = k.split(":"); return `<button class="bchip key${pick && favKey(pick) === k ? " on" : ""}" data-fav="${k}" style="--mc:${byId[a].color}">${p}</button>`; }).join("")}</div>` : ""}
      <div class="bm-legend">${sel && !opts.sel && !flow ? `<button class="bm-name b3-all" data-all="1">顯示全部</button>` : ""}${MERIDIANS.map(x => `<button class="bm-name${x.id === act ? " on" : ""}" data-sel="${x.id}" style="--mc:${x.color}"><i></i>${x.short}</button>`).join("")}</div>`;
    if (m) {
      const nb = neigh(act), L = lay[act];
      h += `<div class="bm-m on" style="--mc:${m.color}"><div class="bm-m-h"><b>${m.name}</b><small>${m.flow}</small><a href="#/m/${act}">整條 ›</a></div><p>${m.summary}</p>
        ${nb.length ? `<div class="b3-chain"><button class="bm-name" data-sel="${nb[0]}" style="--mc:${byId[nb[0]].color}"><i></i>${byId[nb[0]].short}</button><span>→</span><b>${m.short}</b><span>→</span><button class="bm-name" data-sel="${nb[1]}" style="--mc:${byId[nb[1]].color}"><i></i>${byId[nb[1]].short}</button></div>
          <p>上一條的氣血從這裡接進來，走完後${JUNC[act]}。圖上淡色的兩條就是前後相接的經絡。</p>` : `<p>${act === "cv" ? "任脈走身體前正中線，總管全身的陰經。" : "督脈走身體後正中線，總管全身的陽經。"}任、督在會陰與口唇相接，合成一圈。</p>`}
        <div class="bm-chips">${L.order.map(p => `<button class="bchip${L.key.has(p) ? " key" : ""}${pick && pick.userData.m === act && pick.userData.p === p ? " on" : ""}" data-p="${p}" style="--mc:${m.color}">${F.includes(act + ":" + p) ? "★ " : ""}${p}</button>`).join("")}</div></div>`;
    }
    h += `<p class="bm-note">人體模型來自開源的 MakeHuman，上色是銅人畫風；經絡與穴位是依標誌點換算的相對位置，兩側對稱。實際取穴請看影片與「怎麼找」的說明。</p>`;
    panel.innerHTML = h;
  }
  panel.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.flow) { flow ? stopFlow() : startFlow(); return render(); }
    if (b.dataset.flow1) return startFlow(b.dataset.flow1);
    if (b.dataset.pause) return pauseFlow(!flow.paused);
    if (b.dataset.all) { sel = null; pick = null; applyVis(); return render(); }
    if (b.dataset.favtog && pick) { toggleFav(favKey(pick)); return render(); }
    if (b.dataset.fav) { const [a, p] = b.dataset.fav.split(":"), o = M[a].pts.find(x => x.userData.p === p && !x.userData.mir); return o && choose(o, true); }
    if (b.dataset.sel) { if (flow) stopFlow(); sel = sel === b.dataset.sel && !opts.sel ? null : b.dataset.sel; if (pick && pick.userData.m !== sel) pick = null; if (sel) turnTo(sel); applyVis(); return render(); }
    if (b.dataset.p) { const o = M[flow ? flow.id : sel].pts.find(x => x.userData.p === b.dataset.p && !x.userData.mir); return o && choose(o, true); }
    if (b.dataset.play && pick) { const u = pick.userData; if (!opts.onPoint || opts.onPoint(u.m, u.p) === false) location.hash = `#/m/${u.m}?p=${encodeURIComponent(u.p)}`; }
  });
  stage.querySelector(".b3-bar").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.view) flyTo(controls.target, new V3(...VIEWS[b.dataset.view]));
    if (b.dataset.zone) { const z = ZONES[b.dataset.zone]; flyTo(new V3(z[0], z[1], z[2]), null, z[3]); }
    if (b.dataset.reset) return reset();
    if (b.dataset.zoom) flyTo(controls.target, null, Math.min(1900, Math.max(70, camera.position.distanceTo(controls.target) * b.dataset.zoom)));
  });

  /* 點選與滑過 */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const tip = stage.querySelector(".b3-tip");
  playBtn.addEventListener("click", () => pauseFlow(!flow.paused));
  const RING = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]];
  // 回傳 {pt} 穴位、{line} 經絡線、{body} 點在身體上、null 點在空白處。線很細，所以在游標周圍多射幾條線找最近的。
  function hit(e, wide) {
    const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, tol = coarse ? 20 : 13;
    let cands = [];
    for (const o of allPts) {
      if (!o.visible || M[o.userData.m].mat.opacity < .6) continue;
      const w = wpos(o); if (wnorm(o).dot(camera.position.clone().sub(w)) <= 0) continue;
      const s = w.clone().project(camera), d = Math.hypot((s.x + 1) / 2 * r.width - px, (1 - s.y) / 2 * r.height - py);
      if (d < tol || (d < tol * 1.9 && o.userData.m === (flow ? flow.id : sel))) cands.push({ o, d, w }); // 已選的那條經，穴位的點擊範圍再放寬
    }
    cands.sort((a, b) => a.d - b.d);
    for (const c of cands.slice(0, 4)) { // 被身體其他部位擋住的不算
      const dir = c.w.clone().sub(camera.position), dist = dir.length(); ray.set(camera.position, dir.normalize());
      const h = ray.intersectObjects(occ, false)[0]; if (!h || h.distance > dist - 9) return { pt: c.o };
    }
    const targets = occ.concat(allTubes), rad = coarse ? 12 : 6; let body = false;
    for (const [ox, oy] of (wide ? RING.concat(RING.slice(1).map(v => [v[0] * 2, v[1] * 2])) : RING.slice(0, 5))) {
      ndc.set((px + ox * rad) / r.width * 2 - 1, 1 - (py + oy * rad) / r.height * 2); ray.setFromCamera(ndc, camera);
      const h = ray.intersectObjects(targets, false)[0]; if (!h) continue;
      if (h.object.userData.tube) return { line: h.object.userData.m };
      body = true;
    }
    return body ? { body: 1 } : null;
  }
  let down = null;
  let dragging = false;
  canvas.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; dragging = true; fly = null; tip.hidden = true; });
  const undrag = () => { if (dragging && flow) flow.dir = null; dragging = false; }; addEventListener("pointerup", undrag); addEventListener("pointercancel", undrag);
  canvas.addEventListener("pointerup", e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > (coarse ? 14 : 7)) return; down = null; // 手指點擊難免滑動一點，容許範圍放寬
    const h = hit(e, true);
    if (!h) { if (sel && !opts.sel && !flow) { sel = null; pick = null; applyVis(); render(); } return; } // 點空白處：回到全部經絡
    if (h.pt) return choose(h.pt, false);
    if (!h.line) return;
    if (flow && h.line === flow.id) return pauseFlow(!flow.paused); // 播放中點這條線：暫停／繼續
    if (flow) stopFlow(); if (sel !== h.line) pick = null; sel = h.line; hoverLine = null; applyVis(); render();
  });
  canvas.addEventListener("dblclick", e => { // 點兩下：以那個位置為中心放大
    const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ndc, camera);
    const t = hit(e, true); if (t && (t.pt || t.line)) return; // 連點穴位或經絡線不要觸發放大，免得鏡頭跑掉
    const h = ray.intersectObjects(occ, false)[0]; if (h) flyTo(h.point, null, Math.max(110, camDist() * .5));
  });
  let lastMove = 0;
  canvas.addEventListener("pointermove", e => {
    if (dragging && flow && !flow.paused && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 14) pauseFlow(true); // 播放中拖曳旋轉：自動暫停，讓人慢慢看
    if (e.pointerType !== "mouse" || e.buttons || performance.now() - lastMove < 50) return; lastMove = performance.now();
    const h = hit(e, false), hl = h && h.line && h.line !== sel ? h.line : null; hover = h && h.pt || null; canvas.style.cursor = h && (h.pt || h.line) ? "pointer" : "grab";
    if (hl !== hoverLine) { hoverLine = hl; if (!flow) applyVis(); }
    if (h && h.line) { const r = stage.getBoundingClientRect(), m = byId[h.line]; tip.textContent = m.name + (h.line === sel ? "" : "（點一下切換）"); tip.style.background = m.color; tip.style.transform = `translate(${e.clientX - r.left + 14}px, ${e.clientY - r.top + 14}px)`; tip.hidden = false; } else tip.hidden = true;
  });
  canvas.addEventListener("pointerleave", () => { tip.hidden = true; if (hoverLine) { hoverLine = null; if (!flow) applyVis(); } });

  /* 穴名標籤：彩色膠囊，顏色跟經絡走；放大到局部時，畫面裡所有經絡的穴位都標出來 */
  const pool = new Map();
  function drawLabels() {
    const act = flow ? flow.id : sel, dist = camera.position.distanceTo(controls.target), want = new Set();
    if (act) M[act].pts.forEach(o => { if (o.visible && (flow || o.userData.key || dist < 620)) want.add(o); });
    else if (dist < 520) allPts.forEach(o => { if (o.userData.key || dist < 330) want.add(o); });
    if (hover) want.add(hover); if (pick && (!flow || flow.paused)) want.add(pick);
    const w = canvas.clientWidth, h = canvas.clientHeight, list = [], boxes = [];
    want.forEach(o => {
      const p = wpos(o), s = p.clone().project(camera);
      if (wnorm(o).dot(camera.position.clone().sub(p).normalize()) <= .12 || s.z > 1 || Math.abs(s.x) > 1 || Math.abs(s.y) > 1) return;
      list.push({ o, x: (s.x + 1) / 2 * w, y: (1 - s.y) / 2 * h, z: flow ? -o.userData.s : s.z, pr: o === pick ? 0 : o === hover ? 1 : flow || o.userData.key ? 2 : 3 }); // 播放時剛經過的穴位優先標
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
      if (!el) { el = document.createElement("span"); el.textContent = l.o.userData.p; el.style.setProperty("--mc", byId[l.o.userData.m].color); el.addEventListener("click", () => choose(l.o, false)); labels.append(el); pool.set(l.o, el); }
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
      const o = M[flow.id], run = !flow.paused && !flow.done;
      if (run) flow.d += Math.min(.1, (now - flow.t) / 1000) / Math.min(20, Math.max(7, o.total / 40)) * o.total; // 放慢到看得清楚每個穴位
      flow.t = now;
      let rem = flow.d, head = null;
      o.runs.forEach(r => { const f = Math.min(1, Math.max(0, rem / r.len)); r.geo.setDrawRange(0, Math.floor(f * r.curve.points.length) * 36); if (f > 0 && f < 1 || (f === 1 && !head)) head = r.curve.getPointAt(f); rem -= r.len; });
      if (head) { pulse[0].position.copy(head); pulse[1].position.set(-head.x, head.y, head.z); }
      let n = 0, last = null; // 光點走過的穴位逐一出現
      o.pts.forEach(p => { const v = p.userData.s <= flow.d + 1; p.visible = v; if (v && !p.userData.mir) { n++; if (!last || p.userData.s > last.userData.s) last = p; } });
      o.rings.forEach(p => p.visible = p.userData.s <= flow.d + 1);
      if (n !== flow.n) { flow.n = n; const st = panel.querySelector(".b3-stat"); if (st) st.textContent = flowStat(); }
      if (head && run && !dragging && !fly) { // 鏡頭跟著光點走，並慢慢轉到正對那一段身體表面
        const want = last ? wnorm(last) : camera.position.clone().sub(controls.target).normalize(); const cur = flow.dir || camera.position.clone().sub(controls.target).normalize();
        want.y = Math.max(-.2, Math.min(.4, want.y * .3 + .12)); // 不要變成從頭頂或腳底看
        if (Math.hypot(want.x, want.z) < .5) { want.x += cur.x * .8; want.z += cur.z * .8; } // 腳背、頭頂這種朝上的面：維持原本的水平方向
        want.normalize(); flow.dir = cur.lerp(want, .03).normalize();
        const D = THREE.MathUtils.lerp(camDist(), flow.dist, .04); // 先量好距離，再搬鏡頭
        controls.target.lerp(head, .07); camera.position.copy(controls.target).addScaledVector(flow.dir, D);
      }
      if (run && flow.d >= o.total + 30) {
        if (flow.single) { flow.done = true; flow.paused = true; pulse.forEach(p => p.visible = false); render(); }
        else { flow.id = ORDER12[(ORDER12.indexOf(flow.id) + 1) % 12]; flow.d = 0; flow.n = -1; applyVis(); render(); }
      }
    }
    controls.update();
    const k = Math.min(2.6, Math.max(1, camDist() / 300)); // 拉遠時把穴位的點放大，才看得到、點得到
    if (Math.abs(k - ptK) > .02) { ptK = k; allPts.forEach(p => p.scale.setScalar(p.userData.r * k)); MERIDIANS.forEach(m => M[m.id].rings.forEach(p => p.scale.setScalar(p.userData.r * k))); }
    renderer.render(scene, camera); drawLabels();
  }
  if (opts.sel && face(opts.sel) < 0) camera.position.set(Z0[0], Z0[1], -Z0[3]); // 經絡頁：背面的經絡一開始就看背面
  applyVis(); render(); requestAnimationFrame(tick);
}
window.dispatchEvent(new Event("body3d-ready"));
