/// <reference path="../pb_data/types.d.ts" />
// Rééquilibrage de l'XP (décembre 2026). Ne touche qu'aux réglages (collection config), jamais à l'XP déjà
// gagnée : chaque séance garde son XP enregistrée. Une valeur n'est changée que si elle vaut encore celle
// d'origine ; si un admin l'a déjà réglée à la main, on la laisse.
migrate((app) => {
  const rec = app.findFirstRecordByFilter("config", "key = 'xp'");
  const xp = JSON.parse(rec.getString("value") || "{}");
  const before = JSON.stringify(xp);

  // 1. Ressenti : écarts resserrés (le ressenti est déclaratif, il pesait trop)
  const OLD = { 0.5: 0.8, 1: 1, 1.5: 1.2, 2: 1.4 };
  if (Array.isArray(xp.rpeBands) && xp.rpeBands.map((b) => b.coef).join() === "0.5,1,1.5,2") {
    xp.rpeBands.forEach((b) => { b.coef = OLD[b.coef]; });
  }
  // 2. Durée : au-delà de 60 min, les minutes comptent à moitié
  if (xp.effortHalfAfter === undefined) xp.effortHalfAfter = 60;
  // 3. Objectif de la semaine : bonus proportionnel à l'objectif choisi (35 XP par séance visée)
  if (xp.weeklyGoalPerSession === undefined) xp.weeklyGoalPerSession = 35;
  // 4. Série : plafond du multiplicateur ramené de +50 % à +30 %
  if (xp.streakCap === 0.5) xp.streakCap = 0.3;

  if (JSON.stringify(xp) !== before) { rec.set("value", xp); app.save(rec); }
}, (app) => {
  const rec = app.findFirstRecordByFilter("config", "key = 'xp'");
  const xp = JSON.parse(rec.getString("value") || "{}");
  const BACK = { 0.8: 0.5, 1: 1, 1.2: 1.5, 1.4: 2 };
  if (Array.isArray(xp.rpeBands) && xp.rpeBands.map((b) => b.coef).join() === "0.8,1,1.2,1.4") xp.rpeBands.forEach((b) => { b.coef = BACK[b.coef]; });
  delete xp.effortHalfAfter;
  delete xp.weeklyGoalPerSession;
  if (xp.streakCap === 0.3) xp.streakCap = 0.5;
  rec.set("value", xp);
  app.save(rec);
});
