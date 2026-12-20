# BSAAC 溝通板

中文介面、國語／台語語音的 AAC（輔助溝通）軟體，以 [PDAAC v2.1](https://github.com/bensoncheng1118-coder/pdaac-website) 為基礎。保留 PDAAC 的全部功能，重新編排詞彙與版面，並新增「自動完善語法」。

**下載：<https://bensoncheng1118-coder.github.io/BSAAC/>**（Windows、Mac、Android、iPhone／iPad）

## 和 PDAAC 不同的地方

- **標準版面（預設）**：參考 MoCo 等主流 AAC。13 個核心詞固定在上排與左欄，位置永遠不變，中間一頁 28 格主題詞，下方 9 個主題。
- **大圖卡版面**：一頁 9 張，分類一次顯示 5 個，適合頭控、眼控與手抖。切換到頭控或眼控時會詢問要不要換，也可以隨時按上方的版面按鈕切換。
- **我的版面**：自己決定一頁幾欄幾列、要不要固定外框、每張圖卡放哪一格、有哪些主題。可以留空格、隱藏圖卡、加入自己的詞和照片，圖卡可以連到另一個主題（像資料夾）、說出和顯示文字不同的內容，也能批次隱藏再慢慢打開。可以存多個版面，匯出成檔案帶到其他裝置。和標準版面、大圖卡版面互不影響。程式在 `assets/boards.js`。
- **詞彙**：418 張圖卡。PDAAC 原有的詞全部保留，再補上 Universal Core 等核心詞、身體部位、時間、數字與量詞。
- **詞類顏色**：採 Fitzgerald Key（人物黃、動作綠、形容藍、名詞橘、問句紫、社交粉紅、否定紅）。
- **自動完善語法**：設定中開啟，預設關閉。離線規則，程式在 `assets/grammar.js`，不會把句子傳到網路。

## 詞彙來源

- [Universal Core](https://www.med.unc.edu/ahs/clds/universal-core-vocabulary/) 36 個核心詞（CC BY 4.0，翻譯並改寫）
- PDAAC v2.1 詞彙
- 主題分類參考 TD Snap 成人照護頁面的六類，外框參考 MoCo 粵語版指南；沒有複製它們的詞表
- 選詞規模參考中山醫學大學蔡孟儒教授的中文核心詞計畫與 2023 年 *AAC* 期刊的台灣華語核心詞研究（[PubMed 37083492](https://pubmed.ncbi.nlm.nih.gov/37083492)）。兩者的完整詞表都沒有公開，**本軟體沒有收錄它們的詞表**
- Cboard 採 GPL-3.0，沒有使用它的詞彙檔

台羅拼音尚未經台語老師或語言治療師審閱，發現念錯可以在「編輯詞彙」修改。

## 開發

```
npm install
npm start          # 執行
npm test           # 語法規則、圖示與台語音檔檢查
npm run build      # Windows 安裝檔
```

- 詞彙：改 `src/vocab.txt`，執行 `npm run vocab`，再執行 `npm run taigi` 下載新詞的台語音檔（服務每分鐘限 3 句）。
- Android：`cd mobile && npm ci && npm run sync`，再到 `mobile/android` 執行 `gradlew assembleRelease`。簽章金鑰不在這個 repo 裡。
- Mac 與 iOS：由 GitHub Actions「建置 Mac 與 iOS」在 macOS 主機建置。

## 第三方授權

| 項目 | 授權 |
|---|---|
| [Mulberry Symbols](https://github.com/mulberrysymbols/mulberry-symbols) 圖示 | CC BY-SA 4.0 |
| [OpenMoji](https://github.com/hfg-gmuend/openmoji) 圖示 | CC BY-SA 4.0 |
| [意傳科技「媠聲」](https://suisiann.ithuan.tw) 台語語音 | 開源 MIT |
| [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) 臉部追蹤 | Apache 2.0 |
| [CC-CEDICT](https://cc-cedict.org/wiki/) 量詞參考 | CC BY-SA 4.0 |
