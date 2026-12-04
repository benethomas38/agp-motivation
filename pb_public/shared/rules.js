/*
 * Règles du jeu AGP Motivation : fonctions pures partagées entre le serveur (pb_hooks, moteur goja)
 * et l'appli (navigateur). Aucune valeur métier ici : tout vient de la config en base.
 * Écrit en JS "prudent" (pas de ?., pas de **) pour rester compatible goja.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Rules = factory();
})(typeof self !== "undefined" ? self : this, function () {
  var DAY = 86400000;
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var num = function (v) { var n = Number(v); return isFinite(n) && n > 0 ? n : 0; };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var ymd = function (d) { return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); };

  // ---------- Temps : semaine du lundi 0 h, fuseau Europe/Paris ----------
  // Heure d'été UE : du dernier dimanche de mars 1 h UTC au dernier dimanche d'octobre 1 h UTC.
  function lastSunday1hUTC(year, month) {
    var d = new Date(Date.UTC(year, month + 1, 0, 1));
    return d.getTime() - d.getUTCDay() * DAY;
  }
  function parisOffsetMin(date) {
    var t = new Date(date).getTime(), y = new Date(t).getUTCFullYear();
    return t >= lastSunday1hUTC(y, 2) && t < lastSunday1hUTC(y, 9) ? 120 : 60;
  }
  function parisDate(date) { // Date dont les champs UTC = heure locale de Paris
    var t = new Date(date).getTime();
    return new Date(t + parisOffsetMin(t) * 60000);
  }
  function dayKey(date) { return ymd(parisDate(date)); }
  function weekKey(date) {
    var p = parisDate(date);
    return ymd(new Date(p.getTime() - ((p.getUTCDay() + 6) % 7) * DAY));
  }
  function keyToUTC(key) { var a = key.split("-"); return Date.UTC(+a[0], +a[1] - 1, +a[2]); }
  function shiftWeek(key, n) { return ymd(new Date(keyToUTC(key) + n * 7 * DAY)); }
  function weekStart(key) { // instant réel du lundi 0 h à Paris
    var t = keyToUTC(key);
    return new Date(t - parisOffsetMin(t - 3600000) * 60000);
  }

  // ---------- Heure réelle d'une séance (saisie après coup) ----------
  /** Moment où la séance a été faite : maintenant par défaut, sinon l'heure indiquée si elle est
   *  dans le passé (5 min de tolérance), dans le délai réglé et dans la semaine en cours.
   *  Renvoie { date } ou { error }. La semaine en cours seulement : le récap et les gages restent justes. */
  function resolveDoneAt(requested, now, maxHours) {
    var n = new Date(now).getTime();
    if (requested === undefined || requested === null || requested === "") return { date: new Date(n) };
    var t = new Date(typeof requested === "string" ? requested.replace(" ", "T") : requested).getTime();
    if (!isFinite(t)) return { error: "Heure de séance invalide." };
    if (t > n + 5 * 60000) return { error: "La séance ne peut pas être dans le futur." };
    if (t > n) t = n;
    if (n - t > num(maxHours) * 3600000) return { error: "Trop tard pour saisir cette séance (" + num(maxHours) + " h maximum)." };
    if (weekKey(new Date(t)) !== weekKey(new Date(n))) return { error: "Cette séance appartient à une semaine déjà terminée." };
    return { date: new Date(t) };
  }
  /** Instant d'une séance : heure réelle si connue, sinon date de publication (séances d'avant la mise à jour). */
  function sessionTime(s) {
    var v = (s && (s.doneAt || s.created)) || "";
    return new Date(String(v).replace(" ", "T"));
  }

  // ---------- XP d'une séance ----------
  function band(rpe, xp) {
    var bands = xp.rpeBands, r = clamp(Math.round(num(rpe)) || 1, 1, 10);
    for (var i = 0; i < bands.length; i++) if (r <= bands[i].max) return bands[i];
    return bands[bands.length - 1];
  }
  function streakMultiplier(streak, xp) { return 1 + Math.min(num(streak) * xp.streakStep, xp.streakCap); }
  /** Minutes qui comptent pour l'effort : pleines jusqu'à effortHalfAfter, puis à moitié (plafond maxDuration).
   *  Sans effortHalfAfter (anciens réglages) : toutes les minutes comptent pleinement. */
  function effortMinutes(duration, xp) {
    var d = clamp(num(duration), 0, xp.maxDuration), h = num(xp.effortHalfAfter);
    return h && d > h ? h + (d - h) / 2 : d;
  }
  /** Bonus d'objectif de la semaine : proportionnel à l'objectif choisi (viser plus haut rapporte plus).
   *  Sans weeklyGoalPerSession (anciens réglages) : montant fixe weeklyGoalBonus. */
  function weeklyGoalBonus(goal, xp) {
    return num(xp.weeklyGoalPerSession) ? Math.round(num(goal) * xp.weeklyGoalPerSession) : xp.weeklyGoalBonus || 0;
  }

  /** in : { duration, rpe, sets, pr, streak, counted, comeback, surprise } ; renvoie le détail et le total.
   *  total = (base + effort + volume + record) × série, + bonus de retour + bonus surprise. */
  function sessionXp(input, xp) {
    if (input.counted === false) return { base: 0, effort: 0, volume: 0, record: 0, multiplier: 1, comeback: 0, surprise: 0, total: 0 };
    var b = band(input.rpe, xp);
    var out = {
      base: xp.base,
      effort: Math.round(effortMinutes(input.duration, xp) * b.coef),
      volume: Math.min(num(input.sets) * xp.perSet, xp.setsCap),
      record: input.pr ? xp.prBonus : 0,
      multiplier: streakMultiplier(input.streak, xp)
    };
    out.comeback = input.comeback ? xp.comebackBonus || 0 : 0;
    out.surprise = num(input.surprise);
    out.total = Math.round((out.base + out.effort + out.volume + out.record) * out.multiplier) + out.comeback + out.surprise;
    return out;
  }
  function isCounted(countedSameDay, xp) { return countedSameDay < xp.dailyLimit; }

  /** Semaines réussies d'affilée juste avant `week` (liste des semaines où l'objectif a été atteint). */
  function streakBefore(goalWeeks, week) {
    var set = {}, s = 0, k = shiftWeek(week, -1);
    for (var i = 0; i < goalWeeks.length; i++) set[goalWeeks[i]] = true;
    while (set[k]) { s++; k = shiftWeek(k, -1); }
    return s;
  }

  // ---------- Niveaux ----------
  function levelCost(n, lv) { return Math.round(lv.base * Math.pow(n, lv.exponent)); }
  function levelInfo(totalXp, lv) {
    var n = 1, rest = Math.max(0, Math.floor(num(totalXp))), cost = levelCost(1, lv);
    while (rest >= cost && n < 999) { rest -= cost; n++; cost = levelCost(n, lv); }
    return { level: n, into: rest, need: cost, pct: cost ? rest / cost : 0, title: titleFor(n, lv.titles) };
  }
  function titleFor(level, titles) {
    var t = "";
    for (var i = 0; i < (titles || []).length; i++) if (level >= titles[i].from) t = titles[i].title;
    return t;
  }

  // ---------- Exercices, séries, records ----------
  var TRACKINGS = ["weight", "reps", "time", "skill"];
  /** Nettoie les exercices envoyés par le client (bornes, types, tailles). template = séance type. */
  function sanitizeExercises(list, template) {
    if (!Array.isArray(list)) return [];
    return list.slice(0, 30).filter(function (e) { return e && typeof e.exercise === "string"; }).map(function (e) {
      var out = {
        exercise: e.exercise.slice(0, 30),
        name: String(e.name || "").slice(0, 80),
        tracking: TRACKINGS.indexOf(e.tracking) >= 0 ? e.tracking : "reps",
        sets: (Array.isArray(e.sets) ? e.sets : []).slice(0, 20).map(function (s) {
          s = s || {};
          return { reps: Math.round(clamp(num(s.reps), 0, 999)), kg: Math.round(clamp(num(s.kg), 0, 999) * 10) / 10,
                   sec: Math.round(clamp(num(s.sec), 0, 3600)), step: Math.round(clamp(num(s.step), 0, 20)) };
        }).filter(function (s) { return template || s.reps || s.kg || s.sec || s.step; })
      };
      // Séance type : on garde aussi les séries vides (à remplir) et les paliers de l'exercice
      if (template) out.steps = (Array.isArray(e.steps) ? e.steps : []).slice(0, 20).map(function (x) { return String(x).slice(0, 80); });
      return out;
    });
  }
  function countSets(exercises) {
    var n = 0;
    for (var i = 0; i < exercises.length; i++) n += exercises[i].sets.length;
    return n;
  }
  /** Score comparable d'une série. Charge : 1RM estimé (Epley). Skill : palier puis volume. */
  function setScore(s, tracking) {
    if (tracking === "weight") return s.kg ? Math.round((s.reps > 1 ? s.kg * (1 + s.reps / 30) : s.kg) * 10) / 10 : s.reps / 1000;
    if (tracking === "time") return s.sec;
    if (tracking === "skill") return s.step * 1000 + (s.sec || s.reps);
    return s.reps;
  }
  function bestSet(entry) {
    var best = null, score = -1;
    for (var i = 0; i < entry.sets.length; i++) {
      var sc = setScore(entry.sets[i], entry.tracking);
      if (sc > score) { score = sc; best = entry.sets[i]; }
    }
    return best ? { value: score, set: best } : null;
  }
  /** prev : { exerciseId: meilleurScore }. Un record n'est "battu" que s'il en existait un. */
  function findRecords(exercises, prev) {
    var out = [];
    for (var i = 0; i < exercises.length; i++) {
      var e = exercises[i], b = bestSet(e), p = prev[e.exercise];
      if (!b || b.value <= 0) continue;
      if (p === undefined || p === null || b.value > p)
        out.push({ exercise: e.exercise, name: e.name, value: b.value, set: b.set, beaten: p !== undefined && p !== null });
    }
    return out;
  }

  // ---------- Contestation ----------
  /** Nombre de contestations nécessaires : majorité stricte des autres membres. */
  function contestThreshold(memberCount, ratio) {
    return Math.floor(Math.max(1, memberCount - 1) * ratio) + 1;
  }


  // ---------- Motivation : surprise, retour, habitude ----------
  /** Bonus surprise : tirage côté serveur (rand dans [0,1[). */
  function surprise(rand, xp) { return rand < (xp.surpriseChance || 0) ? xp.surpriseBonus || 0 : 0; }
  /** Bonus de retour : après une pause d'au moins comebackDays jours, ou première séance après une semaine ratée. */
  function isComeback(c, xp) {
    if (!c.lastCounted) return false;
    var gap = (new Date(c.now).getTime() - new Date(c.lastCounted).getTime()) / DAY;
    return gap >= xp.comebackDays || !!(c.prevWeekMissed && c.firstThisWeek);
  }
  /** Plus longue série de semaines consécutives dans une liste de semaines. */
  function longestRun(weeks) {
    var set = {}, best = 0;
    for (var i = 0; i < weeks.length; i++) set[weeks[i]] = true;
    for (var w in set) {
      if (set[shiftWeek(w, -1)]) continue;
      var n = 0, k = w;
      while (set[k]) { n++; k = shiftWeek(k, 1); }
      best = Math.max(best, n);
    }
    return best;
  }

  // ---------- Horloge de Paris (rappels) ----------
  function parisClock(date) {
    var p = parisDate(date);
    return { day: ymd(p), week: weekKey(date), dow: (p.getUTCDay() + 6) % 7, minutes: p.getUTCHours() * 60 + p.getUTCMinutes() };
  }
  function hm(s) { var a = String(s || "0:0").split(":"); return (+a[0] || 0) * 60 + (+a[1] || 0); }
  /** Vrai à partir de l'heure prévue et pendant 3 h (rattrapage si le serveur a redémarré). */
  function isDue(clock, time) { var t = hm(time); return clock.minutes >= t && clock.minutes < t + 180; }
  /** Objectif en danger : il faut s'entraîner tous les jours restants (aujourd'hui compris) pour l'atteindre. */
  function goalInDanger(done, goal, dow) { var left = goal - done; return left > 0 && left >= 7 - dow; }

  // ---------- Badges ----------
  var BADGE_TYPES = ["sessions", "minutes", "streak", "records", "level", "early", "late", "goals", "challenges", "duels", "weeklyGoals", "comebacks"];
  /** stats : { sessions, minutes, streak, records, level, hours[], goals, challenges, duels, weeklyGoals, comebacks } */
  function badgeEarned(b, st) {
    if (b.type === "early") return (st.hours || []).filter(function (h) { return h < b.param; }).length >= b.value;
    if (b.type === "late") return (st.hours || []).filter(function (h) { return h >= b.param; }).length >= b.value;
    return (st[b.type] || 0) >= b.value;
  }
  function newBadges(badges, st, owned) {
    return (badges || []).filter(function (b) { return b.key && owned.indexOf(b.key) < 0 && badgeEarned(b, st); });
  }

  // ---------- Défis communs ----------
  function dayDiff(a, b) { return Math.round((keyToUTC(b) - keyToUTC(a)) / DAY); }
  function shiftDay(key, n) { return ymd(new Date(keyToUTC(key) + n * DAY)); }
  /** Jours à valider pour réussir un défi quotidien (jokers déduits). */
  function challengeRequired(ch, jokersPerWeek) {
    if (ch.kind === "total") return ch.target;
    var days = dayDiff(ch.start, ch.end) + 1;
    return Math.max(1, days - Math.floor(days / 7) * (jokersPerWeek || 0));
  }
  function challengeDone(ch, entries, jokersPerWeek) {
    var got = ch.kind === "total" ? entries.reduce(function (a, e) { return a + num(e.amount); }, 0) : entries.length;
    return { got: got, need: challengeRequired(ch, jokersPerWeek), done: got >= challengeRequired(ch, jokersPerWeek) };
  }
  function challengeOpen(ch, day) { return day >= ch.start && day <= ch.end; }

  // ---------- Gages ----------
  /** members : [{ id, missed, hadLast }] ; un gage pour chaque raté, jamais deux semaines de suite. */
  function pickForfeits(members, list, rand) {
    var out = [];
    if (!list || !list.length) return out;
    for (var i = 0; i < members.length; i++) {
      var m = members[i];
      if (m.missed && !m.hadLast) out.push({ user: m.id, text: list[Math.floor(rand() * list.length) % list.length] });
    }
    return out;
  }

  return {
    surprise: surprise, isComeback: isComeback, longestRun: longestRun, parisClock: parisClock, hm: hm, isDue: isDue,
    goalInDanger: goalInDanger, BADGE_TYPES: BADGE_TYPES, badgeEarned: badgeEarned, newBadges: newBadges,
    dayDiff: dayDiff, shiftDay: shiftDay, challengeRequired: challengeRequired, challengeDone: challengeDone,
    challengeOpen: challengeOpen, pickForfeits: pickForfeits,
    resolveDoneAt: resolveDoneAt, sessionTime: sessionTime,
    parisOffsetMin: parisOffsetMin, dayKey: dayKey, weekKey: weekKey, shiftWeek: shiftWeek, weekStart: weekStart,
    band: band, streakMultiplier: streakMultiplier, effortMinutes: effortMinutes, weeklyGoalBonus: weeklyGoalBonus, sessionXp: sessionXp, isCounted: isCounted, streakBefore: streakBefore,
    levelCost: levelCost, levelInfo: levelInfo, titleFor: titleFor,
    TRACKINGS: TRACKINGS, sanitizeExercises: sanitizeExercises, countSets: countSets, setScore: setScore, bestSet: bestSet,
    findRecords: findRecords, contestThreshold: contestThreshold
  };
});
