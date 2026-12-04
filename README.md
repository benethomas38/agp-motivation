# AGP Motivation

Appli de motivation sportive entre potes : chacun valide ses séances, tout le monde voit qui a fait quoi en temps réel, avec XP, niveaux, records et une compétition bon enfant.
PWA installable sur iPhone (iOS 16.4+) et Android, hébergée sur ton VPS, sans service payant.

**État : toutes les versions prévues sont codées.**
- **V1** : VPS, comptes et admin, bibliothèque d'exercices, séances, XP et niveaux, objectif de la semaine, groupe et classement, paramètres globaux, installation PWA.
- **V2** : notifications push (rappels aux jours et à l'heure choisis, samedi 18 h, objectif en danger, séances des potes, chat, niveaux, badges), chat de groupe en temps réel, fil d'activité avec photos, réactions et commentaires, badges, objectifs perso.
- **V3** : statistiques (séances et minutes par semaine, progression par exercice, historique complet), défis, duels, gages annoncés dans le récap du dimanche soir.
- **V4** (issue des études sur la motivation) : défis communs proposés par n'importe qui (quotidiens ou au total, avec jokers), bonus de retour après une pause ou une semaine ratée, bonus surprise aléatoire, compteur « habitude en construction ».

## Choix techniques

| Besoin | Choix | Pourquoi |
|---|---|---|
| Backend, base, auth, admin, temps réel | **PocketBase 0.40.6** (un seul exécutable, SQLite) | Tout est intégré : comptes, mots de passe hachés, anti-bruteforce, e-mails, fichiers, temps réel, sauvegardes planifiées, tableau de bord. Rien d'autre à maintenir. |
| Logique serveur | Hooks JavaScript de PocketBase (`pb_hooks`) | Pas de service supplémentaire. |
| Front | **PWA en JavaScript natif (modules ES), sans build** | Correction de la suggestion React + Vite : l'appli fait une dizaine d'écrans, un framework et une chaîne de build ajoutaient des dépendances et une étape de compilation pour peu de gain. Ici : zéro dépendance npm, le code déployé est le code écrit, PocketBase sert directement les fichiers. |
| Règles du jeu | `pb_public/shared/rules.js`, **un seul fichier partagé** serveur + appli | Le serveur calcule l'XP qui fait foi ; l'appli réutilise exactement les mêmes fonctions pour l'aperçu. Aucune duplication. |
| Hébergement | 2 conteneurs Docker derrière un Caddy commun (projet `proxy` séparé) | Ton VPS tourne déjà sous Docker + Caddy. Chaque appli reste indépendante ; Caddy gère le HTTPS automatiquement. |
| Notifications | Web Push + clés VAPID, petit service Node **sans dépendance** (`push/server.js`) | Le moteur JavaScript de PocketBase n'a pas la cryptographie nécessaire (ECDH, AES-GCM, ECDSA). Le service tourne à côté, sur le VPS, en local uniquement ; son chiffrement est vérifié contre le vecteur officiel de la RFC 8291. |

Toutes les valeurs métier (XP, coefficients, bonus, plafonds, niveaux, titres, objectif, contestation, durée de conservation des photos, catégories, textes, types de séance, exercices) sont **en base** et modifiables dans *Profil → Administration*. Les fichiers `pb_hooks/lib/defaults.js` et `exercises.js` ne servent qu'au premier remplissage.

## Structure

```
pb_migrations/          schéma, règles d'accès, réglages PocketBase, données de départ
pb_hooks/
  main.pb.js            branchement des hooks (inscription, séances, contestation, purge des photos)
  lib/server.js         logique serveur
  lib/defaults.js       paramètres de départ du jeu
  lib/exercises.js      196 exercices de départ (85 au poids du corps)
push/server.js          service d'envoi des notifications push (Node 18+, aucune dépendance)
pb_public/              l'appli (servie telle quelle)
  shared/rules.js       règles du jeu (fonctions pures)
  js/pb.js              mini-client PocketBase (REST + temps réel)
  js/store.js           état partagé
  js/app.js             routeur et démarrage
  js/push.js            abonnement aux notifications
  js/views/             écrans : connexion, groupe et fil, séance, détail, profil, objectifs, badges, défis et duels,
                        chat, statistiques, notifications, admin, installation, animation XP
  css/app.css           design
  sw.js, manifest.webmanifest, icons/
tests/                  52 tests Node : règles, logique serveur sur un faux PocketBase, chiffrement push
scripts/                dev.ps1 (local), deploy.ps1 (mise en ligne)
deploy/docker/          Dockerfile PocketBase, compose.yml, setup.sh (installation initiale sur le VPS)
docs/                   VPS.md (mise en ligne pas à pas), CHECKLIST.md (vérifications sur téléphone)
```

## En local

Prérequis : Node.js 20+ (tests et service de notifications).

```powershell
.\scripts\dev.ps1        # tests, PocketBase (téléchargé au 1er lancement), service push, puis http://127.0.0.1:8090
.\scripts\dev.ps1 -Test  # tests seuls (ou : node --test)
```

Le premier compte créé devient admin. Le tableau de bord technique est sur `/_/` (crée le superadmin quand PocketBase le demande dans le terminal).
Sous Windows, PocketBase ne recharge pas les hooks tout seul : relance après une modification dans `pb_hooks`. Les modifications de `pb_public` sont immédiates (recharge la page).

Pour tester sur ton téléphone avant la mise en ligne : `.\pocketbase.exe serve --http=0.0.0.0:8090` puis `http://IP-DU-PC:8090` sur le même Wi-Fi (sans HTTPS, l'installation PWA et le service worker ne marcheront qu'une fois en ligne).

## Mise en ligne

Voir **`docs/VPS.md`** : vérifier le VPS, DNS, installation initiale, puis à chaque mise à jour :

```powershell
.\scripts\deploy.ps1
```

## Règles du jeu : choix faits là où le cahier des charges laissait la place

- **Effort** = minutes × coefficient de ressenti (0,8 / 1 / 1,2 / 1,4). Au-delà de 60 min, les minutes comptent à moitié (180 min max) : une longue séance rapporte plus, sans écraser le reste.
- **Bonus d'objectif** : 35 XP par séance visée (objectif 3 → +105, objectif 5 → +175), versé dès que l'objectif de la semaine est atteint, une seule fois par semaine. Viser plus haut rapporte plus.
- **Bonus de série** : multiplie l'XP des séances (pas le bonus d'objectif), selon le nombre de semaines réussies d'affilée *avant* la semaine en cours. Plafonné à +30 %.
- **Records** : charge = 1RM estimé (formule d'Epley), donc plus de répétitions à la même charge comptent ; maintien = secondes ; paliers = palier puis volume. La première fois qu'on note un exercice, ce n'est pas un record « battu ». Le bonus de +30 est versé une fois par séance.
- **Heure de séance** : par défaut le moment de la validation ; on peut indiquer « plus tôt » ou « hier » (48 h maximum, réglable, et dans la semaine en cours pour que récap et gages restent justes). Semaine, jour, limite quotidienne, bonus de retour et duels se calculent sur l'heure réelle. Les badges Lève-tôt / Oiseau de nuit ne comptent que les séances publiées dans la demi-heure.
- **Séances types** : chacun enregistre ses modèles (type, durée, ressenti, exercices et séries) et les recharge en un geste dans *Séance*. Perso, invisibles des autres.
- **Contestation** : il faut la majorité stricte des *autres* membres (2 sur 3 à trois membres) ; réglable. Une séance contestée compte quand même dans la limite de 2 par jour.
- **Suppression** : un membre ne peut pas supprimer ses séances (l'XP ne fait que monter) ; il peut modifier note et photo. Un admin peut supprimer depuis le tableau de bord PocketBase.
- **Code d'invitation** facultatif pour empêcher les inconnus de s'inscrire.
- **Hors connexion** : tout ce qui a été chargé reste consultable ; une séance validée sans réseau reste en brouillon sur le téléphone.
- **Défis communs** : à part de l'objectif de la semaine (ils ne comptent pas comme séance). Quotidien : +10 XP par jour validé, réussi avec 1 joker par semaine. Au total : quantités cumulées. Bonus de réussite +60.
- **Duels** : le premier à N séances comptées depuis l'acceptation gagne +60 XP ; personne à la date limite = match nul.
- **Gages** : tirés au sort le dimanche à 20 h pour ceux qui ont raté leur objectif, jamais deux semaines de suite, annoncés dans le récap (fil + notification).
- **Bonus de retour (+25)** : première séance après 6 jours sans séance, ou après une semaine ratée. Inspiré d'une méga-étude sur 60 000 membres de salle (Milkman et al., *Nature*, 2021) où c'était l'intervention la plus efficace.
- **Bonus surprise (+30, 12 % des séances)** : la dopamine réagit surtout aux récompenses inattendues. Petit et rare exprès.
- **Badges** : 15 au départ, conditions (type, seuil, heure) et XP modifiables dans l'admin.
- **Notifications** : chacun règle ses jours et son heure de rappel et coupe les types qu'il ne veut pas. Rappels du jour seulement si on ne s'est pas encore entraîné. Envoyées une seule fois (journal en base), avec 3 h de rattrapage si le serveur a redémarré.
