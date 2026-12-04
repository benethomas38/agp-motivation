// Logique serveur (hooks) testée sur un faux PocketBase en mémoire.
const { test, mock, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { createApp, install, event, Record, BadRequestError, pushes } = require("./fake-pocketbase.js");
const S = install();

let app;
const at = (iso) => mock.timers.setTime(new Date(iso).getTime());
function signup(name, body) {
  const u = new Record("users", { name, xp: 0 });
  S.userCreateRequest(event(app, u, { requestInfo: () => ({ body: body || {} }) }));
  S.userDefaults(event(app, u));
  app.save(u);
  return u;
}
function log(user, data) {
  const r = new Record("sessions", Object.assign({ user: user.id, type: "t", duration: 60, rpe: 5, exercises: [] }, data));
  S.sessionCreateRequest(event(app, r, { auth: user }));
  S.sessionScore(event(app, r));
  app.save(r);
  S.sessionCreated(event(app, r));
  return r;
}
const xpOf = (u) => app.findRecordById("users", u.id).getInt("xp");

beforeEach(() => {
  mock.timers.enable({ apis: ["Date"] });
  at("2026-11-30T09:00:00Z"); // lundi
  app = createApp();
  pushes.length = 0;
  Math.random = () => 0.99; // pas de bonus surprise, sauf test dédié
  cfgSet("badges", []); // les badges ne faussent pas les calculs d'XP, sauf tests dédiés
});
const defaults = require("../pb_hooks/lib/defaults.js");
function cfgSet(key, value) { app.db.config.find((c) => c.get("key") === key).set("value", value); }
const withBadges = () => cfgSet("badges", defaults.badges);
afterEach(() => mock.timers.reset());

test("le premier inscrit devient admin, les suivants membres ; objectif par défaut", () => {
  const a = signup("Alex"), b = signup("Bo", {});
  assert.equal(a.get("role"), "admin");
  assert.equal(b.get("role"), "member");
  assert.equal(b.get("weeklyGoal"), 3);
});

test("code d'invitation exigé s'il est défini (sauf premier compte)", () => {
  app.db.config.find((c) => c.get("key") === "access").set("value", { inviteCode: "parkour" });
  signup("Alex");
  assert.throws(() => signup("Intrus", { invite: "nope" }), BadRequestError);
  assert.equal(signup("Bo", { invite: "parkour" }).get("role"), "member");
});

test("un membre ne peut ni se donner le rôle admin ni s'attribuer de l'XP à l'inscription", () => {
  signup("Alex");
  const u = new Record("users", { name: "Malin", role: "admin", xp: 99999 });
  S.userCreateRequest(event(app, u));
  assert.equal(u.get("role"), "member");
  assert.equal(u.get("xp"), 0);
});

test("objectif hebdo borné entre 2 et 6", () => {
  const u = signup("Alex");
  u.set("weeklyGoal", 12); S.userUpdateRequest(event(app, u)); assert.equal(u.get("weeklyGoal"), 6);
  u.set("weeklyGoal", 1); S.userUpdateRequest(event(app, u)); assert.equal(u.get("weeklyGoal"), 2);
});

test("séance : XP calculée par le serveur, propriétaire forcé, total du membre mis à jour", () => {
  const a = signup("Alex"), b = signup("Bo");
  const s = log(a, { user: b.id, duration: 60, rpe: 7, xp: 5000, exercises: [{ exercise: "e1", name: "Squat", tracking: "weight", sets: [{ reps: 5, kg: 80 }, { reps: 5, kg: 80 }] }] });
  assert.equal(s.get("user"), a.id);
  assert.equal(s.get("xp"), 20 + 72 + 4);
  assert.equal(s.get("week"), "2026-11-30");
  assert.equal(xpOf(a), 96);
  assert.equal(xpOf(b), 0);
});

test("durée plafonnée à 180 min", () => {
  const a = signup("Alex");
  assert.equal(log(a, { duration: 500, rpe: 5 }).get("duration"), 180);
});

test("2 séances comptées par jour, la 3e ne rapporte rien ; le lendemain ça repart", () => {
  const a = signup("Alex");
  log(a); log(a);
  const third = log(a);
  assert.equal(third.get("counted"), false);
  assert.equal(third.get("xp"), 0);
  at("2026-12-01T09:00:00Z");
  assert.equal(log(a).get("counted"), true);
});

test("objectif de la semaine : 35 × objectif une seule fois, remise à zéro le lundi, puis bonus de série", () => {
  const a = signup("Alex"); // objectif 3
  log(a); at("2026-12-01T09:00:00Z"); log(a);
  assert.equal(xpOf(a), 160);
  at("2026-12-02T09:00:00Z"); log(a);
  assert.equal(xpOf(a), 240 + 105);
  at("2026-12-03T09:00:00Z"); log(a);
  assert.equal(xpOf(a), 425, "pas de second bonus la même semaine");
  // Semaine suivante (lundi 7 déc., 0 h 30 heure de Paris) : compteur à zéro, série = 1 → +10 %
  at("2026-12-06T23:30:00Z");
  const s = log(a);
  assert.equal(s.get("week"), "2026-12-07");
  assert.equal(s.get("xp"), 88);
  assert.equal(app.countRecords("xp_events", { user: a.id, kind: "weekly_goal" }), 1);
});

test("records perso : premier essai sans bonus, record battu = +30 et mise à jour", () => {
  const a = signup("Alex");
  const sq = (kg) => [{ exercise: "sq", name: "Squat", tracking: "weight", sets: [{ reps: 1, kg }] }];
  assert.equal(log(a, { exercises: sq(100) }).get("xpDetail").record, 0);
  at("2026-12-01T09:00:00Z");
  assert.equal(log(a, { exercises: sq(95) }).get("xpDetail").record, 0);
  at("2026-12-02T09:00:00Z");
  const s = log(a, { exercises: sq(105) });
  assert.equal(s.get("xpDetail").record, 30);
  assert.equal(app.db.records.length, 1);
  assert.equal(app.db.records[0].get("value"), 105);
});

test("contestation : majorité des autres membres => XP de la séance annulée, réversible", () => {
  const a = signup("Alex"), b = signup("Bo"), c = signup("Cam");
  const s = log(a, { duration: 60, rpe: 5 });
  const contest = (by) => S.contest(Object.assign(event(app, null), {
    auth: by, request: { pathValue: () => s.id }, json: (_c, body) => body
  }));
  assert.throws(() => contest(a), BadRequestError);
  assert.equal(contest(b).void, false);
  assert.equal(xpOf(a), 80);
  assert.equal(contest(c).void, true);
  assert.equal(xpOf(a), 0);
  assert.equal(contest(c).void, false); // Cam retire sa contestation
  assert.equal(xpOf(a), 80);
});

test("modification d'une séance : seuls note et photo changent", () => {
  const a = signup("Alex");
  const s = log(a);
  s._orig = new Record("sessions", Object.assign({}, s.data));
  s.set("xp", 9999); s.set("duration", 180); s.set("note", "top");
  S.sessionUpdateRequest(event(app, s));
  assert.equal(s.get("xp"), 80);
  assert.equal(s.get("duration"), 60);
  assert.equal(s.get("note"), "top");
});

test("photos supprimées après 7 jours, la séance reste", () => {
  const a = signup("Alex");
  const old = log(a, { photo: "a.jpg" });
  at("2026-12-05T09:00:00Z");
  const recent = log(a, { photo: "b.jpg" });
  at("2026-12-07T10:00:00Z");
  S.purgePhotos(app);
  assert.equal(old.get("photo"), "");
  assert.equal(recent.get("photo"), "b.jpg");
  assert.equal(app.db.sessions.length, 2);
});


// ---------- V2–V4 ----------
const sub = (u) => app.db.push_subs.push(new Record("push_subs", { user: u.id, endpoint: "https://push/" + u.id, keys: {} }));
const pushedTo = () => pushes.map((p) => [p.subs.map((s) => s.endpoint.split("/").pop()).join(","), p.payload.tag]);
const req = (rec, auth, body) => event(app, rec, { auth, requestInfo: () => ({ body: body || {} }), request: { pathValue: () => rec && rec.id }, json: (_c, b) => b });

test("séance : fil d'activité, notification aux autres (pas à soi), badges Premier pas", () => {
  withBadges();
  const a = signup("Alex"), b = signup("Bo");
  sub(a); sub(b);
  log(a);
  assert.deepEqual(app.db.feed.map((f) => f.get("kind")).sort(), ["badge", "level", "session"]);
  assert.deepEqual(app.db.user_badges.map((x) => x.get("key")), ["first"]);
  assert.equal(xpOf(a), 80 + 20, "XP du badge ajoutée");
  assert.ok(pushedTo().some(([to, tag]) => to === b.id && tag === "session"));
  assert.ok(!pushedTo().some(([to, tag]) => to === a.id && tag === "session"));
});

test("préférences : plus de notification si le membre a coupé ce type", () => {
  const a = signup("Alex"), b = signup("Bo");
  sub(b);
  b.set("prefs", { notify: { friends: false } });
  log(a);
  assert.ok(!pushedTo().some(([, tag]) => tag === "session"));
});

test("bonus surprise et bonus de retour après une pause", () => {
  withBadges();
  const a = signup("Alex");
  Math.random = () => 0.01;
  assert.equal(log(a).get("xpDetail").surprise, 30);
  Math.random = () => 0.99;
  at("2026-12-08T09:00:00Z"); // 8 jours plus tard
  const back = log(a);
  assert.equal(back.get("xpDetail").comeback, 25);
  assert.ok(app.db.user_badges.some((x) => x.get("key") === "back"));
});

test("montée de niveau publiée dans le fil", () => {
  const a = signup("Alex");
  log(a, { duration: 120, rpe: 9 }); // 20 + 240 → niveau 2+
  assert.ok(app.db.feed.some((f) => f.get("kind") === "level" && f.get("data").level >= 2));
});

test("objectif perso : bonus une seule fois, verrouillé une fois réussi", () => {
  withBadges();
  const a = signup("Alex");
  const g = new Record("goals", { title: "10 tractions strictes", kind: "movement", target: 10, current: 7 });
  S.goalRequest(req(g, a)); app.save(g); S.goalSaved(event(app, g));
  assert.equal(g.get("done"), false);
  g._orig = new Record("goals", { ...g.data }); g.set("current", 10);
  S.goalRequest(req(g, a)); S.goalSaved(event(app, g));
  assert.equal(g.get("done"), true);
  assert.equal(xpOf(a), 80 + 30, "bonus objectif + badge Objectif tenu");
  g._orig = new Record("goals", { ...g.data }); g.set("current", 3); g.set("done", false);
  S.goalRequest(req(g, a)); S.goalSaved(event(app, g));
  assert.equal(g.get("done"), true);
  assert.equal(g.get("current"), 10);
  assert.equal(app.db.xp_events.filter((x) => x.get("kind") === "goal").length, 1);
});

test("défi quotidien : rejoindre, une validation par jour, jokers, bonus de réussite", () => {
  const a = signup("Alex"), b = signup("Bo");
  const c = new Record("challenges", { title: "Équilibre 10 min", kind: "daily", start: "2026-11-30", end: "2026-12-06" });
  S.challengeRequest(req(c, a)); app.save(c); S.challengeCreated(event(app, c));
  assert.equal(c.get("creator"), a.id);
  const entry = (u) => { const r = new Record("challenge_entries", { challenge: c.id }); S.entryRequest(req(r, u)); app.save(r); S.entryCreated(event(app, r)); return r; };
  assert.throws(() => entry(b), /Rejoins/);
  at("2026-11-30T08:00:00Z"); entry(a);
  assert.throws(() => entry(a), /Déjà validé/);
  for (const day of ["01", "02", "03", "04"]) { at(`2026-12-${day}T08:00:00Z`); entry(a); }
  assert.equal(app.db.challenge_members[0].get("completed"), false);
  at("2026-12-05T08:00:00Z"); entry(a); // 6 jours sur 7 (1 joker)
  assert.equal(app.db.challenge_members[0].get("completed"), true);
  assert.equal(app.db.xp_events.filter((x) => x.get("kind") === "challenge").reduce((s, x) => s + x.get("amount"), 0), 6 * 10 + 60);
  at("2026-12-07T08:00:00Z");
  assert.throws(() => entry(a), /pas en cours/);
});

test("défi au total : quantités cumulées jusqu'à la cible", () => {
  const a = signup("Alex");
  const c = new Record("challenges", { title: "100 pompes", kind: "total", target: 100, unit: "pompes", start: "2026-11-30", end: "2026-12-06" });
  S.challengeRequest(req(c, a)); app.save(c); S.challengeCreated(event(app, c));
  const entry = (n) => { const r = new Record("challenge_entries", { challenge: c.id, amount: n }); S.entryRequest(req(r, a)); app.save(r); S.entryCreated(event(app, r)); };
  entry(60); entry(30);
  assert.equal(app.db.challenge_members[0].get("completed"), false);
  entry(15);
  assert.equal(app.db.challenge_members[0].get("completed"), true);
  assert.throws(() => entry(0), /quantité/);
});

test("duel : acceptation, le premier à N séances gagne, le perdant ne perd rien", () => {
  const a = signup("Alex"), b = signup("Bo");
  const d = new Record("duels", { opponent: b.id, target: 2, days: 7 });
  S.duelRequest(req(d, a)); app.save(d); S.duelCreated(event(app, d));
  assert.equal(d.get("status"), "pending");
  assert.throws(() => S.duelAnswer(req(d, a, { accept: true })), BadRequestError);
  at("2026-11-30T10:00:00Z");
  S.duelAnswer(req(d, b, { accept: true }));
  assert.equal(d.get("status"), "active");
  at("2026-11-30T11:00:00Z"); log(b);
  at("2026-12-01T11:00:00Z"); log(a);
  const before = xpOf(b);
  at("2026-12-02T11:00:00Z"); log(a);
  assert.equal(d.get("status"), "done");
  assert.equal(d.get("winner"), a.id);
  assert.equal(xpOf(b), before);
  assert.ok(app.db.xp_events.some((x) => x.get("kind") === "duel" && x.get("user") === a.id));
});

test("duel expiré sans vainqueur : match nul", () => {
  const a = signup("Alex"), b = signup("Bo");
  const d = new Record("duels", { opponent: b.id, target: 5, days: 2 });
  S.duelRequest(req(d, a)); app.save(d);
  S.duelAnswer(req(d, b, { accept: true }));
  at("2026-12-03T09:00:00Z");
  S.expireDuels(app);
  assert.equal(d.get("status"), "done");
  assert.equal(d.get("winner"), "");
});

test("rappels : à l'heure choisie, une seule fois, pas si on s'est déjà entraîné", () => {
  const a = signup("Alex"), b = signup("Bo");
  sub(a); sub(b);
  log(b);
  pushes.length = 0;
  at("2026-11-30T16:30:00Z"); S.tick(app); // 17:30 à Paris
  assert.deepEqual(pushedTo(), []);
  at("2026-11-30T17:00:00Z"); S.tick(app); // 18:00
  assert.deepEqual(pushedTo(), [[a.id, "reminder"]]);
  at("2026-11-30T17:15:00Z"); S.tick(app);
  assert.equal(pushes.length, 1, "pas de doublon");
});

test("samedi 18 h si l'objectif n'est pas atteint, objectif en danger le jeudi midi", () => {
  const a = signup("Alex"); // objectif 3
  sub(a);
  a.set("prefs", { reminderDays: [], notify: {} });
  at("2026-12-03T11:00:00Z"); S.tick(app); // jeudi 12:00, 0/3 avec 4 jours restants : pas encore
  assert.equal(pushes.length, 0);
  at("2026-12-04T11:00:00Z"); S.tick(app); // vendredi 12:00 : 3 à faire en 3 jours
  assert.deepEqual(pushedTo(), [[a.id, "danger"]]);
  at("2026-12-05T17:00:00Z"); S.tick(app); // samedi 18:00
  assert.deepEqual(pushedTo().at(-1), [a.id, "reminder"]);
});

test("récap du dimanche : gages pour qui a raté, jamais deux semaines de suite, publié une fois", () => {
  const a = signup("Alex"), b = signup("Bo");
  b.set("weeklyGoal", 1);
  log(b);
  app.db.config.find((c) => c.get("key") === "forfeits").set("value", ["Payer le café"]);
  at("2026-12-06T19:00:00Z"); S.tick(app); S.tick(app); // dimanche 20:00
  assert.deepEqual(app.db.forfeits.map((f) => [f.get("user"), f.get("text")]), [[a.id, "Payer le café"]]);
  assert.equal(app.db.feed.filter((f) => f.get("kind") === "recap").length, 1);
  at("2026-12-13T19:00:00Z"); S.tick(app); // la semaine suivante Alex rate encore : pas de 2e gage
  assert.equal(app.db.forfeits.filter((f) => f.get("user") === a.id).length, 1);
  assert.equal(app.db.forfeits.filter((f) => f.get("user") === b.id).length, 1, "Bo a raté la 2e semaine");
});

test("abonnement push : un seul par appareil, toujours au nom du membre connecté", () => {
  const a = signup("Alex"), b = signup("Bo");
  const s1 = new Record("push_subs", { endpoint: "https://x/1", user: b.id });
  S.pushSubRequest(req(s1, a)); app.save(s1);
  assert.equal(s1.get("user"), a.id);
  const s2 = new Record("push_subs", { endpoint: "https://x/1" });
  S.pushSubRequest(req(s2, a)); app.save(s2);
  assert.equal(app.db.push_subs.length, 1);
});

test("séance saisie après coup : jour, limite quotidienne et bonus de retour calculés sur l'heure réelle", () => {
  const a = signup("Alex");
  at("2026-11-30T09:00:00Z"); log(a, {});                                   // lundi
  at("2026-12-06T22:30:00Z");                                               // dimanche 23 h 30 à Paris
  const late = log(a, { doneAt: "2026-12-06T14:30:00Z" });                  // faite à 15 h 30
  assert.equal(late.get("day"), "2026-12-06");
  assert.equal(late.get("week"), "2026-11-30");
  assert.equal(late.get("doneAt"), "2026-12-06 14:30:00.000Z");
  assert.ok(late.get("xpDetail").comeback > 0, "6 jours après lundi : bonus de retour");
  assert.throws(() => log(a, { doneAt: "2026-12-07T10:00:00Z" }), BadRequestError); // futur
});

test("séance saisie après coup qui s'intercale : pas de faux bonus de retour", () => {
  const a = signup("Alex");
  at("2026-12-01T09:00:00Z"); log(a, {});                                   // mardi
  at("2026-12-05T18:00:00Z"); log(a, {});                                   // samedi
  const mid = log(a, { doneAt: "2026-12-04T18:00:00Z" });                   // vendredi, saisi samedi
  assert.equal(mid.get("xpDetail").comeback, 0);
});

test("duel : une séance faite avant le début du duel ne compte pas, même publiée après", () => {
  const a = signup("Alex"), b = signup("Bo");
  const d = new Record("duels", { challenger: a.id, opponent: b.id, target: 1, days: 7 });
  S.duelRequest(event(app, d, { auth: a })); app.save(d);
  at("2026-11-30T12:00:00Z");
  d.set("status", "active"); d.set("startedAt", "2026-11-30 12:00:00.000Z"); d.set("endsAt", "2026-12-07 12:00:00.000Z"); app.save(d);
  at("2026-11-30T13:00:00Z");
  log(b, { doneAt: "2026-11-30T10:00:00Z" });
  assert.equal(d.get("status"), "active");
  log(b, {});
  assert.equal(d.get("winner"), b.id);
});

test("badge Lève-tôt : une heure choisie après coup ne compte pas", () => {
  withBadges();
  const a = signup("Alex");
  at("2026-12-01T12:00:00Z");
  log(a, { doneAt: "2026-12-01T05:30:00Z" }); // « faite à 6 h 30 », publiée à 13 h
  assert.ok(!app.db.user_badges.some((b) => b.get("key") === "early"));
  at("2026-12-02T05:40:00Z");
  log(a, {}); // vraie séance à 6 h 40
  assert.ok(app.db.user_badges.some((b) => b.get("key") === "early"));
});
