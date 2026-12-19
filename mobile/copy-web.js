// 把網頁程式複製到手機 App 的 www/（或指定的資料夾）
const fs = require('fs'), path = require('path');
const src = path.resolve(__dirname, '..'), dst = path.resolve(process.argv[2] || path.join(__dirname, 'www'));
fs.rmSync(dst, { recursive: true, force: true }); fs.mkdirSync(dst, { recursive: true });
for (const f of ['index.html', 'manifest.json', 'service-worker.js', 'icon-192.png', 'icon-512.png', 'assets', 'vendor']) fs.cpSync(path.join(src, f), path.join(dst, f), { recursive: true });
console.log('已複製到 ' + dst);
