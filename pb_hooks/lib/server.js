// Logique serveur d'AGP Motivation (appelée depuis main.pb.js). Le calcul pur est dans pb_public/shared/rules.js.
const R = require(`${__hooks}/../pb_public/shared/rules.js`);

const list = (x) => { const out = []; for (let i = 0; i < (x ? x.length : 0); i++) out.push(x[i]); return out; };
const json = (rec, field) => { try { return JSON.parse(rec.getString(field) || "null"); } catch (_) { return null; } };
const dbDate = (d) => d.toISOString().replace("T", " ");
const jsDate = (s) => new Date(String(s).replace(" ", "T"));
const find = (app, col, filter, params, sort, limit) => list(app.findRecordsByFilter(col, filter, sort || "", limit || 0, 0, params || {}));
const first = (app, col, filter, params) => { try { return app.findFirstRecordByFilter(col, filter, params || {}); } catch (_) { return null; } };
const create = (app, col, data) => { const r = new Record(app.findCollectionByNameOrId(col), data); app.save(r); return r; };
const name = (app, id) => { try { return app.findRecordById("users", id).getString("name") || "Quelqu'un"; } catch (_) { return "Quelqu'un"; } };

function config(app) {
  const cfg = {};
  list(app.findAllRecords("config")).forEach((r) => { cfg[r.getString("key")] = json(r, "value"); });
  return cfg;
}
/** Instant réel d'une séance (champ doneAt, sinon date de publication pour les anciennes séances). */
const doneAt = (s) => R.sessionTime({ doneAt: s.getString("doneAt"), created: s.getString("created") });
const userIds = (app) => list(app.findAllRecords("users")).map((u) => u.id);
const others = (app, uid) => userIds(app).filter((id) => id !== uid);

// ---------- Notifications push ----------
/** Envoie une notification aux membres (selon leurs préférences) via le service push local. */
function push(app, ids, payload, pref) {
  try {
    const subs = [];
    ids.forEach((id) => {
      const u = app.findRecordById("users", id), prefs = json(u, "prefs") || {};
      if (pref && prefs.notify && prefs.notify[pref] === false) return;
      find(app, "push_subs", "user = {:u}", { u: id }).forEach((s) => subs.push({ endpoint: s.getString("endpoint"), keys: json(s, "keys") }));
    });
    if (!subs.length) return;
    const res = $http.send({
      url: ($os.getenv("PUSH_URL") || "http://127.0.0.1:8091") + "/send", method: "POST", timeout: 5,
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subs: subs, payload: payload })
    });
    ((res.json && res.json.gone) || []).forEach((endpoint) => {
      const s = first(app, "push_subs", "endpoint = {:e}", { e: endpoint });
      if (s) app.delete(s);
    });
  } catch (err) { console.log("push non envoyé", err); }
}

/** Journal des notifications programmées : vrai si la clé est nouvelle (évite les doublons). */
function once(app, key) {
  if (first(app, "notif_log", "key = {:k}", { k: key })) return false;
  create(app, "notif_log", { key: key });
  return true;
}

// ---------- Journal d'XP, fil, niveaux, badges ----------
function addEvent(app, data) { create(app, "xp_events", Object.assign({ void: false }, data)); }
function feed(app, user, kind, data, extra) { return create(app, "feed", Object.assign({ user: user || "", kind: kind, data: data || {} }, extra || {})); }

/** Recalcule l'XP totale d'un membre ; publie les montées de niveau. */
function recomputeXp(app, userId) {
  const cfg = config(app);
  const total = find(app, "xp_events", "user = {:u} && void = false", { u: userId }).reduce((sum, ev) => sum + ev.getInt("amount"), 0);
  const user = app.findRecordById("users", userId);
  const before = R.levelInfo(user.getInt("xp"), cfg.levels), after = R.levelInfo(Math.max(0, total), cfg.levels);
  user.set("xp", Math.max(0, total));
  app.save(user);
  if (after.level > before.level) {
    feed(app, userId, "level", { level: after.level, title: after.title });
    push(app, others(app, userId), { title: "Niveau " + after.level, body: user.getString("name") + " devient " + after.title + ".", url: "#/u/" + userId, tag: "level" }, "social");
  }
}

