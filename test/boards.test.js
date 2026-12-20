// node test/boards.test.js：我的版面的資料處理
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const c = { window: {} }; vm.createContext(c);
for (const f of ['symbols.js', 'vocab.js', 'boards.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', f), 'utf8'), c);
const U = c.window.BSAAC_BOARDS.util, SYM = c.window.AAC_SYMBOLS, V = c.window.AAC_VOCAB, J = x => JSON.parse(JSON.stringify(x)), W = t => ({ t });
// 變大：欄列位置不變
const a = [W('a'), null, W('b'), null, W('c'), null, W('d')];                    // 3×2，d 在第 2 頁第一格
assert.deepStrictEqual(J(U.resize(a, 3, 2, 4, 3)), J([W('a'), null, W('b'), null, null, W('c'), null, null, null, null, null, null, W('d')]));
// 變小：順序不變、不遺失
assert.deepStrictEqual(J(U.resize(a, 3, 2, 2, 2)), J([W('a'), W('b'), W('c'), W('d')]));
for (let n = 0; n < 2000; n++) {
  const r = k => 1 + Math.floor(Math.random() * k), ws = Array.from({ length: r(90) }, (_, i) => Math.random() < .7 ? W('w' + i) : null), names = x => J(x).filter(Boolean).map(w => w.t).sort().join();
  assert.strictEqual(names(U.resize(ws, r(10), r(8), r(10), r(8))), names(ws));
}
// 匯出再匯入：內容相同
const board = { id: 'x', name: '測試', cols: 7, rows: 4, frame: true, categories: J(V.categories) };
board.categories[1].words.splice(2, 0, null); board.categories[1].words[0].h = true; board.categories[1].words[1].c = 'red'; board.categories[1].words[4].say = '我不舒服'; board.categories[1].words[5].go = board.categories[3].id; board.categories[1].words[5].goOnly = true; board.categories[1].words[3].img = 'data:image/jpeg;base64,AAAA';
const back = U.sanitize(J({ app: 'BSAAC', type: 'board', v: 1, board }), SYM);
assert.deepStrictEqual(J({ ...back, id: 'x' }), J(board));
// 惡意或損壞的檔案
assert.strictEqual(U.sanitize({ app: 'x' }, SYM), null); assert.strictEqual(U.sanitize(null, SYM), null); assert.strictEqual(U.sanitize({ app: 'BSAAC', type: 'board', board: { categories: [] } }, SYM), null);
const evil = U.sanitize({ app: 'BSAAC', type: 'board', board: { name: 5, cols: 999, rows: 'x', categories: [{ id: '"><i', name: 'n', color: 'red;background:url(x)', icon: '__proto__', h: true, words: [{ t: 'ok', img: 'x" onerror="alert(1)', s: 'constructor', c: 'toString', k: '"' }, { t: 3 }, 7] }] } }, SYM);
assert.deepStrictEqual(J(evil.categories[0].words), [{ t: 'ok', s: '', tg: '' }]); assert(/^#/.test(evil.categories[0].color)); assert.strictEqual(evil.categories[0].icon, ''); assert(!evil.categories[0].h); assert(/^[\w-]+$/.test(evil.categories[0].id)); assert.strictEqual(evil.cols + 'x' + evil.rows, '7x4');
const link = U.sanitize({ app: 'BSAAC', type: 'board', board: { categories: [{ id: 'a', words: [{ t: 'x', go: 'b b' }, { t: 'y', go: 'zz', goOnly: true }, { t: 'z', go: 'f' }] }, { id: 'b b', words: [] }, { id: 'f', frame: true, words: [] }] } }, SYM);
assert.strictEqual(link.categories[0].words[0].go, link.categories[1].id); assert.deepStrictEqual(J(link.categories[0].words.slice(1)), [{ t: 'y', s: '', tg: '' }, { t: 'z', s: '', tg: '' }]);
console.log('我的版面：資料測試通過');
