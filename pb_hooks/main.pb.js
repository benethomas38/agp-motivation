/// <reference path="../pb_data/types.d.ts" />
// Branchement des hooks PocketBase. Chaque handler s'exécute dans un contexte isolé (pas d'accès aux
// variables du fichier) : il fait donc son propre require() de la logique, rangée dans lib/server.js.

// Membres
onRecordCreateRequest((e) => require(`${__hooks}/lib/server.js`).userCreateRequest(e), "users");
onRecordCreate((e) => require(`${__hooks}/lib/server.js`).userDefaults(e), "users");
onRecordUpdateRequest((e) => require(`${__hooks}/lib/server.js`).userUpdateRequest(e), "users");

// Séances
onRecordCreateRequest((e) => require(`${__hooks}/lib/server.js`).sessionCreateRequest(e), "sessions");
onRecordCreate((e) => require(`${__hooks}/lib/server.js`).sessionScore(e), "sessions");
onRecordAfterCreateSuccess((e) => require(`${__hooks}/lib/server.js`).sessionCreated(e), "sessions");
onRecordUpdateRequest((e) => require(`${__hooks}/lib/server.js`).sessionUpdateRequest(e), "sessions");
onRecordAfterDeleteSuccess((e) => require(`${__hooks}/lib/server.js`).sessionDeleted(e), "sessions");
onRecordCreateRequest((e) => require(`${__hooks}/lib/server.js`).templateRequest(e), "session_templates");
onRecordUpdateRequest((e) => require(`${__hooks}/lib/server.js`).templateRequest(e), "session_templates");
routerAdd("POST", "/api/spot/sessions/{id}/contest", (e) => require(`${__hooks}/lib/server.js`).contest(e), $apis.requireAuth("users"));

// Chat, fil, réactions, commentaires, notifications : l'auteur est toujours le membre connecté
onRecordCreateRequest((e) => require(`${__hooks}/lib/server.js`).ownCreate("user")(e), "messages", "reactions", "comments");
onRecordAfterCreateSuccess((e) => require(`${__hooks}/lib/server.js`).messageCreated(e), "messages");
onRecordAfterCreateSuccess((e) => require(`${__hooks}/lib/server.js`).commentCreated(e), "comments");
onRecordCreateRequest((e) => require(`${__hooks}/lib/server.js`).pushSubRequest(e), "push_subs");
routerAdd("GET", "/api/agp/push/key", (e) => e.json(200, { key: $os.getenv("VAPID_PUBLIC") }), $apis.requireAuth("users"));

// Objectifs perso
onRecordCreateRequest((e) => require(`${__hooks}/lib/server.js`).goalRequest(e), "goals");
onRecordUpdateRequest((e) => require(`${__hooks}/lib/server.js`).goalRequest(e), "goals");
onRecordAfterCreateSuccess((e) => require(`${__hooks}/lib/server.js`).goalSaved(e), "goals");
onRecordAfterUpdateSuccess((e) => require(`${__hooks}/lib/server.js`).goalSaved(e), "goals");

// Défis communs
onRecordCreateRequest((e) => require(`${__hooks}/lib/server.js`).challengeRequest(e), "challenges");
onRecordUpdateRequest((e) => require(`${__hooks}/lib/server.js`).challengeRequest(e), "challenges");
onRecordAfterCreateSuccess((e) => require(`${__hooks}/lib/server.js`).challengeCreated(e), "challenges");
onRecordCreateRequest((e) => require(`${__hooks}/lib/server.js`).memberRequest(e), "challenge_members");
onRecordCreateRequest((e) => require(`${__hooks}/lib/server.js`).entryRequest(e), "challenge_entries");
onRecordAfterCreateSuccess((e) => require(`${__hooks}/lib/server.js`).entryCreated(e), "challenge_entries");

// Duels
onRecordCreateRequest((e) => require(`${__hooks}/lib/server.js`).duelRequest(e), "duels");
onRecordAfterCreateSuccess((e) => require(`${__hooks}/lib/server.js`).duelCreated(e), "duels");
routerAdd("POST", "/api/agp/duels/{id}/answer", (e) => require(`${__hooks}/lib/server.js`).duelAnswer(e), $apis.requireAuth("users"));

// Programmé (heures UTC) : rappels et récap toutes les 15 min, purge des photos chaque nuit
cronAdd("agp_tick", "*/15 * * * *", () => require(`${__hooks}/lib/server.js`).tick($app));
cronAdd("spot_photos", "30 4 * * *", () => require(`${__hooks}/lib/server.js`).purgePhotos($app));