function userStats(app, uid) {
  const cfg = config(app);
  const sessions = find(app, "sessions", "user = {:u} && void = false", { u: uid });
  const goalWeeks = find(app, "xp_events", "user = {:u} && kind = 'weekly_goal'", { u: uid }).map((e) => e.getString("week"));
  const prs = {};
  sessions.forEach((s) => (json(s, "records") || []).forEach((r) => { if (r.beaten) prs[r.exercise] = true; }));
  return {
    sessions: sessions.length,
    minutes: sessions.reduce((a, s) => a + s.getInt("duration"), 0),
    // Lève-tôt / oiseau de nuit : seulement les séances publiées dans la demi-heure (pas d'heure choisie après coup)
    hours: sessions.filter((s) => s.getBool("counted") && (!s.getString("doneAt") || jsDate(s.getString("created")) - jsDate(s.getString("doneAt")) <= 1800000))
      .map((s) => Math.floor(R.parisClock(doneAt(s)).minutes / 60)),
    records: Object.keys(prs).length,
    streak: R.longestRun(goalWeeks),
    weeklyGoals: goalWeeks.length,
    level: R.levelInfo(app.findRecordById("users", uid).getInt("xp"), cfg.levels).level,
    comebacks: sessions.filter((s) => ((json(s, "xpDetail") || {}).comeback || 0) > 0).length,
    goals: app.countRecords("goals", $dbx.hashExp({ user: uid, done: true })),
    challenges: app.countRecords("challenge_members", $dbx.hashExp({ user: uid, completed: true })),
    duels: app.countRecords("duels", $dbx.hashExp({ winner: uid }))
  };
}

/** Attribue les badges nouvellement mérités (XP, fil, notifications). */
function checkBadges(app, uid) {
  const cfg = config(app);
  const owned = find(app, "user_badges", "user = {:u}", { u: uid }).map((b) => b.getString("key"));
  const earned = R.newBadges(cfg.badges, userStats(app, uid), owned);
  if (!earned.length) return [];
  earned.forEach((b) => {
    create(app, "user_badges", { user: uid, key: b.key });
    if (b.xp > 0) addEvent(app, { user: uid, amount: b.xp, kind: "badge", week: R.weekKey(new Date()) });
    feed(app, uid, "badge", { key: b.key, name: b.name, icon: b.icon, description: b.description });
  });
  const who = name(app, uid), b0 = earned[0];
  push(app, [uid], { title: b0.icon + " Badge débloqué", body: b0.name + " : " + b0.description, url: "#/me", tag: "badge" }, "social");
  push(app, others(app, uid), { title: b0.icon + " " + who, body: who + " débloque « " + b0.name + " ».", url: "#/u/" + uid, tag: "badge" }, "social");
  recomputeXp(app, uid);
  return earned.map((b) => b.key);
}

// ---------- Membres ----------
function userCreateRequest(e) {
  if (!e.hasSuperuserAuth()) {
    const app = e.app, cfg = config(app);
    const isFirst = app.countRecords("users") === 0; // le tout premier compte devient admin
    const invite = (cfg.access && cfg.access.inviteCode) || "";
    if (!isFirst && invite && String(e.requestInfo().body.invite || "").trim() !== invite) {
      throw new BadRequestError("Code d'invitation invalide.");
    }
    e.record.set("role", isFirst ? "admin" : "member");
    e.record.set("xp", 0);
  }
  return e.next();
}

function userDefaults(e) {
  if (!e.record.getString("role")) e.record.set("role", "member");
  if (!e.record.getInt("weeklyGoal")) e.record.set("weeklyGoal", config(e.app).goal.default);
  return e.next();
}

