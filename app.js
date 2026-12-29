/* 經絡學習資料庫 — 介面邏輯（純前端，無需建置） */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const app = $("#app");
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem("jl." + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("jl." + k, JSON.stringify(v)); } catch { /* 無痕模式等情況略過 */ } }
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  const parseT = s => { const p = String(s).trim().split(":").map(Number); if (p.some(isNaN)) return null; return p.length === 2 ? p[0] * 60 + p[1] : p[0]; };

  // 展開資料：穴位清單與每個穴位的片段時間
  MERIDIANS.forEach(m => {
    m.pts = m.points.split(",");
    m.pointClip = i => ({
      v: m.video.v, vertical: true, t: `${m.pts[i]}：位置怎麼找`, src: "里人Leeren・" + m.short + "穴位圖",
      s: Math.floor(POINT_T0 + POINT_DT * i), e: Math.ceil(POINT_T0 + POINT_DT * (i + 1)), point: m.pts[i]
    });
    m.allClips = [{ v: m.video.v, vertical: true, t: `全部 ${m.pts.length} 穴依序看位置（全片）`, s: 0, src: "里人Leeren・" + m.short + "穴位圖", tag: "取穴" }].concat(m.clips);
    m.key.forEach(k => { k.i = m.pts.indexOf(k.n); if (k.i < 0) console.warn("重點穴位不在清單中：", m.short, k.n); });
  });
  const byId = Object.fromEntries(MERIDIANS.map(m => [m.id, m]));
  const TIME_ORDER = ["gb", "lr", "lu", "li", "st", "sp", "ht", "si", "bl", "ki", "pc", "te"];

  /* ---------- 播放器 ---------- */
  let cur = null; // 目前片段
  const trimKey = c => `${c.v}@${c.s}`;
  function effective(c) {
    const t = store.get("trim", {})[trimKey(c)];
    return t ? { ...c, s: t[0], e: t[1] ?? undefined, trimmed: true } : c;
  }
  function play(clip, autoplay = true, openEnd = false) {
    cur = clip;
    const c = effective(clip);
    const box = $("#player"); if (!box) return;
    box.classList.toggle("vertical", !!c.vertical);
    const q = new URLSearchParams({ start: c.s, rel: 0, playsinline: 1, modestbranding: 1 });
    if (c.e && !openEnd) q.set("end", c.e);
    if (autoplay) q.set("autoplay", 1);
    box.innerHTML = `<iframe src="https://www.youtube.com/embed/${c.v}?${q}" title="${esc(c.t)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    const range = c.e && !openEnd ? `${fmt(c.s)} – ${fmt(c.e)}` : (c.s ? `${fmt(c.s)} 起` : "全片");
    $("#now").innerHTML = `${esc(c.t)}<small>${esc(c.src || "")}　${range}${c.trimmed ? "（已自訂）" : ""}</small>`;
    $("#yt").href = `https://www.youtube.com/watch?v=${c.v}${c.s ? "&t=" + c.s + "s" : ""}`;
    $("#ts").value = fmt(c.s); $("#te").value = c.e ? fmt(c.e) : "";
    document.querySelectorAll(".clips button").forEach(b => b.classList.toggle("on", b._clip === clip));
    document.querySelectorAll(".chip, .kp .btn").forEach(b => b.classList.toggle("on", !!clip.point && b.dataset.p === clip.point));
  }
  function playerHTML(clips) {
    return `<div class="block">
      <div id="player" class="player"><div class="ph">點選片段開始播放</div></div>
      <div id="now" class="now"></div>
      <div class="pctl">
        <button class="btn" id="replay">↻ 重播片段</button>
        <button class="btn" id="cont">從這裡連續看</button>
        <a class="btn" id="yt" target="_blank" rel="noopener">在 YouTube 開啟 ↗</a>
      </div>
      <details class="trim"><summary>調整這個片段的起訖時間</summary>
        起 <input id="ts" placeholder="0:00"> 訖 <input id="te" placeholder="到結束">
        <button class="btn" id="tsave">儲存</button> <button class="btn" id="treset">還原</button>
      </details>
      <ul class="clips" id="clips"></ul>
    </div>`;
  }
  function wirePlayer(clips) {
    const ul = $("#clips");
    clips.forEach(c => {
      const li = document.createElement("li"), b = document.createElement("button");
      const e = effective(c);
      b._clip = c;
      b.innerHTML = `<span class="tag">${esc(c.tag || "影片")}</span><span>${esc(c.t)}</span><span class="tm">${e.e ? fmt(e.s) + "–" + fmt(e.e) : (e.s ? fmt(e.s) + " 起" : "全片")}</span><span class="src">${esc(c.src || "")}</span>`;
      b.onclick = () => play(c);
      li.append(b); ul.append(li);
    });
    $("#replay").onclick = () => cur && play(cur);
    $("#cont").onclick = () => cur && play(cur, true, true);
    $("#tsave").onclick = () => {
      if (!cur) return;
      const s = parseT($("#ts").value), eRaw = $("#te").value.trim(), e = eRaw ? parseT(eRaw) : null;
      if (s == null || (eRaw && (e == null || e <= s))) { alert("時間格式請用 分:秒，例如 1:30；訖要大於起。"); return; }
      const t = store.get("trim", {}); t[trimKey(cur)] = [s, e]; store.set("trim", t); play(cur);
    };
    $("#treset").onclick = () => { if (!cur) return; const t = store.get("trim", {}); delete t[trimKey(cur)]; store.set("trim", t); play(cur); };
  }

  /* ---------- 人體圖：3D 為主，載入不了就退回平面圖 ---------- */
  function mountBody(el, opts) {
    el.innerHTML = `<div class="bm-tabs"><button data-t="3d">3D 立體</button><button data-t="2d">平面放大圖</button></div><div></div>`;
    let host = el.lastElementChild, mode;
    const show = t => {
      mode = t; el.querySelectorAll(".bm-tabs button").forEach(b => b.classList.toggle("on", b.dataset.t === t));
      const h = document.createElement("div"); host.replaceWith(h); host = h; // 換掉容器，舊的 3D 畫布會自己收掉
      if (t === "2d") return bodyMap(h, opts);
      if (window.body3dFailed) return show("2d");
      if (!window.bodyMap3D) { h.innerHTML = `<p class="bm-note">3D 模型載入中…</p>`; return; }
      try { bodyMap3D(h, opts); } catch (e) { console.warn("3D 人體圖無法啟動，改用平面圖", e); window.body3dFailed = 1; show("2d"); }
    };
    el.querySelector(".bm-tabs").onclick = e => { const b = e.target.closest("button"); if (b && b.dataset.t !== mode) show(b.dataset.t); };
    const again = () => { if (el.isConnected && mode === "3d") show("3d"); };
    window.addEventListener("body3d-ready", again, { once: true }); window.addEventListener("body3d-failed", again, { once: true });
    show("3d");
  }

  /* ---------- 首頁 ---------- */
  function clockSVG() {
    const R = 150, r = 78, cx = 160, cy = 160, pt = (rad, a) => [cx + rad * Math.sin(a), cy - rad * Math.cos(a)];
    let g = "";
    TIME_ORDER.forEach((id, k) => {
      const m = byId[id], a0 = (k * 30 - 15) * Math.PI / 180, a1 = (k * 30 + 15) * Math.PI / 180, am = k * 30 * Math.PI / 180;
      const [x0, y0] = pt(R, a0), [x1, y1] = pt(R, a1), [x2, y2] = pt(r, a1), [x3, y3] = pt(r, a0), [tx, ty] = pt((R + r) / 2, am);
      g += `<a href="#/m/${id}"><title>${m.name}　${m.time}</title>
        <path d="M${x0} ${y0}A${R} ${R} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r} ${r} 0 0 0 ${x3} ${y3}Z" fill="${m.color}" stroke="var(--bg)" stroke-width="2"/>
        <text x="${tx}" y="${ty - 1}" text-anchor="middle">${m.short.replace("經", "")}</text>
        <text class="tm" x="${tx}" y="${ty + 12}" text-anchor="middle">${m.time.slice(-5)}</text></a>`;
    });
    return `<svg class="clock" viewBox="0 0 320 320" role="img" aria-label="子午流注：十二經脈一天的循行順序">${g}
      <text class="mid" x="160" y="152" text-anchor="middle">子午流注</text>
      <text class="mid2" x="160" y="170" text-anchor="middle">氣血每兩小時輪值一經</text>
      <text class="mid2" x="160" y="184" text-anchor="middle">順時針依序交接 ↻</text></svg>`;
  }
  function home() {
    const done = store.get("done", {});
    const card = m => {
      const n = m.key.filter(k => done[m.id + ":" + k.n]).length;
      return `<a class="mcard" href="#/m/${m.id}" style="--mc:${m.color}">
        <h3>${m.name}</h3>
        <div class="meta">${m.time !== "—" ? m.time + "・" : ""}${m.pts.length} 穴・五行${m.element === "奇經" ? "—" : m.element}</div>
        <p>${m.summary}</p>
        <div class="tagrow" style="margin-top:8px">${m.key.slice(0, 4).map(k => `<span class="tag">${k.n}</span>`).join("")}</div>
        <div class="bar" title="重點穴位已學會 ${n}/${m.key.length}"><i style="width:${n / m.key.length * 100}%"></i></div></a>`;
    };
    const total = MERIDIANS.reduce((a, m) => a + m.pts.length, 0);
    app.innerHTML = `
      <section class="hero">
        <div>
          <h1>經絡學習資料庫</h1>
          <p>十二經脈加任、督二脈，共 ${total} 個穴位。每條經絡整理了循行路線、重點穴位的找法與按法，並把教學影片切到關鍵片段，點了就看、看完就練。</p>
          <ul class="how">
            <li><b>1</b>選一條經絡，先讀「循行路線」，知道它從哪裡走到哪裡。</li>
            <li><b>2</b>點穴位名稱，影片直接跳到那個穴位的位置示範（每段約 7 秒）。</li>
            <li><b>3</b>照「怎麼按」在自己身上找一次，學會就打勾。</li>
          </ul>
        </div>
        ${clockSVG()}
      </section>
      <div class="sec-title"><h2>人體經絡圖</h2><span>可旋轉的 3D 人體：看每條經絡怎麼走、怎麼一條接一條</span></div>
      <div class="block" id="bmap"></div>
      <div class="sec-title"><h2>十二經脈</h2><span>依流注順序：肺 → 大腸 → 胃 → 脾 → 心 → 小腸 → 膀胱 → 腎 → 心包 → 三焦 → 膽 → 肝</span></div>
      <div class="grid">${MERIDIANS.slice(0, 12).map(card).join("")}</div>
      <div class="sec-title"><h2>任督二脈</h2><span>奇經八脈中有自己穴位的兩條，走身體前後正中線</span></div>
      <div class="grid">${MERIDIANS.slice(12).map(card).join("")}</div>
      <div class="sec-title"><h2>第一次按穴位？</h2><span>先看力道、時間與不要按的情況</span></div>
      <a class="mcard" href="#/basics" style="--mc:var(--accent)"><h3>按壓入門：手法、同身寸、注意事項</h3><p>六種基本手法、用自己的手指量穴位，以及孕婦與特殊狀況的禁忌。</p></a>`;
    mountBody($("#bmap"));
  }

  /* ---------- 經絡頁 ---------- */
  function meridian(m, focus) {
    const idx = MERIDIANS.indexOf(m), prev = MERIDIANS[idx - 1], next = MERIDIANS[idx + 1];
    const done = store.get("done", {}), keyNames = new Set(m.key.map(k => k.n));
    app.innerHTML = `
      <div style="--mc:${m.color}">
      <div class="mhead">
        <div class="crumb"><a href="#/">總覽</a> › ${m.short}</div>
        <h1>${m.name}</h1>
        <div class="tagrow">
          ${m.time !== "—" ? `<span class="tag">當令 ${m.time}</span>` : ""}
          <span class="tag">${m.yy}經</span>${m.element !== "奇經" ? `<span class="tag">五行屬${m.element}</span>` : `<span class="tag">奇經八脈</span>`}
          <span class="tag">${m.pts.length} 穴</span><span class="tag">走向：${m.flow}</span><span class="tag">相表裡／相對：${m.pair}</span>
        </div>
        <p>${m.summary}</p>
      </div>
      <div class="layout">
        <div>
          <div class="block"><h2>循行路線 <small>經絡怎麼走</small></h2><ol class="path">${m.path.map(p => `<li>${p}</li>`).join("")}</ol></div>
          <div class="block"><h2>在身上的位置 <small>拖曳旋轉，點穴位看說明</small></h2><div id="bmap"></div></div>
          <div class="block"><h2>重點穴位 <small>先學這 ${m.key.length} 個</small></h2>
            ${m.key.map(k => `<div class="kp">
              <div class="kp-h"><h3>${k.n}</h3><code>${k.c}</code>
                ${k.i >= 0 ? `<button class="btn" data-p="${k.n}">▶ 看位置</button>` : ""}
                <label class="done"><input type="checkbox" data-done="${k.n}" ${done[m.id + ":" + k.n] ? "checked" : ""}>已學會</label></div>
              <dl><dt>怎麼找</dt><dd>${k.loc}</dd><dt>怎麼按</dt><dd>${k.press}</dd><dt>保養</dt><dd>${k.use}</dd></dl></div>`).join("")}
          </div>
          <div class="block"><h2>全部 ${m.pts.length} 穴 <small>依經絡順序，點一下看位置；粗框是重點穴位</small></h2>
            <div class="chips">${m.pts.map((p, i) => `<button class="chip${keyNames.has(p) ? " key" : ""}" data-p="${p}"><span>${p}</span><small>${fmt(m.pointClip(i).s)}</small></button>`).join("")}</div>
          </div>
          <div class="block"><h2>整條經絡的保養</h2><ul class="care">${m.care.map(c => `<li>${c}</li>`).join("")}</ul></div>
          <div class="navrow">
            ${prev ? `<a href="#/m/${prev.id}">← ${prev.short}</a>` : "<span></span>"}
            ${next ? `<a href="#/m/${next.id}">${next.short} →</a>` : `<a href="#/basics">按壓入門 →</a>`}
          </div>
        </div>
        <aside class="side">${playerHTML()}</aside>
      </div></div>`;
    wirePlayer(m.allClips);
    mountBody($("#bmap"), { sel: m.id, onPoint: (mid, p) => {
      if (mid !== m.id) return false; // 別條經絡的穴位：交給預設行為跳到那一頁
      play(m.pointClip(m.pts.indexOf(p)));
      if (window.innerWidth <= 920) $("#player").scrollIntoView({ behavior: "smooth", block: "center" });
    } });
    app.querySelectorAll("[data-p]").forEach(b => b.onclick = () => {
      play(m.pointClip(m.pts.indexOf(b.dataset.p)));
      if (window.innerWidth <= 920) $("#player").scrollIntoView({ behavior: "smooth", block: "center" }); // 手機版播放器在上方，點穴位後捲回去
    });
    app.querySelectorAll("[data-done]").forEach(c => c.onchange = () => {
      const d = store.get("done", {}); const k = m.id + ":" + c.dataset.done;
      if (c.checked) d[k] = 1; else delete d[k]; store.set("done", d);
    });
    const fi = focus ? m.pts.indexOf(focus) : -1;
    if (fi >= 0) { play(m.pointClip(fi), false); const el = app.querySelector(`.chip[data-p="${focus}"]`); el && el.scrollIntoView({ block: "center" }); }
    else play(m.allClips[1] || m.allClips[0], false);
  }

  /* ---------- 入門頁 ---------- */
  function basics() {
    app.innerHTML = `
      <div class="mhead" style="--mc:var(--accent)"><div class="crumb"><a href="#/">總覽</a> › 按壓入門</div><h1>按壓入門</h1>
        <p>穴位按壓是日常保養，目標是「舒服地痠脹」，不是忍痛。先學會量位置、用對手法，再知道什麼時候不要按。</p></div>
      <div class="layout">
        <div>
          <div class="block"><h2>用自己的手量穴位 <small>同身寸</small></h2><figure class="fig"><div class="fig-pic"><img src="img/cun.jpg" alt="同身寸示意：紅線是量的寬度，由左到右為拇指 1 寸、兩指 1.5 寸、三指 2 寸、四指 3 寸" loading="lazy" width="1600" height="900">${MEASURES.map((x, i) => `<button class="fig-hit" data-cun="${i}" aria-label="看 ${x.t} 的量法影片"><span>▶ ${x.t}</span></button>`).join("")}</div><small>點圖上任一隻手，看那一種量法的影片示範。圖是 AI 繪製的示意，量法以影片和下方文字為準。</small></figure>
            <div class="two">${MEASURES.map((x, i) => `<button class="mini tap" data-cun="${i}"><b>${x.t}<i>▶ 看示範</i></b>${x.d}</button>`).join("")}</div>
            <p style="margin:10px 0 0;color:var(--mute);font-size:14.5px">每個人高矮胖瘦不同，所以穴位距離用「自己的」手指寬度來量。找到大概位置後，在附近按壓，最痠脹的那一點通常就是。</p></div>
          <div class="block"><h2>六種基本手法 <small>點「看示範」播放那一種手法</small></h2><div class="two">${METHODS.map((x, i) => `<div class="mini"><b>${x.t}</b>${x.d}<span class="mini-acts">${x.clips.map((c, j) => `<button class="btn" data-mt="${i},${j}">▶ ${c.n}</button>`).join("")}</span></div>`).join("")}</div>
            <p style="margin:10px 0 0;color:var(--mute);font-size:13.5px">示範影片是推拿師在別人身上操作，力道與幅度比自我保養大；自己按時照上面文字的力道就好。</p></div>
          <div class="block"><h2>一次完整的按法</h2><ol class="path" style="--mc:var(--accent)">
            <li>坐穩或躺好，先深呼吸三次，讓肩膀放鬆。</li>
            <li>用同身寸找到大概位置，指腹在附近探一探，找最痠脹的點。</li>
            <li>吐氣時慢慢壓下去，停 3–5 秒；吸氣時慢慢放開。重複 5–10 次，或持續按揉 1–3 分鐘。</li>
            <li>左右兩側都做。做完喝一點溫水。</li></ol></div>
          <div class="block warn"><h2>注意事項</h2><ul class="care">${CAUTIONS.map(c => `<li>${c}</li>`).join("")}</ul></div>
          <div class="block warn"><h2>這些情況請直接就醫</h2><p style="margin:0">${RED_FLAGS}</p></div>
        </div>
        <aside class="side" style="--mc:var(--accent)">${playerHTML()}</aside>
      </div>`;
    wirePlayer(BASIC_CLIPS);
    play(BASIC_CLIPS[0], false);
    const go = c => { play(c); document.querySelectorAll("[data-cun],[data-mt]").forEach(b => b.classList.toggle("on", b._c === c)); if (window.innerWidth <= 920) $("#player").scrollIntoView({ behavior: "smooth", block: "center" }); };
    app.querySelectorAll("[data-cun]").forEach(b => { b._c = MEASURES[+b.dataset.cun].clip; b.onclick = () => go(b._c); });
    app.querySelectorAll("[data-mt]").forEach(b => { const [i, j] = b.dataset.mt.split(","); b._c = METHODS[i].clips[j]; b.onclick = () => go(b._c); });
  }

  /* ---------- 搜尋 ---------- */
  const INDEX = [];
  MERIDIANS.forEach(m => {
    INDEX.push({ label: m.name, sub: `${m.pts.length} 穴`, href: `#/m/${m.id}`, text: m.name + m.short });
    m.pts.forEach(p => INDEX.push({ label: p, sub: m.short, href: `#/m/${m.id}?p=${encodeURIComponent(p)}`, text: p }));
  });
  const q = $("#q"), res = $("#results");
  q.addEventListener("input", () => {
    const v = q.value.trim();
    if (!v) { res.hidden = true; return; }
    const hit = INDEX.filter(x => x.text.includes(v)).slice(0, 30);
    res.innerHTML = hit.length ? hit.map(x => `<a href="${x.href}"><span>${esc(x.label)}</span><small>${esc(x.sub)}</small></a>`).join("") : `<a><span>找不到「${esc(v)}」</span><small>試試繁體穴名</small></a>`;
    res.hidden = false;
  });
  q.addEventListener("keydown", e => { if (e.key === "Enter") { const a = res.querySelector("a[href]"); if (a) location.hash = a.getAttribute("href"); } if (e.key === "Escape") res.hidden = true; });
  document.addEventListener("click", e => { if (!e.target.closest(".search")) res.hidden = true; });

  /* ---------- 路由 ---------- */
  function route() {
    res.hidden = true; q.value = ""; cur = null;
    const [path, qs] = location.hash.replace(/^#/, "").split("?");
    const mm = path.match(/^\/m\/(\w+)/);
    if (mm && byId[mm[1]]) meridian(byId[mm[1]], new URLSearchParams(qs || "").get("p"));
    else if (path === "/basics") basics();
    else home();
    if (!qs) window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  if (location.protocol === "file:") $("#filewarn").hidden = false;
  route();
})();
