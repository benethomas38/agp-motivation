# Met à jour AGP Motivation sur le VPS en une commande : .\scripts\deploy.ps1
# Prérequis : scripts\deploy.env rempli (copie de deploy.env.example) et connexion SSH par clé vers le VPS.
# Utilise ssh, scp et tar intégrés à Windows 10/11.
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

$envFile = ".\scripts\deploy.env"
if (-not (Test-Path $envFile)) { throw "Crée $envFile à partir de scripts\deploy.env.example." }
$cfg = @{}
Get-Content $envFile | Where-Object { $_ -match "^\s*(\w+)\s*=\s*(.+?)\s*$" } | ForEach-Object { $cfg[$Matches[1]] = $Matches[2] }
$Target = $cfg.TARGET; $Dir = $cfg.APP_DIR

# 1. Tests : on ne déploie jamais une version qui casse les règles du jeu
if (Get-Command node -ErrorAction SilentlyContinue) {
  node --test
  if ($LASTEXITCODE -ne 0) { throw "Tests en échec : déploiement annulé." }
}

# 2. Archive du code (jamais les données locales)
$archive = Join-Path $env:TEMP "spot-release.tgz"
tar -czf $archive pb_hooks pb_migrations pb_public push
if ($LASTEXITCODE -ne 0) { throw "Création de l'archive impossible." }

# 3. Envoi puis bascule côté serveur (copie de sécurité de la base avant chaque mise à jour)
scp $archive "${Target}:/tmp/spot-release.tgz"
if ($LASTEXITCODE -ne 0) { throw "Envoi SCP impossible." }
$remote = @"
set -e
cd $Dir
sudo systemctl stop spot agp-push
sudo mkdir -p predeploy && sudo tar -czf predeploy/pb_data-`$(date +%Y%m%d-%H%M%S).tgz --exclude=pb_data/backups pb_data
ls -1t predeploy/*.tgz | tail -n +6 | xargs -r sudo rm --
sudo rm -rf release && sudo mkdir release && sudo tar -xzf /tmp/spot-release.tgz -C release
for d in pb_hooks pb_migrations pb_public push; do sudo rm -rf `$d; sudo mv release/`$d `$d; done
sudo rm -rf release /tmp/spot-release.tgz
sudo chown -R spot:spot $Dir
sudo systemctl start spot agp-push
sleep 2
systemctl is-active --quiet spot && systemctl is-active --quiet agp-push && echo 'AGP Motivation est à jour et tourne.' || (sudo journalctl -u spot -u agp-push -n 40 --no-pager; exit 1)
"@
ssh -t $Target ($remote -replace "`r", "")
if ($LASTEXITCODE -ne 0) { throw "La mise à jour a échoué sur le serveur (voir le journal ci-dessus)." }
Remove-Item $archive