const NOTIFY = ["reminders", "friends", "chat", "social", "danger", "recap"];
function userUpdateRequest(e) {
  const cfg = config(e.app), g = cfg.goal, v = e.record.getInt("weeklyGoal");
  if (v) e.record.set("weeklyGoal", Math.min(g.max, Math.max(g.min, v)));
  const p = json(e.record, "prefs");
  if (p) {
    const days = (Array.isArray(p.reminderDays) ? p.reminderDays : cfg.schedule.reminderDays).filter((d) => d >= 0 && d <= 6);
    const notify = {};
    NOTIFY.forEach((k) => { notify[k] = !(p.notify && p.notify[k] === false); });
    e.record.set("prefs", { reminderDays: days, reminderTime: /^\d{1,2}:\d{2}$/.test(p.reminderTime) ? p.reminderTime : cfg.schedule.reminderTime, notify: notify });
  }
  return e.next();
}

/** Les enregistrements « à soi » : le serveur impose l'auteur, quel que soit le corps de la requête. */
function ownCreate(field) {
  return (e) => { if (!e.hasSuperuserAuth()) e.record.set(field, e.auth.id); return e.next(); };
}

// ---------- Séances ----------
const sessionCreateRequest = ownCreate("user");

/** Avant l'enregistrement : heure réelle, semaine, limite quotidienne, records, série, retour, surprise et XP.
 *  Tout se calcule sur l'heure où la séance a été faite (doneAt), pas sur l'heure de publication. */
function sessionScore(e) {
  const app = e.app, r = e.record, cfg = config(app), uid = r.getString("user");
  const when = R.resolveDoneAt(r.getString("doneAt"), new Date(), cfg.xp.backdateHours || 48);
  if (when.error) throw new BadRequestError(when.error);
  const now = when.date, week = R.weekKey(now), day = R.dayKey(now);
  const exercises = R.sanitizeExercises(json(r, "exercises"));
  const duration = Math.min(r.getInt("duration"), cfg.xp.maxDuration);

  const prev = {};
  find(app, "records", "user = {:u}", { u: uid }).forEach((rec) => { prev[rec.getString("exercise")] = rec.getFloat("value"); });
  const found = R.findRecords(exercises, prev);

  const goalWeeks = find(app, "xp_events", "user = {:u} && kind = 'weekly_goal'", { u: uid }).map((ev) => ev.getString("week"));
  const counted = R.isCounted(app.countRecords("sessions", $dbx.hashExp({ user: uid, day: day, counted: true })), cfg.xp);
  // Dernière séance comptée faite AVANT celle-ci (une séance saisie après coup peut s'intercaler)
  const last = find(app, "sessions", "user = {:u} && counted = true", { u: uid }).map(doneAt)
    .filter((t) => t < now).sort((a, b) => b - a)[0];
  const prevWeek = R.shiftWeek(week, -1), user = app.findRecordById("users", uid);
  const comeback = counted && R.isComeback({
    now: now, lastCounted: last || null,
    prevWeekMissed: jsDate(user.getString("created")) < R.weekStart(prevWeek) && goalWeeks.indexOf(prevWeek) < 0,
    firstThisWeek: app.countRecords("sessions", $dbx.hashExp({ user: uid, week: week, counted: true })) === 0
  }, cfg.xp);
  const detail = R.sessionXp({
    duration: duration, rpe: r.getInt("rpe"), sets: R.countSets(exercises), pr: found.some((f) => f.beaten),
    streak: R.streakBefore(goalWeeks, week), counted: counted, comeback: comeback,
    surprise: counted ? R.surprise(Math.random(), cfg.xp) : 0
  }, cfg.xp);
  detail.streak = R.streakBefore(goalWeeks, week);

  r.set("doneAt", dbDate(now));
  r.set("exercises", exercises);
  r.set("duration", duration);
  r.set("week", week);
  r.set("day", day);
  r.set("counted", counted);
  r.set("xp", detail.total);
  r.set("xpDetail", detail);
  r.set("records", found);
  r.set("contestedBy", []);
  r.set("void", false);
  return e.next();
}

