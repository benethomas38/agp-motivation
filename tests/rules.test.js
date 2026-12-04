// Lancer : node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../pb_public/shared/rules.js");
const D = require("../pb_hooks/lib/defaults.js");
const EX = require("../pb_hooks/lib/exercises.js");

const xp = D.xp, lv = D.levels;

test("semaine : lundi 0 h heure de Paris (hiver et été)", () => {
  // Lundi 1er déc. 2025 00:30 à Paris = dimanche 30 nov. 23:30 UTC
  assert.equal(R.weekKey("2025-11-30T23:30:00Z"), "2025-12-01");
  assert.equal(R.weekKey("2025-11-30T22:59:00Z"), "2025-11-24"); // dimanche 23:59 Paris
  // Été (UTC+2) : lundi 7 juil. 2025 00:10 Paris = dimanche 22:10 UTC
  assert.equal(R.weekKey("2025-07-06T22:10:00Z"), "2025-07-07");
  assert.equal(R.weekKey("2025-07-06T21:50:00Z"), "2025-06-30");
  assert.equal(R.dayKey("2025-07-06T22:10:00Z"), "2025-07-07");
});

test("changements d'heure et décalage", () => {
  assert.equal(R.parisOffsetMin("2026-03-29T00:59:00Z"), 60);
  assert.equal(R.parisOffsetMin("2026-03-29T01:00:00Z"), 120);
  assert.equal(R.parisOffsetMin("2026-10-25T00:59:00Z"), 120);
  assert.equal(R.parisOffsetMin("2026-10-25T01:00:00Z"), 60);
  assert.equal(R.weekStart("2026-11-30").toISOString(), "2026-11-29T23:00:00.000Z");
  assert.equal(R.weekStart("2026-06-01").toISOString(), "2026-05-31T22:00:00.000Z");
});

test("remise à zéro hebdomadaire : semaines successives, passage d'année", () => {
  assert.equal(R.shiftWeek("2025-12-29", 1), "2026-01-05");
  assert.equal(R.shiftWeek("2026-01-05", -1), "2025-12-29");
  assert.equal(R.weekKey("2026-01-01T12:00:00Z"), "2025-12-29");
});

test("coefficient d'intensité selon le RPE", () => {
  assert.deepEqual([1, 3, 4, 6, 7, 8, 9, 10].map((r) => R.band(r, xp).coef), [0.8, 0.8, 1, 1, 1.2, 1.2, 1.4, 1.4]);
  assert.equal(R.band(0, xp).coef, 0.8); // borné à 1
  assert.equal(R.band(42, xp).coef, 1.4); // borné à 10
});

test("XP séance = 20 + durée × coef + volume + record", () => {
  assert.equal(R.sessionXp({ duration: 60, rpe: 7, sets: 0 }, xp).total, 20 + 72);
  assert.equal(R.sessionXp({ duration: 45, rpe: 5, sets: 12 }, xp).total, 20 + 45 + 24);
  assert.equal(R.sessionXp({ duration: 30, rpe: 2, sets: 3, pr: true }, xp).total, 20 + 24 + 6 + 30);
});

test("effort : minutes pleines jusqu'à 60, puis à moitié, plafond 180 ; volume plafonné à 40", () => {
  assert.equal(R.sessionXp({ duration: 0, rpe: 5, sets: 50 }, xp).volume, 40);
  assert.equal(R.effortMinutes(45, xp), 45);
  assert.equal(R.effortMinutes(90, xp), 75);
  assert.equal(R.effortMinutes(400, xp), 120);
  assert.equal(R.sessionXp({ duration: 400, rpe: 10, sets: 0 }, xp).effort, 168);
  // anciens réglages sans effortHalfAfter : comportement d'origine
  assert.equal(R.effortMinutes(90, Object.assign({}, xp, { effortHalfAfter: undefined })), 90);
});

test("bonus d'objectif de la semaine proportionnel à l'objectif", () => {
  assert.equal(R.weeklyGoalBonus(2, xp), 70);
  assert.equal(R.weeklyGoalBonus(4, xp), 140);
  assert.equal(R.weeklyGoalBonus(4, Object.assign({}, xp, { weeklyGoalPerSession: 0 })), 100);
});

