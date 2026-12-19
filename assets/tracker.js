/* =====================================================================
 * BSAAC 追蹤引擎：MediaPipe Face Landmarker（頭控 + 眼控）
 * ---------------------------------------------------------------------
 *  - 頭控：鼻尖相對臉部框的「比例」計算轉頭角度（不受遠近、平移影響），
 *          5 點活動範圍校準（中、左、右、上、下），左右/上下可不對稱，
 *          適合頸部活動受限的使用者。
 *  - 眼控：虹膜（refine iris）相對眼角位置 + 眼瞼開合 + 模型 blendshape
 *          + 頭部姿態補償，9 點校準後以 Ridge 迴歸建模，另有 5 點驗證。
 *  - 防手抖：One Euro Filter（慢動作強力平滑、快動作低延遲）。
 *  - 選取：停留選取（含磁吸、遲滯、離開寬限）、張嘴選取、長眨眼選取。
 * ===================================================================== */
(function () {
  'use strict';

  const MP_VERSION = '0.10.14';
  const MP_SOURCES = [
    { bundle: './vendor/mediapipe/vision_bundle.mjs', wasm: './vendor/mediapipe/wasm', model: './vendor/mediapipe/face_landmarker.task' },
    { bundle: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/vision_bundle.mjs`,
      wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`,
      model: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task' }
  ];

  /* ---------------- One Euro Filter ---------------- */
  class LowPass {
    constructor() { this.y = null; }
    filter(x, a) { this.y = this.y === null ? x : a * x + (1 - a) * this.y; return this.y; }
    reset() { this.y = null; }
  }
  class OneEuro {
    constructor(minCutoff = 1, beta = 0.01, dCutoff = 1) {
      this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff;
      this.x = new LowPass(); this.dx = new LowPass(); this.t = null;
    }
    alpha(cutoff, dt) { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); }
    filter(v, tMs) {
      if (this.t === null) { this.t = tMs; this.dx.filter(0, 1); return this.x.filter(v, 1); }
      const dt = Math.max(1e-3, (tMs - this.t) / 1000); this.t = tMs;
      const prev = this.x.y;
      const edx = this.dx.filter((v - prev) / dt, this.alpha(this.dCutoff, dt));
      const cutoff = this.minCutoff + this.beta * Math.abs(edx);
      return this.x.filter(v, this.alpha(cutoff, dt));
    }
    reset() { this.x.reset(); this.dx.reset(); this.t = null; }
  }

  /* ---------------- 小工具 ---------------- */
  const median = arr => { const s = [...arr].sort((a, b) => a - b); const m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // 解線性方程 (Gauss-Jordan)
  function solve(A, b) {
    const n = A.length, M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      [M[c], M[p]] = [M[p], M[c]];
      const d = M[c][c] || 1e-9;
      for (let k = c; k <= n; k++) M[c][k] /= d;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
    }
    return M.map(r => r[n]);
  }
  // Ridge 迴歸（特徵已標準化，bias 不懲罰）
  function ridge(X, y, lambda) {
    const d = X[0].length, A = Array.from({ length: d }, () => new Array(d).fill(0)), b = new Array(d).fill(0);
    for (let i = 0; i < X.length; i++) {
      const xi = X[i];
      for (let j = 0; j < d; j++) { b[j] += xi[j] * y[i]; for (let k = 0; k < d; k++) A[j][k] += xi[j] * xi[k]; }
    }
    for (let j = 1; j < d; j++) A[j][j] += lambda;
    return solve(A, b);
  }

  /* ---------------- 特徵擷取 ---------------- */
  // MediaPipe 臉部網格索引
  const L = {
    nose: 1, faceL: 234, faceR: 454, forehead: 10, chin: 152,
    rEyeOut: 33, rEyeIn: 133, rUp: 159, rDown: 145, rIris: 468,
    lEyeIn: 362, lEyeOut: 263, lUp: 386, lDown: 374, lIris: 473
  };

  function headFeatures(lm) {
    const fl = lm[L.faceL], fr = lm[L.faceR], ft = lm[L.forehead], ch = lm[L.chin], n = lm[L.nose];
    const fw = dist(fl, fr) || 1e-6, fh = dist(ft, ch) || 1e-6;
    const cx = (fl.x + fr.x) / 2, cy = (ft.y + ch.y) / 2;
    // 影像未鏡像：使用者向右轉 → 鼻尖在影像中往左 → 取負號讓「向右」為正
    return { yaw: -(n.x - cx) / fw, pitch: (n.y - cy) / fh, faceW: fw, cx, cy };
  }

  function eyeRatio(lm, aIdx, bIdx, upIdx, downIdx, irisIdx) {
    const a = lm[aIdx], b = lm[bIdx], up = lm[upIdx], dn = lm[downIdx], ir = lm[irisIdx];
    const ux = b.x - a.x, uy = b.y - a.y, w2 = ux * ux + uy * uy || 1e-9, w = Math.sqrt(w2);
    const h = ((ir.x - a.x) * ux + (ir.y - a.y) * uy) / w2;            // 0..1 沿眼角連線
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const v = ((ir.x - mx) * -uy + (ir.y - my) * ux) / w2;              // 垂直偏移（以眼寬正規化）
    const open = dist(up, dn) / w;                                     // 眼瞼開合（向下看時變小）
    return { h, v, open };
  }

  function blend(bs, name) { const c = bs && bs.find(x => x.categoryName === name); return c ? c.score : 0; }

  function eyeFeatures(lm, bs, head) {
    // 右眼（影像左側）：外眼角 33 → 內眼角 133；左眼：內眼角 362 → 外眼角 263。兩者方向一致（影像左→右）
    const r = eyeRatio(lm, L.rEyeOut, L.rEyeIn, L.rUp, L.rDown, L.rIris);
    const l = eyeRatio(lm, L.lEyeIn, L.lEyeOut, L.lUp, L.lDown, L.lIris);
    const ex = (r.h + l.h) / 2, ey = (r.v + l.v) / 2, open = (r.open + l.open) / 2;
    const lookH = ((blend(bs, 'eyeLookInLeft') - blend(bs, 'eyeLookOutLeft')) + (blend(bs, 'eyeLookOutRight') - blend(bs, 'eyeLookInRight'))) / 2;
    const lookV = (blend(bs, 'eyeLookUpLeft') + blend(bs, 'eyeLookUpRight') - blend(bs, 'eyeLookDownLeft') - blend(bs, 'eyeLookDownRight')) / 2;
    return [ex, ey, open, lookH, lookV, head.yaw, head.pitch, ex * ex, ey * ey, ex * ey, ex * head.yaw, ey * head.pitch];
  }

  /* =====================================================================
   * Tracker
   * ===================================================================== */
  const Tracker = {
    mode: 'off',                 // 'off' | 'head' | 'eye'
    ready: false,
    landmarker: null,
    video: null, stream: null,
    raf: 0, lastVideoTime: -1,
    faceVisible: false, lastFaceAt: 0,
    raw: null,                   // 最新原始資料 { head, eyeF, blink, jaw, t }
    cursor: { x: innerWidth / 2, y: innerHeight / 2, visible: false },
    fx: new OneEuro(), fy: new OneEuro(),
    listeners: {},
    calibrating: false,
    settings: null,              // 由 app.js 注入（引用同一物件）
    calib: { head: null, eye: null },

    on(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
    emit(ev, d) { (this.listeners[ev] || []).forEach(f => f(d)); },

    applyFilterSettings() {
      const s = this.settings;
      // 平滑程度 1~10：數值越大越穩（minCutoff 越低）
      const k = clamp(s.smoothing, 1, 10);
      const minCut = this.mode === 'eye' ? 1.6 / k : 2.4 / k;
      const beta = this.mode === 'eye' ? 0.004 : 0.006;
      [this.fx, this.fy].forEach(f => { f.minCutoff = minCut; f.beta = beta; f.dCutoff = 1; });
    },

    async loadModel(onStatus) {
      if (this.landmarker) return true;
      let lastErr = null;
      for (const src of MP_SOURCES) {
        try {
          onStatus && onStatus(src.bundle.startsWith('http') ? '從網路下載 AI 模型中…' : '載入本機 AI 模型中…');
          const vision = await import(new URL(src.bundle, document.baseURI).href);   // 以網頁位置為準，才找得到內建的離線模型
          const fileset = await vision.FilesetResolver.forVisionTasks(src.wasm);
          const opts = (delegate) => ({
            baseOptions: { modelAssetPath: src.model, delegate },
            runningMode: 'VIDEO', numFaces: 1,
            outputFaceBlendshapes: true, outputFacialTransformationMatrixes: false,
            minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5
          });
          try { this.landmarker = await vision.FaceLandmarker.createFromOptions(fileset, opts('GPU')); }
          catch (e) { console.warn('GPU 模式失敗，改用 CPU', e); this.landmarker = await vision.FaceLandmarker.createFromOptions(fileset, opts('CPU')); }
          console.info('MediaPipe 載入來源：', src.bundle);
          return true;
        } catch (e) { lastErr = e; console.warn('MediaPipe 來源失敗：', src.bundle, e); }
      }
      throw lastErr || new Error('無法載入 MediaPipe');
    },

    async startCamera() {
      if (this.stream) return;
      this.video = document.getElementById('cam-video');
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: 'user' }, audio: false
      });
      this.video.srcObject = this.stream;
      await this.video.play();
    },

    stopCamera() {
      if (this.stream) this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
      if (this.video) this.video.srcObject = null;
    },

    async start(mode, onStatus) {
      this.stop(true);
      this.mode = mode;
      this.applyFilterSettings();
      await this.loadModel(onStatus);
      onStatus && onStatus('開啟攝影機中…');
      await this.startCamera();
      this.ready = true;
      this.fx.reset(); this.fy.reset();
      this.loop();
      this.emit('started', mode);
    },

    stop(keepMode) {
      cancelAnimationFrame(this.raf); this.raf = 0;
      this.stopCamera();
      this.ready = false; this.faceVisible = false; this.raw = null;
      this.cursor.visible = false;
      if (!keepMode) this.mode = 'off';
      this.emit('stopped');
    },

    loop() {
      const step = () => {
        this.raf = requestAnimationFrame(step);
        const v = this.video;
        if (!v || v.readyState < 2 || !this.landmarker) return;
        if (v.currentTime === this.lastVideoTime) return;
        this.lastVideoTime = v.currentTime;
        const now = performance.now();
        let res;
        try { res = this.landmarker.detectForVideo(v, now); } catch (e) { console.warn(e); return; }
        const lm = res.faceLandmarks && res.faceLandmarks[0];
        if (!lm) {
          if (this.faceVisible && now - this.lastFaceAt > 700) { this.faceVisible = false; this.emit('face', false); }
          return;
        }
        this.lastFaceAt = now;
        if (!this.faceVisible) { this.faceVisible = true; this.emit('face', true); }
        const bs = res.faceBlendshapes && res.faceBlendshapes[0] && res.faceBlendshapes[0].categories;
        const head = headFeatures(lm);
        const blink = (blend(bs, 'eyeBlinkLeft') + blend(bs, 'eyeBlinkRight')) / 2;
        const jaw = blend(bs, 'jawOpen');
        const eyeF = lm.length > 473 ? eyeFeatures(lm, bs, head) : null;
        this.raw = { head, eyeF, blink, jaw, t: now, faceW: head.faceW, cx: head.cx, cy: head.cy };
        this.emit('frame', this.raw);
        if (this.calibrating) return;
        this.updateCursor(now);
      };
      this.raf = requestAnimationFrame(step);
    },

    /* ---------- 由原始特徵推算螢幕座標 ---------- */
    mapHead(h) {
      const s = this.settings, c = this.calib.head || DEFAULT_HEAD;
      const axis = (val, ctr, neg, pos) => {
        const d = val - ctr;
        const span = d >= 0 ? (pos - ctr) : (ctr - neg);
        return span > 1e-4 ? d / span : 0;
      };
      let nx = axis(h.yaw, c.cx, c.left, c.right);
      let ny = axis(h.pitch, c.cy, c.up, c.down);
      // 死區：中心附近微小晃動不移動
      const dz = s.deadzone / 100;
      const dzf = v => Math.sign(v) * Math.max(0, (Math.abs(v) - dz) / (1 - dz));
      nx = dzf(nx) * s.gainX; ny = dzf(ny) * s.gainY;
      const m = 0.04; // 邊界保留
      return { x: innerWidth * (0.5 + nx * (0.5 - m)), y: innerHeight * (0.5 + ny * (0.5 - m)) };
    },

    mapEye(f) {
      const c = this.calib.eye;
      if (!c) return null;
      const z = [1, ...f.map((v, i) => (v - c.mu[i]) / c.sd[i])];
      let x = 0, y = 0;
      for (let i = 0; i < z.length; i++) { x += z[i] * c.bx[i]; y += z[i] * c.by[i]; }
      // 校準時記錄的是螢幕比例 → 換回像素，加上快速修正偏移
      return { x: (x + (c.offX || 0)) * innerWidth, y: (y + (c.offY || 0)) * innerHeight };
    },

    updateCursor(now) {
      const r = this.raw; if (!r) return;
      let p = null;
      if (this.mode === 'head') p = this.mapHead(r.head);
      else if (this.mode === 'eye') {
        if (r.blink > 0.42) return;          // 眨眼時凍結游標，避免下跳
        if (r.eyeF) p = this.mapEye(r.eyeF);
      }
      if (!p) return;
      const x = clamp(this.fx.filter(p.x, now), 0, innerWidth - 1);
      const y = clamp(this.fy.filter(p.y, now), 0, innerHeight - 1);
      this.cursor.x = x; this.cursor.y = y; this.cursor.visible = true;
      this.emit('cursor', { x, y, blink: r.blink, jaw: r.jaw, t: now });
    },

    /* ---------- 擷取一段時間的樣本 ---------- */
    async collect(ms, filterFn) {
      const out = []; const t0 = performance.now(); let lastT = -1;
      while (performance.now() - t0 < ms) {
        await sleep(16);
        const r = this.raw;
        if (r && r.t !== lastT && performance.now() - r.t < 200) { lastT = r.t; if (!filterFn || filterFn(r)) out.push(r); }
      }
      return out;
    },

    /* ---------- 頭控校準：中、左、右、上、下 ---------- */
    async calibrateHead(ui) {
      this.calibrating = true;
      try {
        const steps = [
          { k: 'center', x: .5, y: .5, msg: '請放鬆，臉朝向螢幕中央的圓點' },
          { k: 'left', x: .06, y: .5, msg: '請「舒服地」把頭轉向左邊的圓點（不用勉強）' },
          { k: 'right', x: .94, y: .5, msg: '請把頭轉向右邊的圓點' },
          { k: 'up', x: .5, y: .08, msg: '請把頭稍微抬起，看向上方的圓點' },
          { k: 'down', x: .5, y: .92, msg: '請把頭稍微低下，看向下方的圓點' },
          { k: 'center2', x: .5, y: .5, msg: '最後，請再回到中央' }
        ];
        const res = {};
        for (const st of steps) {
          if (ui.cancelled()) return null;
          ui.show(st.x, st.y, st.msg);
          await ui.countdown(1300);
          if (ui.cancelled()) return null;
          const samples = await this.collect(1100);
          if (samples.length < 8) { ui.warn('偵測不到臉部，請面向鏡頭再試一次'); return null; }
          res[st.k] = { yaw: median(samples.map(s => s.head.yaw)), pitch: median(samples.map(s => s.head.pitch)) };
          ui.done();
        }
        const cx = (res.center.yaw + res.center2.yaw) / 2, cy = (res.center.pitch + res.center2.pitch) / 2;
        const c = { cx, cy, left: res.left.yaw, right: res.right.yaw, up: res.up.pitch, down: res.down.pitch, at: Date.now() };
        // 合理性檢查：活動範圍太小 → 給最小值，避免游標暴衝
        const minSpan = 0.025;
        if (c.right - cx < minSpan) c.right = cx + minSpan; if (cx - c.left < minSpan) c.left = cx - minSpan;
        if (c.down - cy < minSpan * .7) c.down = cy + minSpan * .7; if (cy - c.up < minSpan * .7) c.up = cy - minSpan * .7;
        this.calib.head = c;
        this.fx.reset(); this.fy.reset();
        return c;
      } finally { this.calibrating = false; }
    },

    /* 頭控：重新置中（只更新中心點） */
    async recenterHead() {
      const s = await this.collect(700);
      if (s.length < 5) return false;
      const c = this.calib.head || { ...DEFAULT_HEAD };
      const ny = median(s.map(v => v.head.yaw)), np = median(s.map(v => v.head.pitch));
      const dx = ny - c.cx, dy = np - c.cy;
      this.calib.head = { ...c, cx: ny, cy: np, left: c.left + dx, right: c.right + dx, up: c.up + dy, down: c.down + dy };
      this.fx.reset(); this.fy.reset();
      return true;
    },

    /* ---------- 眼控校準：9 點 + 5 點驗證 ---------- */
    async calibrateEye(ui) {
      this.calibrating = true;
      try {
        const pts = [];
        const grid = [0.08, 0.5, 0.92];
        const order = [[1, 1], [0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]];
        for (const [i, j] of order) pts.push({ x: grid[i], y: grid[j] });
        const X = [], Y = [];
        let n = 0;
        for (const p of pts) {
          if (ui.cancelled()) return null;
          n++;
          ui.show(p.x, p.y, `請「只用眼睛」盯著圓點中心（${n}/9），頭盡量不動`);
          await ui.countdown(900);
          if (ui.cancelled()) return null;
          const s = await this.collect(1300, r => r.blink < 0.38 && r.eyeF);
          if (s.length < 10) { ui.warn('這一點沒有收到足夠資料（可能眨眼或臉部離開），請再試一次'); return null; }
          // 去除離群值：以中位數為中心，保留最近的 70%
          const feats = s.map(r => r.eyeF);
          const med = feats[0].map((_, k) => median(feats.map(f => f[k])));
          const scored = feats.map(f => ({ f, d: f.reduce((a, v, k) => a + Math.abs(v - med[k]), 0) })).sort((a, b) => a.d - b.d);
          scored.slice(0, Math.max(8, Math.floor(scored.length * 0.7))).forEach(o => { X.push(o.f); Y.push(p); });
          ui.done();
        }
        // 標準化 + Ridge
        const d = X[0].length;
        const mu = Array.from({ length: d }, (_, k) => X.reduce((a, f) => a + f[k], 0) / X.length);
        const sd = Array.from({ length: d }, (_, k) => Math.sqrt(X.reduce((a, f) => a + (f[k] - mu[k]) ** 2, 0) / X.length) || 1);
        const Z = X.map(f => [1, ...f.map((v, k) => (v - mu[k]) / sd[k])]);
        const lambda = 0.08 * Z.length;
        const bx = ridge(Z, Y.map(p => p.x), lambda);
        const by = ridge(Z, Y.map(p => p.y), lambda);
        const model = { mu, sd, bx, by, offX: 0, offY: 0, at: Date.now() };
        this.calib.eye = model;

        // 驗證（未參與訓練的點）
        const vpts = [{ x: .5, y: .5 }, { x: .28, y: .3 }, { x: .72, y: .3 }, { x: .28, y: .72 }, { x: .72, y: .72 }];
        const errs = []; const biasX = [], biasY = [];
        let k = 0;
        for (const p of vpts) {
          if (ui.cancelled()) return model;
          k++;
          ui.show(p.x, p.y, `驗證精準度：請看圓點（${k}/5）`);
          await ui.countdown(800);
          const s = await this.collect(900, r => r.blink < 0.38 && r.eyeF);
          if (s.length < 6) continue;
          const preds = s.map(r => this.mapEye(r.eyeF));
          const px = median(preds.map(q => q.x)), py = median(preds.map(q => q.y));
          errs.push(Math.hypot(px - p.x * innerWidth, py - p.y * innerHeight));
          biasX.push(px / innerWidth - p.x); biasY.push(py / innerHeight - p.y);
          ui.done();
        }
        // 若整體有一致偏移，直接補償
        if (biasX.length >= 3) { model.offX = -median(biasX); model.offY = -median(biasY); }
        model.errPx = errs.length ? Math.round(median(errs)) : null;
        model.errPct = errs.length ? Math.round(median(errs) / Math.hypot(innerWidth, innerHeight) * 1000) / 10 : null;
        this.fx.reset(); this.fy.reset();
        return model;
      } finally { this.calibrating = false; }
    },

    /* 眼控：單點快速修正漂移 */
    async quickFixEye(ui) {
      if (!this.calib.eye) return false;
      this.calibrating = true;
      try {
        ui.show(.5, .5, '快速修正：請盯著中央圓點');
        await ui.countdown(800);
        const s = await this.collect(1000, r => r.blink < 0.38 && r.eyeF);
        if (s.length < 6) return false;
        const c = this.calib.eye;
        const preds = s.map(r => this.mapEye(r.eyeF));
        c.offX += 0.5 - median(preds.map(q => q.x)) / innerWidth;
        c.offY += 0.5 - median(preds.map(q => q.y)) / innerHeight;
        ui.done();
        this.fx.reset(); this.fy.reset();
        return true;
      } finally { this.calibrating = false; }
    }
  };

  // 未校準時的頭控預設值（一般人舒適轉頭範圍）
  const DEFAULT_HEAD = { cx: 0, cy: 0.06, left: -0.16, right: 0.16, up: -0.04, down: 0.16 };

  /* =====================================================================
   * DwellSelector：停留選取 + 磁吸 + 遲滯 + 寬限 + 張嘴/眨眼選取
   * ===================================================================== */
  const Dwell = {
    target: null, start: 0, accumulated: 0, lastIn: 0, lastTick: 0, pending: null, pendingSince: 0,
    cooldownUntil: 0, lockTarget: null,
    jawSince: 0, blinkSince: 0, gestureArmed: true,
    settings: null,
    onProgress: null, onActivate: null, onHover: null,

    candidates() { return Array.from(document.querySelectorAll('.dwell-target')).filter(el => el.offsetParent !== null && !el.disabled && !el.closest('[aria-hidden="true"]')); },

    pick(x, y) {
      const s = this.settings;
      const paused = document.body.classList.contains('is-paused');
      let list = this.candidates();
      if (paused) list = list.filter(el => el.dataset.whilePaused === '1');
      // 1) 遲滯：游標仍在目前目標（外擴範圍）內就維持
      if (this.target && list.includes(this.target)) {
        const r = this.target.getBoundingClientRect();
        const m = Math.min(r.width, r.height) * (s.stickiness / 100);
        if (x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m) return this.target;
      }
      // 2) 直接命中
      let best = null, bestD = Infinity;
      for (const el of list) {
        const r = el.getBoundingClientRect();
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return el;
        if (s.magnet) {
          const dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom);
          const d = Math.hypot(dx, dy);
          if (d < bestD) { bestD = d; best = el; }
        }
      }
      // 3) 磁吸：附近 70px 內最近的按鈕
      return s.magnet && bestD < 70 ? best : null;
    },

    update({ x, y, blink, jaw, t }) {
      const s = this.settings;
      const el = this.pick(x, y);
      const now = t;
      const dt = this.lastTick ? Math.min(100, now - this.lastTick) : 0;
      this.lastTick = now;

      if (el !== this.target) {
        // 切換到別的按鈕前，需在新按鈕上「持續」一小段時間（防顫抖誤跳）
        if (el && el !== this.pending) { this.pending = el; this.pendingSince = now; }
        const switchOk = el && (!this.target || now - this.pendingSince >= Math.min(s.graceMs, 260) || now - this.lastIn > s.graceMs);
        if (el && switchOk) {
          // 新目標
          if (this.target) this.setVisual(this.target, 0, false);
          this.target = el; this.accumulated = 0; this.lastIn = now; this.pending = null;
          this.onHover && this.onHover(el);
        } else if (el) {
          // 尚未確認切換：維持原目標但暫停累積
        } else if (this.target) {
          // 離開寬限：短暫離開不重來
          if (now - this.lastIn > s.graceMs) { this.setVisual(this.target, 0, false); this.target = null; this.accumulated = 0; this.onHover && this.onHover(null); }
        }
      } else if (el) { this.lastIn = now; this.pending = null; }

      if (this.lockTarget && this.lockTarget !== this.target) this.lockTarget = null;
      const tgt = this.target;
      if (!tgt) { this.gesture(null, blink, jaw, now); return; }

      // 冷卻：剛選取的按鈕，需等待或移開才可再次觸發
      const locked = this.lockTarget === tgt && now < this.cooldownUntil;
      if (s.dwellEnabled && !locked && el === tgt) {
        const need = tgt.dataset.whilePaused === '1' && document.body.classList.contains('is-paused') ? s.dwellMs * 1.5 : s.dwellMs;
        this.accumulated += dt;
        const p = Math.min(1, this.accumulated / need);
        this.setVisual(tgt, p, true);
        if (p >= 1) { this.fire(tgt, now); return; }
      } else {
        this.setVisual(tgt, s.dwellEnabled && !locked ? Math.min(1, this.accumulated / s.dwellMs) : 0, true);
      }
      this.gesture(tgt, blink, jaw, now);
    },

    gesture(tgt, blink, jaw, now) {
      const s = this.settings;
      // 張嘴選取
      if (s.mouthSelect && jaw > s.mouthThreshold) { if (!this.jawSince) this.jawSince = now; }
      else { if (this.jawSince === 0) this.gestureArmed = true; this.jawSince = 0; }
      // 長眨眼選取（雙眼閉合超過設定時間）
      if (s.blinkSelect && blink > 0.55) { if (!this.blinkSince) this.blinkSince = now; }
      else { this.blinkSince = 0; }
      if (!tgt) return;
      const jawOk = this.jawSince && now - this.jawSince > 280;
      const blinkOk = this.blinkSince && now - this.blinkSince > s.blinkMs;
      if ((jawOk || blinkOk) && this.gestureArmed) {
        this.gestureArmed = false; this.jawSince = 0; this.blinkSince = 0;
        this.fire(tgt, now);
      }
      if (!this.jawSince && !this.blinkSince) this.gestureArmed = true;
    },

    fire(tgt, now) {
      this.setVisual(tgt, 0, true);
      tgt.classList.add('dwell-fired'); setTimeout(() => tgt.classList.remove('dwell-fired'), 380);
      this.accumulated = 0;
      this.lockTarget = tgt;
      this.cooldownUntil = now + Math.max(900, this.settings.dwellMs * (tgt.dataset.repeat === '1' ? 0.6 : 1.2));
      this.onActivate && this.onActivate(tgt);
    },

    setVisual(el, p, hover) {
      el.classList.toggle('dwell-hover', !!hover);
      el.style.setProperty('--dwell', p.toFixed(3));
      this.onProgress && this.onProgress(el, p);
    },

    reset() {
      if (this.target) this.setVisual(this.target, 0, false);
      this.target = null; this.accumulated = 0; this.lockTarget = null; this.lastTick = 0; this.pending = null;
      this.onHover && this.onHover(null);
    }
  };

  window.PDTracker = Tracker;
  window.PDDwell = Dwell;
  window.PDOneEuro = OneEuro;
})();
