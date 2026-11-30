# Mise en ligne sur le VPS OVH (agp.benethomas.fr)

## Architecture : trois projets séparés

```
Internet ──► proxy (Caddy, ports 80/443, HTTPS)      ~/proxy
               ├── benethomas.fr      ──► vue-doc-rag      ~/vue-doc-rag
               └── agp.benethomas.fr  ──► AGP Motivation   ~/agp-motivation
```

- **proxy** : un seul Caddy pour tout le VPS. Chaque site = un fichier dans `~/proxy/sites/`.
- **vue-doc-rag** et **AGP Motivation** : chacun ses conteneurs, ses données, son déploiement. Ils rejoignent le réseau Docker `proxy` et n'ouvrent aucun port sur Internet.
- Modifier, redéployer, arrêter ou casser l'un **ne touche pas l'autre**. Seul le proxy est commun, et on n'y touche que pour ajouter une adresse.

## 0. Séparer le proxy de vue-doc-rag (une seule fois)

Aujourd'hui, le Caddy est dans le projet vue-doc-rag. On le sort dans son propre projet. **Coupure de ton site : environ une minute.**

1. Dans le dépôt **vue-doc-rag** sur ton PC, remplace `docker-compose.yml` par la version sans Caddy (le service `app` rejoint le réseau `proxy`), supprime `Caddyfile`, puis commit et push.
2. Envoie le projet proxy sur le VPS, depuis `C:\Users\tulam\projet` :
   ```powershell
   scp -r proxy ubuntu@benethomas.fr:~/proxy
   ```
3. Sur le VPS :
   ```bash
   docker network create proxy
   cd ~/vue-doc-rag && git pull && docker compose up -d --remove-orphans   # retire l'ancien Caddy
   cd ~/proxy && chmod +x reload.sh && docker compose up -d                 # nouveau Caddy commun
   docker compose logs -f                                                   # Ctrl+C quand les certificats sont obtenus
   ```
4. Vérifie que `https://benethomas.fr` répond.

En cas de problème : `cd ~/proxy && docker compose down`, puis `cd ~/vue-doc-rag && git checkout HEAD~1 -- docker-compose.yml Caddyfile && docker compose up -d` remet l'ancien fonctionnement.

## 1. DNS

Espace client OVH → *Web Cloud* → *Noms de domaine* → `benethomas.fr` → *Zone DNS* → *Ajouter une entrée* :
- type **A**, sous-domaine `agp`, cible : l'IPv4 du VPS (la même que l'entrée A de `benethomas.fr`) ;
- si `benethomas.fr` a aussi une entrée **AAAA**, ajoute-la pour `agp` avec la même IPv6.

Vérifie depuis ton PC : `nslookup agp.benethomas.fr` doit renvoyer l'IP du VPS (quelques minutes à quelques heures).
**Attends que ça réponde avant l'étape 4**, sinon Caddy ne pourra pas obtenir le certificat (il réessaie, mais autant partir propre).

## 2. Clé SSH (pour déployer sans mot de passe)

Dans PowerShell sur ton PC :

```powershell
ssh-keygen -t ed25519            # Entrée partout si tu n'as pas déjà de clé
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh ubuntu@benethomas.fr "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
ssh ubuntu@benethomas.fr "echo connexion OK"
```

Si `benethomas.fr` passe par un proxy (Cloudflare…) et que SSH ne répond pas, remplace `benethomas.fr` par l'IP du VPS, ici et dans `scripts\deploy.env`.

## 3. Installation initiale

Depuis `C:\Users\tulam\projet\spot` :

```powershell
scp deploy/docker/setup.sh ubuntu@benethomas.fr:~/agp-setup.sh
ssh -t ubuntu@benethomas.fr "bash ~/agp-setup.sh agp.benethomas.fr ton@email.fr"
```

