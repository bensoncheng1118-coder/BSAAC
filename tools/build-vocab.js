// BSAAC：由 src/vocab.txt 產生 assets/vocab.js 與 assets/symbols.js
// 用法：node tools/build-vocab.js [Mulberry EN 資料夾]　（只有新增圖示時才需要 Mulberry 資料夾；OpenMoji 會自動下載）
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const load = (f, key) => { const c = { window: {} }; vm.runInNewContext(fs.readFileSync(f, 'utf8'), c); return c.window[key]; };
const base = load(path.join(root, 'src', 'pdaac-base.js'), 'AAC_VOCAB');
const SY = load(path.join(root, 'assets', 'symbols.js'), 'AAC_SYMBOLS');
const old = new Map(); base.categories.forEach(c => c.words.forEach(w => old.set(w.t, w)));
const mulDir = process.argv[2];
const mul = new Map();
if (mulDir) fs.readdirSync(mulDir).filter(f => f.endsWith('.svg')).forEach(f => mul.set('m_' + f.slice(0, -4).replace(/_,_/g, '_').replace(/[^A-Za-z0-9]+/g, '_').replace(/_$/, ''), path.join(mulDir, f)));
const b64 = s => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
const charSvg = ch => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="18" fill="#f1f5f9" stroke="#64748b" stroke-width="4"/><text x="50" y="${ch.length > 1 ? 63 : 70}" font-size="${ch.length > 1 ? 36 : 56}" font-weight="700" text-anchor="middle" fill="#0f172a" font-family="Microsoft JhengHei,PingFang TC,Noto Sans TC,sans-serif">${ch}</text></svg>`;
(async () => {
  const cats = []; const bad = []; const need = new Set(); const seen = new Set();
  for (const line of fs.readFileSync(path.join(root, 'src', 'vocab.txt'), 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line[0] === '#') continue;
    const f = line.split('|').map(s => s.trim());
    if (line[0] === '@') { const c = { id: f[0].slice(1), name: f[1], color: f[2], icon: f[3], words: [] }; if (c.id === 'frame') c.frame = true; cats.push(c); need.add(f[3]); continue; }
    const [t, k, m, s, tg] = f, o = old.get(t);
    const w = { t, s: s || (o && o.s), tg: (tg || (o && o.tg) || '').normalize('NFC'), k };
    if (m) w.m = m;
    if (t === '碗(量詞)') { w.t = '碗'; }
    if (seen.has(t)) bad.push('重複 ' + t); seen.add(t);
    if (!w.s || !w.tg) bad.push('缺圖示或台羅 ' + t);
    need.add(w.s); cats[cats.length - 1].words.push(w);
  }
  for (const t of old.keys()) if (!seen.has(t)) bad.push('PDAAC 詞彙遺漏 ' + t);
  need.add(base.emergency.s);
  for (const s of need) {
    if (!s || SY[s]) continue;
    if (s.startsWith('t_')) SY[s] = b64(charSvg(s.slice(2)));
    else if (s.startsWith('m_')) { if (mul.has(s)) SY[s] = b64(fs.readFileSync(mul.get(s))); else bad.push('找不到 Mulberry ' + s); }
    else {
      const r = await fetch(`https://raw.githubusercontent.com/hfg-gmuend/openmoji/master/color/svg/${s.slice(2).replace(/_/g, '-')}.svg`);
      if (r.ok) SY[s] = b64(await r.text()); else bad.push('找不到 OpenMoji ' + s);
    }
  }
  if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; }
  const V = { version: 1, categories: cats, emergency: base.emergency };
  fs.writeFileSync(path.join(root, 'assets', 'vocab.js'), `/* BSAAC 預設詞彙庫（由 src/vocab.txt 產生，請勿直接修改）
 * k：詞類（決定 Fitzgerald Key 顏色與語法規則）　m：量詞　tg：台羅
 * 參考：Universal Core 36 核心詞（CC BY 4.0）、PDAAC v2.1 詞彙、MoCo 與 TD Snap 的編排方式
 */
window.AAC_VOCAB=${JSON.stringify(V, null, 1)};\n`);
  const keys = Object.keys(SY).sort();
  fs.writeFileSync(path.join(root, 'assets', 'symbols.js'), `/* AAC 符號圖庫
 * Mulberry Symbols  (CC BY-SA 4.0) https://github.com/mulberrysymbols/mulberry-symbols
 * OpenMoji          (CC BY-SA 4.0) https://github.com/hfg-gmuend/openmoji
 */
window.AAC_SYMBOLS=${JSON.stringify(Object.fromEntries(keys.map(k => [k, SY[k]])))};\n`);
  console.log(cats.map(c => `${c.name} ${c.words.length}`).join('、'), '共', cats.reduce((n, c) => n + c.words.length, 0));
})();
