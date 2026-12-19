/* =====================================================================
 * BSAAC 自動完善語法（規則式，完全離線）
 * 把依序點選的詞整理成通順的句子：補「很、的、要、量詞」，調整語序與標點。
 *  - 設定中的開關預設關閉；關閉時完全不會改動使用者點選的內容。
 *  - 只使用使用者點選的詞，加上下方 NAN 表列出的小字，不會自行加入其他內容。
 *  - 做法參考 MoCo 的「自動語法」說明；量詞參考 CC-CEDICT（CC BY-SA 4.0）。程式為本專案自行撰寫。
 * 用法：AAC_GRAMMAR.polish([{t,k,m,tg}], 'zh' | 'nan') → { text, items:[{t,tg}], changed }
 * ===================================================================== */
(function () {
  'use strict';
  /* 可能補上的字，以及台語念法（tools/download-taigi.js 會一併下載音檔） */
  const NAN = {
    '我': 'guá', '要': 'beh', '很': 'tsin', '的': 'ê', '和': 'kap', '是': 'sī', '在': 'tī', '去': 'khì', '吃': 'tsia̍h', '喝': 'lim', '坐': 'tsē', '回': 'tńg-khì',
    '拿': 'the̍h', '找': 'tshuē', '叫': 'kiò', '請': 'tshiánn', '給': 'hōo', '再': 'tsiah', '了': 'ah', '一': 'tsi̍t', '這': 'tsit', '那': 'hit', '兩': 'nn̄g',
    '沒有': 'bô', '不可以': 'bē-sái', '不會': 'bē', '不要': 'mài', '不是': 'm̄-sī', '不用': 'm̄-bián', '不知道': 'm̄-tsai', '不一樣': 'bô-kâng', '不好': 'bô hó',
    '杯': 'pue', '碗': 'uánn', '顆': 'lia̍p', '個': 'ê', '條': 'tiâu', '塊': 'tè', '盤': 'puânn', '份': 'hūn', '根': 'ki', '片': 'phìnn', '支': 'ki',
    '雙': 'siang', '件': 'niá', '頂': 'tíng', '副': 'hù', '張': 'tiunn', '台': 'tâi', '班': 'pang', '間': 'king', '本': 'pún', '位': 'uī'
  };
  const KIND = { '不要': 'neg', '不是': 'neg', '不用': 'neg', '沒有': 'neg', '不可以': 'modal', '不會': 'modal', '不知道': 'verb', '不一樣': 'state', '不好': 'state',
    '要': 'modal', '很': 'deg', '的': 'func', '和': 'conj', '是': 'modal', '在': 'prep', '給': 'prep', '再': 'adv', '請': 'soc', '了': 'func', '我': 'pron' };
  const mk = (t, k) => ({ t, tg: NAN[t] || '', k: k || KIND[t] || 'verb', added: true });

  const NOUN = new Set(['food', 'drink', 'drug', 'thing', 'place', 'vehicle', 'person']);
  const PRED = new Set(['verb', 'vp', 'need', 'state', 'adj', 'modal', 'neg', 'help']);
  const ACT = new Set(['verb', 'vp', 'need']);
  const WANT = new Set(['要', '想', '還要', '不要']);
  const EAT = { food: '吃', drink: '喝', drug: '吃', place: '去', vehicle: '坐', person: '找' };
  const PAST = new Set(['昨天', '剛才']);
  const NOWANT = new Set(['昨天', '剛才', '每天', '已經', '正在', '以後']);
  const WANTV = new Set(['吃', '喝', '去', '回', '買', '看', '聽', '玩', '找', '睡']);
  const MOVE = new Set(['出門', '回家', '坐車', '起床', '坐輪椅', '搭捷運', '坐電梯', '上樓', '下樓', '去', '來']);
  const ROLE = new Set(['醫生', '護理師', '治療師', '看護', '老師', '志工', '客人']);
  const STAY = new Set(['坐', '站', '放', '睡', '住']);
  const group = k => (k === 'food' || k === 'drink') ? 'eat' : k;

  /* 自訂詞沒有詞類時，從預設詞彙找同字的詞 */
  let lex = null;
  function lookup(t) {
    if (!lex) { lex = new Map(); const V = window.AAC_VOCAB; V && V.categories.forEach(c => c.words.forEach(w => { if (!lex.has(w.t)) lex.set(w.t, w); })); }
    return lex.get(t);
  }
  const norm = w => { const d = w.k ? w : (lookup(w.t) || {}); return { t: w.t, tg: w.tg || '', k: w.k || d.k || '', m: w.m || d.m || '' }; };

  const is = (x, ...ts) => !!x && ts.includes(x.t);
  const kin = (x, ...ks) => !!x && ks.includes(x.k);
  const noun = x => !!x && NOUN.has(x.k);

  /* ---------- 1. 合併相鄰的詞 ---------- */
  function merge(a, nan) {
    const NEG = { '要': '不要', '是': '不是', '有': '沒有', '用': '不用', '好': '不好', '知道': '不知道', '一樣': '不一樣', '可以': '不可以', '會': '不會' };
    for (let i = 0; i < a.length - 1;) {
      const x = a[i], y = a[i + 1];
      if (x.t === y.t && x.k !== 'num') { a.splice(i + 1, 1); continue; }                                     // 手抖連點兩次
      const aNotA = { '要': '不要', '好': '不好', '是': '不是', '有': '沒有', '一樣': '不一樣' }[x.t];
      if (!nan && aNotA && y.t === aNotA) { a.splice(i, 2, { t: x.t + y.t, tg: '', k: x.t === '好' ? 'state' : 'modal', ask: true }); continue; }   // 要不要、好不好
      if (is(x, '不') && NEG[y.t]) { a.splice(i, 2, mk(NEG[y.t])); continue; }
      if (is(x, '沒有') && is(y, '有')) { a.splice(i + 1, 1); continue; }
      if (WANT.has(x.t) && kin(y, 'vp', 'need') && /^[要想]/.test(y.t)) {
        if (x.t === '要' || x.t === '想') { a.splice(i, 1); continue; }                                        // 要＋想睡覺 → 想睡覺
        a[i + 1] = { ...y, t: y.t.slice(1), tg: y.tg.replace(/^(siūnn )?beh /, '').replace(/^siūnn /, '') }; i++; continue;   // 不要＋要按摩 → 不要按摩
      }
      if (x.k === 'verb' && x.t.length === 1 && kin(y, 'vp', 'need') && y.t[0] === x.t) { a.splice(i, 1); continue; }   // 喝＋喝水 → 喝水
      if (is(x, '給') && is(y, '給我')) { a.splice(i, 1); continue; }
      if (is(x, '幫我') && is(y, '扶我起來')) { a[i] = mk('請'); i++; continue; }
      i++;
    }
    return a;
  }

  /* ---------- 2. 以招呼語、完整句切成小段 ---------- */
  function split(a) {
    const segs = []; let cur = [];
    const flush = () => { if (cur.length) segs.push(cur); cur = []; };
    a.forEach((x, i) => {
      if (is(x, '好') && (cur.length || kin(a[i + 1], 'func'))) { cur.push({ ...x, k: 'adj' }); return; }
      // 等一下＋喝 → 等一下再喝
      if (is(x, '等一下') && kin(a[i + 1], 'verb', 'vp', 'need')) { flush(); cur.push({ ...x, k: 'time' }, mk('再')); return; }
      // 謝謝＋你＋幫我 → 謝謝你幫我
      if (is(x, '謝謝') && kin(a[i + 1], 'pron', 'person') && !is(a[i + 1], '我', '我們')) { flush(); cur.push(x); return; }
      if (cur.length === 2 && is(cur[0], '謝謝') && !(ACT.has(x.k) || kin(x, 'help'))) flush();
      if (is(x, '請')) { flush(); cur.push({ ...x, k: 'please' }); return; }
      if (kin(x, 'soc', 'sent')) { flush(); segs.push([x]); return; }
      cur.push(x);
    });
    flush();
    return segs;
  }

  /* 名詞片語的開頭（往前包含 的／數量／這個） */
  function npStart(a, i) {
    let s = i;
    while (s > 0 && (kin(a[s - 1], 'cl', 'num', 'det') || is(a[s - 1], '的') || (is(a[s], '的') && kin(a[s - 1], 'pron', 'person', 'adj')))) s--;
    return s;
  }
  const subjEnd = a => { let i = 0; if (kin(a[0], 'please')) i = 1; while (i < a.length && (kin(a[i], 'pron', 'person') || is(a[i], '和', '的'))) i++; return i; };
  const move = (a, from, n, to) => { const x = a.splice(from, n); a.splice(to > from ? to - n : to, 0, ...x); };

  /* ---------- 3. 調整語序 ---------- */
  function reorder(a) {
    let i;
    // 開燈＋幫我 → 幫我開燈
    i = a.findIndex(x => is(x, '幫我')); if (i > 0 && i === a.length - 1 && a.slice(0, i).some(x => ACT.has(x.k) || (noun(x) && x.k !== 'person'))) move(a, i, 1, subjEnd(a));
    // 痛＋腳 → 腳痛
    for (i = 0; i < a.length - 1; i++) if (is(a[i], '痛', '癢') && a[i + 1].k === 'body' && !kin(a[i - 1], 'body')) { move(a, i, 1, i + 2); break; }
    // 時間放到動作前面：去醫院＋明天 → 明天去醫院
    i = a.findIndex((x, j) => ((x.k === 'time' && x.t !== '以後') || x.t === '什麼時候') && a.slice(0, j).some(y => PRED.has(y.k)));
    if (i > 0) { const to = subjEnd(a); if (to < i) move(a, i, 1, to); }
    // 為什麼、怎麼 放在句尾 → 移到主詞後
    i = a.length - 1; if (i > 0 && is(a[i], '為什麼', '怎麼') && a.slice(0, i).some(y => PRED.has(y.k))) move(a, i, 1, subjEnd(a));
    // 喝水＋不要 → 不要喝水
    i = a.length - 1;
    if (i > 0 && is(a[i], '不要', '不', '不用') && a.slice(0, i).some(x => ACT.has(x.k)) && !a.slice(0, i).some(x => kin(x, 'modal', 'neg'))) move(a, i, 1, a.findIndex(x => ACT.has(x.k)));
    // 水＋要 → 要水；什麼＋吃 → 吃什麼
    i = a.length - 1;
    if (i > 0 && (kin(a[i], 'verb') || WANT.has(a[i].t) || is(a[i], '有', '沒有', '在'))) {
      let v = i; while (v > 0 && (kin(a[v - 1], 'modal', 'neg', 'verb') || is(a[v - 1], '還要'))) v--;
      const o = v - 1;
      if (o >= 0 && ((noun(a[o]) && a[o].k !== 'person') || is(a[o], '什麼', '東西'))) { const s = npStart(a, o); move(a, s, v - s, a.length); }
    }
    // 哪裡＋廁所 → 廁所在哪裡；多少錢＋水果 → 水果多少錢
    if (is(a[0], '在') && is(a[1], '哪裡') && a.length > 2) a.shift();
    if (is(a[0], '哪裡', '多少錢') && a.length > 1 && a.slice(1).every(x => noun(x) || kin(x, 'pron', 'det', 'num', 'cl', 'body') || is(x, '的'))) a.push(a.shift());
    i = a.length - 1; if (i > 0 && is(a[i], '哪裡') && (noun(a[i - 1]) || kin(a[i - 1], 'pron')) && !a.slice(0, i).some(x => kin(x, 'verb', 'prep'))) a.splice(i, 0, mk('在'));
    // 看電視＋在＋家 → 在家看電視
    i = a.findIndex(x => is(x, '在'));
    if (i > 0 && ACT.has(a[i - 1].k) && !STAY.has(a[i - 1].t) && i + 1 < a.length && a.slice(i + 1).every(x => noun(x) || kin(x, 'loc', 'pos', 'det'))) {
      const v = a.findIndex(x => PRED.has(x.k)); move(a, i, a.length - i, v);
    }
    // 嗎、吧 放句尾
    i = a.findIndex(x => is(x, '嗎', '吧')); if (i >= 0 && i < a.length - 1) a.push(a.splice(i, 1)[0]);
    if (a.length > 1 && is(a[a.length - 1], '嗎') && a.some(x => x.k === 'q' || x.ask)) a.pop();
    return a;
  }

  /* ---------- 4. 補字 ---------- */
  function measure(a) {
    // 量詞：二＋藥 → 兩顆藥；這個＋衣服 → 這件衣服
    for (let i = 0; i < a.length; i++) {
      const x = a[i], y = a[i + 1];
      if (x.k === 'num' && noun(y) && y.m) a.splice(i + 1, 0, { ...mk(y.m, 'cl') });
      if (is(x, '二') && kin(a[i + 1], 'cl') && !kin(a[i - 1], 'num')) a[i] = mk('兩', 'num');
      if (is(x, '一個', '這個', '那個') && noun(y) && y.m && y.m !== '個') a.splice(i, 1, mk(x.t[0], 'det'), mk(y.m, 'cl'));
    }
    return a;
  }
  function fill(a, nan) {
    let i;
    measure(a);
    // 打電話＋女兒 → 打電話給女兒；打電話＋女兒＋來 → 打電話叫女兒來
    i = a.findIndex(x => is(x, '打電話'));
    if (i >= 0 && kin(a[i + 1], 'person', 'pron')) a.splice(i + 1, 0, mk(a.slice(i + 2).some(x => ACT.has(x.k)) ? '叫' : '給'));
    // 位置：手機＋桌子＋上面 → 手機在桌子上面；醫生＋外面 → 醫生在外面
    i = a.length - 1;
    if (i > 0 && kin(a[i], 'loc', 'pos') && !a.some(x => kin(x, 'prep', 'verb', 'need', 'vp', 'modal', 'neg'))) {
      let p = i; if (kin(a[i], 'pos') && i > 1 && noun(a[i - 1]) && (noun(a[i - 2]) || kin(a[i - 2], 'pron'))) p = i - 1;
      if (noun(a[p - 1]) || kin(a[p - 1], 'pron')) a.splice(p, 0, mk('在'));
    }
    // 並列：飯＋湯 → 飯和湯；三項以上用頓號
    for (i = a.length - 1; i > 0; i--) {
      const s = npStart(a, i), p = s - 1;
      if (!noun(a[i]) && !kin(a[i], 'pron')) continue;
      if (p < 0) continue;
      const same = (noun(a[p]) && noun(a[i]) && group(a[p].k) === group(a[i].k)) || (kin(a[p], 'pron') && kin(a[i], 'pron'));
      if (!same || is(a[p], '大家')) continue;
      const later = a.slice(i + 1).find(x => x.list);
      const adj = later && a.indexOf(later) === i + 1;
      a.splice(s, 0, adj ? { t: '、', tg: '', k: 'punct', list: true } : { ...mk('和'), list: true });
    }
    // 的：我＋手機 → 我的手機；好吃＋飯 → 好吃的飯
    for (i = 0; i < a.length - 1; i++) {
      const x = a[i], y = a[i + 1];
      const owned = kin(y, 'thing') || (kin(y, 'food', 'drink', 'drug') && i + 2 < a.length && PRED.has(a[i + 2].k) && !WANT.has(a[i + 2].t));
      if ((kin(x, 'pron') || kin(x, 'person')) && !is(x, '大家') && owned && !is(a[i - 1], '給', '叫')) a.splice(i + 1, 0, mk('的'));
      else if (kin(x, 'adj') && noun(y) && (x.t.length > 1 || kin(a[i - 1], 'deg'))) a.splice(i + 1, 0, mk('的'));
    }
    // 動詞：要＋水 → 要喝水；我＋醫院 → 我要去醫院；幫我＋眼鏡 → 幫我拿眼鏡
    for (i = 0; i < a.length; i++) {
      if (!noun(a[i])) continue;
      const s = npStart(a, i), p = a[s - 1], home = is(a[i], '家'), v = home ? '回' : EAT[a[i].k];
      if (!p) continue;
      if (home && is(p, '去')) { a[s - 1] = mk('回'); continue; }
      if (home && is(p, '想')) continue;
      if (WANT.has(p.t) || p.t === '要不要') { if (v && !(a[i].k === 'person' && p.t !== '要')) { a.splice(s, 0, mk(v)); i++; } }
      else if (is(p, '幫我')) { a.splice(s, 0, mk(a[i].k === 'person' ? '叫' : a[i].k === 'place' ? '去' : '拿')); i++; }
      else if (is(p, '我') && s === 1 && v && a[i].k !== 'person' && !home && !a.slice(i + 1).some(x => PRED.has(x.k) || x.k === 'loc' || x.k === 'pos' || x.k === 'q' || is(x, '在'))) { a.splice(s, 0, mk('要'), mk(v)); i += 2; }
      else if (is(p, '你', '他') && i === a.length - 1 && i === 1 && ROLE.has(a[i].t)) { a.splice(s, 0, mk('是')); i++; }
    }
    // 要：我＋上廁所 → 我要上廁所
    i = a.findIndex(x => PRED.has(x.k));
    if (i > 0 && (a[i].k === 'need' || WANTV.has(a[i].t)) && is(a[0], '我', '我們') && a.slice(1, i).every(x => x.k === 'time') && !a.some(x => NOWANT.has(x.t) || is(x, '了', '嗎') || x.k === 'q')) a.splice(i, 0, mk('要'));
    // 主詞：要＋喝水 → 我要喝水（「不要…」可能是請別人不要做，所以不補）
    i = a.findIndex(x => x.k !== 'time');
    if (a.length > 1 && i >= 0 && is(a[i], '要', '想', '還要') && !a.some(x => x.k === 'q' || x.ask || is(x, '嗎'))) a.splice(i, 0, mk('我'));
    // 很：我＋開心 → 我很開心
    for (i = 1; i < a.length; i++) {
      const p = a[i - 1], n = a[i + 1];
      if (a[i].k !== 'adj' || kin(n, 'func') || noun(n)) continue;
      if (is(a[i], '痛', '癢') && p.k === 'body') continue;
      if (noun(p) || kin(p, 'pron', 'body', 'loc', 'pos', 'det') || (kin(p, 'time') && i > 1) || is(p, '也', '都')) { a.splice(i, 0, mk('很')); i++; }
    }
    // 了：太冷 → 太冷了；昨天＋看醫生 → 昨天看醫生了（台語不加）
    if (!nan) {
      const l = a[a.length - 1];
      const ends = /了$/.test(l.t) || kin(l, 'func', 'q', 'punct');
      const deg = a.length > 1 && is(a[a.length - 2], '太') && kin(l, 'adj');
      const done = a.length > 1 && a.some(x => PAST.has(x.t) || is(x, '已經')) && a.some(x => ACT.has(x.k)) && !a.some(x => kin(x, 'neg'));
      if (!ends && (deg || (kin(l, 'state') && /^太/.test(l.t)) || done)) a.push(mk('了'));
    }
    return a;
  }

  /* ---------- 5. 句中停頓 ---------- */
  function commas(a) {
    for (let i = 0; i < a.length - 1; i++) {
      const x = a[i], y = a[i + 1];
      const pause = (kin(x, 'state') || (kin(x, 'adj') && !is(x, '害怕', '擔心'))) && (PRED.has(y.k) || kin(y, 'pron', 'help'))
        || kin(x, 'vp', 'need') && !MOVE.has(x.t) && (kin(y, 'vp', 'need', 'pron', 'state', 'help') || WANT.has(y.t))
        || noun(x) && kin(y, 'pron') || is(y, '可是') ;
      if (pause) a.splice(++i, 0, { t: '，', tg: '', k: 'punct' });
    }
    return a;
  }

  /* level：'full' 完整；'light' 只處理量詞與否定詞，不補字、不調語序、不加標點 */
  function polish(words, lang, level) {
    const nan = lang === 'nan';
    const src = (words || []).filter(w => w && w.t);
    const raw = src.map(w => w.t).join('');
    if (!src.length) return { text: '', items: [], changed: false };
    if (level === 'light') {
      const NEG = { '要': '不要', '是': '不是', '有': '沒有', '用': '不用', '好': '不好', '知道': '不知道', '一樣': '不一樣', '可以': '不可以', '會': '不會' };
      const a = src.map(norm);
      for (let i = 0; i < a.length - 1; i++) if (is(a[i], '不') && NEG[a[i + 1].t]) a.splice(i, 2, mk(NEG[a[i + 1].t]));
      const t = measure(a).map(x => x.t).join('');
      return { text: t, items: a.map(x => ({ t: x.t, tg: x.tg })), changed: t !== raw };
    }
    const segs = split(merge(src.map(norm), nan));
    let text = '', items = [];
    segs.forEach((seg, n) => {
      const build = x => x.length > 1 || kin(x[0], 'state') ? commas(fill(reorder(x), nan)) : x;
      // 醫生＋說＋（我可以回家什麼時候）：說的內容自成一句，時間和疑問詞不移到「說」前面
      const say = seg.findIndex((x, i) => i > 0 && is(x, '說') && kin(seg[i + 1], 'pron', 'person') && seg.length > i + 2 && seg.slice(0, i).some(y => kin(y, 'pron', 'person')));
      const quoted = say > 0 && !is(seg[0], '你');
      const out = say > 0 ? build(seg.slice(0, say + 1)).concat(build(seg.slice(say + 1))) : build(seg);
      const ask = quoted ? is(out[out.length - 1], '嗎') : out.some(x => x.k === 'q' || x.ask || is(x, '嗎')) || /(嗎|在哪)$/.test(out[out.length - 1].t);
      text += out.map(x => x.t).join('');
      const last = n === segs.length - 1;
      if (!(out.length === 1 && is(out[0], '請') )) text += ask ? '？' : last ? (src.length > 1 ? '。' : '') : kin(out[0], 'sent') ? '。' : '，';
      items = items.concat(out.filter(x => x.k !== 'punct').map(x => ({ t: x.t, tg: x.tg })));
    });
    return { text, items, changed: text.replace(/[，。？、]/g, '') !== raw };
  }

  window.AAC_GRAMMAR = { polish, NAN, kindOf: w => norm(w).k };
})();
