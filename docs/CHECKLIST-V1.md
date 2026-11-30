# V1 — vérifications à faire à la main

Les tests automatiques (`node --test`, 27 tests) couvrent les règles : XP, RPE, plafonds, limite par jour, objectif de la semaine, remise à zéro du lundi (heure de Paris), série de semaines, niveaux, records, contestation, verrouillage des séances, purge des photos.
Ce qui suit se vérifie sur les téléphones, étape par étape, dans l'ordre. Coche au fur et à mesure.

## 1. Installation sur le VPS
- [ ] `https://app.mondomaine.fr` s'ouvre avec le cadenas HTTPS, et le site existant marche toujours.
- [ ] `http://app.mondomaine.fr` redirige vers `https://`.
- [ ] `https://app.mondomaine.fr/_/` affiche la connexion du tableau de bord PocketBase.
- [ ] `sudo systemctl restart spot` puis rechargement de la page : l'appli revient en quelques secondes.

## 2. Comptes et admin
- [ ] Tu crées ton compte en premier : tu vois *Administration* en bas de ton profil.
- [ ] Un ami crée son compte avec le code d'invitation : il n'a pas *Administration*.
- [ ] Sans code ou avec un mauvais code : message « Code d'invitation invalide. »
- [ ] Mot de passe oublié : l'e-mail arrive (regarder les spams), le lien ouvre « Nouveau mot de passe », la connexion marche avec le nouveau.
- [ ] Admin → Membres → Mot de passe : le membre se connecte avec le mot de passe fixé.
- [ ] 11 mauvais mots de passe d'affilée : la connexion est bloquée quelques minutes.

## 3. Bibliothèque d'exercices
- [ ] Séance → Ajouter un exercice : recherche « tract » trouve les tractions ; les filtres muscle et matériel se combinent.
- [ ] « Créer un exercice perso » : il apparaît pour toi (mention « perso ») mais pas pour les autres.
- [ ] Admin → Exercices : modifier un nom, ajouter un exercice à paliers, en supprimer un.

## 4. Séances
- [ ] Valider une séance avec 2 exercices (dont un à paliers, ex. front lever), une note et une photo prise avec le téléphone.
- [ ] Sur l'autre téléphone, la séance apparaît dans le groupe sans recharger (temps réel).
- [ ] Le détail de la séance montre exercices, séries, note, photo et le calcul de l'XP.
- [ ] Couper le réseau pendant la saisie puis valider : message « Pas de réseau », le brouillon est gardé ; réseau revenu, la validation passe.
- [ ] Contester la séance d'un ami avec un 2e membre : elle passe « contestée » et son XP disparaît du total ; retirer une contestation la rétablit.

## 5. XP et niveaux
- [ ] L'aperçu « +XP » avant validation correspond à l'XP affichée ensuite (hors bonus record).
- [ ] Animation de gain d'XP (nuage de magnésie, compteur, barre) à chaque validation.
- [ ] Monter de niveau (ex. baisser temporairement « XP de base » des niveaux dans l'admin) : écran « Niveau supérieur » avec le titre.
- [ ] Battre un record (même exercice, plus lourd ou plus de reps) : « Record battu » et +30 XP.
- [ ] 3e séance le même jour : enregistrée « hors quota », 0 XP.

## 6. Objectif de la semaine
- [ ] Profil → changer son objectif (2 à 6) : le couloir du groupe suit.
- [ ] Atteindre l'objectif : +100 XP une seule fois, le compteur passe en jaune.
- [ ] Lundi suivant après minuit : les couloirs repartent à zéro, l'historique reste.

## 7. Vue du groupe et classement
- [ ] Couloirs de chacun avec séances faites / objectif ; séances en plus en blanc.
- [ ] Classement « Cette semaine » (XP gagnée depuis lundi) et « Depuis le début » (XP totale).
- [ ] Toucher un membre ouvre son profil (niveau, records, historique), sans bouton de modification.

## 8. Paramètres globaux
- [ ] Admin → Paramètres : changer le bonus record, enregistrer ; fermer et rouvrir l'appli sur l'autre téléphone : l'aperçu d'XP utilise la nouvelle valeur.
- [ ] Ajouter un palier de titre, un encouragement, un type de séance : visibles chez tout le monde.
- [ ] Un membre non admin ne voit pas l'administration (et le serveur refuse de toute façon ses modifications).

## 9. Installation PWA
- [ ] iPhone (Safari, iOS 16.4+) : Partager → Sur l'écran d'accueil ; l'icône AGP Motivation, l'écran de démarrage et le plein écran apparaissent.
- [ ] Android (Chrome) : bouton « Installer AGP Motivation » ou menu ⋮ → Installer l'application.
- [ ] Mode avion, appli installée : le groupe et les profils déjà vus s'affichent.
- [ ] Après un `deploy.ps1`, l'appli ouverte en ligne affiche bien la nouvelle version.
