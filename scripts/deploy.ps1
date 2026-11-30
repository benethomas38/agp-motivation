# Met à jour AGP Motivation sur le VPS en une commande : .\scripts\deploy.ps1
# Prérequis : scripts\deploy.env rempli, connexion SSH par clé, et deploy/docker/setup.sh lancé une fois sur le VPS.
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

# 2. Archive du code et de la config Docker (jamais les données locales)
$archive = Join-Path $env:TEMP "agp-release.tgz"
tar -czf $archive pb_hooks pb_migrations pb_public push -C deploy/docker Dockerfile compose.yml
if ($LASTEXITCODE -ne 0) { throw "Création de l'archive impossible." }

# 3. Envoi, copie de sécurité de la base, remplacement du code, redémarrage des conteneurs
scp $archive "${Target}:/tmp/agp-release.tgz"
if ($LASTEXITCODE -ne 0) { throw "Envoi SCP impossible." }
$remote = @"
set -e
cd $Dir
test -f agp.env || { echo 'Lance d abord deploy/docker/setup.sh sur le VPS (voir docs/VPS.md).'; exit 1; }
docker stop agp-pocketbase >/dev/null 2>&1 || true
mkdir -p predeploy
if [ -f pb_data/data.db ]; then sudo tar -czf predeploy/pb_data-`$(date +%Y%m%d-%H%M%S).tgz --exclude=pb_data/backups pb_data; fi
ls -1t predeploy/*.tgz 2>/dev/null | tail -n +6 | xargs -r sudo rm --
rm -rf release && mkdir release && tar -xzf /tmp/agp-release.tgz -C release
for d in pb_hooks pb_migrations pb_public push; do rm -rf `$d; mv release/`$d `$d; done
mv -f release/Dockerfile release/compose.yml . && rm -rf release /tmp/agp-release.tgz
docker compose up -d --build --remove-orphans
sleep 5
if [ "`$(docker inspect -f '{{.State.Running}}' agp-pocketbase)" = true ] && [ "`$(docker inspect -f '{{.State.Running}}' agp-push)" = true ]; then
  echo 'AGP Motivation est à jour et tourne.'
else
  docker compose logs --tail 40; exit 1
fi
"@
ssh -t $Target ($remote -replace "`r", "")
if ($LASTEXITCODE -ne 0) { throw "La mise à jour a échoué sur le serveur (voir le journal ci-dessus)." }
Remove-Item $archive