/** Après l'enregistrement : journal d'XP, records, objectif de la semaine, fil, badges, duels, notifications. */
function sessionCreated(e) {
  const app = e.app, r = e.record, uid = r.getString("user"), week = r.getString("week"), cfg = config(app);
  if (r.getInt("xp") > 0) addEvent(app, { user: uid, amount: r.getInt("xp"), kind: "session", session: r.id, week: week });

  const recCol = app.findCollectionByNameOrId("records");
  (json(r, "records") || []).forEach((f) => {
    const rec = first(app, "records", "user = {:u} && exercise = {:x}", { u: uid, x: f.exercise }) || new Record(recCol, { user: uid, exercise: f.exercise });
    rec.set("value", f.value);
    rec.set("set", f.set);
    rec.set("session", r.id);
    try { app.save(rec); } catch (err) { console.log("record ignoré", f.exercise, err); }
  });

  let goalReached = false, goalBonus = 0;
  if (r.getBool("counted")) {
    const goal = app.findRecordById("users", uid).getInt("weeklyGoal") || cfg.goal.default;
    const done = app.countRecords("sessions", $dbx.hashExp({ user: uid, week: week, counted: true, void: false }));
    const already = app.countRecords("xp_events", $dbx.hashExp({ user: uid, week: week, kind: "weekly_goal" })) > 0;
    if (done >= goal && !already) {
      goalBonus = R.weeklyGoalBonus(goal, cfg.xp);
      addEvent(app, { user: uid, amount: goalBonus, kind: "weekly_goal", week: week });
      goalReached = true;
    }
  }
  feed(app, uid, "session", {}, { session: r.id });
  if (goalReached) feed(app, uid, "weekly_goal", { week: week, bonus: goalBonus });
  recomputeXp(app, uid);
  if (r.getBool("counted")) settleDuels(app, uid);
  checkBadges(app, uid);

  const who = name(app, uid), t = first(app, "session_types", "id = {:t}", { t: r.getString("type") });
  push(app, others(app, uid), {
    title: who + " s'est entraîné·e", body: (t ? t.getString("name") : "Séance") + ", " + r.getInt("duration") + " min" + (goalReached ? " : objectif de la semaine atteint !" : ""),
    url: "#/s/" + r.id, tag: "session"
  }, "friends");
  return e.next();
}

const SESSION_LOCKED = ["user", "doneAt", "type", "duration", "rpe", "exercises", "week", "day", "counted", "xp", "xpDetail", "records", "contestedBy", "void"];
/** Un membre ne peut modifier que la note et la photo de sa séance. */
function sessionUpdateRequest(e) {
  if (!e.hasSuperuserAuth()) {
    const orig = e.record.original();
    SESSION_LOCKED.forEach((f) => e.record.set(f, orig.get(f)));
  }
  return e.next();
}

function sessionDeleted(e) {
  recomputeXp(e.app, e.record.getString("user"));
  return e.next();
}

/** Bascule la contestation du membre connecté ; majorité atteinte => l'XP de la séance est annulée. */
function contest(e) {
  const app = e.app, me = e.auth.id, cfg = config(app);
  const s = app.findRecordById("sessions", e.request.pathValue("id"));
  if (s.getString("user") === me) throw new BadRequestError("Tu ne peux pas contester ta propre séance.");

  const by = list(s.getStringSlice("contestedBy"));
  const i = by.indexOf(me);
  if (i >= 0) by.splice(i, 1); else by.push(me);
  const threshold = R.contestThreshold(app.countRecords("users"), cfg.contest.ratio);
  const isVoid = by.length >= threshold;
  s.set("contestedBy", by);
  s.set("void", isVoid);
  app.save(s);

  find(app, "xp_events", "session = {:s}", { s: s.id }).forEach((ev) => { ev.set("void", isVoid); app.save(ev); });
  recomputeXp(app, s.getString("user"));
  return e.json(200, { contestedBy: by, void: isVoid, threshold: threshold });
}

