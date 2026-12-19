// BSAAC Electron 主程式（Windows／Mac）
// 以自訂 app:// 協定載入網頁（等同 https 安全環境），讓攝影機、AI 模型(WASM)、ES module 都能正常運作。
// 另提供本機「台語語音服務」：app://bsaac/taigi/...
//   - 語音來源：意傳科技「媠聲」台語語音合成（https://suisiann.ithuan.tw，開源 MIT）
//   - 下載過的音檔存在電腦裡，之後離線也能播放
const { app, BrowserWindow, protocol, net, session, Menu, shell, systemPreferences } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);

/* ---------------- 台語語音 ---------------- */
const TAIGI_TTS = 'https://hapsing.ithuan.tw/bangtsam?taibun=';   // 輸入：台羅拼音（KIP）
const TAIGI_KIP = 'https://hokbu.ithuan.tw/tau';                    // 漢字 → 台羅
const RATE_MAX = 3, RATE_WINDOW = 60 * 1000;                        // 服務限制：每分鐘 3 句
const recent = [];

const normKip = s => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
const kipHash = s => crypto.createHash('sha1').update(normKip(s), 'utf8').digest('hex').slice(0, 20);
let cacheDir = null;
const bundledDir = () => path.join(__dirname, 'assets', 'taigi');

function findAudio(kip) {
  const h = kipHash(kip);
  for (const dir of [bundledDir(), cacheDir]) {
    const f = path.join(dir, h + '.wav');
    if (fs.existsSync(f) && fs.statSync(f).size > 500) return f;
  }
  return null;
}

function rateLeft() {
  const now = Date.now();
  while (recent.length && now - recent[0] > RATE_WINDOW) recent.shift();
  return { left: RATE_MAX - recent.length, waitMs: recent.length >= RATE_MAX ? RATE_WINDOW - (now - recent[0]) + 300 : 0 };
}

async function hanToKip(han) {
  const r = await net.fetch(TAIGI_KIP, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'taibun=' + encodeURIComponent(han)
  });
  if (!r.ok) throw new Error('KIP ' + r.status);
  const j = await r.json();
  return normKip((j.kiatko || []).map(x => x.KIP).join(' '));
}

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
const audioType = b => b.toString('latin1', 0, 3) === 'ID3' ? 'audio/mpeg' : 'audio/wav';   // 服務給的多半是 MP3
const audioResp = f => new Response(fs.readFileSync(f), { status: 200, headers: { 'Content-Type': audioType(fs.readFileSync(f)), 'Cache-Control': 'no-cache' } });

async function handleTaigi(url) {
  const action = url.pathname.replace(/^\/taigi\/?/, '');
  const q = url.searchParams;
  try {
    if (action === 'kip') {                         // 漢字 → 台羅
      return json({ kip: await hanToKip(q.get('han') || '') });
    }
    if (action === 'status') {                      // 一次檢查多句是否已有音檔
      const list = JSON.parse(q.get('list') || '[]');
      return json({ have: list.map(k => !!findAudio(k)), rate: rateLeft() });
    }
    if (action === 'get') {
      let kip = normKip(q.get('t'));
      if (!kip && q.get('han')) kip = await hanToKip(q.get('han'));
      if (!kip) return json({ error: 'empty' }, 400);
      const hit = findAudio(kip);
      if (hit) return audioResp(hit);
      if (q.get('cacheOnly') === '1') return json({ error: 'not-cached' }, 404);
      const rl = rateLeft();
      if (rl.left <= 0) return json({ error: 'rate-limit', waitMs: rl.waitMs }, 429);
      recent.push(Date.now());
      const r = await net.fetch(TAIGI_TTS + encodeURIComponent(kip));
      const buf = Buffer.from(await r.arrayBuffer());
      if (!r.ok || buf.length < 500) return json({ error: 'tts-' + r.status }, r.status === 429 ? 429 : 502);
      fs.mkdirSync(cacheDir, { recursive: true });
      const f = path.join(cacheDir, kipHash(kip) + '.wav');
      fs.writeFileSync(f, buf);
      return audioResp(f);
    }
    return json({ error: 'unknown' }, 404);
  } catch (e) {
    console.error('taigi', e);
    return json({ error: String(e && e.message || e) }, 503);
  }
}

/* ---------------- 視窗 ---------------- */
function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#e9eef4',
    autoHideMenuBar: true,
    title: 'BSAAC 溝通板',
    icon: path.join(__dirname, 'build', 'icon.ico'),
    webPreferences: { nodeIntegration: false, contextIsolation: true, backgroundThrottling: false }
  });
  // 外部連結用系統瀏覽器開啟
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.loadURL('app://bsaac/index.html');
  // F11 全螢幕、F12 開發者工具
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') win.setFullScreen(!win.isFullScreen());
    if (input.key === 'F12') win.webContents.toggleDevTools();
  });
}

app.whenReady().then(() => {
  // Mac 需要選單才有 Cmd+C／Cmd+V／Cmd+Q
  if (process.platform === 'darwin') Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]));
  else Menu.setApplicationMenu(null);
  cacheDir = path.join(app.getPath('userData'), 'taigi-cache');
  const root = __dirname;
  protocol.handle('app', (req) => {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/taigi/')) return handleTaigi(url);
    const file = path.normalize(path.join(root, decodeURIComponent(url.pathname)));
    if (!file.startsWith(root)) return new Response('Forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // 允許攝影機
  session.defaultSession.setPermissionRequestHandler(async (wc, permission, cb) => {
    if (!['media', 'camera'].includes(permission)) return cb(false);
    if (process.platform === 'darwin') return cb(await systemPreferences.askForMediaAccess('camera'));   // Mac 會跳出系統的攝影機詢問
    cb(true);
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission) => ['media', 'camera'].includes(permission));
  createWindow();
});

app.on('window-all-closed', () => app.quit());

