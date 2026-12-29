/* 人體經絡圖 — 示意圖資料與互動
   座標系：每個人形寬 200、高約 520，身體中線 x=100；線路只畫在 x>100 這一側，另一側鏡射。
   正面人形在 x=0 起，背面人形在 x=240 起。
   每條經絡由數段折線組成：{ v: "F"|"B", p: [[x, y, "穴名"?], ...] }
   有名字的點把該穴釘在那個位置；兩個釘點之間、清單上夾著的穴位會沿線平均分布。
   這是幫助記憶走向的示意圖，不是取穴用的解剖定位圖。 */
const BODY = {
  dx: { F: 0, B: 240 },
  regions: [
    { id: "f-head", v: "F", name: "頭面", box: [66, 4, 68, 88] },
    { id: "f-trunk", v: "F", name: "胸腹", box: [58, 76, 84, 196] },
    { id: "f-arm", v: "F", name: "手臂內側", box: [134, 84, 64, 232] },
    { id: "f-hand", v: "F", name: "手掌", box: [154, 244, 44, 70], sub: "f-arm" },
    { id: "f-leg", v: "F", name: "腿前側與內側", box: [92, 236, 56, 280] },
    { id: "f-foot", v: "F", name: "足背", box: [98, 452, 48, 62], sub: "f-leg" },
    { id: "b-head", v: "B", name: "後頭與頸", box: [66, 4, 68, 92] },
    { id: "b-trunk", v: "B", name: "肩背與腰", box: [58, 76, 84, 196] },
    { id: "b-arm", v: "B", name: "手臂外側", box: [134, 84, 64, 232] },
    { id: "b-hand", v: "B", name: "手背", box: [154, 244, 44, 70], sub: "b-arm" },
    { id: "b-leg", v: "B", name: "腿後側", box: [92, 236, 56, 280] },
    { id: "b-foot", v: "B", name: "足跟與腳踝", box: [98, 452, 48, 62], sub: "b-leg" }
  ],
  lines: {
    lu: [{ v: "F", p: [[136, 104, "中府"], [137, 97, "雲門"], [157, 128, "天府"], [158, 136, "俠白"], [165, 181, "尺澤"], [168, 208, "孔最"], [173, 246, "列缺"], [174, 250.5, "經渠"], [175, 256, "太淵"], [180, 266, "魚際"], [189.5, 278, "少商"]] }],
    li: [
      { v: "B", p: [[185.5, 302, "商陽"], [183.5, 290, "二間"], [182.5, 284, "三間"], [180, 270, "合谷"], [175, 257, "陽溪"], [173.5, 240, "偏歷"], [172, 226, "溫溜"], [169.5, 206, "下廉"], [168.5, 198, "上廉"], [167.5, 192, "手三里"], [166, 181, "曲池"], [165, 174, "肘髎"], [162.5, 160, "手五里"], [158, 132, "臂臑"], [149, 99, "肩髃"], [137, 90, "巨骨"]] },
      { v: "F", p: [[111, 78, "天鼎"], [110, 72, "扶突"], [103, 51, "口禾髎"], [105, 47, "迎香"]] }
    ],
    st: [
      { v: "F", p: [[108, 38.5, "承泣"], [108, 42, "四白"], [108, 47, "巨髎"], [107, 54, "地倉"], [112, 59, "大迎"], [116, 54, "頰車"], [116.5, 43, "下關"], [114, 19, "頭維"]] },
      { v: "F", nc: 1, p: [[112, 59], [106, 70, "人迎"], [106.5, 75, "水突"], [107, 81, "氣舍"], [118, 85, "缺盆"], [118, 90, "氣戶"], [118, 118, "乳中"], [118, 126, "乳根"], [110, 143.5, "不容"], [110, 196, "天樞"], [110, 246, "氣衝"], [125, 264, "髀關"], [125, 316, "伏兔"], [125.5, 338, "陰市"], [125.5, 346, "梁丘"], [126, 366, "犢鼻"], [126, 384, "足三里"], [125.5, 402, "上巨虛"], [125, 420, "條口"], [124.5, 428, "下巨虛"], [127.5, 420, "豐隆"], [121, 480, "解溪"], [121.5, 489, "衝陽"], [122, 498, "陷谷"], [122, 503, "內庭"], [122, 508, "厲兌"]] }
    ],
    sp: [{ v: "F", p: [[113, 507, "隱白"], [112.6, 502, "大都"], [112.3, 497, "太白"], [112.2, 491, "公孫"], [113, 482, "商丘"], [112.5, 462, "三陰交"], [112, 444, "漏谷"], [111, 408, "地機"], [110.5, 378, "陰陵泉"], [112, 344, "血海"], [110, 300, "箕門"], [117, 247, "衝門"], [119, 240, "府舍"], [121, 209, "腹結"], [121, 196, "大橫"], [121, 170, "腹哀"], [130, 126, "食竇"], [130, 118, "天溪"], [130, 110, "胸鄉"], [130, 103, "周榮"], [135, 142, "大包"]] }],
    ht: [{ v: "F", p: [[139, 118, "極泉"], [152, 162, "青靈"], [155, 181, "少海"], [164.3, 246, "靈道"], [164.7, 249, "通里"], [165, 252, "陰郄"], [165.4, 255.5, "神門"], [170, 272, "少府"], [168.6, 297, "少衝"]] }],
    si: [
      { v: "B", p: [[167.5, 297, "少澤"], [167.5, 283, "前谷"], [166, 276, "後溪"], [164.5, 264, "腕骨"], [164.5, 258, "陽谷"], [165.5, 252, "養老"], [160.5, 222, "支正"], [155, 181, "小海"], [141, 114, "肩貞"], [143, 100, "臑俞"], [130, 116, "天宗"], [131, 100, "秉風"], [121, 99, "曲垣"], [116, 91, "肩外俞"], [111, 88, "肩中俞"]] },
      { v: "F", p: [[113, 72, "天窗"], [115, 62, "天容"], [112, 45, "顴髎"], [119.3, 40, "聽宮"]] }
    ],
    bl: [
      { v: "F", p: [[103.5, 36, "睛明"], [104, 31, "攢竹"], [104, 17.5, "眉衝"], [105.5, 17, "曲差"], [105.5, 15, "五處"], [105.2, 13.8, "承光"], [105, 12.9, "通天"]] },
      { v: "B", p: [[104.5, 15, "絡卻"], [105, 48, "玉枕"], [105, 62, "天柱"], [108, 92, "大杼"], [108, 104, "肺俞"], [108, 140, "膈俞"], [108, 192, "腎俞"], [108, 206, "大腸俞"], [107, 238, "白環俞"]] },
      { v: "B", p: [[104, 216, "上髎"], [103, 234, "下髎"], [102, 246, "會陽"]] },
      { v: "B", p: [[121, 264, "承扶"], [121.5, 312, "殷門"], [129, 352, "浮郄"], [129.5, 362, "委陽"], [122.5, 362, "委中"]] },
      { v: "B", nc: 1, p: [[116, 98, "附分"], [116, 110, "膏肓"], [116, 140, "膈關"], [116, 192, "志室"], [118, 224, "胞肓"], [118, 238, "秩邊"], [121, 262], [122, 330], [122.5, 362]] },
      { v: "B", p: [[122.5, 374, "合陽"], [122, 392, "承筋"], [121.5, 412, "承山"], [126, 428, "飛揚"], [127.5, 458, "跗陽"], [127.5, 480, "崑崙"], [127.5, 489, "僕參"], [130, 485, "申脈"], [131.5, 492, "金門"], [133, 498, "京骨"], [134.5, 503, "束骨"], [135, 506, "足通谷"], [135.5, 508.5, "至陰"]] }
    ],
    ki: [
      { v: "B", p: [[121, 503, "湧泉"], [115, 495, "然谷"], [112.5, 480, "太溪"], [112.2, 485, "大鐘"], [113, 490, "水泉"], [115, 485, "照海"], [112.5, 466, "復溜"], [114.5, 466, "交信"], [113, 436, "築賓"], [112, 363, "陰谷"]] },
      { v: "F", p: [[104, 246, "橫骨"], [104, 196, "肓俞"], [104, 143.5, "幽門"], [108, 126, "步廊"], [108, 90, "俞府"]] }
    ],
    pc: [{ v: "F", p: [[124, 118, "天池"], [150, 124, "天泉"], [160, 181, "曲澤"], [166, 226, "郄門"], [168, 241, "間使"], [168.7, 246, "內關"], [170, 256, "大陵"], [175, 270, "勞宮"], [179, 308, "中衝"]] }],
    te: [
      { v: "B", p: [[174.5, 304, "關衝"], [173.3, 281, "液門"], [173, 272, "中渚"], [170, 257, "陽池"], [168.8, 246, "外關"], [168.3, 241, "支溝"], [166.3, 241, "會宗"], [167.8, 236, "三陽絡"], [165, 214, "四瀆"], [159.5, 175, "天井"], [159, 169, "清冷淵"], [155.5, 146, "消濼"], [152, 124, "臑會"], [147, 103, "肩髎"], [126, 90, "天髎"], [113, 66, "天牖"], [118.5, 50, "翳風"], [119, 44, "瘛脈"], [119.3, 38, "顱息"], [119.3, 32, "角孫"]] },
      { v: "F", p: [[119.3, 36.5, "耳門"], [117.5, 33.5, "耳和髎"], [112, 30.5, "絲竹空"]] }
    ],
    gb: [
      { v: "F", p: [[111.5, 36, "瞳子髎"], [119, 43.5, "聽會"], [116.5, 38.5, "上關"], [115.5, 22, "頷厭"], [117, 25, "懸顱"], [118, 28, "懸釐"], [119, 31, "曲鬢"]] },
      { v: "B", p: [[118, 28, "率谷"], [116, 27, "天衝"], [115.5, 37, "浮白"], [115.5, 45, "頭竅陰"], [115, 53, "完骨"]] },
      { v: "F", p: [[112, 18.5, "本神"], [108.5, 27, "陽白"], [108.5, 18, "頭臨泣"], [108.5, 16, "目窗"], [108.5, 14.6, "正營"], [108.5, 13.8, "承靈"]] },
      { v: "B", p: [[110, 48, "腦空"], [110, 61, "風池"], [124, 86, "肩井"]] },
      { v: "F", p: [[136, 130, "淵腋"], [133, 131, "輒筋"], [118, 141, "日月"], [128, 184, "京門"], [128.5, 197, "帶脈"], [129, 224, "五樞"], [127.5, 230, "維道"], [136, 243, "居髎"]] },
      { v: "B", p: [[133, 252, "環跳"]] },
      { v: "F", p: [[136, 310, "風市"], [136, 326, "中瀆"], [135, 356, "膝陽關"], [134, 376, "陽陵泉"], [131, 424, "陽交"], [133, 424, "外丘"], [129, 442, "光明"], [129, 450, "陽輔"], [128.5, 458, "懸鐘"], [127, 482, "丘墟"], [129, 494, "足臨泣"], [129.3, 499, "地五會"], [129.6, 503, "俠溪"], [130, 507.5, "足竅陰"]] }
    ],
    lr: [{ v: "F", p: [[116, 506, "大敦"], [119, 502, "行間"], [119.5, 495, "太衝"], [117, 481, "中封"], [116, 446, "蠡溝"], [116, 428, "中都"], [114.5, 374, "膝關"], [113, 362, "曲泉"], [112, 326, "陰包"], [108, 274, "足五里"], [108.5, 264, "陰廉"], [109, 251, "急脈"], [127, 180, "章門"], [118, 134, "期門"]] }],
    cv: [{ v: "F", p: [[100, 260, "會陰"], [100, 246, "曲骨"], [100, 226, "關元"], [100, 216, "石門"], [100, 211, "氣海"], [100, 206, "陰交"], [100, 196, "神闕"], [100, 126, "中庭"], [100, 118, "膻中"], [100, 91, "璇璣"], [100, 84, "天突"], [100, 70, "廉泉"], [100, 58, "承漿"]] }],
    gv: [
      { v: "B", p: [[100, 252, "長強"], [100, 240, "腰俞"], [100, 206, "腰陽關"], [100, 192, "命門"], [100, 140, "至陽"], [100, 104, "身柱"], [100, 94, "陶道"], [100, 88, "大椎"], [100, 62, "啞門"], [100, 58, "風府"], [100, 50, "腦戶"], [100, 12.5, "百會"]] },
      { v: "F", p: [[100, 12.6, "前頂"], [100, 14.5, "囟會"], [100, 16.5, "上星"], [100, 18, "神庭"], [100, 47, "素髎"], [100, 50.5, "水溝"], [100, 52.5, "兌端"], [100, 53.5, "齦交"]] }
    ]
  }
};