// ---------- Chat et fil ----------
function messageCreated(e) {
  const app = e.app, uid = e.record.getString("user"), text = e.record.getString("text");
  push(app, others(app, uid), { title: name(app, uid), body: text.length > 140 ? text.slice(0, 137) + "…" : text, url: "#/chat", tag: "chat" }, "chat");
  return e.next();
}

function commentCreated(e) {
  const app = e.app, uid = e.record.getString("user");
  const item = first(app, "feed", "id = {:f}", { f: e.record.getString("feed") });
  const owner = item && item.getString("user");
  if (owner && owner !== uid) {
    push(app, [owner], { title: name(app, uid) + " a commenté", body: e.record.getString("text").slice(0, 140), url: "#/", tag: "comment" }, "social");
  }
  return e.next();
}

// ---------- Objectifs perso ----------
function goalRequest(e) {
  if (!e.hasSuperuserAuth()) {
    if (e.record.isNew()) { e.record.set("user", e.auth.id); e.record.set("done", false); e.record.set("doneAt", ""); }
    else {
      const orig = e.record.original();
      ["user", "done", "doneAt"].forEach((f) => e.record.set(f, orig.get(f)));
      if (orig.getBool("done")) ["target", "current", "title", "kind", "unit"].forEach((f) => e.record.set(f, orig.get(f)));
    }
  }
  if (e.record.getFloat("target") <= 0) throw new BadRequestError("L'objectif doit être supérieur à zéro.");
  if (e.record.getFloat("current") < 0) e.record.set("current", 0);
  return e.next();
}

/** Objectif atteint : bonus d'XP, fil, badges, notification. Une fois réussi, il le reste. */
function goalSaved(e) {
  const app = e.app, g = e.record, uid = g.getString("user");
  if (!g.getBool("done") && g.getFloat("current") >= g.getFloat("target")) {
    g.set("done", true);
    g.set("doneAt", dbDate(new Date()));
    app.save(g);
    addEvent(app, { user: uid, amount: config(app).xp.goalBonus, kind: "goal", week: R.weekKey(new Date()) });
    feed(app, uid, "goal", { title: g.getString("title") }, { ref: g.id });
    recomputeXp(app, uid);
    checkBadges(app, uid);
    push(app, others(app, uid), { title: "🎯 " + name(app, uid), body: "Objectif réussi : " + g.getString("title"), url: "#/u/" + uid, tag: "goal" }, "social");
  }
  return e.next();
}

// ---------- Défis communs ----------
function challengeRequest(e) {
  const r = e.record;
  if (!e.hasSuperuserAuth()) {
    if (r.isNew()) r.set("creator", e.auth.id);
    else ["creator", "kind", "target", "start", "end"].forEach((f) => r.set(f, r.original().get(f))); // seuls titre et description changent
  }
  const start = r.getString("start"), end = r.getString("end"), re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(start) || !re.test(end) || end < start) throw new BadRequestError("Dates du défi invalides.");
  if (R.dayDiff(start, end) > 90) throw new BadRequestError("Un défi dure au plus 90 jours.");
  if (r.getString("kind") === "total" && r.getFloat("target") <= 0) throw new BadRequestError("Indique le total à atteindre.");
  return e.next();
}

function challengeCreated(e) {
  const app = e.app, c = e.record, uid = c.getString("creator");
  create(app, "challenge_members", { challenge: c.id, user: uid, completed: false });
  feed(app, uid, "challenge_new", { title: c.getString("title") }, { ref: c.id });
  push(app, others(app, uid), { title: "Nouveau défi : " + c.getString("title"), body: name(app, uid) + " vous lance un défi. Tu es dedans ?", url: "#/defis/" + c.id, tag: "challenge" }, "social");
  return e.next();
}

function memberRequest(e) {
  if (!e.hasSuperuserAuth()) e.record.set("user", e.auth.id);
  e.record.set("completed", false);
  return e.next();
}

