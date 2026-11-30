#!/usr/bin/env bash
# Installation initiale de AGP Motivation sur le VPS (à lancer une seule fois, avec sudo).
#   sudo bash setup-vps.sh app.mondomaine.fr moi@mail.fr [port]
# Crée l'utilisateur système "spot", installe PocketBase dans /opt/spot, le service systemd,
# le site Nginx du sous-domaine et le certificat Let's Encrypt. Ne touche pas aux sites existants.
set -euo pipefail
DOMAIN="${1:?Usage : sudo bash setup-vps.sh <sous-domaine> <email> [port]}"
EMAIL="${2:?Indique un e-mail pour le certificat HTTPS}"
PORT="${3:-8090}"
VERSION="0.40.6"
DIR=/opt/spot
HERE="$(cd "$(dirname "$0")" && pwd)"

[ "$(id -u)" = 0 ] || { echo "Lance ce script avec sudo."; exit 1; }
if ss -ltn "sport = :$PORT" | grep -q LISTEN; then echo "Le port $PORT est déjà pris : relance avec un autre port en 3e argument."; exit 1; fi
command -v nginx >/dev/null || { echo "Nginx n'est pas installé : voir docs/VPS.md (cas Apache ou Caddy)."; exit 1; }

echo "== Paquets"
apt-get update -qq
apt-get install -y -qq unzip curl certbot python3-certbot-nginx >/dev/null
# Node.js 18+ pour le service de notifications push (sans dépendance npm)
if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 18 ? 0 : 1)' 2>/dev/null; then
  apt-get install -y -qq nodejs >/dev/null || true
  if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 18 ? 0 : 1)' 2>/dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >/dev/null && apt-get install -y -qq nodejs >/dev/null
  fi
fi
node --version

echo "== Utilisateur et dossier"
id spot >/dev/null 2>&1 || useradd --system --home "$DIR" --shell /usr/sbin/nologin spot
mkdir -p "$DIR"

echo "== PocketBase $VERSION"
case "$(uname -m)" in x86_64) ARCH=amd64 ;; aarch64|arm64) ARCH=arm64 ;; *) echo "Architecture non gérée"; exit 1 ;; esac
if [ ! -x "$DIR/pocketbase" ]; then
  curl -fsSL -o /tmp/pb.zip "https://github.com/pocketbase/pocketbase/releases/download/v$VERSION/pocketbase_${VERSION}_linux_${ARCH}.zip"
  unzip -o -q /tmp/pb.zip pocketbase -d "$DIR" && rm /tmp/pb.zip
fi

echo "== Clés des notifications (VAPID)"
if [ ! -f "$DIR/push.env" ]; then
  node -e 'const c=require("crypto").createECDH("prime256v1");c.generateKeys();console.log("VAPID_PUBLIC="+c.getPublicKey("base64url")+"\nVAPID_PRIVATE="+c.getPrivateKey("base64url"))' > "$DIR/push.env"
  echo "VAPID_SUBJECT=mailto:$EMAIL" >> "$DIR/push.env"
fi
chmod 600 "$DIR/push.env"
chown -R spot:spot "$DIR"

echo "== Services systemd"
for svc in spot agp-push; do
  sed -e "s#__DIR__#$DIR#g" -e "s#__PORT__#$PORT#g" -e "s#__DOMAIN__#$DOMAIN#g" "$HERE/$svc.service" > "/etc/systemd/system/$svc.service"
done
systemctl daemon-reload
systemctl enable spot agp-push >/dev/null

echo "== Nginx ($DOMAIN)"
if [ -d /etc/nginx/sites-available ]; then
  CONF=/etc/nginx/sites-available/spot.conf; ln -sf "$CONF" /etc/nginx/sites-enabled/spot.conf
else
  CONF=/etc/nginx/conf.d/spot.conf
fi
sed -e "s#__DOMAIN__#$DOMAIN#g" -e "s#__PORT__#$PORT#g" "$HERE/nginx-spot.conf" > "$CONF"
nginx -t && systemctl reload nginx

echo "== Certificat HTTPS"
certbot --nginx -d "$DOMAIN" -m "$EMAIL" --agree-tos --non-interactive --redirect

echo
echo "Installation terminée. Étape suivante, depuis ton PC : .\\scripts\\deploy.ps1"
echo "Puis crée le compte superadmin PocketBase :"
echo "  sudo -u spot $DIR/pocketbase superuser upsert TON_EMAIL UN_MOT_DE_PASSE --dir=$DIR/pb_data"
