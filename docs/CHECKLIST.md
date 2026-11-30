# Vérifications à faire à la main

# V1

Les tests automatiques couvrent les règles : XP, RPE, plafonds, limite par jour, objectif de la semaine, remise à zéro du lundi (heure de Paris), série de semaines, niveaux, records, contestation, verrouillage des séances, purge des photos.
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

---

# V2 à V4

Les tests automatiques (`node --test`, 52 tests) couvrent aussi : fil d'activité, préférences de notification, bonus surprise et de retour, niveaux publiés, objectifs perso verrouillés une fois réussis, défis quotidiens (jokers, une validation par jour, dates) et au total, duels (gagnant, match nul), rappels (heure, doublons, déjà entraîné), samedi, objectif en danger, récap et gages (jamais deux semaines de suite), abonnements push, chiffrement push (vecteur officiel RFC 8291) et signature VAPID.

## 10. Notifications
- [ ] iPhone (appli installée) puis Android : *Profil → Notifications et rappels → Activer* ; l'état passe à « actives ».
- [ ] Un ami valide une séance : notification « X s'est entraîné·e », le toucher ouvre la séance.
- [ ] Message dans le chat : notification sur les autres téléphones, pas sur le sien.
- [ ] Régler son rappel 5 minutes plus tard (jour du jour coché) : le rappel arrive dans le quart d'heure, une seule fois ; il n'arrive pas si on a déjà validé une séance.
- [ ] Décocher « Messages du chat » : plus de notification de chat pour ce membre.
- [ ] Samedi 18 h avec l'objectif non atteint : rappel du week-end.

## 11. Chat et fil
- [ ] Chat : messages en direct entre deux téléphones, pastille sur l'onglet Chat quand un message arrive ailleurs.
- [ ] Fil : séances avec photo, montées de niveau, badges, défis, duels, récap.
- [ ] Réagir avec un emoji (re-toucher pour retirer), commenter : l'auteur du post reçoit une notification.

## 12. Badges et objectifs perso
- [ ] Première séance : badge « Premier pas » dans l'animation, sur le profil et dans le fil.
- [ ] Séance avant 8 h : « Lève-tôt ».
- [ ] Créer un objectif « 10 tractions strictes » (7/10), le passer à 10/10 : +80 XP, badge « Objectif tenu », il reste « réussi » ensuite.
- [ ] Admin → Paramètres → Badges : modifier un seuil, ajouter une ligne ; visible chez tout le monde.

## 13. Défis communs et duels
- [ ] Proposer « 10 min d'équilibre » chaque jour pendant 14 jours : les autres reçoivent une notification et le voient dans *En cours*.
- [ ] Le rejoindre depuis un autre compte, valider sa part : +10 XP, case du jour en jaune ; une 2e validation le même jour est refusée.
- [ ] Défi « au total » (100 pompes) : ajouter 60 puis 45 : défi réussi, +60 XP.
- [ ] Lancer un duel (premier à 2 séances), l'accepter sur l'autre téléphone, valider 2 séances : victoire, +60 XP, le perdant ne perd rien.
- [ ] Refuser un duel : l'autre est prévenu.

## 14. Statistiques, récap et gages
- [ ] Profil → Statistiques : barres des séances avec la ligne d'objectif, minutes, progression d'un exercice (toucher un point affiche le détail), tableau de données, historique complet.
- [ ] Dimanche 20 h : récap dans le fil et en notification ; un membre qui a raté son objectif reçoit un gage, affiché sur son couloir la semaine suivante ; pas de gage deux semaines de suite.

## 15. Motivation
- [ ] Après 6 jours sans séance : « Content de te revoir », +25 XP.
- [ ] Bonus surprise : sur une dizaine de séances, il doit apparaître environ une fois (+30).
- [ ] Profil : « Habitude en construction » avance d'une case par semaine réussie d'affilée.
