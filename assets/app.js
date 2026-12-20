/* =====================================================================
 * BSAAC 主程式
 * ===================================================================== */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const T = window.PDTracker, D = window.PDDwell;

  /* ---------------- 台語語音 ----------------
   * 預設使用意傳科技「媠聲」台語語音合成（開源，https://suisiann.ithuan.tw）。
   * Windows 版：經由本機服務 app://bsaac/taigi/ 下載並快取音檔，下載過即可離線播放。
   * 網頁版：直接向媠聲請求。
   * 若有自己的台語 TTS 服務，可填入 CUSTOM_TAIGI_ENDPOINT（以台羅拼音呼叫），會優先使用。 */
  const CUSTOM_TAIGI_ENDPOINT = '';
  const IS_APP = location.protocol === 'app:';
  const SUISIANN = 'https://hapsing.ithuan.tw/bangtsam?taibun=';

  /* ---------------- 圖示（內嵌 SVG，離線可用） ---------------- */
  const P = {
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    backspace: '<path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/><path d="M18 9l-6 6M12 9l6 6"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
    speak: '<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    sos: '<path d="M12 2l10 18H2z"/><path d="M12 9v5M12 17.5v.5"/>',
    up: '<path d="M6 15l6-6 6 6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    left: '<path d="M15 6l-6 6 6 6"/>',
    right: '<path d="M9 6l6 6-6 6"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    pointer: '<path d="M4 3l7 17 2.5-7.5L21 10z"/>',
    hand: '<path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/>',
    head: '<circle cx="12" cy="9" r="6"/><path d="M6 21c1-3 3.5-5 6-5s5 2 6 5"/><path d="M3 9h2M19 9h2"/>',
    eye: '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    center: '<path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="4"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20c1 0 1.5-.8 1.5-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.6-.4-1.1 0-.8.7-1.5 1.5-1.5H16a6 6 0 0 0 6-6c0-4.9-4.5-8.8-10-8.8z"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    board: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>',
    lang: '<path d="M4 5h8M8 3v2M5.5 5c.8 3 2.8 5.4 5.5 6.5M10.5 5C9.7 8.5 7.3 11 4 12.5"/><path d="M13 21l4-9 4 9M14.5 18h5"/>'
  };
  const icon = (name, extra = '') => `<svg class="ico ${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
  const hydrateIcons = (root = document) => root.querySelectorAll('[data-ico]').forEach(el => { el.outerHTML = icon(el.dataset.ico); });

  /* ---------------- 儲存（容錯） ---------------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('儲存空間不足，部分設定可能未保存', 'warn'); return false; } }
  };
  const K = { settings: 'bsaac.settings.v1', vocab: 'bsaac.vocab.v1', calib: 'bsaac.calib.v1', boards: 'bsaac.boards.v1' };

  const DEFAULTS = {
    layout: 'standard', mode: 'touch', dwellMs: 1800, dwellEnabled: true,
    mouthSelect: false, mouthThreshold: 0.42, blinkSelect: false, blinkMs: 900,
    smoothing: 6, gainX: 1, gainY: 1, deadzone: 4, stickiness: 18, graceMs: 350, magnet: true, showCam: true,
    lang: 'zh', rate: 0.85, speakOnSelect: true, grammar: false, grammarLevel: 'full', taigiAutoPack: true, taigiPack: false, theme: 'light', text: 'normal'
  };
  const S = Object.assign({}, DEFAULTS, store.get(K.settings, {}));
  const saveSettings = () => store.set(K.settings, S);
  T.settings = S; D.settings = S;
  T.calib = Object.assign({ head: null, eye: null }, store.get(K.calib, {}));
  const saveCalib = () => store.set(K.calib, T.calib);

  const clone = o => JSON.parse(JSON.stringify(o));
  let VOCAB = store.get(K.vocab, null);
  if (!VOCAB || !Array.isArray(VOCAB.categories)) VOCAB = clone(window.AAC_VOCAB);
  else if (VOCAB.version !== window.AAC_VOCAB.version) {
    // 升級：保留使用者自訂的詞，預設詞的台羅拼音更新為新版
    const def = new Map(); window.AAC_VOCAB.categories.forEach(c => c.words.forEach(w => def.set(w.t, w.tg)));
    VOCAB.categories.forEach(c => c.words.forEach(w => { if (def.has(w.t)) w.tg = def.get(w.t); }));
    VOCAB.emergency = clone(window.AAC_VOCAB.emergency);
    VOCAB.version = window.AAC_VOCAB.version;
    try { localStorage.setItem(K.vocab, JSON.stringify(VOCAB)); } catch (e) {}
  }
  let baseVocab = VOCAB;
  const saveVocab = () => custom() ? Boards.save() : store.set(K.vocab, VOCAB);
  /* 我的版面（boards.js）：選用時 VOCAB 換成該版面自己的主題與圖卡 */
  let Boards = null;
  const custom = () => S.layout === 'custom' && Boards ? Boards.cur() : null;
  function pickVocab() { const b = custom(); if (!b && S.layout === 'custom') S.layout = 'standard'; VOCAB = b || baseVocab; }

  /* 詞類 → Fitzgerald Key 顏色 */
  const COLOR = { pron: 'yellow', person: 'yellow', verb: 'green', vp: 'green', need: 'green', modal: 'green', help: 'green', adj: 'blue', state: 'blue',
    food: 'orange', drink: 'orange', drug: 'orange', thing: 'orange', place: 'orange', vehicle: 'orange', body: 'orange', q: 'purple', soc: 'pink', sent: 'pink',
    prep: 'pink', loc: 'pink', pos: 'pink', neg: 'red', adv: 'brown', deg: 'brown', time: 'brown', num: 'gray', cl: 'gray', det: 'gray', conj: 'white', func: 'white' };
  const colorOf = w => 'fk-' + (w.c || COLOR[window.AAC_GRAMMAR.kindOf(w)] || 'none');
  const symSrc = w => w.img || window.AAC_SYMBOLS[w.s] || window.AAC_SYMBOLS[VOCAB.categories[0].icon];

  /* ---------------- 狀態 ---------------- */
  const firstCat = () => Math.max(0, VOCAB.categories.findIndex(c => !c.frame));   // 第 0 類是固定核心詞外框
  let catIdx = firstCat();
  const pageOf = {};
  const sentence = [];

  /* ---------------- Toast ---------------- */
  let toastTimer = 0;
  function toast(msg, kind = '', ms = 2600) {
    const t = $('toast'); t.textContent = msg; t.className = 'toast show ' + kind;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  /* ---------------- 語音 ---------------- */
  let zhVoice = null;
  function pickVoice() {
    const vs = speechSynthesis.getVoices();
    const zh = vs.filter(v => /zh[-_]TW|zh-Hant|Taiwan|臺灣|台灣/i.test(v.lang + ' ' + v.name));
    const pref = ['Yating', 'HsiaoChen', 'Hanhan', 'Zhiwei', 'Google 國語', 'Mei-Jia'];
    zhVoice = zh.find(v => pref.some(p => v.name.includes(p))) || zh[0] || vs.find(v => /^zh/i.test(v.lang)) || null;
  }
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function speakZh(text) {
    if (window.BSAAC_MOBILE.hasTTS && text) return window.BSAAC_MOBILE.speak(text, S.rate);
    if (!('speechSynthesis' in window) || !text) return Promise.resolve();
    return new Promise(res => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-TW'; if (zhVoice) u.voice = zhVoice;
      u.rate = S.rate; u.pitch = 1; u.volume = 1;
      u.onend = u.onerror = () => res();
      speechSynthesis.speak(u);
      setTimeout(res, 1500 + text.length * 450);   // 保險：部分系統不觸發 onend
    });
  }

  /* 取得一句台語音檔（回傳可播放的網址；失敗時丟出原因） */
  const blobCache = new Map();
  async function taigiAudioUrl(w) {
    const kip = (w.tg || '').trim();
    const key = kip || ('han:' + w.t);
    if (blobCache.has(key)) return blobCache.get(key);
    let url;
    if (CUSTOM_TAIGI_ENDPOINT) {
      if (!kip) throw Object.assign(new Error('沒有台羅拼音'), { code: 'no-kip' });
      url = CUSTOM_TAIGI_ENDPOINT + encodeURIComponent(kip);
    } else if (IS_APP) {
      url = `app://bsaac/taigi/get?t=${encodeURIComponent(kip)}${kip ? '' : '&han=' + encodeURIComponent(w.t)}`;
    } else {
      const local = kip && await window.BSAAC_MOBILE.taigiLocal(kip);   // 內建音檔（離線）
      if (local) { blobCache.set(key, local); return local; }
      if (!kip) throw Object.assign(new Error('沒有台羅拼音'), { code: 'no-kip' });
      return SUISIANN + encodeURIComponent(kip);      // 網頁版：跨網域，直接交給 <audio> 播放
    }
    const r = await fetch(url);
    if (!r.ok) {
      let code = 'http-' + r.status; try { code = (await r.json()).error || code; } catch (e) {}
      throw Object.assign(new Error(code), { code });
    }
    const obj = URL.createObjectURL(await r.blob());
    blobCache.set(key, obj);
    return obj;
  }

  const player = new Audio();
  let speakToken = 0;
  function playUrl(url, token) {
    return new Promise((res, rej) => {
      if (token !== speakToken) return res();
      player.onended = () => res();
      player.onerror = () => rej(Object.assign(new Error('播放失敗'), { code: 'play' }));
      player.src = url;
      player.playbackRate = Math.max(0.6, Math.min(1.4, S.rate / 0.85));
      player.play().catch(rej);
    });
  }
  function stopSpeech() {
    speakToken++;
    try { speechSynthesis.cancel(); } catch (e) {}
    window.BSAAC_MOBILE.stop();
    try { player.pause(); } catch (e) {}
  }

  let lastTaigiWarn = 0;
  function taigiWarn(code) {
    if (Date.now() - lastTaigiWarn < 8000) return;
    lastTaigiWarn = Date.now();
    const m = code === 'rate-limit' ? '台語語音服務每分鐘只能下載 3 句，這句先用國語念。到「設定 → 語音」下載台語語音包就不會有這個問題。'
      : code === 'no-kip' ? '這個詞沒有台羅拼音，先用國語念（可在「編輯詞彙」補上）。'
      : '台語語音暫時無法取得（可能沒有網路），先用國語念。';
    toast(m, 'warn', 5200);
  }

  /* 依序念出多個詞（台語：每個詞一段音檔；國語：一次合成） */
  async function speakItems(items) {
    items = items.filter(w => w && w.t);
    if (!items.length) return;
    stopSpeech();
    const token = speakToken;
    if (S.lang !== 'nan') { await speakZh(items.map(w => w.t).join('，')); return; }
    for (let i = 0; i < items.length; i++) {
      if (token !== speakToken) return;
      try {
        const url = await taigiAudioUrl(items[i]);
        await playUrl(url, token);
        if (i < items.length - 1) await new Promise(r => setTimeout(r, 120));
      } catch (e) {
        console.warn('台語語音失敗，改用國語', e);
        taigiWarn(e.code);
        if (token !== speakToken) return;
        await speakZh(items[i].t);
      }
    }
  }
  const speak = (text, tg) => speakItems([{ t: text, tg }]);

  /* ---------------- 台語語音包（Windows 版：預先下載全部詞彙） ---------------- */
  const Pack = {
    running: false, total: 0, done: 0, missing: [], timer: 0,
    allKips() {
      const set = new Map();
      VOCAB.categories.forEach(c => c.words.forEach(w => { const k = w && (w.tg || '').trim(); if (k) set.set(k, w.t); }));
      const e = baseVocab.emergency; if (e && e.tg) set.set(e.tg.trim(), e.t);
      Object.entries(window.AAC_GRAMMAR.NAN).forEach(([t, k]) => set.set(k, t));   // 自動語法會補上的小字
      return [...set.keys()];
    },
    async refresh() {
      if (!IS_APP || CUSTOM_TAIGI_ENDPOINT) { this.render(); return; }
      const kips = this.allKips();
      try {
        const r = await fetch('app://bsaac/taigi/status?list=' + encodeURIComponent(JSON.stringify(kips)));
        const j = await r.json();
        this.total = kips.length;
        this.missing = kips.filter((k, i) => !j.have[i]);
        this.done = this.total - this.missing.length;
      } catch (e) { console.warn(e); }
      this.render();
    },
    async start() {
      if (!IS_APP || this.running) return;
      await this.refresh();
      if (!this.missing.length) { this.render(); return; }
      this.running = true; S.taigiPack = true; saveSettings(); this.render();
      this.step();
    },
    stop() { this.running = false; clearTimeout(this.timer); S.taigiPack = false; saveSettings(); this.render(); },
    async step() {
      if (!this.running) return;
      const kip = this.missing[0];
      if (!kip) { this.running = false; S.taigiPack = false; saveSettings(); this.render(); toast('台語語音包下載完成，現在可以離線使用台語', 'ok', 4000); return; }
      let wait = 22000;   // 每分鐘最多 3 句，保留額度給即時點選
      try {
        const r = await fetch('app://bsaac/taigi/get?t=' + encodeURIComponent(kip));
        if (r.ok) { this.missing.shift(); this.done++; }
        else {
          let j = {}; try { j = await r.json(); } catch (e) {}
          if (j.error === 'rate-limit') wait = Math.max(wait, (j.waitMs || 20000) + 500);
          else if (/^tts-4/.test(j.error || '')) {   // 這句服務無法合成：重試一次後略過
            this.fails = this.fails || {}; this.fails[kip] = (this.fails[kip] || 0) + 1;
            this.missing.shift(); if (this.fails[kip] < 2) this.missing.push(kip); else this.total--;
          }
          else wait = 60000;   // 沒網路：一分鐘後再試
        }
      } catch (e) { wait = 60000; }
      this.render();
      this.timer = setTimeout(() => this.step(), wait);
    },
    render() {
      const box = $('taigi-pack'); if (!box) return;
      if (CUSTOM_TAIGI_ENDPOINT) { box.innerHTML = '<p class="hint">已設定自訂台語語音服務。</p>'; return; }
      if (!IS_APP) { box.innerHTML = '<p class="hint">預設詞彙已內建台語音檔，可離線使用。自訂的詞會即時向「媠聲」台語語音服務請求（需要網路，每分鐘最多 3 句）。</p>'; return; }
      const pct = this.total ? Math.round(this.done / this.total * 100) : 0;
      const remain = this.total - this.done;
      const mins = Math.ceil(remain * 22 / 60);
      box.innerHTML = `
        <div class="packbar"><i style="width:${pct}%"></i></div>
        <div class="packtext"><b>${this.done} / ${this.total}</b> 句已下載${remain ? `，剩下約 ${mins} 分鐘` : '，全部完成 ✓'}</div>
        ${remain ? `<button class="btn ${this.running ? '' : 'primary'} block" id="btn-pack">${this.running ? '暫停下載' : '下載台語語音包'}</button>
        <small class="packnote">語音服務每分鐘只提供 3 句，所以會在背景慢慢下載，可以一邊正常使用。</small>` : ''}`;
      const b = $('btn-pack'); if (b) b.onclick = () => this.running ? this.stop() : this.start();
    }
  };

  /* ---------------- 畫面：分類列 ---------------- */
  /* ---------------- 兩種版面 ----------------
   * standard 標準版面：主流 AAC 的密集格（固定核心詞外框 + 每頁 28 格主題詞）
   * access   大圖卡版面：適合頭控、眼控與手抖，每頁 9 張大圖卡，分類一次顯示 5 個
   * custom   我的版面：格數、外框、主題與圖卡位置都由使用者決定（boards.js） */
  const big = () => S.layout === 'access' || !!custom() && !custom().frame;   // 沒有固定外框的畫面
  const narrow = matchMedia('(max-width: 640px)');
  const perPage = () => custom() ? custom().cols * custom().rows : big() ? 9 : narrow.matches ? 12 : 28;
  const catsPer = () => S.layout === 'access' ? 5 : !custom() ? Infinity : narrow.matches ? 8 : big() ? 5 : 8;
  const LAYOUT = { standard: ['標準版', '標準版面'], access: ['大圖卡', '大圖卡版面'], custom: ['我的版面', '我的版面'] };
  let catPage = 0;
  function setLayout(v) {
    if (v === S.layout) return;
    if (v === 'custom' && !Boards.cur()) { Boards.create(() => { setLayout('custom'); editBoard(); }); return; }
    const id = VOCAB.categories[catIdx].id, top = (pageOf[id] || 0) * perPage();
    S.layout = v; pickVocab(); saveSettings();
    Object.keys(pageOf).forEach(k => { pageOf[k] = 0; });
    showCat(id);
    if (VOCAB.categories[catIdx].id === id) pageOf[id] = Math.floor(top / perPage());   // 停在原本看到的詞附近
    renderBoard(); syncSettingsUI();
    toast('已換成' + LAYOUT[S.layout][1], 'ok');
  }
  /* 切到指定主題；找不到或已隱藏時用第一個看得到的 */
  function showCat(id) { const s = shownCats(); catIdx = s.find(i => VOCAB.categories[i].id === id); if (catIdx === undefined) catIdx = s.find(i => !VOCAB.categories[i].frame); if (catIdx === undefined) catIdx = s[0]; }
  function editBoard() { closeDrawer(); Boards.open(VOCAB.categories[catIdx].id); }
  function renderBoard() {
    const b = custom();
    document.body.classList.toggle('layout-big', big()); document.body.classList.toggle('layout-custom', !!b);
    const g = $('grid').style; g.setProperty('--cols', b ? b.cols : ''); g.setProperty('--rows', b ? b.rows : '');
    const per = catsPer(); catPage = per === Infinity ? 0 : Math.max(0, Math.floor(shownCats().indexOf(catIdx) / per));
    renderFrame(); renderCats(); renderGrid();
  }
  /* 切換到頭控／眼控時詢問是否換成大圖卡版面 */
  function askLayout(mode) {
    if (mode === 'touch' || perPage() <= 12 && big()) return Promise.resolve(true);
    return new Promise(res => {
      const box = $('ask-layout');
      $('ask-title').textContent = `要換成適合${mode === 'eye' ? '眼控' : '頭控'}的大圖卡版面嗎？`;
      box.classList.add('show');
      const done = (go, v) => { box.classList.remove('show'); if (v) setLayout(v); res(go); };
      $('ask-big').onclick = () => done(true, 'access');
      $('ask-keep').onclick = () => done(true);
      $('ask-cancel').onclick = () => done(false);
      $('ask-big').focus();
    });
  }
  const shownCats = () => VOCAB.categories.map((c, i) => i).filter(i => (S.layout === 'access' || !VOCAB.categories[i].frame) && !VOCAB.categories[i].h);

  /* ---------------- 畫面：固定核心詞外框（位置永遠不變） ---------------- */
  const FRAME_TOP = 9, FRAME_MAX = 13;
  function cellEl(w, cls) {
    const el = document.createElement(w && !w.h ? 'button' : 'div');
    if (!w || w.h) { el.className = cls + ' empty'; return el; }
    el.className = `${cls} dwell-target ${colorOf(w)}`;
    el.innerHTML = `<div class="dwell-fill"></div><img alt="" src="${symSrc(w)}"><span class="label${w.t.length > 4 ? ' long' : ''}">${esc(w.t)}</span>`;
    el.setAttribute('aria-label', w.t);
    el.onclick = () => press(w);
    if (linkOf(w) >= 0) { el.classList.add('link'); el.setAttribute('aria-label', `${w.t}，開啟主題「${VOCAB.categories[linkOf(w)].name}」`); }
    return el;
  }
  /* 我的版面：圖卡可以連到另一個主題（隱藏的主題也能這樣進入） */
  const linkOf = w => w.go && custom() ? VOCAB.categories.findIndex(c => c.id === w.go && !c.frame) : -1;
  function press(w) {
    const i = linkOf(w);
    if (i < 0 || !w.goOnly) addWord(w);
    if (i >= 0) { catIdx = i; pageOf[VOCAB.categories[i].id] = 0; renderBoard(); }
  }
  function renderFrame() {
    const f = VOCAB.categories.find(c => c.frame), words = f ? Array.from({ length: custom() ? FRAME_MAX : Math.min(FRAME_MAX, f.words.length) }, (_, i) => f.words[i]) : [];
    $('corebar').replaceChildren(...words.slice(0, FRAME_TOP).map(w => cellEl(w, 'cell core')));
    $('corecol').replaceChildren(...words.slice(FRAME_TOP).map(w => cellEl(w, 'cell core')));
  }
  function renderCats() {
    const nav = $('cats');
    nav.innerHTML = '';
    let list = shownCats();
    const per = catsPer(), more = list.length > per + (S.layout === 'custom' ? 1 : 0), groups = Math.ceil(list.length / per);
    if (more) list = list.slice(catPage * per, catPage * per + per);
    nav.style.setProperty('--ncat', more ? per + 1 : list.length);
    list.forEach(i => {
      const c = VOCAB.categories[i];
      const b = document.createElement('button');
      b.className = 'cat dwell-target' + (i === catIdx ? ' active' : '');
      b.style.setProperty('--c', c.color);
      b.innerHTML = `<div class="dwell-fill"></div><img alt="" src="${window.AAC_SYMBOLS[c.icon] || ''}"><span>${esc(c.name)}</span>`;
      b.setAttribute('aria-label', c.name);
      b.onclick = () => { if (catIdx === i) return; catIdx = i; renderCats(); renderGrid(); };
      nav.appendChild(b);
    });
    if (more) {
      for (let k = list.length; k < per; k++) nav.appendChild(document.createElement('span'));
      const b = document.createElement('button');
      b.className = 'cat more dwell-target'; b.dataset.repeat = '1';
      b.innerHTML = `<div class="dwell-fill"></div>${icon('right')}<span>其他分類</span>`;
      b.setAttribute('aria-label', '其他分類');
      b.onclick = () => { catPage = (catPage + 1) % groups; renderCats(); D.reset(); };
      nav.appendChild(b);
    }
    document.documentElement.style.setProperty('--cat', VOCAB.categories[catIdx].color);
  }

  /* ---------------- 畫面：九宮格 ---------------- */
  function pagesOf(c) { return Math.max(1, Math.ceil(c.words.length / perPage())); }
  function renderGrid() {
    const c = VOCAB.categories[catIdx];
    const pages = pagesOf(c);
    let p = Math.min(pageOf[c.id] || 0, pages - 1); pageOf[c.id] = p;
    const grid = $('grid'); grid.innerHTML = '';
    const n = perPage(), words = c.words.slice(p * n, p * n + n);
    for (let i = 0; i < n; i++) {
      grid.appendChild(cellEl(words[i], 'cell'));
    }
    $('pageinfo').textContent = `${p + 1} / ${pages}`;
    $('dots').innerHTML = Array.from({ length: pages }, (_, i) => `<i class="${i === p ? 'on' : ''}"></i>`).join('');
    $('btn-prev').disabled = p === 0;
    $('btn-next').disabled = p >= pages - 1;
    D.reset();
  }
  function turnPage(d) {
    const c = VOCAB.categories[catIdx];
    const p = (pageOf[c.id] || 0) + d;
    if (p < 0 || p >= pagesOf(c)) return;
    pageOf[c.id] = p; renderGrid();
  }

  /* ---------------- 訊息列 ---------------- */
  function renderSentence() {
    const box = $('sentence');
    box.classList.remove('has-polish');
    if (!sentence.length) { box.innerHTML = '<span class="placeholder">點選下方圖卡，組成想說的話</span>'; return; }
    box.innerHTML = sentence.map(w => `<div class="chip"><img alt="" src="${symSrc(w)}"><span>${esc(w.t)}</span></div>`).join('');
    // 自動完善語法：圖卡照原本點選的順序顯示，下方多一行整理後的句子
    const p = S.grammar ? polished().text : '';
    if (p) { box.classList.add('has-polish'); box.innerHTML = `<div class="chips">${box.innerHTML}</div><div class="polish" id="polish">${esc(p)}</div>`; }
    const row = p ? box.firstElementChild : box;
    row.scrollLeft = row.scrollWidth;
  }
  /* 說出的內容可以和顯示文字不同 */
  const said = w => w.say ? { ...w, t: w.say, k: w.k || 'sent' } : w;
  const polished = () => window.AAC_GRAMMAR.polish(sentence.map(said), S.lang, S.grammarLevel);
  function addWord(w) {
    sentence.push(w); renderSentence();
    if (S.speakOnSelect) speak(said(w).t, w.tg);
  }
  function speakAll() {
    if (!sentence.length) { speakZh('請先選擇圖卡'); return; }
    if (!S.grammar) { speakItems(sentence.map(said)); return; }
    const p = polished();
    if (S.lang === 'nan') speakItems(p.items); else speakItems([{ t: p.text }]);
  }

  /* ---------------- 暫停 ---------------- */
  function setPaused(on) {
    document.body.classList.toggle('is-paused', on);
    const b = $('btn-pause');
    b.classList.toggle('paused', on);
    b.querySelector('.ico').outerHTML = icon(on ? 'play' : 'pause');
    $('pause-label').textContent = on ? '繼續' : '暫停';
    D.reset();
    toast(on ? '已暫停選取（看「繼續」可恢復）' : '已恢復選取', on ? 'warn' : 'ok');
  }

  /* ---------------- 控制模式 ---------------- */
  const cursorEl = $('cursor');
  let modeBusy = false;
  async function setMode(mode, opts = {}) {
    if (modeBusy) return;
    modeBusy = true;
    S.mode = mode; saveSettings(); syncSettingsUI();
    D.reset();
    try {
      if (mode === 'touch') {
        T.stop(); cursorEl.style.display = 'none'; $('campanel').classList.remove('show'); setPill('');
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('此環境不支援攝影機'), { name: 'NoMedia' });
      showLoading(mode === 'head' ? '啟動頭控' : '啟動眼控', '準備中…');
      await T.start(mode, msg => $('loading-text').textContent = msg);
      hideLoading();
      $('cam-preview').srcObject = T.stream;
      $('campanel').classList.toggle('show', !!S.showCam);
      setPill('wait');
      if (mode === 'eye' && !T.calib.eye) { toast('眼控需要先校準，即將開始', 'warn'); setTimeout(() => openCalibration('eye'), 900); }
      else if (mode === 'head' && !T.calib.head) {
        toast('已啟動頭控，請正視螢幕，正在自動置中…', '', 3000);
        await waitFace(6000); await T.recenterHead(); toast('已自動置中，建議到「設定」做完整校準會更準', 'ok', 4000);
      }
    } catch (e) {
      console.error(e);
      hideLoading();
      T.stop(); S.mode = 'touch'; saveSettings(); syncSettingsUI(); setPill('');
      const m = e && e.name === 'NotAllowedError' ? '攝影機權限被拒絕，請允許使用攝影機' :
        e && e.name === 'NotFoundError' ? '找不到攝影機，請確認已連接' :
        e && e.name === 'NotReadableError' ? '攝影機被其他程式占用（例如視訊軟體），請先關閉' :
        /Failed to fetch|import|network|Load/i.test(String(e && e.message)) ? 'AI 模型下載失敗：請確認網路，或執行「下載離線模型」工具' :
        '啟動失敗：' + (e && e.message || e);
      toast(m, 'err', 6000);
    } finally { modeBusy = false; }
  }
  const waitFace = ms => new Promise(res => { const t0 = Date.now(); const iv = setInterval(() => { if (T.faceVisible || Date.now() - t0 > ms) { clearInterval(iv); res(T.faceVisible); } }, 100); });
  function setPill(state) { $('mode-pill').className = 'mode-pill ' + state; }

  T.on('face', vis => {
    setPill(vis ? 'ok' : 'bad');
    $('campanel').classList.toggle('noface', !vis);
    $('cam-cap').textContent = vis ? (S.mode === 'eye' ? '眼控追蹤中' : '頭控追蹤中') : '找不到臉部';
    document.body.classList.toggle('cursor-hidden', !vis);
    if (!vis && !T.calibrating) { D.reset(); toast('找不到臉部，請面向螢幕與鏡頭', 'warn'); }
  });
  T.on('cursor', c => {
    if (document.querySelector('.modal.show, .drawer.show, .calib.show')) { cursorEl.style.display = 'none'; return; }
    cursorEl.style.display = 'block';
    cursorEl.style.transform = `translate(${c.x}px, ${c.y}px)`;
    D.update(c);
  });
  D.onProgress = (el, p) => cursorEl.style.setProperty('--p', p.toFixed(3));
  D.onHover = el => { if (!el) cursorEl.style.setProperty('--p', 0); };
  D.onActivate = el => el.click();

  /* ---------------- 載入遮罩 ---------------- */
  function showLoading(title, text) { $('loading-title').textContent = title; $('loading-text').textContent = text; $('loading').classList.add('show'); }
  function hideLoading() { $('loading').classList.remove('show'); }

  /* ---------------- 校準流程 ---------------- */
  let calibCancel = false;
  async function openCalibration(kind) {
    closeDrawer();
    if (T.mode !== kind) { await setMode(kind); if (T.mode !== kind) return; }
    const box = $('calib'), tgt = $('calib-target'), msg = $('calib-msg'), start = $('calib-start'), prev = $('calib-preview'), result = $('calib-result');
    calibCancel = false;
    box.classList.add('show'); result.classList.remove('show');
    $('calib-title').textContent = kind === 'eye' ? '眼控校準（9 點 + 驗證）' : '頭控活動範圍校準';
    $('calib-video').srcObject = T.stream;
    prev.classList.add('show'); tgt.style.display = 'none';
    msg.className = 'msg';
    msg.innerHTML = kind === 'eye'
      ? '請坐穩，臉距離螢幕約 50–70 公分，讓臉完整出現在上方畫面中。<br>校準時「頭盡量不動，只用眼睛看」圓點。'
      : '請坐穩，讓臉完整出現在上方畫面中。<br>接下來請依指示「轉頭」指向圓點，以舒服的範圍即可，不需勉強。';
    start.classList.add('show');
    // 5 秒後自動開始（讓使用者可以不用按）
    let n = 5; start.textContent = `開始校準（${n}）`;
    const ok = await new Promise(res => {
      const iv = setInterval(() => { if (calibCancel) { clearInterval(iv); res(false); return; } n--; start.textContent = `開始校準（${n}）`; if (n <= 0) { clearInterval(iv); res(true); } }, 1000);
      start.onclick = () => { clearInterval(iv); res(true); };
    });
    start.classList.remove('show'); prev.classList.remove('show');
    if (!ok) { box.classList.remove('show'); return; }
    if (!T.faceVisible) { const f = await waitFace(4000); if (!f) { toast('偵測不到臉部，請調整位置後再試', 'err', 4000); box.classList.remove('show'); return; } }

    tgt.style.display = 'block'; msg.className = 'msg top';
    const ui = {
      cancelled: () => calibCancel,
      show(x, y, text) {
        tgt.className = 'target'; tgt.style.left = (x * innerWidth) + 'px'; tgt.style.top = (y * innerHeight) + 'px';
        tgt.querySelector('.ring').style.setProperty('--s', 2.2); msg.textContent = text;
        // 訊息放在不擋到圓點的位置
        msg.style.top = y > 0.6 ? '28%' : y < 0.4 ? '62%' : '30%';
      },
      countdown: ms => new Promise(r => { requestAnimationFrame(() => tgt.querySelector('.ring').style.setProperty('--s', 0.35)); setTimeout(() => { tgt.classList.add('collect'); r(); }, ms); }),
      done() { tgt.classList.add('done'); },
      warn(t) { toast(t, 'warn', 4000); }
    };
    let res = null;
    try { res = kind === 'eye' ? await T.calibrateEye(ui) : await T.calibrateHead(ui); }
    catch (e) { console.error(e); toast('校準發生錯誤：' + e.message, 'err'); }
    tgt.style.display = 'none'; msg.textContent = '';
    if (!res) { box.classList.remove('show'); if (!calibCancel) toast('校準未完成，可以再試一次', 'warn'); return; }
    saveCalib();
    // 結果
    let grade = '完成', text = '';
    if (kind === 'eye') {
      const e = res.errPct;
      grade = e == null ? '完成' : e <= 4 ? '優良' : e <= 7 ? '良好' : e <= 11 ? '普通' : '建議重做';
      text = e == null ? '已建立眼控模型。' : `平均誤差約 ${res.errPx} 像素（約螢幕對角線 ${e}%）。`
        + (e > 7 ? '<br>提示：保持光線充足、臉正對鏡頭、校準時頭不要動，可大幅提升準度。' : '<br>九宮格按鈕可以穩定選取。');
    } else {
      grade = '完成';
      text = '已記錄您的頭部活動範圍。<br>之後如果游標偏移，可按「快速置中」重新對齊中心。';
    }
    $('cr-grade').textContent = grade; $('cr-text').innerHTML = text;
    result.classList.add('show');
    let auto = setTimeout(finish, 9000);
    function finish() { clearTimeout(auto); result.classList.remove('show'); box.classList.remove('show'); syncSettingsUI(); }
    $('cr-ok').onclick = finish;
    $('cr-retry').onclick = () => { clearTimeout(auto); result.classList.remove('show'); box.classList.remove('show'); openCalibration(kind); };
  }
  $('calib-cancel').onclick = () => { calibCancel = true; $('calib').classList.remove('show'); };

  async function quickFix() {
    if (T.mode === 'head') { const ok = await T.recenterHead(); saveCalib(); toast(ok ? '已重新置中' : '偵測不到臉部', ok ? 'ok' : 'warn'); }
    else if (T.mode === 'eye') {
      if (!T.calib.eye) { openCalibration('eye'); return; }
      closeDrawer();
      const box = $('calib'), tgt = $('calib-target'), msg = $('calib-msg');
      calibCancel = false; box.classList.add('show'); $('calib-result').classList.remove('show'); $('calib-title').textContent = '快速修正';
      tgt.style.display = 'block'; msg.className = 'msg top';
      const ui = {
        show(x, y, t) { tgt.className = 'target'; tgt.style.left = x * innerWidth + 'px'; tgt.style.top = y * innerHeight + 'px'; tgt.querySelector('.ring').style.setProperty('--s', 2.2); msg.textContent = t; msg.style.top = '30%'; },
        countdown: ms => new Promise(r => { requestAnimationFrame(() => tgt.querySelector('.ring').style.setProperty('--s', .35)); setTimeout(() => { tgt.classList.add('collect'); r(); }, ms); }),
        done() { tgt.classList.add('done'); }
      };
      const ok = await T.quickFixEye(ui);
      box.classList.remove('show'); tgt.style.display = 'none'; saveCalib();
      toast(ok ? '已修正眼控偏移' : '修正失敗，請再試一次', ok ? 'ok' : 'warn');
    } else toast('請先選擇頭控或眼控', 'warn');
  }

  /* ---------------- 設定抽屜 ---------------- */
  function openDrawer() { Pack.refresh(); syncSettingsUI(); $('drawer').classList.add('show'); $('drawer-mask').classList.add('show'); }
  function closeDrawer() { $('drawer').classList.remove('show'); $('drawer-mask').classList.remove('show'); }

  const fmt = {
    dwell: () => (S.dwellMs / 1000).toFixed(1) + ' 秒', blinkMs: () => (S.blinkMs / 1000).toFixed(1) + ' 秒',
    smoothing: () => S.smoothing, gainX: () => S.gainX.toFixed(2), gainY: () => S.gainY.toFixed(2),
    deadzone: () => S.deadzone + '%', stickiness: () => S.stickiness + '%', rate: () => S.rate.toFixed(2)
  };
  function syncSettingsUI() {
    const seg = (id, v) => $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    seg('seg-mode', S.mode); seg('seg-layout', S.layout); $('layout-label').textContent = LAYOUT[S.layout][0];
    $('btn-edit-board').textContent = Boards.cur() ? '編輯我的版面' : '建立我的版面'; seg('seg-lang', S.lang); seg('seg-theme', S.theme); seg('seg-text', S.text);
    $('s-dwell').value = (S.dwellMs / 1000).toFixed(1); $('s-blinkMs').value = (S.blinkMs / 1000).toFixed(1);
    ['smoothing', 'gainX', 'gainY', 'deadzone', 'stickiness', 'rate'].forEach(k => $('s-' + k).value = S[k]);
    ['dwellEnabled', 'mouthSelect', 'blinkSelect', 'magnet', 'showCam', 'speakOnSelect', 'taigiAutoPack'].forEach(k => $('s-' + k).checked = !!S[k]);
    $('s-grammar').checked = !!S.grammar;
    seg('seg-grammar', S.grammarLevel); $('seg-grammar').style.display = S.grammar ? '' : 'none';
    Object.keys(fmt).forEach(k => { const el = $('v-' + k); if (el) el.textContent = fmt[k](); });
    const tracking = S.mode !== 'touch';
    $('sec-select').style.display = tracking ? '' : 'none';
    $('sec-cursor').style.display = tracking ? '' : 'none';
    $('calib-btns').style.display = tracking ? '' : 'none';
    const cs = $('calstat');
    if (!tracking) { cs.innerHTML = '目前使用觸控／滑鼠。選擇「頭控」或「眼控」會開啟攝影機。'; }
    else if (S.mode === 'head') {
      const c = T.calib.head;
      cs.innerHTML = c ? `<b>頭控已校準</b>（${new Date(c.at).toLocaleString('zh-TW')}）<br>游標偏移時按「快速置中」；換座位或姿勢時建議重新完整校準。` : '<b>尚未完整校準</b>：目前使用自動置中。完整校準會記錄您舒服的轉頭範圍，準度更高。';
    } else {
      const c = T.calib.eye;
      cs.innerHTML = c ? `<b>眼控已校準</b>${c.errPct != null ? `，誤差約螢幕 ${c.errPct}%` : ''}（${new Date(c.at).toLocaleString('zh-TW')}）<br>覺得游標整體偏一邊時，按「快速置中」只需看一個點。` : '<b>尚未校準</b>：眼控必須先做 9 點校準。';
    }
    $('lang-label').textContent = S.lang === 'nan' ? '台語' : '國語';
    $('btn-lang').classList.toggle('lang-nan', S.lang === 'nan');
    document.body.classList.toggle('theme-contrast', S.theme === 'contrast');
    document.body.classList.toggle('text-large', S.text === 'large');
    document.body.classList.toggle('text-small', S.text === 'small');
    $('campanel').classList.toggle('show', !!S.showCam && T.ready);
  }
  function bindSettings() {
    $('seg-mode').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.v !== S.mode) askLayout(b.dataset.v).then(go => { if (go) setMode(b.dataset.v); }); };
    $('seg-layout').onclick = e => { const b = e.target.closest('button'); if (b) setLayout(b.dataset.v); };
    $('btn-edit-board').onclick = () => { if (S.layout !== 'custom' && Boards.cur()) setLayout('custom'); if (S.layout === 'custom') editBoard(); else setLayout('custom'); };
    $('seg-lang').onclick = e => { const b = e.target.closest('button'); if (b) { S.lang = b.dataset.v; saveSettings(); syncSettingsUI(); renderSentence(); if (S.lang === 'nan' && IS_APP && S.taigiAutoPack) Pack.start(); } };
    $('seg-theme').onclick = e => { const b = e.target.closest('button'); if (b) { S.theme = b.dataset.v; saveSettings(); syncSettingsUI(); } };
    $('seg-text').onclick = e => { const b = e.target.closest('button'); if (b) { S.text = b.dataset.v; saveSettings(); syncSettingsUI(); } };
    $('s-dwell').oninput = e => { S.dwellMs = Math.round(+e.target.value * 1000); after(); };
    $('s-blinkMs').oninput = e => { S.blinkMs = Math.round(+e.target.value * 1000); after(); };
    ['smoothing', 'gainX', 'gainY', 'deadzone', 'stickiness', 'rate'].forEach(k => $('s-' + k).oninput = e => { S[k] = +e.target.value; after(); if (k === 'smoothing') T.applyFilterSettings(); });
    ['dwellEnabled', 'mouthSelect', 'blinkSelect', 'magnet', 'showCam', 'speakOnSelect', 'taigiAutoPack'].forEach(k => $('s-' + k).onchange = e => { S[k] = e.target.checked; after(); });
    $('seg-grammar').onclick = e => { const b = e.target.closest('button'); if (b) { S.grammarLevel = b.dataset.v; after(); renderSentence(); } };
    $('s-grammar').onchange = e => { S.grammar = e.target.checked; after(); renderSentence(); };
    function after() { saveSettings(); syncSettingsUI(); }
    $('btn-calibrate').onclick = () => openCalibration(S.mode);
    $('btn-quickfix').onclick = quickFix;
    $('btn-settings').onclick = openDrawer;
    $('drawer-close').onclick = closeDrawer; $('drawer-done').onclick = closeDrawer; $('drawer-mask').onclick = closeDrawer;
    $('btn-edit-vocab').onclick = () => { if (custom()) { editBoard(); return; } closeDrawer(); openEditor(); };
    $('btn-reset-vocab').onclick = () => {
      if (!confirm('確定要還原為預設詞彙嗎？標準版面和大圖卡版面裡自訂的詞彙與照片會被清除，「我的版面」不受影響。')) return;
      baseVocab = clone(window.AAC_VOCAB); store.set(K.vocab, baseVocab); if (!custom()) { VOCAB = baseVocab; catIdx = firstCat(); } renderBoard(); toast('已還原預設詞彙', 'ok');
    };
  }

  /* ---------------- 詞彙編輯器 ---------------- */
  let edCat = 0;
  function openEditor() { edCat = catIdx; renderEditor(); $('editor').classList.add('show'); }
  function closeEditor() { $('editor').classList.remove('show'); saveVocab(); renderBoard(); }
  function renderEditor() {
    const nav = $('ed-nav');
    nav.innerHTML = VOCAB.categories.map((c, i) => `<button class="${i === edCat ? 'on' : ''}" style="--c:${c.color}" data-i="${i}"><img alt="" src="${window.AAC_SYMBOLS[c.icon] || ''}">${esc(c.name)}<span class="n">${c.words.length}</span></button>`).join('');
    nav.onclick = e => { const b = e.target.closest('button'); if (b) { edCat = +b.dataset.i; renderEditor(); } };
    const c = VOCAB.categories[edCat];
    const main = $('ed-main');
    let html = '';
    const n = c.frame ? FRAME_TOP : perPage();
    const pages = Math.max(1, Math.ceil((c.words.length + 1) / n));
    for (let p = 0; p < pages; p++) {
      html += `<div class="pagehead">${!c.frame ? `第 ${p + 1} 頁` : p ? '左欄（由上到下 4 格）' : '上排（由左到右 9 格）'}</div><div class="edgrid">`;
      for (let i = p * n; i < Math.min(c.words.length, p * n + n); i++) {
        const w = c.words[i];
        html += `<div class="edcard"><img alt="" src="${symSrc(w)}"><div><div class="t">${esc(w.t)}</div><div class="tg">${esc(w.tg || '')}</div></div>
          <div class="acts"><button data-a="up" data-i="${i}" ${i === 0 ? 'disabled' : ''}>${icon('left')}前移</button><button data-a="down" data-i="${i}" ${i === c.words.length - 1 ? 'disabled' : ''}>後移${icon('right')}</button><button data-a="edit" data-i="${i}">${icon('edit')}編輯</button><button class="del" data-a="del" data-i="${i}">${icon('trash')}</button></div></div>`;
      }
      if (p === pages - 1 && !(c.frame && c.words.length >= FRAME_MAX)) html += `<div class="edcard add" data-a="add">${icon('plus')}新增詞彙</div>`;
      html += '</div>';
    }
    main.innerHTML = html;
    main.onclick = e => {
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      const i = +b.dataset.i, a = b.dataset.a, ws = c.words;
      if (a === 'up') [ws[i - 1], ws[i]] = [ws[i], ws[i - 1]];
      else if (a === 'down') [ws[i + 1], ws[i]] = [ws[i], ws[i + 1]];
      else if (a === 'del') { if (!confirm(`刪除「${ws[i].t}」？`)) return; ws.splice(i, 1); }
      else if (a === 'edit') return openWordForm(edCat, i);
      else if (a === 'add') return openWordForm(edCat, -1);
      saveVocab(); renderEditor();
    };
  }

  // 單詞表單
  let wf = null;
  function allSymbolChoices() {
    const seen = new Map();
    VOCAB.categories.forEach(c => c.words.forEach(w => { if (w && w.s && !seen.has(w.s)) seen.set(w.s, w.t); }));
    window.AAC_VOCAB.categories.forEach(c => c.words.forEach(w => { if (!seen.has(w.s)) seen.set(w.s, w.t); }));
    return [...seen.entries()].map(([s, t]) => ({ s, t }));
  }
  function openWordForm(ci, wi, topics, done) {
    const old = VOCAB.categories[ci].words[wi], w = old || { t: '', s: VOCAB.categories[ci].icon, tg: '' };
    wf = { ci, wi, done, data: clone(w), tg0: w.tg || '' };
    $('wf-color').value = w.c || '';
    document.querySelectorAll('#wordform .wf-mine').forEach(e => { e.hidden = !done; });
    $('wf-say').value = w.say || ''; $('wf-go').innerHTML = '<option value="">不切換</option>' + (topics || []).map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join(''); $('wf-go').value = w.go || ''; $('wf-go-only').checked = w.go ? !!w.goOnly : true; $('wf-go').onchange();
    $('wf-title').textContent = old ? '編輯詞彙' : `新增詞彙到「${VOCAB.categories[ci].name}」`;
    $('wf-text').value = w.t; $('wf-tg').value = w.tg || ''; $('wf-kind').value = w.k || ''; $('wf-search').value = '';
    renderSymPicker(); updateWfPreview();
    $('wordform').classList.add('show');
    setTimeout(() => $('wf-text').focus(), 50);
  }
  function updateWfPreview() { $('wf-preview').src = symSrc(wf.data); }
  function renderSymPicker() {
    const q = $('wf-search').value.trim();
    const list = allSymbolChoices().filter(o => !q || o.t.includes(q));
    $('wf-syms').innerHTML = list.map(o => `<button data-s="${o.s}" class="${!wf.data.img && wf.data.s === o.s ? 'on' : ''}"><img alt="" src="${window.AAC_SYMBOLS[o.s]}">${esc(o.t)}</button>`).join('') || '<div style="color:var(--ink-3);padding:12px">找不到符合的圖片，可以改用自己的照片。</div>';
  }
  $('wf-go').onchange = () => { $('wf-go-row').hidden = !$('wf-go').value; };
  const wfSpoken = () => wf.done && $('wf-say').value.trim() || $('wf-text').value.trim();
  $('wf-search').oninput = renderSymPicker;
  $('wf-auto').onclick = async () => {
    const han = wfSpoken(); if (!han) { toast('請先輸入文字', 'warn'); return; }
    if (!IS_APP) { toast('自動產生台羅需要 Windows 或 Mac 版（或手動輸入）', 'warn'); return; }
    $('wf-auto').disabled = true;
    try { const r = await fetch('app://bsaac/taigi/kip?han=' + encodeURIComponent(han)); const j = await r.json(); if (j.kip) { $('wf-tg').value = j.kip; toast('已產生台羅，建議試聽確認讀音', 'ok'); } else throw new Error(j.error); }
    catch (e) { toast('無法產生台羅（請確認網路）', 'warn'); }
    $('wf-auto').disabled = false;
  };
  $('wf-listen').onclick = () => {
    const t = wfSpoken(); if (!t) return;
    const prev = S.lang; S.lang = 'nan'; speakItems([{ t, tg: $('wf-tg').value.trim() }]).finally(() => { S.lang = prev; });
  };
  $('wf-syms').onclick = e => { const b = e.target.closest('button'); if (!b) return; wf.data.s = b.dataset.s; delete wf.data.img; renderSymPicker(); updateWfPreview(); };
  $('wf-upload').onclick = () => $('wf-file').click();
  $('wf-file').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image(); const url = URL.createObjectURL(f);
    img.onload = () => {
      const size = 320, cv = document.createElement('canvas'); cv.width = cv.height = size;
      const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
      const sc = Math.min(size / img.width, size / img.height), w = img.width * sc, h = img.height * sc;
      g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      wf.data.img = cv.toDataURL('image/jpeg', 0.82); URL.revokeObjectURL(url); updateWfPreview(); renderSymPicker();
    };
    img.src = url; e.target.value = '';
  };
  function closeWordForm() { $('wordform').classList.remove('show'); wf = null; }
  $('wf-close').onclick = closeWordForm; $('wf-cancel').onclick = closeWordForm;
  $('wf-save').onclick = () => {
    const t = $('wf-text').value.trim();
    if (!t) { toast('請輸入文字', 'warn'); $('wf-text').focus(); return; }
    wf.data.t = t; wf.data.tg = $('wf-tg').value.trim();
    const k = $('wf-kind').value; if (k) wf.data.k = k; else if ($('wf-kind').selectedIndex >= 0) delete wf.data.k;   // 清單裡沒有的詞類（否定、代名詞等）保留原樣
    const col = $('wf-color').value; if (col) wf.data.c = col; else delete wf.data.c;
    if (wf.done) {
      const say = $('wf-say').value.trim(), go = $('wf-go').value;
      if (say && say !== t) { if (say !== wf.data.say && wf.data.tg && wf.data.tg === wf.tg0) { wf.data.tg = ''; toast('說出的內容改了，原本的台羅已清掉，請再編輯補上新的', 'warn', 5000); } wf.data.say = say; } else delete wf.data.say;
      if (go) { wf.data.go = go; if ($('wf-go-only').checked) wf.data.goOnly = true; else delete wf.data.goOnly; } else { delete wf.data.go; delete wf.data.goOnly; }
    }
    if (wf.done) { const { done, data } = wf; closeWordForm(); done(data); return; }
    const ws = VOCAB.categories[wf.ci].words;
    if (wf.wi >= 0) ws[wf.wi] = wf.data; else ws.push(wf.data);
    saveVocab(); closeWordForm(); renderEditor();
  };
  $('ed-close').onclick = closeEditor; $('ed-done').onclick = closeEditor;

  /* ---------------- 工具 ---------------- */
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  /* ---------------- 主按鈕 ---------------- */
  function bindMain() {
    $('btn-back').onclick = () => { sentence.pop(); renderSentence(); };
    $('btn-clear').onclick = () => { sentence.length = 0; renderSentence(); stopSpeech(); };
    $('btn-lang').onclick = () => { S.lang = S.lang === 'nan' ? 'zh' : 'nan'; saveSettings(); syncSettingsUI(); renderSentence(); toast(S.lang === 'nan' ? '已切換為台語' : '已切換為國語', 'ok'); if (S.lang === 'nan' && IS_APP && S.taigiAutoPack) Pack.start(); };
    $('btn-speak').onclick = speakAll;
    $('btn-layout').onclick = () => setLayout(S.layout === 'standard' ? 'access' : S.layout === 'access' && Boards.cur() ? 'custom' : 'standard');
    $('btn-prev').onclick = () => turnPage(-1);
    $('btn-next').onclick = () => turnPage(1);
    $('btn-pause').onclick = () => setPaused(!document.body.classList.contains('is-paused'));
    $('btn-sos').onclick = () => {
      const e = baseVocab.emergency;
      toast('🔔 ' + e.t, 'err', 5000);
      speakItems([e, e]);
    };
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && $('calib').classList.contains('show')) { calibCancel = true; $('calib').classList.remove('show'); return; }
      if (e.key === 'Escape' && $('ask-layout').classList.contains('show')) { $('ask-cancel').click(); return; }
      if (e.key === 'Escape') { closeWordForm && $('wordform').classList.contains('show') ? closeWordForm() : Boards.formOpen() ? Boards.closeForm() : Boards.isOpen() ? Boards.close() : $('editor').classList.contains('show') ? closeEditor() : closeDrawer(); }
    });
    window.addEventListener('resize', () => D.reset());
    narrow.addEventListener('change', () => renderBoard());
  }

  /* ---------------- 啟動 ---------------- */
  Boards = window.BSAAC_BOARDS.init({
    $, esc, icon, toast, symSrc, colorOf, store, FRAME_TOP, FRAME_MAX, openWordForm, SYM: window.AAC_SYMBOLS, KEY: K.boards,
    base: () => baseVocab, symbols: allSymbolChoices,
    boardChanged() { if (S.layout !== 'custom') return; pickVocab(); Object.keys(pageOf).forEach(k => { pageOf[k] = 0; }); showCat(); renderBoard(); },
    noBoards() { S.layout = 'standard'; pickVocab(); saveSettings(); catIdx = firstCat(); renderBoard(); syncSettingsUI(); },
    closed(c) { pickVocab(); showCat(c && c.id); renderBoard(); syncSettingsUI(); }
  });
  pickVocab(); showCat();
  hydrateIcons();
  bindSettings(); bindMain();
  renderBoard(); renderSentence(); syncSettingsUI();
  if (S.mode !== 'touch') setTimeout(() => setMode(S.mode), 300);
  // 台語語音包：上次未下載完 → 背景繼續
  if (IS_APP && (S.taigiPack || (S.lang === 'nan' && S.taigiAutoPack))) setTimeout(() => Pack.start(), 2500);

  // Service Worker（僅 http/https 網頁版使用；Electron 版不需要）
  if (!window.BSAAC_MOBILE.native && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').then(() => navigator.serviceWorker.ready).then(r => r.active.postMessage('cache-taigi')).catch(err => console.warn('SW 註冊失敗', err)));
  }

  // 提供給除錯
  window.BSAAC = { S, VOCAB: () => VOCAB, setMode, speak, speakItems, Pack, T, D, setLayout, Boards };
})();