test("série de semaines : +10 % par semaine, plafonné à +30 %", () => {
  assert.equal(R.streakMultiplier(0, xp), 1);
  assert.equal(R.streakMultiplier(2, xp), 1.2);
  assert.equal(R.streakMultiplier(9, xp), 1.3);
  assert.equal(R.sessionXp({ duration: 60, rpe: 5, sets: 0, streak: 2 }, xp).total, Math.round(80 * 1.2));
});

test("limite de 2 séances comptées par jour", () => {
  assert.equal(R.isCounted(0, xp), true);
  assert.equal(R.isCounted(1, xp), true);
  assert.equal(R.isCounted(2, xp), false);
  assert.equal(R.sessionXp({ duration: 60, rpe: 9, sets: 10, counted: false }, xp).total, 0);
});

test("série de semaines réussies d'affilée", () => {
  const weeks = ["2026-11-02", "2026-11-09", "2026-11-23", "2026-11-16"];
  assert.equal(R.streakBefore(weeks, "2026-11-30"), 4);
  assert.equal(R.streakBefore(["2026-11-16"], "2026-11-30"), 0); // trou la semaine précédente
  assert.equal(R.streakBefore([], "2026-11-30"), 0);
});

test("niveaux : 100 × n^1,5 arrondi pour passer de n à n+1", () => {
  assert.equal(R.levelCost(1, lv), 100);
  assert.equal(R.levelCost(2, lv), 283);
  assert.equal(R.levelCost(3, lv), 520);
  assert.deepEqual(R.levelInfo(0, lv).level, 1);
  assert.deepEqual(R.levelInfo(99, lv).level, 1);
  const l2 = R.levelInfo(100, lv);
  assert.equal(l2.level, 2); assert.equal(l2.into, 0); assert.equal(l2.need, 283);
  const l4 = R.levelInfo(100 + 283 + 520 + 10, lv);
  assert.equal(l4.level, 4); assert.equal(l4.into, 10);
});

test("titres par palier", () => {
  assert.equal(R.titleFor(1, lv.titles), "Recrue");
  assert.equal(R.titleFor(4, lv.titles), "Habitué·e");
  assert.equal(R.titleFor(31, lv.titles), "Mythe");
});

test("nettoyage des exercices envoyés par le client", () => {
  const out = R.sanitizeExercises([
    { exercise: "abc", name: "Squat", tracking: "weight", sets: [{ reps: 5, kg: 100.26 }, { reps: -3 }, {}, { reps: "8", kg: "60" }] },
    { name: "sans id" },
    { exercise: "x", tracking: "hack", sets: [{ reps: 99999 }] }
  ]);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0].sets, [{ reps: 5, kg: 100.3, sec: 0, step: 0 }, { reps: 8, kg: 60, sec: 0, step: 0 }]);
  assert.equal(out[1].tracking, "reps");
  assert.equal(out[1].sets[0].reps, 999);
  assert.equal(R.countSets(out), 3);
  assert.deepEqual(R.sanitizeExercises("n'importe quoi"), []);
});

test("records : 1RM estimé, maintien, paliers ; premier essai ≠ record battu", () => {
  assert.equal(R.setScore({ reps: 1, kg: 100 }, "weight"), 100);
  assert.equal(R.setScore({ reps: 5, kg: 90 }, "weight"), 105);
  assert.equal(R.setScore({ sec: 40 }, "time"), 40);
  assert.ok(R.setScore({ step: 2, sec: 5 }, "skill") > R.setScore({ step: 1, sec: 60 }, "skill"));
  const ex = [
    { exercise: "sq", name: "Squat", tracking: "weight", sets: [{ reps: 5, kg: 90 }, { reps: 3, kg: 95 }] },
    { exercise: "fl", name: "Front lever", tracking: "skill", sets: [{ step: 1, sec: 10 }] },
    { exercise: "pu", name: "Pompes", tracking: "reps", sets: [{ reps: 20 }] }
  ];
  const rec = R.findRecords(ex, { sq: 100, fl: 1012, pu: 20 });
  assert.deepEqual(rec.map((r) => [r.exercise, r.beaten, r.value]), [["sq", true, 105]]);
  const first = R.findRecords(ex, {});
  assert.equal(first.length, 3);
  assert.ok(first.every((r) => !r.beaten));
});

