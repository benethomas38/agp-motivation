# Mise en ligne sur le VPS OVH

Tout se fait une seule fois, sauf l'étape 6 (une commande à chaque mise à jour).
Remplace `app.mondomaine.fr`, `ubuntu` et `203.0.113.10` par tes valeurs.

## 1. Voir ce qui tourne déjà sur le VPS

Connecte-toi (`ssh ubuntu@203.0.113.10`) puis lance :

```bash
lsb_release -ds; uname -m                      # système et architecture (x86_64 ou aarch64)
sudo ss -ltnp                                  # ports ouverts et programmes qui les écoutent
systemctl list-units --type=service --state=running | grep -Ei 'nginx|apache|httpd|caddy|docker'
ls /etc/nginx/sites-enabled /etc/nginx/conf.d 2>/dev/null
sudo nginx -T 2>/dev/null | grep -E 'server_name|listen' | sort -u
docker ps 2>/dev/null
df -h /; free -h
```

Ce qu'il faut regarder :
- **Qui écoute sur les ports 80 et 443.** Si c'est `nginx`, le script d'installation s'applique tel quel. Si c'est `apache2` ou `caddy`, voir la section « Autres serveurs web » en bas.
- **Le port 8090** doit être libre (AGP Motivation n'écoute qu'en local, derrière Nginx). S'il est pris, passe un autre port au script (3e argument).
- **Docker** : si ton site tourne dans un conteneur qui publie les ports 80/443, envoie-moi la sortie et j'adapte.

Le site existant n'est pas modifié : AGP Motivation a son propre fichier de site Nginx, limité au sous-domaine.

## 2. DNS du sous-domaine

Espace client OVH → *Web Cloud* → *Noms de domaine* → ton domaine → *Zone DNS* → *Ajouter une entrée* :
- type **A**, sous-domaine `app`, cible : l'IPv4 du VPS ;
- si le VPS a une IPv6, ajoute aussi une entrée **AAAA**.

Vérifie depuis ton PC (quelques minutes à quelques heures) : `nslookup app.mondomaine.fr` doit renvoyer l'IP du VPS.

## 3. Clé SSH (pour déployer sans mot de passe)

Dans PowerShell sur ton PC :

```powershell
ssh-keygen -t ed25519            # Entrée partout si tu n'as pas déjà de clé
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh ubuntu@203.0.113.10 "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
ssh ubuntu@203.0.113.10 "sudo -n true && echo sudo OK"
```

La dernière commande doit afficher `sudo OK` (sur les VPS OVH, l'utilisateur `ubuntu` ou `debian` a sudo sans mot de passe). Sinon, le déploiement te demandera ton mot de passe sudo : c'est normal.

## 4. Installation initiale

Depuis le dossier du projet sur ton PC :

```powershell
scp -r deploy ubuntu@203.0.113.10:~/spot-deploy
ssh -t ubuntu@203.0.113.10 "sudo bash ~/spot-deploy/setup-vps.sh app.mondomaine.fr ton@email.fr"
```

Le script installe PocketBase 0.40.6 dans `/opt/spot`, Node.js 18+ si besoin, génère les clés des notifications (`/opt/spot/push.env`, à ne jamais partager), crée les services `spot` et `agp-push` (redémarrage automatique), le site Nginx et le certificat Let's Encrypt (renouvelé automatiquement par certbot).

Le script peut être relancé sans risque : il garde les clés et les données existantes. **Si tu l'avais déjà lancé avec une version précédente, relance-le une fois** (avec `scp -r deploy …` d'abord) pour installer le service de notifications.

> Garde `push.env` : si les clés changent, chacun devra réactiver les notifications sur son téléphone.

## 5. Premier déploiement

Copie `scripts\deploy.env.example` en `scripts\deploy.env`, remplis `TARGET`, puis :

```powershell
.\scripts\deploy.ps1
```

Ensuite crée ton compte de **superadmin PocketBase** (accès au tableau de bord technique) :

```powershell
ssh -t ubuntu@203.0.113.10 "sudo -u spot /opt/spot/pocketbase superuser upsert ton@email.fr UnMotDePasseSolide --dir=/opt/spot/pb_data"
```

Le tableau de bord est sur `https://app.mondomaine.fr/_/`. Vérifie dans *Settings → Application* que l'URL est bien `https://app.mondomaine.fr` (elle sert dans les liens des e-mails).

