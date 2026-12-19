// BSAAC：預先下載全部詞彙的台語語音到 assets/taigi/（打包 exe 時會一起帶走，其他電腦也能離線念台語）
// 使用方式（在 C:\BSAAC）：  node tools/download-taigi.js
// 語音來源：意傳科技「媠聲」台語語音合成 https://suisiann.ithuan.tw （每分鐘最多 3 句，全部約 80 分鐘，可中斷後再執行，會從沒下載的繼續）
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');

const root = path.join(__dirname, '..');
const outDir = path.join(root, 'assets', 'taigi');
const TTS = 'https://hapsing.ithuan.tw/bangtsam?taibun=';
const normKip = s => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
const kipHash = s => crypto.createHash('sha1').update(normKip(s), 'utf8').digest('hex').slice(0, 20); // 與 main.js 相同
const sleep = ms => new Promise(r => setTimeout(r, ms));

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'assets', 'vocab.js'), 'utf8'), ctx);
const V = ctx.window.AAC_VOCAB;
const kips = new Map();
V.categories.forEach(c => c.words.forEach(w => w.tg && kips.set(normKip(w.tg), w.t)));
// 「自動完善語法」會補上的小字（很、的、了、量詞…）也要有台語音檔
const gf = path.join(root, 'assets', 'grammar.js');
if (fs.existsSync(gf)) { vm.runInNewContext(fs.readFileSync(gf, 'utf8'), ctx); Object.entries(ctx.window.AAC_GRAMMAR.NAN).forEach(([t, tg]) => tg && kips.set(normKip(tg), t)); }
if (V.emergency && V.emergency.tg) kips.set(normKip(V.emergency.tg), V.emergency.t);

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const todo = [...kips].filter(([k]) => !fs.existsSync(path.join(outDir, kipHash(k) + '.wav')));
  console.log(`共 ${kips.size} 句，已有 ${kips.size - todo.length} 句，需下載 ${todo.length} 句（約 ${Math.ceil(todo.length * 21 / 60)} 分鐘）`);
  let n = 0;
  for (const [kip, han] of todo) {
    n++; const t0 = Date.now();
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const r = await fetch(TTS + encodeURIComponent(kip));
        const buf = Buffer.from(await r.arrayBuffer());
        if (r.ok && buf.length > 500) {
          fs.writeFileSync(path.join(outDir, kipHash(kip) + '.wav'), buf);
          console.log(`[${n}/${todo.length}] ✓ ${han}  ${kip}`);
          break;
        }
        console.log(`[${n}/${todo.length}] 服務回應 ${r.status}，稍後重試… ${han}`);
      } catch (e) { console.log(`[${n}/${todo.length}] 網路錯誤，稍後重試… ${e.message}`); }
      await sleep(30000);
    }
    await sleep(Math.max(1000, 20500 - (Date.now() - t0)));   // 服務限制：每分鐘 3 句
  }
  console.log('完成！重新執行 npm run build 打包，安裝檔就會內建台語語音。');
})();