test("contestation : majorité stricte des autres membres", () => {
  assert.equal(R.contestThreshold(3, 0.5), 2);
  assert.equal(R.contestThreshold(4, 0.5), 2);
  assert.equal(R.contestThreshold(5, 0.5), 3);
  assert.equal(R.contestThreshold(2, 0.5), 1);
});

test("bibliothèque : au moins 150 exercices, catégories valides", () => {
  const muscles = D.library.muscles.map((m) => m.key), equip = D.library.equipment.map((e) => e.key);
  assert.ok(EX.length >= 150, `${EX.length} exercices`);
  for (const e of EX) {
    assert.ok(muscles.includes(e.muscle), `${e.name} : ${e.muscle}`);
    assert.ok(equip.includes(e.equipment), `${e.name} : ${e.equipment}`);
    assert.ok(R.TRACKINGS.includes(e.tracking), `${e.name} : ${e.tracking}`);
    assert.equal(e.tracking === "skill", e.steps.length > 0, e.name);
  }
  assert.equal(new Set(EX.map((e) => e.name)).size, EX.length, "noms en double");
  for (const m of muscles) assert.ok(EX.some((e) => e.muscle === m), `aucun exercice pour ${m}`);
  assert.ok(EX.filter((e) => e.equipment === "poids-du-corps").length >= 60, "trop peu de poids du corps");
});

// ---------- V2–V4 ----------
test("bonus de retour et bonus surprise s'ajoutent hors multiplicateur de série", () => {
  const x = R.sessionXp({ duration: 60, rpe: 5, sets: 0, streak: 1, comeback: true, surprise: 30 }, xp);
  assert.equal(x.total, Math.round(80 * 1.1) + 25 + 30);
  assert.equal(R.sessionXp({ duration: 60, rpe: 5, counted: false, comeback: true, surprise: 30 }, xp).total, 0);
});

test("surprise : tirage selon la probabilité réglée", () => {
  assert.equal(R.surprise(0.05, xp), 30);
  assert.equal(R.surprise(0.5, xp), 0);
  assert.equal(R.surprise(0, { surpriseChance: 0 }), 0);
});

test("retour : pause de 6 jours ou première séance après une semaine ratée, jamais pour un nouveau", () => {
  const now = "2026-12-10T18:00:00Z";
  assert.equal(R.isComeback({ now, lastCounted: null }, xp), false);
  assert.equal(R.isComeback({ now, lastCounted: "2026-12-04T17:00:00Z" }, xp), true);
  assert.equal(R.isComeback({ now, lastCounted: "2026-12-08T17:00:00Z" }, xp), false);
  assert.equal(R.isComeback({ now, lastCounted: "2026-12-08T17:00:00Z", prevWeekMissed: true, firstThisWeek: true }, xp), true);
  assert.equal(R.isComeback({ now, lastCounted: "2026-12-08T17:00:00Z", prevWeekMissed: true, firstThisWeek: false }, xp), false);
});

test("plus longue série de semaines", () => {
  assert.equal(R.longestRun(["2026-11-02", "2026-11-09", "2026-11-23", "2026-11-30", "2026-12-07"]), 3);
  assert.equal(R.longestRun([]), 0);
});

test("horloge de Paris, rappels dus et rattrapage", () => {
  const c = R.parisClock("2026-12-05T17:10:00Z"); // samedi 18:10 à Paris
  assert.deepEqual([c.day, c.dow, c.minutes], ["2026-12-05", 5, 18 * 60 + 10]);
  assert.equal(R.isDue(c, "18:00"), true);
  assert.equal(R.isDue(c, "18:30"), false);
  assert.equal(R.isDue(R.parisClock("2026-12-05T21:30:00Z"), "18:00"), false); // trop tard (> 3 h)
});