(function () {
  "use strict";
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const n1 = v => Math.round(v * 10) / 10;

  /* ----- 把穴位排到線上 ----- */
  let LAY = null;
  function layout() {
    if (LAY) return LAY;
    LAY = {};
    MERIDIANS.forEach(m => {
      const order = m.points.split(","), pos = {}, segs = BODY.lines[m.id] || [];
      segs.forEach(s => {
        const L = [0];
        for (let i = 1; i < s.p.length; i++) L[i] = L[i - 1] + Math.hypot(s.p[i][0] - s.p[i - 1][0], s.p[i][1] - s.p[i - 1][1]);
        const at = d => {
          let i = 1; while (i < s.p.length - 1 && L[i] < d) i++;
          const t = L[i] === L[i - 1] ? 0 : (d - L[i - 1]) / (L[i] - L[i - 1]);
          return [s.p[i - 1][0] + (s.p[i][0] - s.p[i - 1][0]) * t, s.p[i - 1][1] + (s.p[i][1] - s.p[i - 1][1]) * t];
        };
        const named = s.p.map((q, i) => q[2] ? i : -1).filter(i => i >= 0);
        named.forEach(i => {
          if (!order.includes(s.p[i][2])) console.warn("人體圖：穴名不在清單", m.short, s.p[i][2]);
          pos[s.p[i][2]] = { v: s.v, x: s.p[i][0], y: s.p[i][1] };
        });
        for (let k = 0; k + 1 < named.length; k++) {
          const a = named[k], b = named[k + 1], ia = order.indexOf(s.p[a][2]), ib = order.indexOf(s.p[b][2]), n = ib - ia;
          if (n < 1) { console.warn("人體圖：穴位順序不對", m.short, s.p[a][2], s.p[b][2]); continue; }
          for (let j = 1; j < n; j++) { const [x, y] = at(L[a] + (L[b] - L[a]) * j / n); pos[order[ia + j]] = { v: s.v, x, y }; }
        }
      });
      order.forEach(p => { if (!pos[p]) console.warn("人體圖：穴位沒有位置", m.short, p); });
      LAY[m.id] = { pos, segs, order, key: new Set(m.key.map(k => k.n)) };
    });
    return LAY;
  }

  window.bodyLayout = layout;

  /* ----- 人形輪廓 ----- */
  function figure(back) {
    const half = `
      <path d="M100,78 L109,78 C116,86 136,88 147,96 L139,120 C136,150 129,172 128,192 C128,212 138,226 139,244 L139,262 L100,262 Z"/>
      <path d="M137,100 L155,98 L168,178 L153,182 Z"/><path d="M153,180 L168,178 L176,255 L164,257 Z"/>
      <path d="M164,256 L177,255 L182,276 L167,280 Z"/>
      <g class="fing"><path d="M179,262 L189,279"/><path d="M181,277 L185,303"/><path d="M177,279 L179,308"/><path d="M173,280 L174,305"/><path d="M169,279 L168,298"/></g>
      <path d="M101,246 L139,240 L136,360 L109,362 Z"/><path d="M109,358 L136,358 L128,478 L112,478 Z"/>
      <path d="M112,476 L128,476 L137,505 L112,509 Z"/>
      <ellipse cx="120.5" cy="40" rx="2.6" ry="5.2"/>`;
    const detail = back
      ? `<path d="M100,66 L100,250"/><path d="M112,100 C122,104 128,116 124,134"/><path d="M88,100 C78,104 72,116 76,134"/><path d="M84,246 C92,256 108,256 116,246"/>`
      : `<path d="M92,31 L97,30.5 M103,30.5 L108,31"/><path d="M92.5,36 L97,36 M103,36 L107.5,36"/><path d="M100,40 L98.5,47 L101.5,47"/><path d="M96,54 L104,54"/>
         <path d="M102,87 L126,90 M98,87 L74,90"/><circle cx="118" cy="118" r=".9"/><circle cx="82" cy="118" r=".9"/><circle cx="100" cy="196" r="1"/>
         <path d="M88,126 C94,131 106,131 112,126"/>`;
    return `<g class="sil"><ellipse cx="100" cy="38" rx="20" ry="26"/><rect x="91" y="56" width="18" height="30"/>${half}<g transform="translate(200,0) scale(-1,1)">${half}</g></g><g class="det">${detail}</g>`;
  }

  const SVG_NS = "http://www.w3.org/2000/svg";
  const FULL = [0, -9, 440, 550]; // 與底圖 img/body2d.jpg（4:5）同一個範圍

  window.bodyMap = function (host, opts = {}) {
    const lay = layout(), byId = Object.fromEntries(MERIDIANS.map(m => [m.id, m]));
    const gx = (v, x) => x + BODY.dx[v];
    let sel = opts.sel || null, reg = null, pick = null, vb = FULL.slice(), anim = 0;

    let lines = "", mirror = "", pts = ""; const P = [];
    MERIDIANS.forEach(m => {
      const L = lay[m.id];
      const poly = L.segs.filter(s => s.p.length > 1).map(s => ({ v: s.v, d: s.p.map(q => `${n1(gx(s.v, q[0]))},${n1(q[1])}`).join(" "), dm: s.p.map(q => `${n1(gx(s.v, 200 - q[0]))},${n1(q[1])}`).join(" ") }));
      lines += `<g class="ml" data-m="${m.id}" style="--c:${m.color}"><title>${m.name}</title>${poly.map(p => `<polyline class="hit" points="${p.d}"/><polyline class="ln" points="${p.d}"/>`).join("")}</g>`;
      if (m.id !== "cv" && m.id !== "gv") mirror += `<g data-m="${m.id}" style="--c:${m.color}">${poly.map(p => `<polyline points="${p.dm}"/>`).join("")}</g>`;
      L.order.forEach(p => {
        const q = L.pos[p]; if (!q) return;
        const x = n1(gx(q.v, q.x)), y = n1(q.y); P.push({ m: m.id, p, x: +x, y: +y });
        pts += `<g class="pt${L.key.has(p) ? " key" : ""}" data-m="${m.id}" data-p="${p}" style="--c:${m.color}"><title>${p}（${m.short}）</title><circle class="hit" cx="${x}" cy="${y}"/><circle class="dot" cx="${x}" cy="${y}"/><text x="${x}" y="${y}">${p}</text></g>`;
      });
    });

    host.classList.add("bmap");
    host.innerHTML = `
      <div class="bm-stage">
        <svg viewBox="${FULL.join(" ")}" role="img" aria-label="人體經絡示意圖，正面與背面">
          <g class="old">${"<g>" + figure(false) + "</g><g transform=\"translate(240,0)\">" + figure(true) + "</g>"}</g><image class="bm-art" href="img/body2d.jpg" x="0" y="-9" width="440" height="550" preserveAspectRatio="none"/>
          <text class="cap" x="100" y="530" text-anchor="middle">正面</text><text class="cap" x="340" y="530" text-anchor="middle">背面</text>
          <g class="mirror">${mirror}</g><g class="lines">${lines}</g><g class="pts">${pts}</g>
        </svg>
        <button class="btn bm-back" hidden>← 回全身</button>
        <div class="bm-zoom"><button data-z="in" aria-label="放大">＋</button><button data-z="out" aria-label="縮小">－</button><button data-z="reset">⟲ 還原</button></div>
      </div>
      <div class="bm-panel"></div>`;
    const svg = host.querySelector("svg"), panel = host.querySelector(".bm-panel"), backBtn = host.querySelector(".bm-back");

    /* ----- 視野：可自由縮放、拖曳；線寬、點、字級跟著倍率走 ----- */
    const AR = FULL[2] / FULL[3], cl = (v, a, b) => Math.min(b, Math.max(a, v));
    const clampBox = b => { let [x, y, w] = b; w = cl(w, 58, FULL[2]); const h = w / AR; return [cl(x, FULL[0], FULL[0] + FULL[2] - w), cl(y, FULL[1], FULL[1] + FULL[3] - h), w, h]; };
    const fit = b => { let [x, y, w, h] = b; if (w / h > AR) { const nh = w / AR; y -= (nh - h) / 2; h = nh; } else { const nw = h * AR; x -= (nw - w) / 2; w = nw; } return clampBox([x, y, w, h]); };
    const dots = [...svg.querySelectorAll(".pt .dot")], hits = [...svg.querySelectorAll(".pt .hit")], texts = [...svg.querySelectorAll(".pt text")];
    let sized = 0;
    function paint() {
      svg.setAttribute("viewBox", vb.map(n1).join(" "));
      const w = vb[2];
      svg.classList.toggle("zoomed", w < FULL[2] * .8); svg.classList.toggle("deep", w < 125); backBtn.hidden = w > FULL[2] - 1;
      if (Math.abs(w - sized) / w < .04) return; sized = w;
      svg.style.setProperty("--lw", cl(w / 130, .4, 1.5)); svg.style.setProperty("--fs", cl(w / 34, 2.2, 9) + "px");
      const r = cl(w / 140, .5, 1.5);
      dots.forEach(c => c.setAttribute("r", r)); hits.forEach(c => c.setAttribute("r", r * 2.6));
      texts.forEach(t => { t.setAttribute("dx", r * 1.5); t.setAttribute("dy", r * .8); });
    }
    function setView(box, ms = 380) {
      box = clampBox(box); const from = vb.slice(), t0 = performance.now(); cancelAnimationFrame(anim);
      const step = now => {
        const k = ms ? Math.min(1, (now - t0) / ms) : 1, e = 1 - Math.pow(1 - k, 3);
        vb = from.map((a, i) => a + (box[i] - a) * e); paint();
        if (k < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
    }
    const toSvg = (x, y) => new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse());
    function zoomAt(cx, cy, nw, ms) { // 以畫面上的 (cx, cy) 為中心縮放
      const c = toSvg(cx, cy); nw = cl(nw, 58, FULL[2]); const k = nw / vb[2];
      const box = clampBox([c.x - (c.x - vb[0]) * k, c.y - (c.y - vb[1]) * k, nw]);
      if (ms) return setView(box, ms);
      cancelAnimationFrame(anim); vb = box; paint();
    }
    const zoomMid = (f, ms) => { const r = svg.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, vb[2] * f, ms); };
    const regBox = r => { const [x, y, w, h] = r.box; return [x + BODY.dx[r.v], y, w, h]; };
    const inReg = (r, q) => q.v === r.v && q.x >= r.box[0] && q.x <= r.box[0] + r.box[2] && q.y >= r.box[1] && q.y <= r.box[1] + r.box[3];
    const regPoints = r => MERIDIANS.map(m => ({ m, ps: lay[m.id].order.filter(p => lay[m.id].pos[p] && inReg(r, lay[m.id].pos[p])) })).filter(x => x.ps.length);

    function go(r) {
      reg = r;
      setView(r ? fit(regBox(r)) : FULL);
      render();
    }
    function render() {
      svg.classList.toggle("hassel", !!sel);
      svg.querySelectorAll("[data-m]").forEach(g => g.classList.toggle("on", g.dataset.m === sel));
      svg.querySelectorAll(".pt").forEach(g => g.classList.toggle("pick", !!pick && g.dataset.m === pick.m && g.dataset.p === pick.p));
      const chipsOf = (m, ps) => ps.map(p => `<button class="bchip${lay[m.id].key.has(p) ? " key" : ""}${pick && pick.m === m.id && pick.p === p ? " on" : ""}" data-m="${m.id}" data-p="${p}" style="--mc:${m.color}">${p}</button>`).join("");
      let h = "";
      if (pick) {
        const m = byId[pick.m], k = m.key.find(x => x.n === pick.p);
        h += `<div class="bm-card" style="--mc:${m.color}"><div class="bm-card-h"><h3>${pick.p}</h3>${k ? `<code>${k.c}</code>` : ""}<span class="tag">${m.name}</span></div>
          ${k ? `<dl><dt>怎麼找</dt><dd>${k.loc}</dd><dt>怎麼按</dt><dd>${k.press}</dd><dt>保養</dt><dd>${k.use}</dd></dl>` : `<p>這個穴位沒有列入重點穴位，位置請看影片示範。</p>`}
          <button class="btn" data-play="1">▶ 看位置影片</button></div>`;
      }
      if (reg) {
        const list = regPoints(reg).sort((a, b) => (b.m.id === sel) - (a.m.id === sel));
        const other = BODY.regions.find(r => r.id === (reg.v === "F" ? "b-" : "f-") + reg.id.slice(2));
        const subs = BODY.regions.filter(r => r.sub === reg.id), up = BODY.regions.find(r => r.id === reg.sub);
        h += `<div class="bm-h"><h3>${reg.v === "F" ? "正面" : "背面"}・${reg.name}</h3><span>${list.length} 條經絡經過，共 ${list.reduce((a, x) => a + x.ps.length, 0)} 穴</span></div>
          <div class="bm-nav">${up ? `<button class="btn" data-reg="${up.id}">← ${up.name}</button>` : ""}${subs.map(r => `<button class="btn" data-reg="${r.id}">再放大：${r.name}</button>`).join("")}${other ? `<button class="btn" data-reg="${other.id}">換看${other.v === "F" ? "正面" : "背面"}：${other.name}</button>` : ""}</div>
          ${list.map(({ m, ps }) => `<div class="bm-m${m.id === sel ? " on" : ""}" style="--mc:${m.color}">
            <div class="bm-m-h"><button class="bm-name" data-sel="${m.id}"><i></i>${m.name}</button><small>${ps[0]}${ps.length > 1 ? " → " + ps[ps.length - 1] : ""}・${ps.length} 穴</small><a href="#/m/${m.id}">整條 ›</a></div>
            <div class="bm-chips">${chipsOf(m, ps)}</div></div>`).join("")}`;
      } else {
        h += `<div class="bm-h"><h3>人體經絡圖</h3><span>點部位放大・滾輪或兩指縮放・拖曳移動・點穴位看說明</span></div>
          <div class="bm-legend">${MERIDIANS.map(m => `<button class="bm-name${m.id === sel ? " on" : ""}" data-sel="${m.id}" style="--mc:${m.color}"><i></i>${m.short}</button>`).join("")}</div>
          ${sel ? `<div class="bm-m on" style="--mc:${byId[sel].color}"><div class="bm-m-h"><b>${byId[sel].name}</b><small>${byId[sel].flow}</small><a href="#/m/${sel}">整條 ›</a></div><p>${byId[sel].summary}</p>
            <div class="bm-nav">${BODY.regions.filter(r => !r.sub && lay[sel].order.some(p => lay[sel].pos[p] && inReg(r, lay[sel].pos[p]))).map(r => `<button class="btn" data-reg="${r.id}">${r.v === "F" ? "正面" : "背面"}・${r.name}</button>`).join("")}</div></div>` : ""}
          <div class="bm-h" style="margin-top:14px"><h3>直接選部位</h3></div>
          <div class="bm-nav" style="--mc:var(--accent)">${BODY.regions.map(r => `<button class="btn" data-reg="${r.id}">${r.v === "F" ? "正面" : "背面"}・${r.name}</button>`).join("")}</div>`;
      }
      h += `<p class="bm-note">示意圖：線路與穴位是幫助記憶走向的相對位置，只畫身體一側（另一側對稱）。實際取穴請看影片與「怎麼找」的說明。</p>`;
      panel.innerHTML = h;
    }
    function choose(mid, p, fromMap) {
      sel = mid; pick = { m: mid, p };
      const q = lay[mid].pos[p], x = q.x + BODY.dx[q.v];
      const inView = x > vb[0] + vb[2] * .06 && x < vb[0] + vb[2] * .94 && q.y > vb[1] + vb[3] * .06 && q.y < vb[1] + vb[3] * .94;
      if (!fromMap && !(inView && vb[2] <= 260)) { // 從右邊清單點的：畫面上看不到或太小才移動視野；在圖上直接點的不動
        if (vb[2] > 260) {
          const cands = BODY.regions.filter(r => inReg(r, q)).sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3]);
          if (cands[0]) return go(cands[0]);
        }
        setView([x - vb[2] / 2, q.y - vb[3] / 2, vb[2]]);
      }
      render();
    }

    /* ----- 點選：找離點擊位置最近的穴位，不靠剛好點中那顆小圓點 ----- */
    const coarse = matchMedia("(pointer: coarse)").matches;
    function nearest(e) {
      const c = toSvg(e.clientX, e.clientY), k = 1 / svg.getScreenCTM().a, tol = (coarse ? 24 : 15) * k, all = svg.classList.contains("zoomed");
      let best = null, bd = 1e9;
      for (const q of P) {
        if (!all && q.m !== sel) continue;
        let d = Math.hypot(q.x - c.x, q.y - c.y); if (sel && q.m !== sel) d *= 1.9; // 已選的經絡優先
        if (d < bd) { bd = d; best = q; }
      }
      return bd < tol ? best : null;
    }

    /* ----- 拖曳、兩指縮放、滾輪 ----- */
    const ptrs = new Map(); let moved = 0, start = null, pd = 0, active = false;
    svg.addEventListener("pointerdown", e => {
      active = true; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 1) { moved = 0; start = { x: e.clientX, y: e.clientY, vb: vb.slice() }; }
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pd = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99; }
    });
    svg.addEventListener("pointermove", e => {
      if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pd && d) zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, vb[2] * pd / d); pd = d; return;
      }
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y; moved = Math.max(moved, Math.hypot(dx, dy));
      if (moved > 6 && vb[2] < FULL[2] - 1) {
        cancelAnimationFrame(anim); const k = start.vb[2] / (vb[2] * svg.getScreenCTM().a);
        vb = clampBox([start.vb[0] - dx * k, start.vb[1] - dy * k, start.vb[2]]); paint(); svg.classList.add("drag");
      }
    });
    const up = e => { ptrs.delete(e.pointerId); pd = 0; svg.classList.remove("drag"); start = ptrs.size === 1 ? { x: [...ptrs.values()][0][0], y: [...ptrs.values()][0][1], vb: vb.slice() } : null; };
    svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
    svg.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") { active = false; up(e); } });
    svg.addEventListener("wheel", e => { // ⌘/Ctrl＋滾輪或觸控板兩指開合一律縮放；一般滾輪要先在圖上按過才縮放，免得捲頁面時被卡住
      if (!(e.ctrlKey || e.metaKey || active)) return;
      e.preventDefault(); zoomAt(e.clientX, e.clientY, vb[2] * Math.exp(e.deltaY * (e.ctrlKey ? .012 : .0018)));
    }, { passive: false });
    let g0 = 0; // Safari 觸控板
    svg.addEventListener("gesturestart", e => { e.preventDefault(); g0 = vb[2]; });
    svg.addEventListener("gesturechange", e => { e.preventDefault(); if (g0) zoomAt(e.clientX, e.clientY, g0 / e.scale); });
    svg.addEventListener("dblclick", e => { if (nearest(e)) return; e.preventDefault(); zoomAt(e.clientX, e.clientY, vb[2] * .5, 300); });
    host.querySelector(".bm-zoom").addEventListener("click", e => {
      const z = e.target.closest("button")?.dataset.z; if (!z) return;
      if (z === "reset") { pick = null; if (!opts.sel) sel = null; return go(null); }
      zoomMid(z === "in" ? .6 : 1.65, 260);
    });

    svg.addEventListener("click", e => {
      if (moved > 6) return;
      const q = nearest(e);
      if (q) return choose(q.m, q.p, true);
      const ml = e.target.closest(".ml");
      if (ml) { if (sel !== ml.dataset.m) pick = null; sel = ml.dataset.m; return render(); }
      if (vb[2] > FULL[2] - 1) { // 全身視角：點部位就放大到那一區
        const c = toSvg(e.clientX, e.clientY);
        const v = c.x < 220 ? "F" : "B"; let x = c.x - BODY.dx[v]; if (x < 100) x = 200 - x; // 點到另一側就對應到有畫線的這一側
        const cands = BODY.regions.filter(r => inReg(r, { v, x, y: c.y })).sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3]);
        if (cands[0]) return go(cands[0]);
      } else if (pick) pick = null; // 放大後點空白：只取消選取，不移動畫面
      render();
    });
    backBtn.onclick = () => go(null);
    panel.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.reg) return go(BODY.regions.find(r => r.id === b.dataset.reg));
      if (b.dataset.sel) { sel = sel === b.dataset.sel && !opts.sel ? null : b.dataset.sel; if (pick && pick.m !== sel) pick = null; return render(); }
      if (b.dataset.p) return choose(b.dataset.m, b.dataset.p);
      if (b.dataset.play && pick) { if (!opts.onPoint || opts.onPoint(pick.m, pick.p) === false) location.hash = `#/m/${pick.m}?p=${encodeURIComponent(pick.p)}`; }
    });
    vb = FULL.slice(); paint(); render();
  };
})();
