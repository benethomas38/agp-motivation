/// <reference path="../pb_data/types.d.ts" />
// Schéma de la base, règles d'accès (vérifiées côté serveur) et réglages PocketBase.
const AUTH = '@request.auth.id != ""';
const ADMIN = '@request.auth.role = "admin"';
const autodates = [
  { name: "created", type: "autodate", onCreate: true },
  { name: "updated", type: "autodate", onCreate: true, onUpdate: true }
];
const rel = (name, collectionId, extra) => Object.assign({ name, type: "relation", collectionId, maxSelect: 1 }, extra);

migrate((app) => {
  // --- Membres : rôle, objectif hebdo, XP (en cache, recalculée par le serveur) ---
  const users = app.findCollectionByNameOrId("users");
  users.fields.add(new Field({ name: "role", type: "select", values: ["member", "admin"], maxSelect: 1 }));
  users.fields.add(new Field({ name: "weeklyGoal", type: "number", onlyInt: true, min: 1, max: 14 }));
  users.fields.add(new Field({ name: "xp", type: "number", onlyInt: true, min: 0 }));
  unmarshal({
    listRule: AUTH,
    viewRule: AUTH,
    createRule: "",
    // On ne modifie que son propre compte ; rôle et XP ne sont jamais modifiables par un membre.
    updateRule: `(id = @request.auth.id && @request.body.role:isset = false && @request.body.xp:isset = false) || (${ADMIN} && @request.body.xp:isset = false)`,
    deleteRule: null,
    manageRule: ADMIN, // un admin peut changer le mot de passe d'un membre (secours)
    resetPasswordTemplate: {
      subject: "Réinitialise ton mot de passe {APP_NAME}",
      body: "<p>Salut,</p><p>Clique sur le lien ci-dessous pour choisir un nouveau mot de passe :</p>" +
        '<p><a class="btn" href="{APP_URL}/#/reset/{TOKEN}" target="_blank" rel="noopener">Nouveau mot de passe</a></p>' +
        "<p>Si tu n'as rien demandé, ignore ce message.</p><p>— {APP_NAME}</p>"
    }
  }, users);
  app.save(users);

  const collections = [
    {
      id: "spot_config", name: "config", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: null, updateRule: ADMIN, deleteRule: null,
      fields: [
        { name: "key", type: "text", required: true, max: 50 },
        { name: "value", type: "json", maxSize: 200000 }
      ].concat(autodates),
      indexes: ["CREATE UNIQUE INDEX idx_config_key ON config (key)"]
    },
    {
      id: "spot_types", name: "session_types", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: ADMIN, updateRule: ADMIN, deleteRule: ADMIN,
      fields: [
        { name: "name", type: "text", required: true, max: 60 },
        { name: "icon", type: "text", max: 8 },
        { name: "order", type: "number", onlyInt: true }
      ]
    },
    {
      id: "spot_exercises", name: "exercises", type: "base",
      listRule: AUTH, viewRule: AUTH,
      // Exercice perso : propriétaire = soi. Bibliothèque commune (sans propriétaire) : admins.
      createRule: `${AUTH} && (@request.body.owner = @request.auth.id || ${ADMIN})`,
      updateRule: `owner = @request.auth.id || ${ADMIN}`,
      deleteRule: `owner = @request.auth.id || ${ADMIN}`,
      fields: [
        { name: "name", type: "text", required: true, max: 80 },
        { name: "muscle", type: "text", required: true, max: 40 },
        { name: "equipment", type: "text", required: true, max: 40 },
        { name: "tracking", type: "select", values: ["weight", "reps", "time", "skill"], maxSelect: 1, required: true },
        { name: "steps", type: "json", maxSize: 5000 },
        rel("owner", "_pb_users_auth_", { cascadeDelete: true })
      ].concat(autodates),
      indexes: ["CREATE INDEX idx_exercises_owner ON exercises (owner)"]
    },
    {
      id: "spot_sessions", name: "sessions", type: "base",
      listRule: AUTH, viewRule: AUTH,
      createRule: `${AUTH} && @request.body.user = @request.auth.id`,
      updateRule: "user = @request.auth.id", // le serveur n'autorise que la note et la photo
      deleteRule: ADMIN,
      fields: [
        rel("user", "_pb_users_auth_", { required: true, cascadeDelete: true }),
        rel("type", "spot_types", { required: true }),
        { name: "duration", type: "number", onlyInt: true, min: 1, max: 600, required: true },
        { name: "rpe", type: "number", onlyInt: true, min: 1, max: 10, required: true },
        { name: "exercises", type: "json", maxSize: 100000 },
        { name: "note", type: "text", max: 500 },
        { name: "photo", type: "file", maxSelect: 1, maxSize: 2200000,
          mimeTypes: ["image/jpeg", "image/png", "image/webp"], thumbs: ["600x0", "160x160"] },
        // Calculés par le serveur :
        { name: "week", type: "text", max: 10 },
        { name: "day", type: "text", max: 10 },
        { name: "counted", type: "bool" },
        { name: "xp", type: "number", onlyInt: true },
        { name: "xpDetail", type: "json", maxSize: 2000 },
        { name: "records", type: "json", maxSize: 10000 },
        rel("contestedBy", "_pb_users_auth_", { maxSelect: 99 }),
        { name: "void", type: "bool" }
      ].concat(autodates),
      indexes: [
        "CREATE INDEX idx_sessions_week ON sessions (week)",
        "CREATE INDEX idx_sessions_user_day ON sessions (user, day)"
      ]
    },
    {
      id: "spot_xp", name: "xp_events", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: null, updateRule: null, deleteRule: null,
      fields: [
        rel("user", "_pb_users_auth_", { required: true, cascadeDelete: true }),
        { name: "amount", type: "number", onlyInt: true },
        { name: "kind", type: "select", values: ["session", "weekly_goal", "bonus"], maxSelect: 1 },
        rel("session", "spot_sessions", { cascadeDelete: true }),
        { name: "week", type: "text", max: 10 },
        { name: "void", type: "bool" }
      ].concat(autodates),
      indexes: ["CREATE INDEX idx_xp_user_week ON xp_events (user, week)", "CREATE INDEX idx_xp_week ON xp_events (week)"]
    },
    {
      id: "spot_records", name: "records", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: null, updateRule: null, deleteRule: null,
      fields: [
        rel("user", "_pb_users_auth_", { required: true, cascadeDelete: true }),
        rel("exercise", "spot_exercises", { required: true, cascadeDelete: true }),
        { name: "value", type: "number" },
        { name: "set", type: "json", maxSize: 1000 },
        rel("session", "spot_sessions")
      ].concat(autodates),
      indexes: ["CREATE UNIQUE INDEX idx_records_user_ex ON records (user, exercise)"]
    }
  ];
  collections.forEach((c) => app.save(new Collection(c)));

  // --- Réglages PocketBase : nom, URL, anti-bruteforce, sauvegarde quotidienne ---
  const s = app.settings();
  const url = $os.getenv("SPOT_URL");
  unmarshal({
    meta: url ? { appName: "AGP Motivation", appURL: url } : { appName: "AGP Motivation" },
    trustedProxy: { headers: ["X-Real-IP"] },
    rateLimits: {
      enabled: true,
      rules: [
        { label: "users:authWithPassword", duration: 300, maxRequests: 10 }, // 10 essais / 5 min / IP
        { label: "users:requestPasswordReset", duration: 600, maxRequests: 3 },
        { label: "users:create", duration: 3600, maxRequests: 5 },
        { label: "*:auth", duration: 3, maxRequests: 2 },
        { label: "*:create", duration: 5, maxRequests: 20 },
        { label: "/api/batch", duration: 1, maxRequests: 3 },
        { label: "/api/", duration: 10, maxRequests: 300 }
      ]
    },
    backups: { cron: "0 3 * * *", cronMaxKeep: 14 } // sauvegarde quotidienne à 3 h UTC, 14 gardées
  }, s);
  app.save(s);
}, (app) => {
  ["records", "xp_events", "sessions", "exercises", "session_types", "config"].forEach((n) => {
    app.delete(app.findCollectionByNameOrId(n));
  });
  const users = app.findCollectionByNameOrId("users");
  ["role", "weeklyGoal", "xp"].forEach((f) => users.fields.removeByName(f));
  app.save(users);
});