test("objectif en danger : il faut s'entraîner chaque jour restant", () => {
  assert.equal(R.goalInDanger(0, 3, 4), true);  // vendredi, 3 à faire, 3 jours
  assert.equal(R.goalInDanger(1, 3, 4), false);
  assert.equal(R.goalInDanger(3, 3, 6), false);
  assert.equal(R.goalInDanger(0, 2, 5), true);  // samedi
});

test("badges : conditions modifiables, pas de doublon", () => {
  const st = { sessions: 1, records: 0, hours: [7, 19], streak: 0 };
  const got = R.newBadges(D.badges, st, []).map((b) => b.key);
  assert.deepEqual(got, ["first", "early"]);
  assert.deepEqual(R.newBadges(D.badges, st, ["first", "early"]), []);
  assert.ok(R.newBadges(D.badges, { streak: 10 }, []).some((b) => b.key === "w10"));
  assert.ok(R.newBadges(D.badges, { hours: [23] }, []).some((b) => b.key === "night"));
});

test("défis : jours requis avec jokers, total cumulé, dates", () => {
  const daily = { kind: "daily", start: "2026-12-01", end: "2026-12-14" };
  assert.equal(R.challengeRequired(daily, 1), 12);
  assert.equal(R.challengeRequired({ kind: "daily", start: "2026-12-01", end: "2026-12-03" }, 1), 3);
  assert.deepEqual(R.challengeDone(daily, Array(12).fill({}), 1), { got: 12, need: 12, done: true });
  const total = { kind: "total", target: 100 };
  assert.equal(R.challengeDone(total, [{ amount: 60 }, { amount: 30 }], 1).done, false);
  assert.equal(R.challengeDone(total, [{ amount: 60 }, { amount: 45 }], 1).done, true);
  assert.equal(R.challengeOpen(daily, "2026-12-14"), true);
  assert.equal(R.challengeOpen(daily, "2026-12-15"), false);
  assert.equal(R.shiftDay("2026-12-31", 1), "2027-01-01");
});

test("gages : seulement pour qui a raté, jamais deux semaines de suite", () => {
  const out = R.pickForfeits([
    { id: "a", missed: true, hadLast: false }, { id: "b", missed: true, hadLast: true }, { id: "c", missed: false }
  ], ["café", "croissants"], () => 0.7);
  assert.deepEqual(out, [{ user: "a", text: "croissants" }]);
  assert.deepEqual(R.pickForfeits([{ id: "a", missed: true }], [], Math.random), []);
});

test("heure réelle : maintenant par défaut, passé accepté, futur, trop vieux et semaine précédente refusés", () => {
  const now = new Date("2026-12-04T22:00:00Z"); // vendredi 23 h à Paris
  assert.equal(R.resolveDoneAt("", now, 48).date.getTime(), now.getTime());
  assert.equal(R.resolveDoneAt("2026-12-04T14:30:00Z", now, 48).date.toISOString(), "2026-12-04T14:30:00.000Z");
  assert.equal(R.resolveDoneAt("2026-12-04 14:30:00.000Z", now, 48).date.toISOString(), "2026-12-04T14:30:00.000Z");
  assert.ok(R.resolveDoneAt("2026-12-04T22:03:00Z", now, 48).date <= now, "petite avance d'horloge tolérée et ramenée à maintenant");
  assert.match(R.resolveDoneAt("2026-12-04T23:00:00Z", now, 48).error, /futur/);
  assert.match(R.resolveDoneAt("2026-12-02T12:00:00Z", now, 48).error, /48 h/);
  assert.match(R.resolveDoneAt("nimporte", now, 48).error, /invalide/);
  // lundi 1 h à Paris, séance faite dimanche 22 h : semaine terminée
  assert.match(R.resolveDoneAt("2026-12-06T21:00:00Z", new Date("2026-12-07T00:00:00Z"), 48).error, /semaine/);
  assert.equal(R.sessionTime({ doneAt: "", created: "2026-12-01 10:00:00.000Z" }).toISOString(), "2026-12-01T10:00:00.000Z");
});
