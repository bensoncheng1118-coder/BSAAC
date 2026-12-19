// node test/grammar.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const c = { window: {} }; vm.createContext(c);
for (const f of ['vocab.js', 'grammar.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', f), 'utf8'), c);
const { AAC_VOCAB: V, AAC_GRAMMAR: G } = c.window;
const lex = new Map(); V.categories.forEach(x => x.words.forEach(w => lex.has(w.t) || lex.set(w.t, w)));
const run = (s, l) => G.polish(s.split(' ').map(t => lex.get(t) || { t }), l);
const cases = `我 要 水=我要喝水。
要 水=我要喝水。
我 水=我要喝水。
水 要=我要喝水。
飯 不要=不要吃飯。
我 飯 不要=我不要吃飯。
我 開心=我很開心。
我 很 開心=我很開心。
我 不 開心=我不開心。
我 也 累了=我也累了。
我 也 開心=我也很開心。
開心=開心
太冷=太冷了
房間 太冷=房間太冷了。
水 太 熱=水太熱了。
我 上廁所=我要上廁所。
我 要 上廁所=我要上廁所。
我 現在 上廁所=我現在要上廁所。
要 要按摩=要按摩。
不要 要按摩=不要按摩。
我 要 想睡覺=我想睡覺。
喝 喝水=喝水。
水 水=水。
二 藥=兩顆藥。
我 要 二 水=我要喝兩杯水。
我 要 二 杯 水=我要喝兩杯水。
三 兒子=三個兒子。
這個 外套=這件外套。
一個 湯=一碗湯。
我 去 醫院 明天=我明天要去醫院。
去 醫院 明天=明天去醫院。
明天 我 去 醫院=明天我去醫院。
我 昨天 看醫生=我昨天看醫生了。
我 已經 吃藥=我已經吃藥了。
我 手機=我的手機。
我 手機 壞了=我的手機壞了。
太太 手機=太太的手機。
我 太太=我太太。
我 太太 來=我太太來。
我 腳 痛=我腳痛。
痛 腳=腳痛。
頭 痛=頭痛。
我 痛=我很痛。
飯 湯=飯和湯。
我 要 飯 湯=我要吃飯和湯。
我 要 飯 湯 水果=我要吃飯、湯和水果。
兒子 女兒 來=兒子和女兒來。
哪裡 廁所=廁所在哪裡？
廁所 哪裡=廁所在哪裡？
去 哪裡=去哪裡？
你 去 哪裡=你去哪裡？
醫生 哪裡=醫生在哪裡？
哪裡 痛=哪裡痛？
什麼 吃=吃什麼？
你 吃 什麼=你吃什麼？
你 生氣 為什麼=你為什麼生氣？
回家 什麼時候=什麼時候回家？
你 開心 嗎=你開心嗎？
你 要 不要 水=你要不要喝水？
好 不好=好不好？
幫我 眼鏡=幫我拿眼鏡。
眼鏡 幫我=幫我拿眼鏡。
太太 幫我=太太幫我。
開燈 幫我=幫我開燈。
請 幫我 開燈=請幫我開燈。
幫我 醫生=幫我叫醫生。
幫我 扶我起來=請扶我起來。
給我 水=給我水。
給 我 水=給我水。
喝水 不要=不要喝水。
不 要 水=不要喝水。
不 有 水=沒有水。
你好 我 開心=你好，我很開心。
謝謝 再見=謝謝，再見。
頭暈 想躺下=頭暈，想躺下。
我 口渴 要 水=我口渴，要喝水。
好吃 飯=好吃的飯。
熱 水=熱水。
飯 好吃=飯很好吃。
手機 桌子 上面=手機在桌子上面。
醫生 外面=醫生在外面。
我 看電視 在 家=我在家看電視。
我 喜歡 水果=我喜歡水果。
他 醫生=他是醫生。
你 我=你和我。
要 醫生=我要找醫生。
不要 關燈=不要關燈。
我 想 太太=我想太太。
我 想 家=我想家。
要 家=我要回家。
我 去 家=我要回家。
可以 看電視 嗎=可以看電視嗎？
多少錢 水果=水果多少錢？
我 愛 你=我愛你。
醫生 說 我 可以 回家 什麼時候=醫生說我什麼時候可以回家。
你 說 我 可以 回家 什麼時候=你說我什麼時候可以回家？
他 說 你好=他說，你好。
幫我 打電話 女兒 來=幫我打電話叫女兒來。
幫我 打電話 女兒=幫我打電話給女兒。
我 打電話 太太=我要打電話給太太。
水 太 熱 等一下 喝=水太熱了，等一下再喝。
等一下 喝水=等一下再喝水。
等一下=等一下
謝謝 你 幫我=謝謝你幫我。
謝謝 醫生=謝謝醫生。
謝謝 你 再見=謝謝你，再見。
謝謝 你 我 開心=謝謝你，我很開心。
謝謝 我 開心=謝謝，我很開心。`.split('\n').map(l => l.split('='));
let bad = 0;
for (const [i, want] of cases) { const got = run(i).text; if (got !== want) { bad++; console.log(`✗ ${i} → ${got}　(預期 ${want})`); } }
console.log(`${cases.length - bad}/${cases.length} 通過`);
for (const [i, want] of [['我 要 二 水', '我要兩杯水'], ['不 有 這個 外套', '沒有這件外套'], ['我 開心', '我開心']]) { const got = G.polish(i.split(' ').map(t => lex.get(t)), 'zh', 'light').text; if (got !== want) { bad++; console.log('✗ 只調整字詞', i, got); } }
// 台語：補上的字都要有台羅
for (const [i] of cases) for (const x of run(i, 'nan').items) if (!x.tg && lex.has(x.t)) { bad++; console.log('台語缺台羅', i, x.t); }
// 任意組合不應出錯、不應遺失內容（只檢查不當機與非空白）
const all = [...lex.values()]; let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
for (let n = 0; n < 60000; n++) { const ws = Array.from({ length: 1 + rnd(7) }, () => all[rnd(all.length)]); for (const l of ['zh', 'nan']) { const r = G.polish(ws, l); if (!r.text || !r.items.length || /undefined/.test(r.text)) { bad++; console.log('異常', ws.map(w => w.t).join(' '), r.text); } } }
process.exitCode = bad ? 1 : 0;