/** Participation du jour : le serveur fixe le jour, vérifie l'inscription, les dates et le doublon quotidien. */
function entryRequest(e) {
  const app = e.app, r = e.record;
  if (!e.hasSuperuserAuth()) r.set("user", e.auth.id);
  const uid = r.getString("user"), day = R.dayKey(new Date());
  const c = app.findRecordById("challenges", r.getString("challenge"));
  const ch = { kind: c.getString("kind"), start: c.getString("start"), end: c.getString("end") };
  if (!first(app, "challenge_members", "challenge = {:c} && user = {:u}", { c: c.id, u: uid })) throw new BadRequestError("Rejoins d'abord le défi.");
  if (!R.challengeOpen(ch, day)) throw new BadRequestError("Ce défi n'est pas en cours aujourd'hui.");
  if (ch.kind === "daily") {
    if (app.countRecords("challenge_entries", $dbx.hashExp({ challenge: c.id, user: uid, day: day })) > 0) throw new BadRequestError("Déjà validé aujourd'hui.");
    r.set("amount", 1);
  } else if (r.getFloat("amount") <= 0) throw new BadRequestError("Indique une quantité.");
  r.set("day", day);
  return e.next();
}

function entryCreated(e) {
  const app = e.app, r = e.record, cfg = config(app), uid = r.getString("user");
  const c = app.findRecordById("challenges", r.getString("challenge"));
  const ch = { kind: c.getString("kind"), start: c.getString("start"), end: c.getString("end"), target: c.getFloat("target") };
  if (ch.kind === "daily") addEvent(app, { user: uid, amount: cfg.xp.challengeDayXp, kind: "challenge", week: R.weekKey(new Date()) });
  const m = first(app, "challenge_members", "challenge = {:c} && user = {:u}", { c: c.id, u: uid });
  const entries = find(app, "challenge_entries", "challenge = {:c} && user = {:u}", { c: c.id, u: uid }).map((x) => ({ amount: x.getFloat("amount") }));
  if (m && !m.getBool("completed") && R.challengeDone(ch, entries, cfg.xp.challengeJokersPerWeek).done) {
    m.set("completed", true);
    app.save(m);
    addEvent(app, { user: uid, amount: cfg.xp.challengeBonus, kind: "challenge", week: R.weekKey(new Date()) });
    feed(app, uid, "challenge_done", { title: c.getString("title") }, { ref: c.id });
    push(app, others(app, uid), { title: "🤝 " + name(app, uid), body: "Défi réussi : " + c.getString("title"), url: "#/defis/" + c.id, tag: "challenge" }, "social");
    recomputeXp(app, uid);
    checkBadges(app, uid);
  } else recomputeXp(app, uid);
  return e.next();
}

// ---------- Duels ----------
function duelRequest(e) {
  const r = e.record;
  if (!e.hasSuperuserAuth()) r.set("challenger", e.auth.id);
  if (r.getString("opponent") === r.getString("challenger")) throw new BadRequestError("Choisis un adversaire.");
  r.set("status", "pending");
  r.set("winner", "");
  r.set("target", Math.min(10, Math.max(1, r.getInt("target") || 3)));
  r.set("days", Math.min(30, Math.max(1, r.getInt("days") || 7)));
  return e.next();
}

function duelCreated(e) {
  const app = e.app, d = e.record;
  push(app, [d.getString("opponent")], {
    title: "⚔️ " + name(app, d.getString("challenger")) + " te provoque en duel",
    body: "Le premier à " + d.getInt("target") + " séances en " + d.getInt("days") + " jours. Tu relèves ?", url: "#/defis", tag: "duel"
  }, "social");
  return e.next();
}

