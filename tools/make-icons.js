// 由 build/icon.svg 產生所有平台的圖標。執行：electron tools/make-icons.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), P = (...a) => path.join(root, ...a);
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: 400, height: 400 });
  await w.loadURL('about:blank');
  const svg = fs.readFileSync(P('build/icon.svg'), 'utf8');
  const strip = (s, id) => s.replace(new RegExp(`<!--${id}-->[\\s\\S]*?<!--/${id}-->`), '');
  const variant = {
    normal: svg,
    full: svg.replace(/<rect id="bgr"[^>]*>/, '<rect width="512" height="512" fill="url(#bg)"/>'),
    small: strip(svg, 'text').replace('<g id="art">', '<g id="art" transform="translate(-28 -4) scale(1.11)">'),
    fg: svg.replace(/<rect id="bgr"[^>]*>/, ''),
  };
  // scale：圖案占畫布的比例；shape：circle 為圓形裁切；bg：底色（有底色就不透明）
  const draw = async (kind, W, H = W, { scale = 1, shape = '', bg = '' } = {}) => Buffer.from((await w.webContents.executeJavaScript(`(async()=>{
    const i=new Image();i.src='data:image/svg+xml;base64,${Buffer.from(variant[kind]).toString('base64')}';await i.decode();
    const c=document.createElement('canvas');c.width=${W};c.height=${H};const x=c.getContext('2d',{alpha:${!bg}});x.imageSmoothingQuality='high';
    if('${bg}'){x.fillStyle='${bg}';x.fillRect(0,0,${W},${H})}
    if('${shape}'==='circle'){x.beginPath();x.arc(${W}/2,${H}/2,${W}/2,0,7);x.clip()}
    const s=Math.min(${W},${H})*${scale};x.drawImage(i,(${W}-s)/2,(${H}-s)/2,s,s);return c.toDataURL()})()`)).split(',')[1], 'base64');
  const out = (f, b) => fs.writeFileSync(P(f), b);

  out('build/icon.png', await draw('normal', 1024));
  out('icon-512.png', await draw('normal', 512));
  out('icon-192.png', await draw('normal', 192));
  out('site/icon.png', await draw('normal', 192));

  const sizes = [256, 128, 64, 48, 32, 16], imgs = [];
  for (const s of sizes) imgs.push(await draw(s <= 48 ? 'small' : 'normal', s));
  const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let off = head.length;
  sizes.forEach((s, i) => { const o = 6 + 16 * i; head[o] = head[o + 1] = s % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(imgs[i].length, o + 8); head.writeUInt32LE(off, o + 12); off += imgs[i].length; });
  out('build/icon.ico', Buffer.concat([head, ...imgs]));

  const res = 'mobile/android/app/src/main/res';
  for (const [d, s] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
    out(`${res}/mipmap-${d}/ic_launcher.png`, await draw('normal', s));
    out(`${res}/mipmap-${d}/ic_launcher_round.png`, await draw('full', s, s, { shape: 'circle' }));
    out(`${res}/mipmap-${d}/ic_launcher_foreground.png`, await draw('fg', s * 2.25, s * 2.25, { scale: 0.68 }));
  }
  const ios = 'mobile/ios/App/App/Assets.xcassets';
  out(`${ios}/AppIcon.appiconset/AppIcon-512@2x.png`, await draw('full', 1024, 1024, { bg: '#4338ca' }));
  const { nativeImage } = require('electron');
  const splashes = [...fs.readdirSync(P(res)).filter(d => d.startsWith('drawable')).map(d => `${res}/${d}/splash.png`),
    ...['', '-1', '-2'].map(n => `${ios}/Splash.imageset/splash-2732x2732${n}.png`)].filter(f => fs.existsSync(P(f)));
  for (const f of splashes) { const { width, height } = nativeImage.createFromPath(P(f)).getSize(); out(f, await draw('normal', width, height, { scale: f.includes('ios') ? 0.2 : 0.35, bg: '#e9eef4' })); }

  const mc = 'site/downloads/BSAAC.mobileconfig', icon = (await draw('full', 180, 180, { bg: '#4338ca' })).toString('base64');
  out(mc, fs.readFileSync(P(mc), 'utf8').replace(/(<key>Icon<\/key>\s*<data>)[\s\S]*?(<\/data>)/, `$1${icon}$2`));
  app.exit(0);
}).catch(e => { console.error(e); app.exit(1); });
