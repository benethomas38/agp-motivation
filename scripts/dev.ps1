# Lance AGP Motivation en local sur http://127.0.0.1:8090 (Windows PowerShell).
# Usage : .\scripts\dev.ps1          (télécharge PocketBase au premier lancement)
#         .\scripts\dev.ps1 -Test    (lance seulement les tests)
param([switch]$Test)
$ErrorActionPreference = "Stop"
$Version = "0.40.6"
Set-Location (Split-Path $PSScriptRoot -Parent)

if (Get-Command node -ErrorAction SilentlyContinue) {
  node --test
  if ($LASTEXITCODE -ne 0) { throw "Des tests échouent : corrige avant de lancer." }
} else { Write-Warning "Node.js introuvable : tests non lancés (https://nodejs.org)." }
if ($Test) { exit 0 }

if (-not (Test-Path .\pocketbase.exe)) {
  Write-Host "Téléchargement de PocketBase $Version…"
  $zip = Join-Path $env:TEMP "pocketbase.zip"
  Invoke-WebRequest "https://github.com/pocketbase/pocketbase/releases/download/v$Version/pocketbase_${Version}_windows_amd64.zip" -OutFile $zip
  Expand-Archive $zip -DestinationPath . -Force
  Remove-Item $zip, .\CHANGELOG.md, .\LICENSE.md -ErrorAction SilentlyContinue
}

# Notifications push en local : clés VAPID créées une fois dans .env.local, service lancé en arrière-plan
$push = $null
if (Get-Command node -ErrorAction SilentlyContinue) {
  if (-not (Test-Path .\.env.local)) { node push/server.js --keys | Set-Content .\.env.local -Encoding ascii }
  Get-Content .\.env.local | Where-Object { $_ -match "^(\w+)=(.+)$" } | ForEach-Object { Set-Item "env:$($Matches[1])" $Matches[2] }
  $push = Start-Process node -ArgumentList "push/server.js" -NoNewWindow -PassThru
}

Write-Host "AGP Motivation : http://127.0.0.1:8090   Tableau de bord PocketBase : http://127.0.0.1:8090/_/"
Write-Host "Après une modif dans pb_hooks, relance ce script (pas de rechargement auto sous Windows)."
try { .\pocketbase.exe serve --dev --http=127.0.0.1:8090 }
finally { if ($push) { Stop-Process -Id $push.Id -ErrorAction SilentlyContinue } }
