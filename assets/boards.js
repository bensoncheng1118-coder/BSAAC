/* =====================================================================
 * BSAAC 我的版面：自己決定格數、圖卡位置、主題與詞彙
 *  - 每個版面是獨立的一份（cols × rows、外框、主題、圖卡），不影響標準版面與大圖卡版面
 *  - words 陣列的索引就是位置：第幾頁第幾格；null 是空格
 *  - BSAAC_BOARDS.util：不需要畫面的函式（test/boards.test.js 會測試）
 *  - BSAAC_BOARDS.init(ctx)：由 app.js 呼叫，提供編輯畫面
 * ===================================================================== */
window.BSAAC_BOARDS = (function () {
  'use strict';
  const COLS = [2, 10], ROWS = [1, 8];
  const COLORS = { yellow: '黃', green: '綠', blue: '藍', orange: '橘', purple: '紫', pink: '粉紅', red: '紅', brown: '棕', gray: '灰', white: '白' };
  const CAT_COLORS = ['#2563eb', '#0891b2', '#0f766e', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#7c3aed', '#475569'];
  const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const clamp = (v, [a, b], d) => { v = Math.round(+v); return v >= a && v <= b ? v : d; };
  /* 複製資料；字串（照片）共用，不會多占記憶體 */
  const copy = o => Array.isArray(o) ? o.map(copy) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, copy(v)])) : o;
  const trim = a => { while (a.length && !a[a.length - 1]) a.pop(); return a; };

  /* 改格數：變大時每張圖卡留在原本的欄列；變小時依序往後排 */
  function resize(words, oc, or, nc, nr) {
    if (nc >= oc && nr >= or) {
      const out = [];
      words.forEach((w, i) => { if (!w) return; const p = Math.floor(i / (oc * or)), r = Math.floor(i % (oc * or) / oc), c = i % oc; out[p * nc * nr + r * nc + c] = w; });
      return Array.from(out, w => w || null);
    }
    return words.filter(Boolean);
  }
  function setSize(b, nc, nr) {
    b.categories.forEach(c => { if (!c.frame) c.words = resize(c.words, b.cols, b.rows, nc, nr); });
    b.cols = nc; b.rows = nr;
  }

  const unlink = w => { delete w.go; delete w.goOnly; };

  /* 匯入的檔案可能來自別人：只留下認得的欄位與安全的內容 */
  function sanitize(raw, SYM) {
    const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
    const word = w => {
      if (!w || typeof w !== 'object' || !str(w.t, 40).trim()) return null;
      const o = { t: str(w.t, 40).trim(), s: typeof w.s === 'string' && Object.prototype.hasOwnProperty.call(SYM, w.s) ? w.s : '', tg: str(w.tg, 160) };
      if (/^[a-z]{1,8}$/.test(w.k || '')) o.k = w.k;
      if (str(w.m, 4)) o.m = str(w.m, 4);
      if (Object.prototype.hasOwnProperty.call(COLORS, w.c)) o.c = w.c;
      if (w.h === true) o.h = true;
      if (str(w.say, 60).trim()) o.say = str(w.say, 60).trim();
      if (typeof w.go === 'string' && w.go) { o.go = w.go; if (w.goOnly === true) o.goOnly = true; }
      if (typeof w.img === 'string' && w.img.length < 4e5 && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(w.img)) o.img = w.img;
      return o;
    };
    const b = raw && raw.app === 'BSAAC' && raw.type === 'board' && raw.board;
    if (!b || !Array.isArray(b.categories)) return null;
    let frame = false;
    const ids = new Set(), idMap = new Map();
    const categories = b.categories.slice(0, 60).filter(c => c && Array.isArray(c.words)).map(c => {
      let id = /^[\w-]{1,40}$/.test(c.id || '') && !ids.has(c.id) ? c.id : newId('c'); ids.add(id); if (typeof c.id === 'string' && !idMap.has(c.id)) idMap.set(c.id, c.frame === true ? '' : id);
      const o = { id, name: str(c.name, 12).trim() || '主題', icon: typeof c.icon === 'string' && Object.prototype.hasOwnProperty.call(SYM, c.icon) ? c.icon : '', color: /^#[0-9a-f]{6}$/i.test(c.color || '') ? c.color : CAT_COLORS[0],
        words: trim(c.words.slice(0, 2000).map(word)) };
      if (c.frame === true && !frame) { frame = true; o.frame = true; }
      if (c.h === true) o.h = true;
      return o;
    });
    if (!categories.some(c => !c.frame)) return null;
    categories.forEach(c => c.words.forEach(w => { if (w && w.go) { const t = idMap.get(w.go); if (t) w.go = t; else unlink(w); } }));
    if (!categories.some(c => !c.frame && !c.h)) delete categories.find(c => !c.frame).h;
    return { id: newId('b'), name: str(b.name, 16).trim() || '匯入的版面', cols: clamp(b.cols, COLS, 7), rows: clamp(b.rows, ROWS, 4), frame: b.frame === true && frame, categories };
  }

  function init(X) {
    const { $, esc, icon, toast, symSrc, colorOf, SYM, store, KEY, FRAME_TOP, FRAME_MAX } = X;
    let MY = store.get(KEY, null);
    if (!MY || !Array.isArray(MY.list)) MY = { cur: '', list: [] };
    const cur = () => MY.list.find(b => b.id === MY.cur) || MY.list[0] || null;
    const save = () => store.set(KEY, MY);

    let cat = 0, page = 0, sel = null, moving = null, undo = [], extra = 0, hiding = false;
    const open = () => $('boarded').classList.contains('show');
    const B = cur;
    const C = () => B().categories[cat];
    const frameCat = () => B().categories.find(c => c.frame);
    const arr = z => z === 'f' ? frameCat().words : C().words;
    const at = s => s && arr(s.z)[s.i] || null;
    const put = (s, w) => { const a = arr(s.z); while (a.length <= s.i) a.push(null); a[s.i] = w; trim(a); };
    const per = () => B().cols * B().rows;
    const pages = () => Math.max(1, Math.ceil(C().words.length / per()), extra);

    /* 每次修改前先存一份，可以復原；空間不足時退回修改前 */
    function change(fn) {
      const before = copy(MY);
      if (fn() === false) return;
      if (!save()) { MY = before; save(); render(); return; }
      undo.push(before); if (undo.length > 30) undo.shift();
      render();
    }
    function doUndo() { const b = undo.pop(); if (!b) return; MY = b; save(); sel = moving = null; X.boardChanged(); render(); }

    /* ---------- 小視窗表單 ---------- */
    let formDone = null;
    function form(title, html, okText, onOk, onInit) {
      $('bf-title').textContent = title; $('bf-body').innerHTML = html; $('bf-ok').textContent = okText || '確定'; $('bf-ok').disabled = false;
      $('bform').classList.add('show');
      formDone = onOk; if (onInit) onInit($('bf-body'));
      const f = $('bf-body').querySelector('input[type=text]'); if (f && matchMedia('(pointer: fine)').matches) f.focus();
    }
    const closeForm = () => { $('bform').classList.remove('show'); formDone = null; $('bf-body').innerHTML = ''; };
    $('bf-cancel').onclick = $('bf-close').onclick = closeForm;
    $('bf-ok').onclick = () => { if (formDone && formDone($('bf-body')) !== false) closeForm(); };

    /* ---------- 版面：新增、改名、刪除、匯出、匯入 ---------- */
    function create(after) {
      const small = matchMedia('(max-width: 640px)').matches, n = MY.list.length + 1;
      form('新增我的版面', `<div class="form"><div class="wide"><label for="bf-name">版面名稱</label><input type="text" id="bf-name" maxlength="16" value="我的版面${n > 1 ? ' ' + n : ''}"></div></div>
        <label class="flabel">從哪裡開始</label>
        <div class="choices" id="bf-from">
          <button type="button" data-v="standard" class="on"><b>複製標準版面</b><small>詞彙最多，再刪掉或搬動不需要的</small></button>
          <button type="button" data-v="access"><b>複製大圖卡版面</b><small>一頁 9 張，適合頭控、眼控</small></button>
          <button type="button" data-v="blank"><b>空白版面</b><small>從零開始，自己一張一張加</small></button>
        </div>`, '建立', el => {
        const from = el.querySelector('.choices .on').dataset.v, base = X.base(), name = el.querySelector('#bf-name').value.trim() || '我的版面';
        const b = { id: newId('b'), name, cols: 3, rows: 3, frame: false, categories: [] };
        if (from === 'blank') { b.cols = small ? 3 : 4; b.categories = [{ id: newId('c'), name: '我的詞彙', icon: base.categories[0].icon, color: CAT_COLORS[0], words: [] }]; }
        else { b.categories = copy(base.categories); if (from === 'standard') { b.frame = b.categories.some(c => c.frame); b.cols = small ? 3 : 7; b.rows = 4; } else b.categories.forEach(c => { delete c.frame; }); }
        if (!add(b)) return false;
        if (after) after();
      }, el => { el.querySelector('#bf-from').onclick = e => { const x = e.target.closest('button'); if (x) el.querySelectorAll('.choices button').forEach(y => y.classList.toggle('on', y === x)); }; });
    }
    function add(b) {
      const before = { cur: MY.cur, list: MY.list.slice() };
      MY.list.push(b); MY.cur = b.id;
      if (!save()) { MY = before; save(); return false; }
      undo = []; reset(); X.boardChanged(); if (open()) render();
      return true;
    }
    const reset = () => { cat = Math.max(0, B() ? B().categories.findIndex(c => !c.frame) : 0); page = 0; extra = 0; sel = moving = null; };
    function rename() {
      form('版面改名', `<div class="form"><div class="wide"><label for="bf-name">版面名稱</label><input type="text" id="bf-name" maxlength="16" value="${esc(B().name)}"></div></div>`, '儲存',
        el => { const v = el.querySelector('#bf-name').value.trim(); if (!v) { toast('請輸入名稱', 'warn'); return false; } change(() => { B().name = v; }); });
    }
    function remove() {
      if (!confirm(`確定要刪除「${B().name}」嗎？這個版面的圖卡和照片都會刪除，無法復原。建議先匯出備份。`)) return;
      MY.list = MY.list.filter(b => b.id !== B().id); MY.cur = MY.list[0] ? MY.list[0].id : ''; save(); undo = [];
      if (!MY.list.length) { $('boarded').classList.remove('show'); X.noBoards(); toast('已刪除版面，換回標準版面', 'ok'); return; }
      reset(); X.boardChanged(); render();
    }
    function duplicate() {
      const b = copy(B()); b.id = newId('b'); b.name = (b.name.slice(0, 13) + ' 複製').slice(0, 16);
      if (add(b)) toast(`已複製成「${b.name}」，修改不會影響原本的版面`, 'ok', 4000);
    }
    async function exportBoard() {
      const b = B(), name = `BSAAC-${b.name.replace(/[\\/:*?"<>|\s]+/g, '-')}.json`;
      const text = JSON.stringify({ app: 'BSAAC', type: 'board', v: 1, board: b });
      try { const how = await window.BSAAC_MOBILE.saveFile(name, text); if (how !== 'cancel') toast(how === 'share' ? '請選擇要把檔案存到哪裡' : `已匯出 ${name}`, 'ok', 4000); }
      catch (e) { console.warn(e); toast('匯出失敗，請再試一次', 'err'); }
    }
    async function importFile(f) {
      let b = null;
      if (f.size < 2e7) { try { b = sanitize(JSON.parse(await f.text()), SYM); } catch (e) {} }
      if (!b) { toast('這不是 BSAAC 的版面檔，無法匯入', 'err', 4000); return; }
      if (add(b)) toast(`已匯入「${b.name}」`, 'ok');
    }

    /* ---------- 主題 ---------- */
    function editCat(isNew) {
      const c = isNew ? { name: '', icon: X.base().categories[1].icon, color: CAT_COLORS[B().categories.length % CAT_COLORS.length] } : C();
      let ic = c.icon, co = c.color;
      form(isNew ? '新增主題' : '編輯主題', `<div class="form"><div class="wide"><label for="bf-name">主題名稱</label><input type="text" id="bf-name" maxlength="8" value="${esc(c.name)}" placeholder="例如：上學、我的家人"></div></div>
        <label class="flabel">顏色</label><div class="swatches">${[...new Set([co, ...CAT_COLORS])].map(x => `<button type="button" data-c="${x}" style="background:${x}" class="${x === co ? 'on' : ''}" aria-label="顏色 ${x}"></button>`).join('')}</div>
        <label class="flabel" for="bf-q">圖示</label><input type="text" class="search" id="bf-q" placeholder="搜尋圖庫（例如：家、車、水）"><div class="symgrid" id="bf-syms"></div>`, isNew ? '新增' : '儲存', el => {
        const name = el.querySelector('#bf-name').value.trim(); if (!name) { toast('請輸入主題名稱', 'warn'); return false; }
        change(() => {
          if (isNew) { B().categories.push({ id: newId('c'), name, icon: ic, color: co, words: [] }); cat = B().categories.length - 1; page = extra = 0; sel = null; }
          else Object.assign(C(), { name, icon: ic, color: co });
        });
      }, el => {
        const q = el.querySelector('#bf-q'), list = el.querySelector('#bf-syms'), all = X.symbols();
        const draw = () => { const v = q.value.trim(); list.innerHTML = all.filter(o => !v || o.t.includes(v)).map(o => `<button type="button" data-s="${o.s}" class="${o.s === ic ? 'on' : ''}"><img alt="" src="${SYM[o.s]}">${esc(o.t)}</button>`).join(''); };
        q.oninput = draw; draw();
        list.onclick = e => { const b = e.target.closest('button'); if (b) { ic = b.dataset.s; list.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); } };
        el.querySelector('.swatches').onclick = e => { const b = e.target.closest('button'); if (b) { co = b.dataset.c; el.querySelectorAll('.swatches button').forEach(x => x.classList.toggle('on', x === b)); } };
      });
    }
    const visibleLeft = () => B().categories.filter(c => !c.frame && !c.h && c !== C()).length;
    function moveCat(d) {
      const cs = B().categories; let j = cat + d; while (cs[j] && cs[j].frame) j += d;
      if (!cs[j]) return;
      change(() => { const c = cs.splice(cat, 1)[0]; cs.splice(j, 0, c); cat = j; sel = moving = null; });
    }
    function hideCat() { if (!C().h && !visibleLeft()) { toast('至少要留一個看得到的主題', 'warn'); return; } change(() => { if (C().h) delete C().h; else C().h = true; }); }
    function delCat() {
      if (!visibleLeft()) { toast('至少要留一個看得到的主題', 'warn'); return; }
      const n = C().words.filter(Boolean).length;
      if (n && !confirm(`刪除主題「${C().name}」和裡面的 ${n} 張圖卡？`)) return;
      change(() => { const id = C().id; B().categories.splice(cat, 1); B().categories.forEach(c => c.words.forEach(w => { if (w && w.go === id) unlink(w); })); reset(); });
    }

    /* ---------- 圖卡 ---------- */
    function swap(a, b) {
      if (!a || !b || (a.z === b.z && a.i === b.i && (a.z === 'f' || a.cat === b.cat))) { moving = null; render(); return; }
      if (a.copy) {
        if (at(b)) { toast('請選一個空格來放複製的圖卡', 'warn'); return; }
        change(() => { put(b, copy((a.z === 'f' ? frameCat().words : B().categories[a.cat].words)[a.i])); moving = null; sel = { z: b.z, i: b.i }; });
        return;
      }
      change(() => {
        const A = a.z === 'f' ? frameCat().words : B().categories[a.cat].words, wa = A[a.i], wb = at(b) || null;
        put(b, wa); while (A.length <= a.i) A.push(null); A[a.i] = wb; trim(A);
        moving = null; sel = { z: b.z, i: b.i };
      });
    }
    function pickWords() {
      const start = { ...sel }, chosen = new Map(), base = X.base(), seen = new Set(), all = [];
      base.categories.forEach(c => c.words.forEach(w => { if (w && !seen.has(w.t)) { seen.add(w.t); all.push({ w, c: c.id }); } }));
      form('從詞庫加入', `<div class="pickbar"><input type="text" class="search" id="bf-q" placeholder="搜尋詞彙（例如：水、痛、回家）"><select id="bf-cat"><option value="">全部主題</option>${base.categories.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></div>
        <p class="hint">可以一次選很多張，會從選取的格子開始，依序放進空格。</p><div class="symgrid tall" id="bf-syms"></div>`, '加入', () => {
        if (!chosen.size) { toast('請先選擇詞彙', 'warn'); return false; }
        change(() => {
          let i = start.i, left = 0;
          for (const w of chosen.values()) {
            while (arr(start.z)[i]) i++;
            if (start.z === 'f' && i >= FRAME_MAX) { left++; continue; }
            put({ z: start.z, i }, copy(w)); i++;
          }
          if (left) toast(`外框只有 ${FRAME_MAX} 格，有 ${left} 張放不下`, 'warn', 4000);
        });
      }, el => {
        const q = el.querySelector('#bf-q'), s = el.querySelector('#bf-cat'), list = el.querySelector('#bf-syms');
        const draw = () => { const v = q.value.trim(); list.innerHTML = all.filter(o => (!v || o.w.t.includes(v)) && (!s.value || o.c === s.value)).map(o => `<button type="button" data-i="${all.indexOf(o)}" class="${chosen.has(o.w.t) ? 'on' : ''}"><img alt="" src="${symSrc(o.w)}">${esc(o.w.t)}</button>`).join('') || '<p class="hint">找不到，可以關閉後按「新增自己的詞」。</p>'; };
        q.oninput = s.onchange = draw; draw();
        list.onclick = e => { const b = e.target.closest('button'); if (!b) return; const w = all[+b.dataset.i].w; chosen.has(w.t) ? chosen.delete(w.t) : chosen.set(w.t, w); b.classList.toggle('on'); $('bf-ok').textContent = chosen.size ? `加入 ${chosen.size} 張` : '加入'; };
      });
    }

    /* ---------- 畫面 ---------- */
    const slot = (z, i) => {
      const w = arr(z)[i], on = sel && sel.z === z && sel.i === i, mv = moving && moving.z === z && moving.i === i && (z === 'f' || moving.cat === cat);
      return `<button type="button" class="slot ${w ? colorOf(w) : 'blank'}${w && w.h ? ' hid' : ''}${w && w.go ? ' link' : ''}${on ? ' sel' : ''}${mv ? ' mv' : ''}" data-z="${z}" data-i="${i}" aria-label="${w ? esc(w.t) + (w.h ? '（隱藏）' : '') : '空格'}">${w ? `<img alt="" src="${symSrc(w)}" draggable="false"><span>${esc(w.t)}</span>` : icon('plus')}</button>`;
    };
    function render() {
      const b = B(); if (!b || !open()) return;
      if (!b.categories[cat] || b.categories[cat].frame) reset();
      page = Math.min(page, pages() - 1);
      const n = per(), btn = (a, t, i, dis) => `<button type="button" class="btn" data-a="${a}" ${dis ? 'disabled' : ''}>${i ? icon(i) : ''}${t}</button>`;
      $('be-top').innerHTML = `<select id="be-sel" aria-label="選擇版面">${MY.list.map(x => `<option value="${x.id}" ${x === b ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
        ${btn('new', '新增版面', 'plus')}${btn('rename', '改名', 'edit')}${btn('dup', '複製版面')}${btn('export', '匯出')}${btn('import', '匯入')}${btn('remove', '刪除版面', 'trash')}`;
      const step = (k, name, [lo, hi]) => `<div class="step"><span>${name}</span><button type="button" data-a="${k}-" ${b[k] <= lo ? 'disabled' : ''} aria-label="減少${name}">−</button><b>${b[k]}</b><button type="button" data-a="${k}+" ${b[k] >= hi ? 'disabled' : ''} aria-label="增加${name}">＋</button></div>`;
      $('be-size').innerHTML = step('cols', '欄', COLS) + step('rows', '列', ROWS) + `<span class="per">一頁 ${n} 格</span><label class="chk"><input type="checkbox" id="be-frame" ${b.frame ? 'checked' : ''}>固定核心詞外框</label>` + btn('undo', '復原', 'reset', !undo.length) + btn('hiding', hiding ? '結束隱藏模式' : '隱藏模式', 'eye');
      $('be-cats').innerHTML = b.categories.map((c, i) => c.frame ? '' : `<button type="button" class="${i === cat ? 'on' : ''}${c.h ? ' hid' : ''}" style="--c:${c.color}" data-cat="${i}"><img alt="" src="${SYM[c.icon] || ''}">${esc(c.name)}${c.h ? '（隱藏）' : ''}</button>`).join('') + `<button type="button" class="addcat" data-a="newcat">${icon('plus')}新增主題</button>`;
      $('be-catacts').innerHTML = btn('editcat', '編輯主題', 'edit') + btn('cat-', '往前', 'left') + btn('cat+', '往後', 'right') + btn('hidecat', C().h ? '顯示主題' : '隱藏主題', 'eye') + btn('delcat', '刪除主題', 'trash');
      let h = '';
      if (b.frame) h += `<div class="be-bar">${Array.from({ length: FRAME_TOP }, (_, i) => slot('f', i)).join('')}</div><div class="be-col">${Array.from({ length: FRAME_MAX - FRAME_TOP }, (_, i) => slot('f', FRAME_TOP + i)).join('')}</div>`;
      h += `<div class="be-grid" style="--cols:${b.cols};--rows:${b.rows}">${Array.from({ length: n }, (_, i) => slot('g', page * n + i)).join('')}</div>`;
      const cv = $('be-canvas'); cv.className = 'be-canvas' + (b.frame ? ' framed' : ''); cv.innerHTML = h;
      $('be-page').innerHTML = `${btn('page-', '', 'left', page === 0)}<b>第 ${page + 1} / ${pages()} 頁</b>${btn('page+', '', 'right', page >= pages() - 1)}${btn('addpage', '加一頁', 'plus')}`;
      const w = at(sel);
      $('boarded').classList.toggle('hiding', hiding);
      $('be-acts').innerHTML = hiding ? `<span>點圖卡就能隱藏或顯示，位置不變。</span>${btn('hideall', '這個主題全部隱藏')}${btn('showall', '全部顯示')}${btn('hiding', '結束', 'close')}`
        : moving ? `<span>${moving.copy ? '點一個空格放複製的圖卡，可以先換主題或換頁。' : '點一下要放的格子，可以先換主題或換頁。放到有圖卡的格子會互換。'}</span>${btn('cancelmove', moving.copy ? '取消複製' : '取消移動', 'close')}`
        : !sel ? '<span>點一個格子來編輯，或按住圖卡拖到別的格子。</span>'
          : w ? `<b>${esc(w.t)}</b>${btn('edit', '編輯', 'edit')}${btn('move', '移動')}${btn('copy', '複製')}${btn('hide', w.h ? '顯示' : '隱藏', 'eye')}${btn('del', '刪除', 'trash')}`
            : `<b>空格</b>${btn('pick', '從詞庫加入', 'book')}${btn('add', '新增自己的詞', 'plus')}`;
    }
    const acts = {
      new: () => create(), rename, remove, dup: duplicate, export: exportBoard, import: () => $('be-file').click(), undo: doUndo,
      'cols-': () => size(-1, 0), 'cols+': () => size(1, 0), 'rows-': () => size(0, -1), 'rows+': () => size(0, 1),
      newcat: () => editCat(true), editcat: () => editCat(false), 'cat-': () => moveCat(-1), 'cat+': () => moveCat(1), hidecat: hideCat, delcat: delCat,
      'page-': () => { page--; if (!moving) sel = null; render(); }, 'page+': () => { page++; if (!moving) sel = null; render(); },
      addpage: () => { extra = pages() + 1; page = extra - 1; if (!moving) sel = null; render(); },
      cancelmove: () => { moving = null; render(); }, move: () => { moving = { ...sel, cat }; render(); },
      copy: () => { moving = { ...sel, cat, copy: true }; render(); },
      hiding: () => { hiding = !hiding; sel = moving = null; render(); },
      hideall: () => change(() => { C().words.forEach(w => { if (w) w.h = true; }); }), showall: () => change(() => { C().words.forEach(w => { if (w) delete w.h; }); }),
      pick: pickWords, add: () => edit(), edit: () => edit(),
      hide: () => change(() => { const w = at(sel); if (w.h) delete w.h; else w.h = true; }),
      del: () => change(() => put(sel, null))
    };
    function size(dc, dr) { change(() => { setSize(B(), B().cols + dc, B().rows + dr); page = extra = 0; sel = moving = null; }); }
    function edit() {
      const s = { ...sel }, ci = s.z === 'f' ? B().categories.findIndex(c => c.frame) : cat;
      X.openWordForm(ci, s.i, B().categories.filter(c => !c.frame).map(c => ({ id: c.id, name: c.name + (c.h ? '（隱藏）' : '') })), data => { const old = at(s); if (old && old.h) data.h = true; change(() => put(s, data)); });
    }
    $('boarded').addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if (a && !a.disabled) { acts[a.dataset.a](); return; }
      const c = e.target.closest('[data-cat]'); if (c) { cat = +c.dataset.cat; page = extra = 0; if (!moving) sel = null; render(); }
    });
    $('boarded').addEventListener('change', e => {
      if (e.target.id === 'be-sel') { MY.cur = e.target.value; save(); undo = []; reset(); X.boardChanged(); render(); }
      if (e.target.id === 'be-frame') { const on = e.target.checked; change(() => { if (on && !frameCat()) B().categories.unshift({ id: newId('c'), name: '固定核心詞', icon: X.base().categories[0].icon, color: '#475569', frame: true, words: [] }), cat++; B().frame = on; sel = moving = null; }); }
      if (e.target.id === 'be-file') { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); }
    });
    /* 點選與拖曳：移動超過 8px 才算拖曳 */
    let drag = null;
    const cv = $('be-canvas'), slotAt = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest('#be-canvas .slot'); };
    const ref = el => ({ z: el.dataset.z, i: +el.dataset.i, cat });
    const endDrag = () => { if (drag && drag.ghost) drag.ghost.remove(); cv.querySelectorAll('.over').forEach(x => x.classList.remove('over')); drag = null; };
    cv.addEventListener('pointerdown', e => { const el = e.target.closest('.slot'); if (!el || e.button) return; drag = { el, x: e.clientX, y: e.clientY, id: e.pointerId }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.ghost) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8 || drag.el.classList.contains('blank')) return;
        const r = drag.el.getBoundingClientRect(), g = drag.el.cloneNode(true); g.classList.add('ghost'); g.style.width = r.width + 'px'; g.style.height = r.height + 'px'; $('boarded').appendChild(g); drag.ghost = g;
      }
      drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px';
      cv.querySelectorAll('.over').forEach(x => x.classList.remove('over'));
      const t = slotAt(e.clientX, e.clientY); if (t) t.classList.add('over');
    });
    cv.addEventListener('pointerup', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag, t = slotAt(e.clientX, e.clientY); endDrag();
      if (d.ghost) { if (t) swap(ref(d.el), ref(t)); return; }
      if (t === d.el) tap(ref(d.el));
    });
    cv.addEventListener('pointercancel', endDrag);
    cv.addEventListener('keydown', e => { const el = e.target.closest('.slot'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); const r = ref(el); tap(r); const n = cv.querySelector(`[data-z="${r.z}"][data-i="${r.i}"]`); if (n) n.focus(); } });
    function tap(s) { if (hiding) { const w = at(s); if (w) change(() => { if (w.h) delete w.h; else w.h = true; }); return; } if (moving) { swap(moving, s); return; } sel = { z: s.z, i: s.i }; render(); }

    const close = () => { $('boarded').classList.remove('show'); endDrag(); moving = sel = null; hiding = false; undo = []; X.closed(B() ? B().categories[cat] : null); };
    $('be-done').onclick = close;
    return {
      cur, save, list: () => MY.list, create, isOpen: open, close,
      formOpen: () => $('bform').classList.contains('show'), closeForm,
      open(id) { undo = []; reset(); const i = B().categories.findIndex(c => c.id === id && !c.frame); if (i >= 0) cat = i; $('boarded').classList.add('show'); render(); }
    };
  }
  return { init, COLORS, util: { resize, setSize, sanitize, trim, copy } };
})();
