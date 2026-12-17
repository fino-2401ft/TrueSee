# Launch the local TrueSee image import / detection UI.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$python = Join-Path $root ".venv\Scripts\python.exe"
if (-not (Test-Path $python)) {
  Write-Error "Missing $python. Create the venv first (see models/README.md)."
}
Set-Location (Split-Path -Parent $root)
& $python (Join-Path $root "ui_image.py")
