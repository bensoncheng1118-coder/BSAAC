// BSAAC 手機版轉接（Android／iOS App 與網頁版共用；Windows／Mac 版走 main.js，不受影響）
//  - 台語：優先播放內建音檔 assets/taigi/（離線），沒有才上網取得
//  - 手機 App：國語用手機內建 TTS（WebView 沒有 speechSynthesis 語音）
(function () {
  const C = window.Capacitor;
  const native = !!(C && C.isNativePlatform && C.isNativePlatform());
  const TTS = native && C.Plugins && C.Plugins.TextToSpeech;
  const normKip = s => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  async function kipHash(s) {
    return sha1(new TextEncoder().encode(normKip(s))).slice(0, 20);
  }
  /* iOS App 的 capacitor:// 不一定提供 crypto.subtle，備用純 JS SHA-1 */
  function sha1(bytes) {
    const l = bytes.length, n = ((l + 8 >> 6) + 1) * 16, w = new Uint32Array(n), x = new Uint32Array(80);
    for (let i = 0; i < l; i++) w[i >> 2] |= bytes[i] << (24 - i % 4 * 8);
    w[l >> 2] |= 0x80 << (24 - l % 4 * 8); w[n - 1] = l * 8;
    let h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
    const rot = (v, s) => (v << s) | (v >>> (32 - s));
    for (let i = 0; i < n; i += 16) {
      let [a, b, c, d, e] = h;
      for (let j = 0; j < 80; j++) {
        x[j] = j < 16 ? w[i + j] : rot(x[j - 3] ^ x[j - 8] ^ x[j - 14] ^ x[j - 16], 1);
        const f = j < 20 ? ((b & c) | (~b & d)) + 0x5a827999 : j < 40 ? (b ^ c ^ d) + 0x6ed9eba1 : j < 60 ? ((b & c) | (b & d) | (c & d)) + 0x8f1bbcdc : (b ^ c ^ d) + 0xca62c1d6;
        const t = (rot(a, 5) + f + e + x[j]) | 0; e = d; d = c; c = rot(b, 30); b = a; a = t;
      }
      h = [h[0] + a, h[1] + b, h[2] + c, h[3] + d, h[4] + e].map(v => v >>> 0);
    }
    return h.map(v => v.toString(16).padStart(8, '0')).join('');
  }
  window.BSAAC_MOBILE = {
    native,
    hasTTS: !!TTS,
    speak(text, rate) {
      return Promise.race([
        TTS.speak({ text, lang: 'zh-TW', rate: Math.max(0.5, Math.min(1.5, rate || 1)), pitch: 1, volume: 1 }).catch(() => {}),
        new Promise(r => setTimeout(r, 3000 + text.length * 600))
      ]);
    },
    stop() { try { TTS && TTS.stop(); } catch (e) {} },
    /* 存成檔案：手機 App 與 iPhone、iPad 開分享選單，其他直接下載 */
    async saveFile(name, text) {
      const P = native && C.Plugins;
      if (P && P.Filesystem && P.Share) {
        const { uri } = await P.Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
        try { await P.Share.share({ title: name, files: [uri] }); } catch (e) { if (/cancel/i.test(e && e.message || '')) return 'cancel'; throw e; }
        return 'share';
      }
      const file = new File([text], name, { type: 'application/json' });
      if (/iPad|iPhone/.test(navigator.userAgent) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1) {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file] }); return 'share'; } catch (e) { if (e.name === 'AbortError') return 'cancel'; }
        }
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      return 'download';
    },
    async taigiLocal(kip) {
      try {
        const url = './assets/taigi/' + (await kipHash(kip)) + '.wav';
        const r = await fetch(url);
        if (!r.ok) return null;
        // 副檔名是 .wav，內容多半是 MP3；iPhone、iPad 需要正確的格式才能播放
        const buf = await r.arrayBuffer();
        const mp3 = String.fromCharCode(...new Uint8Array(buf, 0, 3)) === 'ID3';
        return URL.createObjectURL(new Blob([buf], { type: mp3 ? 'audio/mpeg' : 'audio/wav' }));
      } catch (e) { return null; }
    }
  };
})();