## 6. Mettre à jour l'appli

```powershell
.\scripts\deploy.ps1
```

Le script lance les tests, envoie le code, fait une copie de la base (`/opt/spot/predeploy`, 5 gardées), remplace le code, redémarre et vérifie que le service tourne. Les migrations de base s'appliquent toutes seules au redémarrage.

## 7. Premier admin de l'appli

**Le tout premier compte créé dans l'appli devient admin automatiquement.** Crée donc le tien en premier.
Ensuite, *Profil → Administration → Membres* permet de nommer d'autres admins.
En secours, dans le tableau de bord PocketBase : collection `users` → ton compte → champ `role` = `admin`.

Pense à définir un **code d'invitation** (*Administration → Paramètres → Inscription*) et à le donner à tes potes : sans lui, n'importe qui trouvant l'adresse pourrait s'inscrire.

## 8. E-mails (Gmail gratuit)

1. Crée un compte Gmail dédié (ex. `spot.lespotes@gmail.com`) et active la validation en deux étapes.
2. Va sur <https://myaccount.google.com/apppasswords>, crée un mot de passe d'application « AGP Motivation » et copie les 16 caractères.
3. Tableau de bord PocketBase → *Settings → Mail settings* :
   - Sender name : `AGP Motivation` ; Sender address : l'adresse Gmail ;
   - active *Use SMTP mail server* : host `smtp.gmail.com`, port `587`, TLS : *Auto (StartTLS)*, username : l'adresse Gmail, password : le mot de passe d'application ;
   - *Send test email* pour vérifier.

« Mot de passe oublié » envoie alors un lien qui ouvre l'appli sur l'écran « Nouveau mot de passe ». En secours, un admin peut fixer un nouveau mot de passe dans *Administration → Membres*.

## 9. Sauvegardes

- **Automatique** : tous les jours à 3 h (UTC), 14 sauvegardes gardées dans `/opt/spot/pb_data/backups`. Visibles, téléchargeables et restaurables dans *Settings → Backups* du tableau de bord.
- **Avant chaque déploiement** : archive dans `/opt/spot/predeploy`.
- Conseil : de temps en temps, récupère une sauvegarde hors du VPS :
  `scp ubuntu@203.0.113.10:/opt/spot/pb_data/backups/*.zip .` (via `sudo cp` si besoin de droits).

## 10. Au quotidien

```bash
sudo systemctl status spot agp-push        # état de l'appli et du service de notifications
sudo journalctl -u spot -u agp-push -f     # journal en direct
sudo systemctl restart spot agp-push       # redémarrage
```

## Notifications : ce qu'il faut savoir

- **iPhone** : les notifications ne marchent qu'avec l'appli installée sur l'écran d'accueil (iOS 16.4+), puis *Profil → Notifications et rappels → Activer*. Ça doit être fait sur chaque téléphone, par un toucher (Apple l'impose).
- **Android** : depuis Chrome, même bouton. Si rien n'arrive, vérifie que Chrome a le droit d'envoyer des notifications dans les réglages Android.
- Les envois partent du VPS vers les serveurs d'Apple et Google : rien à ouvrir dans le pare-feu (connexions sortantes HTTPS).
- Pour vérifier : `sudo journalctl -u agp-push -n 50` affiche les refus éventuels.

## Autres serveurs web

**Apache** (`a2enmod proxy proxy_http headers` puis un VirtualHost dédié, et `certbot --apache -d app.mondomaine.fr`) :

```apache
<VirtualHost *:80>
  ServerName app.mondomaine.fr
  ProxyPreserveHost On
  RequestHeader set X-Real-IP "%{REMOTE_ADDR}s"
  ProxyPass / http://127.0.0.1:8090/ flushpackets=on timeout=360
  ProxyPassReverse / http://127.0.0.1:8090/
</VirtualHost>
```

**Caddy** (le HTTPS est automatique) :

```caddy
app.mondomaine.fr {
  reverse_proxy 127.0.0.1:8090 {
    header_up X-Real-IP {remote_host}
    flush_interval -1
  }
}
```

Dans ces deux cas, le script s'arrête dès le début (il attend Nginx) : envoie-moi la sortie de l'étape 1 et je l'adapte à ton serveur.
