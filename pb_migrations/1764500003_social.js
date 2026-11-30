/// <reference path="../pb_data/types.d.ts" />
// V2 à V4 : notifications, chat, fil d'activité, badges, objectifs perso, défis communs, duels, gages.
const AUTH = '@request.auth.id != ""';
const ADMIN = '@request.auth.role = "admin"';
const USERS = "_pb_users_auth_";
const created = { name: "created", type: "autodate", onCreate: true };
const updated = { name: "updated", type: "autodate", onCreate: true, onUpdate: true };
const rel = (name, collectionId, extra) => Object.assign({ name, type: "relation", collectionId, maxSelect: 1 }, extra);
const owner = (field) => `${AUTH} && @request.body.${field} = @request.auth.id`;

migrate((app) => {
  // Préférences de notification des membres
  const users = app.findCollectionByNameOrId("users");
  users.fields.add(new Field({ name: "prefs", type: "json", maxSize: 5000 }));
  app.save(users);

  // Nouveaux types d'événements d'XP
  const xp = app.findCollectionByNameOrId("xp_events");
  unmarshal({ values: ["session", "weekly_goal", "bonus", "goal", "badge", "challenge", "duel"] }, xp.fields.getByName("kind"));
  app.save(xp);

  [
    {
      id: "agp_push", name: "push_subs", type: "base",
      listRule: "user = @request.auth.id", viewRule: "user = @request.auth.id", createRule: owner("user"), updateRule: null, deleteRule: "user = @request.auth.id",
      fields: [rel("user", USERS, { required: true, cascadeDelete: true }), { name: "endpoint", type: "text", required: true, max: 1000 },
        { name: "keys", type: "json", maxSize: 2000 }, { name: "ua", type: "text", max: 300 }, created],
      indexes: ["CREATE UNIQUE INDEX idx_push_endpoint ON push_subs (endpoint)"]
    },
    {
      id: "agp_messages", name: "messages", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: owner("user"), updateRule: null, deleteRule: `user = @request.auth.id || ${ADMIN}`,
      fields: [rel("user", USERS, { required: true, cascadeDelete: true }), { name: "text", type: "text", required: true, max: 1000 }, created],
      indexes: ["CREATE INDEX idx_messages_created ON messages (created)"]
    },
    {
      id: "agp_feed", name: "feed", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: null, updateRule: null, deleteRule: ADMIN,
      fields: [
        rel("user", USERS, { cascadeDelete: true }),
        { name: "kind", type: "select", maxSelect: 1, required: true,
          values: ["session", "weekly_goal", "level", "badge", "goal", "challenge_new", "challenge_done", "duel", "duel_start", "duel_draw", "recap"] },
        rel("session", "spot_sessions", { cascadeDelete: true }),
        { name: "ref", type: "text", max: 30 }, { name: "data", type: "json", maxSize: 20000 }, created
      ],
      indexes: ["CREATE INDEX idx_feed_created ON feed (created)"]
    },
    {
      id: "agp_reactions", name: "reactions", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: owner("user"), updateRule: null, deleteRule: "user = @request.auth.id",
      fields: [rel("feed", "agp_feed", { required: true, cascadeDelete: true }), rel("user", USERS, { required: true, cascadeDelete: true }),
        { name: "emoji", type: "text", required: true, max: 16 }, created],
      indexes: ["CREATE UNIQUE INDEX idx_reactions_one ON reactions (feed, user, emoji)"]
    },
    {
      id: "agp_comments", name: "comments", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: owner("user"), updateRule: null, deleteRule: `user = @request.auth.id || ${ADMIN}`,
      fields: [rel("feed", "agp_feed", { required: true, cascadeDelete: true }), rel("user", USERS, { required: true, cascadeDelete: true }),
        { name: "text", type: "text", required: true, max: 500 }, created],
      indexes: ["CREATE INDEX idx_comments_feed ON comments (feed)"]
    },
    {
      id: "agp_badges", name: "user_badges", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: null, updateRule: null, deleteRule: ADMIN,
      fields: [rel("user", USERS, { required: true, cascadeDelete: true }), { name: "key", type: "text", required: true, max: 40 }, created],
      indexes: ["CREATE UNIQUE INDEX idx_user_badge ON user_badges (user, key)"]
    },
    {
      id: "agp_goals", name: "goals", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: owner("user"), updateRule: "user = @request.auth.id", deleteRule: "user = @request.auth.id && done = false",
      fields: [
        rel("user", USERS, { required: true, cascadeDelete: true }),
        { name: "title", type: "text", required: true, max: 100 },
        { name: "kind", type: "select", maxSelect: 1, values: ["movement", "number"] },
        { name: "target", type: "number", required: true }, { name: "current", type: "number" }, { name: "unit", type: "text", max: 20 },
        { name: "deadline", type: "text", max: 10 }, { name: "done", type: "bool" }, { name: "doneAt", type: "text", max: 30 }, created, updated
      ]
    },
    {
      id: "agp_challenges", name: "challenges", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: owner("creator"), updateRule: `creator = @request.auth.id || ${ADMIN}`, deleteRule: `creator = @request.auth.id || ${ADMIN}`,
      fields: [
        rel("creator", USERS, { required: true, cascadeDelete: true }),
        { name: "title", type: "text", required: true, max: 80 }, { name: "description", type: "text", max: 500 },
        { name: "kind", type: "select", maxSelect: 1, required: true, values: ["daily", "total"] },
        { name: "target", type: "number" }, { name: "unit", type: "text", max: 20 },
        { name: "start", type: "text", required: true, max: 10 }, { name: "end", type: "text", required: true, max: 10 }, created
      ]
    },
    {
      id: "agp_ch_members", name: "challenge_members", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: owner("user"), updateRule: null, deleteRule: "user = @request.auth.id && completed = false",
      fields: [rel("challenge", "agp_challenges", { required: true, cascadeDelete: true }), rel("user", USERS, { required: true, cascadeDelete: true }),
        { name: "completed", type: "bool" }, created],
      indexes: ["CREATE UNIQUE INDEX idx_ch_member ON challenge_members (challenge, user)"]
    },
    {
      id: "agp_ch_entries", name: "challenge_entries", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: owner("user"), updateRule: null, deleteRule: null,
      fields: [rel("challenge", "agp_challenges", { required: true, cascadeDelete: true }), rel("user", USERS, { required: true, cascadeDelete: true }),
        { name: "day", type: "text", max: 10 }, { name: "amount", type: "number" }, { name: "note", type: "text", max: 200 }, created],
      indexes: ["CREATE INDEX idx_ch_entries ON challenge_entries (challenge, user)"]
    },
    {
      id: "agp_duels", name: "duels", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: owner("challenger"), updateRule: null, deleteRule: 'challenger = @request.auth.id && status = "pending"',
      fields: [
        rel("challenger", USERS, { required: true, cascadeDelete: true }), rel("opponent", USERS, { required: true, cascadeDelete: true }),
        { name: "target", type: "number", onlyInt: true }, { name: "days", type: "number", onlyInt: true },
        { name: "status", type: "select", maxSelect: 1, values: ["pending", "active", "done", "declined"] },
        { name: "startedAt", type: "text", max: 30 }, { name: "endsAt", type: "text", max: 30 }, rel("winner", USERS), created
      ]
    },
    {
      id: "agp_forfeits", name: "forfeits", type: "base",
      listRule: AUTH, viewRule: AUTH, createRule: null, updateRule: null, deleteRule: ADMIN,
      fields: [rel("user", USERS, { required: true, cascadeDelete: true }), { name: "week", type: "text", max: 10 }, { name: "text", type: "text", max: 200 }, created],
      indexes: ["CREATE INDEX idx_forfeits_week ON forfeits (week)"]
    },
    {
      id: "agp_notif_log", name: "notif_log", type: "base",
      listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
      fields: [{ name: "key", type: "text", required: true, max: 80 }, created],
      indexes: ["CREATE UNIQUE INDEX idx_notif_key ON notif_log (key)"]
    }
  ].forEach((c) => app.save(new Collection(c)));

  // Nouveaux paramètres : clés manquantes ajoutées, valeurs existantes (déjà réglées) conservées
  const defaults = require(`${__hooks}/lib/defaults.js`);
  const config = app.findCollectionByNameOrId("config");
  Object.keys(defaults).forEach((key) => {
    let rec;
    try { rec = app.findFirstRecordByFilter("config", "key = {:k}", { k: key }); } catch (_) { rec = null; }
    if (!rec) return app.save(new Record(config, { key, value: defaults[key] }));
    const cur = JSON.parse(rec.getString("value") || "null"), def = defaults[key];
    if (cur && def && typeof def === "object" && !Array.isArray(def)) {
      let changed = false;
      Object.keys(def).forEach((k) => { if (cur[k] === undefined) { cur[k] = def[k]; changed = true; } });
      if (changed) { rec.set("value", cur); app.save(rec); }
    }
  });
}, (app) => {
  ["notif_log", "forfeits", "duels", "challenge_entries", "challenge_members", "challenges", "goals", "user_badges", "comments", "reactions", "feed", "messages", "push_subs"]
    .forEach((n) => app.delete(app.findCollectionByNameOrId(n)));
  const users = app.findCollectionByNameOrId("users");
  users.fields.removeByName("prefs");
  app.save(users);
});
