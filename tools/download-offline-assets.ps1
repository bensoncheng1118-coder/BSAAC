# BSAAC：下載 MediaPipe 離線檔案（執行一次即可，之後頭控/眼控不需網路）
# 使用方式：在 BSAAC 資料夾按右鍵「在終端機開啟」，輸入：
#   powershell -ExecutionPolicy Bypass -File tools\download-offline-assets.ps1
$ErrorActionPreference = 'Stop'
$ver  = '0.10.14'
$root = Split-Path -Parent $PSScriptRoot
$dst  = Join-Path $root 'vendor\mediapipe'
New-Item -ItemType Directory -Force -Path (Join-Path $dst 'wasm') | Out-Null
$base = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@$ver"
$files = @(
  @{ u = "$base/vision_bundle.mjs";                      f = 'vision_bundle.mjs' },
  @{ u = "$base/wasm/vision_wasm_internal.js";           f = 'wasm\vision_wasm_internal.js' },
  @{ u = "$base/wasm/vision_wasm_internal.wasm";         f = 'wasm\vision_wasm_internal.wasm' },
  @{ u = "$base/wasm/vision_wasm_nosimd_internal.js";    f = 'wasm\vision_wasm_nosimd_internal.js' },
  @{ u = "$base/wasm/vision_wasm_nosimd_internal.wasm";  f = 'wasm\vision_wasm_nosimd_internal.wasm' },
  @{ u = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'; f = 'face_landmarker.task' }
)
foreach ($x in $files) {
  $out = Join-Path $dst $x.f
  Write-Host "下載 $($x.f) ..."
  Invoke-WebRequest -Uri $x.u -OutFile $out -UseBasicParsing
}
Write-Host "`n完成！檔案已放在 $dst" -ForegroundColor Green