function duelAnswer(e) {
  const app = e.app, d = app.findRecordById("duels", e.request.pathValue("id"));
  if (d.getString("opponent") !== e.auth.id || d.getString("status") !== "pending") throw new BadRequestError("Ce duel n'attend pas ta réponse.");
  const accept = !!e.requestInfo().body.accept, now = new Date();
  d.set("status", accept ? "active" : "declined");
  if (accept) {
    d.set("startedAt", dbDate(now));
    d.set("endsAt", dbDate(new Date(now.getTime() + d.getInt("days") * 86400000)));
    feed(app, d.getString("challenger"), "duel_start", { opponent: d.getString("opponent"), target: d.getInt("target") }, { ref: d.id });
  }
  app.save(d);
  push(app, [d.getString("challenger")], { title: accept ? "⚔️ Duel accepté" : "Duel refusé", body: name(app, e.auth.id) + (accept ? " relève le défi. Que le meilleur gagne !" : " passe son tour cette fois."), url: "#/defis", tag: "duel" }, "social");
  return e.json(200, { status: d.getString("status") });
}

const duelCount = (app, uid, d) => {
  const start = jsDate(d.getString("startedAt"));
  return find(app, "sessions", "user = {:u} && counted = true && void = false", { u: uid }).filter((s) => doneAt(s) >= start).length;
};

/** Après une séance : le premier à atteindre l'objectif du duel gagne (le perdant ne perd rien). */
function settleDuels(app, uid) {
  const cfg = config(app), now = dbDate(new Date());
  find(app, "duels", "status = 'active'", {}).filter((d) => d.getString("challenger") === uid || d.getString("opponent") === uid).forEach((d) => {
    if (d.getString("endsAt") < now || duelCount(app, uid, d) < d.getInt("target")) return;
    const loser = d.getString("challenger") === uid ? d.getString("opponent") : d.getString("challenger");
    d.set("status", "done");
    d.set("winner", uid);
    app.save(d);
    addEvent(app, { user: uid, amount: cfg.xp.duelWinBonus, kind: "duel", week: R.weekKey(new Date()) });
    feed(app, uid, "duel", { winner: uid, loser: loser, target: d.getInt("target") }, { ref: d.id });
    push(app, [uid, loser], { title: "⚔️ Duel terminé", body: name(app, uid) + " remporte le duel contre " + name(app, loser) + ".", url: "#/defis", tag: "duel" }, "social");
    recomputeXp(app, uid);
  });
}

function expireDuels(app) {
  const now = dbDate(new Date());
  find(app, "duels", "status = 'active'", {}).filter((d) => d.getString("endsAt") < now).forEach((d) => {
    d.set("status", "done");
    app.save(d);
    feed(app, d.getString("challenger"), "duel_draw", { opponent: d.getString("opponent") }, { ref: d.id });
  });
}

// ---------- Programmé : rappels, objectif en danger, récap du dimanche, gages ----------
function weekState(app, u, week, cfg) {
  const done = app.countRecords("sessions", $dbx.hashExp({ user: u.id, week: week, counted: true, void: false }));
  return { done: done, goal: u.getInt("weeklyGoal") || cfg.goal.default };
}

function recap(app, cfg, week) {
  const users = list(app.findAllRecords("users"));
  const prev = R.shiftWeek(week, -1);
  const rows = users.map((u) => {
    const s = weekState(app, u, week, cfg);
    const xp = find(app, "xp_events", "user = {:u} && week = {:w} && void = false", { u: u.id, w: week }).reduce((a, x) => a + x.getInt("amount"), 0);
    return { user: u.id, done: s.done, goal: s.goal, xp: xp, missed: s.done < s.goal, hadLast: !!first(app, "forfeits", "user = {:u} && week = {:w}", { u: u.id, w: prev }) };
  });
  const forfeits = R.pickForfeits(rows.map((r) => ({ id: r.user, missed: r.missed, hadLast: r.hadLast })), cfg.forfeits, Math.random);
  forfeits.forEach((f) => create(app, "forfeits", { user: f.user, week: week, text: f.text }));
  feed(app, "", "recap", { week: week, rows: rows.map((r) => ({ user: r.user, done: r.done, goal: r.goal, xp: r.xp })), forfeits: forfeits });
  users.forEach((u) => checkBadges(app, u.id));
  const best = rows.slice().sort((a, b) => b.xp - a.xp)[0];
  push(app, users.map((u) => u.id), {
    title: "Récap de la semaine",
    body: (best && best.xp ? name(app, best.user) + " mène avec " + best.xp + " XP. " : "") + (forfeits.length ? forfeits.length + " gage(s) à honorer." : "Aucun gage cette semaine, bravo !"),
    url: "#/", tag: "recap"
  }, "recap");
}

