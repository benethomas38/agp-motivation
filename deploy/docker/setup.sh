#!/usr/bin/env bash
# Installation initiale d'AGP Motivation sur le VPS (une seule fois ; relançable sans risque).
#   bash setup.sh agp.benethomas.fr moi@mail.fr
# Crée ~/agp-motivation et les clés des notifications. Ne touche à aucun autre projet :
# le HTTPS et l'adresse sont gérés par le projet "proxy" (fichier ~/proxy/sites/agp.caddy).
set -euo pipefail
DOMAIN="${1:?Usage : bash setup.sh <sous-domaine> <email>}"
EMAIL="${2:?Indique un e-mail (contact des notifications)}"
DIR="${APP_DIR:-$HOME/agp-motivation}"

docker network inspect proxy >/dev/null 2>&1 || { echo "Le réseau Docker 'proxy' n'existe pas : installe d'abord le projet proxy (voir docs/VPS.md)."; exit 1; }

mkdir -p "$DIR/pb_data"
if [ ! -f "$DIR/agp.env" ]; then
  docker run --rm node:20-alpine node -e 'const c=require("crypto").createECDH("prime256v1");c.generateKeys();console.log("VAPID_PUBLIC="+c.getPublicKey("base64url")+"\nVAPID_PRIVATE="+c.getPrivateKey("base64url"))' > "$DIR/agp.env"
  printf 'VAPID_SUBJECT=mailto:%s\nSPOT_URL=https://%s\n' "$EMAIL" "$DOMAIN" >> "$DIR/agp.env"
  chmod 600 "$DIR/agp.env"
  echo "Clés des notifications créées dans $DIR/agp.env (à garder, ne jamais partager)."
else
  echo "$DIR/agp.env existe déjà : clés conservées."
fi
echo "Prêt. Étape suivante, depuis ton PC : .\\scripts\\deploy.ps1"
