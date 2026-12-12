# Download TrueSee local deepfake detection checkpoints into models/small and models/large.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$smallDir = Join-Path $root "small"
$largeDir = Join-Path $root "large"
New-Item -ItemType Directory -Force -Path $smallDir, $largeDir | Out-Null

$smallUrl = "https://huggingface.co/Charvig1905/Deepfake_models/resolve/main/efficientnet_b0_deepfake.pth"
$largeUrl = "https://github.com/SCLBD/DeepfakeBench/releases/download/v1.0.1/effnb4_best.pth"
$smallOut = Join-Path $smallDir "efficientnet_b0_deepfake.pth"
$largeOut = Join-Path $largeDir "effnb4_best.pth"

function Get-File($url, $outPath) {
  Write-Host "Downloading $url"
  Write-Host "  -> $outPath"
  Invoke-WebRequest -Uri $url -OutFile $outPath -UserAgent "TrueSee-local-inference"
  $sizeMb = [math]::Round((Get-Item $outPath).Length / 1MB, 2)
  Write-Host "  saved $sizeMb MB"
}

if (-not (Test-Path $smallOut) -or (Get-Item $smallOut).Length -lt 1MB) {
  Get-File $smallUrl $smallOut
} else {
  Write-Host "Small checkpoint already present: $smallOut"
}

if (-not (Test-Path $largeOut) -or (Get-Item $largeOut).Length -lt 1MB) {
  Get-File $largeUrl $largeOut
} else {
  Write-Host "Large checkpoint already present: $largeOut"
}

Write-Host "Done. Next: create models\.venv and run models\infer.py (see models\README.md)."
