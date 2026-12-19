// 檢查每個預設詞（含自動語法補上的小字）都有圖示與台語音檔，並產生 assets/taigi/index.json
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const A = path.join(__dirname, '..', 'assets'), c = { window: {} }; vm.createContext(c);
for (const f of ['vocab.js', 'grammar.js', 'symbols.js']) vm.runInContext(fs.readFileSync(path.join(A, f), 'utf8'), c);
const { AAC_VOCAB: V, AAC_GRAMMAR: G, AAC_SYMBOLS: S } = c.window;
const hash = s => crypto.createHash('sha1').update(String(s).normalize('NFC').replace(/\s+/g, ' ').trim(), 'utf8').digest('hex').slice(0, 20);
const words = V.categories.flatMap(x => x.words).concat(V.emergency), bad = [];
for (const w of words) if (!S[w.s]) bad.push('缺圖示 ' + w.t);
const need = new Map(words.map(w => [hash(w.tg), w.t]).concat(Object.entries(G.NAN).map(([t, k]) => [hash(k), t])));
for (const [h, t] of need) { const f = path.join(A, 'taigi', h + '.wav'); if (!fs.existsSync(f) || fs.statSync(f).size < 500 || !/^(RIFF|ID3)/.test(fs.readFileSync(f).toString('latin1', 0, 4))) bad.push('缺台語音檔 ' + t); }
const files = fs.readdirSync(path.join(A, 'taigi')).filter(f => f.endsWith('.wav'));
if (process.argv[2] === 'prune') files.filter(f => !need.has(f.slice(0, -4))).forEach(f => fs.unlinkSync(path.join(A, 'taigi', f)));
fs.writeFileSync(path.join(A, 'taigi', 'index.json'), JSON.stringify([...need.keys()].map(h => h + '.wav').sort()));
if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; }
console.log(`${words.length} 個詞、${need.size} 段台語音檔，問題 ${bad.length} 個`);
