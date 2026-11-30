/// <reference path="../pb_data/types.d.ts" />
// Données de départ : paramètres du jeu, types de séance, bibliothèque d'exercices.
migrate((app) => {
  const defaults = require(`${__hooks}/lib/defaults.js`);
  const exercises = require(`${__hooks}/lib/exercises.js`);

  const config = app.findCollectionByNameOrId("config");
  Object.keys(defaults).forEach((key) => app.save(new Record(config, { key, value: defaults[key] })));

  const types = app.findCollectionByNameOrId("session_types");
  [
    ["Musculation en salle", "🏋️"], ["Poids du corps", "🤸"], ["Parkour technique", "🧗"],
    ["Parkour flow", "🏃"], ["Conditionnement", "🔥"], ["Mobilité", "🧘"], ["Autre", "✳️"]
  ].forEach((t, i) => app.save(new Record(types, { name: t[0], icon: t[1], order: i })));

  const ex = app.findCollectionByNameOrId("exercises");
  exercises.forEach((e) => app.save(new Record(ex, e)));
}, (app) => {
  ["config", "session_types", "exercises"].forEach((n) => {
    app.findAllRecords(n).forEach((r) => app.delete(r));
  });
});