/** Toutes les 15 minutes : rappels personnels, samedi, objectif en danger, récap du dimanche, duels expirés. */
function tick(app) {
  const cfg = config(app), s = cfg.schedule, clock = R.parisClock(new Date()), t = cfg.texts;
  list(app.findAllRecords("users")).forEach((u) => {
    const p = json(u, "prefs") || {}, days = p.reminderDays || s.reminderDays, ws = weekState(app, u, clock.week, cfg);
    const left = ws.goal - ws.done;
    if (days.indexOf(clock.dow) >= 0 && R.isDue(clock, p.reminderTime || s.reminderTime)
      && app.countRecords("sessions", $dbx.hashExp({ user: u.id, day: clock.day })) === 0 && once(app, "rem:" + u.id + ":" + clock.day)) {
      push(app, [u.id], { title: "Séance du jour ?", body: t.reminder, url: "#/log", tag: "reminder" }, "reminders");
    }
    if (clock.dow === 5 && left > 0 && R.isDue(clock, s.saturdayTime) && once(app, "sat:" + u.id + ":" + clock.week)) {
      push(app, [u.id], { title: "Plus que le week-end", body: t.saturday.replace("{n}", left), url: "#/log", tag: "reminder" }, "reminders");
    }
    if (clock.dow < 5 && R.goalInDanger(ws.done, ws.goal, clock.dow) && R.isDue(clock, s.dangerTime) && once(app, "danger:" + u.id + ":" + clock.week)) {
      push(app, [u.id], { title: "Objectif en danger", body: t.danger.replace("{n}", left), url: "#/log", tag: "danger" }, "danger");
    }
  });
  if (clock.dow === 6 && R.isDue(clock, s.recapTime) && once(app, "recap:" + clock.week)) recap(app, cfg, clock.week);
  expireDuels(app);
}

/** Supprime les photos plus vieilles que la durée réglée ; la séance reste. */
function purgePhotos(app) {
  const days = config(app).photos.retentionDays;
  const cutoff = dbDate(new Date(Date.now() - days * 86400000));
  find(app, "sessions", "photo != '' && created < {:c}", { c: cutoff }).forEach((s) => { s.set("photo", ""); app.save(s); });
}

/** Séances types : le propriétaire est toujours le membre connecté et ne change jamais. */
function templateRequest(e) {
  const r = e.record;
  if (!e.hasSuperuserAuth()) r.set("user", r.isNew() ? e.auth.id : r.original().get("user"));
  r.set("exercises", R.sanitizeExercises(json(r, "exercises"), true));
  r.set("duration", Math.min(600, Math.max(1, r.getInt("duration") || 60)));
  r.set("rpe", Math.min(10, Math.max(1, r.getInt("rpe") || 6)));
  return e.next();
}

/** Un même appareil ne garde qu'un abonnement (on remplace l'ancien). */
function pushSubRequest(e) {
  if (!e.hasSuperuserAuth()) e.record.set("user", e.auth.id);
  const old = first(e.app, "push_subs", "endpoint = {:e}", { e: e.record.getString("endpoint") });
  if (old) e.app.delete(old);
  return e.next();
}

module.exports = {
  config, userCreateRequest, userDefaults, userUpdateRequest, ownCreate,
  sessionCreateRequest, sessionScore, sessionCreated, sessionUpdateRequest, sessionDeleted, contest,
  messageCreated, commentCreated, goalRequest, goalSaved,
  challengeRequest, challengeCreated, memberRequest, entryRequest, entryCreated,
  duelRequest, duelCreated, duelAnswer, settleDuels, expireDuels,
  tick, recap, purgePhotos, pushSubRequest, templateRequest, checkBadges, push
};
