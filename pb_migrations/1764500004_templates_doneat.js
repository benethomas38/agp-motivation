/// <reference path="../pb_data/types.d.ts" />
// Séances types et heure réelle des séances. Migration purement additive : aucune donnée existante
// n'est modifiée (les anciennes séances n'ont pas de doneAt, l'appli utilise alors leur date de publication).
const AUTH = '@request.auth.id != ""';

migrate((app) => {
  // Heure où la séance a été faite (peut précéder la publication)
  const sessions = app.findCollectionByNameOrId("sessions");
  sessions.fields.add(new Field({ name: "doneAt", type: "date" }));
  sessions.addIndex("idx_sessions_doneat", false, "user, doneAt", "");
  app.save(sessions);

  // Séances types : modèles perso pour pré-remplir une séance
  app.save(new Collection({
    id: "agp_templates", name: "session_templates", type: "base",
    listRule: "user = @request.auth.id", viewRule: "user = @request.auth.id",
    createRule: `${AUTH} && @request.body.user = @request.auth.id`,
    updateRule: "user = @request.auth.id", deleteRule: "user = @request.auth.id",
    fields: [
      { name: "user", type: "relation", collectionId: "_pb_users_auth_", maxSelect: 1, required: true, cascadeDelete: true },
      { name: "name", type: "text", required: true, max: 60 },
      { name: "type", type: "relation", collectionId: "spot_types", maxSelect: 1 },
      { name: "duration", type: "number", onlyInt: true, min: 1, max: 600 },
      { name: "rpe", type: "number", onlyInt: true, min: 1, max: 10 },
      { name: "exercises", type: "json", maxSize: 100000 },
      { name: "order", type: "number", onlyInt: true },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true }
    ],
    indexes: ["CREATE INDEX idx_templates_user ON session_templates (user)"]
  }));

  // Nouveau réglage xp.backdateHours : ajouté seulement s'il manque, les valeurs réglées restent intactes
  const rec = app.findFirstRecordByFilter("config", "key = 'xp'");
  const xp = JSON.parse(rec.getString("value") || "{}");
  if (xp.backdateHours === undefined) { xp.backdateHours = 48; rec.set("value", xp); app.save(rec); }
}, (app) => {
  app.delete(app.findCollectionByNameOrId("session_templates"));
  const sessions = app.findCollectionByNameOrId("sessions");
  sessions.removeIndex("idx_sessions_doneat");
  sessions.fields.removeByName("doneAt");
  app.save(sessions);
});