Le script crée `/home/ubuntu/agp-motivation` et génère les clés des notifications dans `agp-motivation/agp.env` (à garder et ne jamais partager : si elles changent, chacun doit réactiver les notifications). Il ne touche à rien d'autre et peut être relancé sans risque.

L'adresse `agp.benethomas.fr` est déjà déclarée dans `~/proxy/sites/agp.caddy` (envoyé à l'étape 0). Si tu as installé le proxy avant de créer l'entrée DNS, lance `~/proxy/reload.sh` une fois le DNS en place.

## 4. Premier déploiement

`scripts\deploy.env` est déjà rempli (`ubuntu@benethomas.fr`, `/home/ubuntu/agp-motivation`). Lance :

```powershell
.\scripts\deploy.ps1
```

La première fois, le VPS construit l'image PocketBase et télécharge Node (1 à 2 minutes). Puis :

```powershell
ssh -t ubuntu@benethomas.fr "docker exec agp-pocketbase /pb/pocketbase superuser upsert ton@email.fr UnMotDePasseSolide"
```

C'est ton compte **superadmin PocketBase** (tableau de bord technique) : `https://agp.benethomas.fr/_/`.
Vérifie dans *Settings → Application* que l'URL est `https://agp.benethomas.fr` (elle sert dans les liens des e-mails).

Ensuite, **crée ton compte dans l'appli en premier** : le premier compte devient admin. Puis définis un code d'invitation (*Profil → Administration → Paramètres → Inscription*) et donne-le à tes potes.

## 5. Mettre à jour l'appli

```powershell
.\scripts\deploy.ps1
```

Le script lance les tests, envoie le code, arrête PocketBase, copie la base (`agp-motivation/predeploy`, 5 gardées), remplace le code, relance les conteneurs et vérifie qu'ils tournent. Les migrations de base s'appliquent toutes seules au démarrage.

## 6. E-mails (Gmail gratuit)

1. Crée un compte Gmail dédié (ex. `agp.motivation@gmail.com`) et active la validation en deux étapes.
2. Sur <https://myaccount.google.com/apppasswords>, crée un mot de passe d'application « AGP Motivation » et copie les 16 caractères.
3. Tableau de bord → *Settings → Mail settings* : sender name `AGP Motivation`, sender address = l'adresse Gmail ; *Use SMTP mail server* : host `smtp.gmail.com`, port `587`, TLS *Auto (StartTLS)*, username = l'adresse Gmail, password = le mot de passe d'application. Puis *Send test email*.

En secours, un admin peut fixer un nouveau mot de passe dans *Administration → Membres*.

## 7. Sauvegardes

- **Automatique** : tous les jours à 3 h (UTC), 14 gardées dans `agp-motivation/pb_data/backups`. Téléchargeables et restaurables dans *Settings → Backups* du tableau de bord.
- **Avant chaque déploiement** : archive dans `agp-motivation/predeploy`.
- De temps en temps, récupère une sauvegarde hors du VPS depuis le tableau de bord (*Settings → Backups → Download*).

## 8. Au quotidien

```bash
cd ~/agp-motivation
docker compose ps                 # état des deux conteneurs
docker compose logs -f            # journal en direct (Ctrl+C pour quitter)
docker compose restart            # redémarrage
```

## Notifications : ce qu'il faut savoir

- **iPhone** : uniquement avec l'appli installée sur l'écran d'accueil (iOS 16.4+), puis *Profil → Notifications et rappels → Activer*, sur chaque téléphone.
- **Android** : depuis Chrome, même bouton. Si rien n'arrive, vérifie que Chrome a le droit d'envoyer des notifications.
- Les envois partent du VPS vers les serveurs d'Apple et Google (connexions sortantes) : rien à ouvrir.
- En cas de souci : `docker compose logs push`.

## Retirer AGP Motivation un jour

`cd ~/agp-motivation && docker compose down`, supprime `~/proxy/sites/agp.caddy`, puis `~/proxy/reload.sh`. vue-doc-rag n'est pas concerné.
