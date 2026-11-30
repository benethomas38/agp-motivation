// État partagé de l'appli : config, membres, semaine en cours, badges, défis et duels.
import { pb } from "./pb.js";
const R = window.Rules;

export const state = {
  cfg: null, users: [], types: [], sessions: [], events: [], goalWeeks: [], exercises: null,
  badges: [], forfeits: [], duels: [], challenges: [], members: [], entries: [],
  week: R.weekKey(new Date()), ready: false
};
const listeners = new Set(), rawListeners = new Set();
export const onChange = (fn) => listeners.add(fn);
/** Écoute brute du temps réel (collection, action, enregistrement), ex. pour le chat. */
export const onRealtime = (fn) => rawListeners.add(fn);
const emit = () => listeners.forEach((fn) => fn());

export const me = () => state.users.find((u) => u.id === pb.user?.id) || pb.user;
export const user = (id) => state.users.find((u) => u.id === id);
export const type = (id) => state.types.find((t) => t.id === id);
export const isAdmin = () => me()?.role === "admin";
export const level = (xp) => R.levelInfo(xp || 0, state.cfg.levels);
export const today = () => R.dayKey(new Date());

/** Charge ce qu'il faut pour les écrans principaux (la config est relue à chaque ouverture). */
export async function load() {
  state.week = R.weekKey(new Date());
  const prev = R.shiftWeek(state.week, -1), day = today();
  const [config, users, types, sessions, events, goals, badges, forfeits, duels, challenges] = await Promise.all([
    pb.list("config"),
    pb.list("users", { sort: "name" }),
    pb.list("session_types", { sort: "order,name" }),
    pb.list("sessions", { filter: pb.f("week = {:w}", { w: state.week }), sort: "-created" }),
    pb.list("xp_events", { filter: pb.f("week = {:w} && void = false", { w: state.week }) }),
    pb.list("xp_events", { filter: pb.f("user = {:u} && kind = 'weekly_goal'", { u: pb.user.id }) }),
    pb.list("user_badges"),
    pb.list("forfeits", { filter: pb.f("week = {:a} || week = {:b}", { a: state.week, b: prev }) }),
    pb.list("duels", { filter: "status = 'pending' || status = 'active'", sort: "-created" }),
    pb.list("challenges", { filter: pb.f("end >= {:d}", { d: R.shiftDay(day, -30) }), sort: "start" })
  ]);
  const ids = challenges.map((c) => c.id);
  const [members, entries] = ids.length ? await Promise.all([
    pb.list("challenge_members", { filter: ids.map((id) => pb.f("challenge = {:c}", { c: id })).join(" || ") }),
    pb.list("challenge_entries", { filter: ids.map((id) => pb.f("challenge = {:c}", { c: id })).join(" || ") })
  ]) : [[], []];
  state.cfg = Object.fromEntries(config.map((c) => [c.key, c.value]));
  Object.assign(state, { users, types, sessions, events, goalWeeks: goals.map((g) => g.week), badges, forfeits, duels, challenges, members, entries, ready: true });
  emit();
}

export async function exercises(force) {
  if (!state.exercises || force) state.exercises = await pb.list("exercises", { sort: "name" });
  return state.exercises;
}

/** Résumé de la semaine pour un membre. */
export function weekOf(u) {
  const sessions = state.sessions.filter((s) => s.user === u.id);
  const done = sessions.filter((s) => s.counted && !s.void).length;
  const xp = state.events.filter((e) => e.user === u.id).reduce((a, e) => a + e.amount, 0);
  return { sessions, done, goal: u.weeklyGoal || state.cfg.goal.default, xp };
}

/** Série de semaines réussies (semaines passées d'affilée + la semaine en cours si l'objectif est atteint). */
export function streak(goalWeeks) {
  return R.streakBefore(goalWeeks, state.week) + (goalWeeks.includes(state.week) ? 1 : 0);
}

export const badgesOf = (uid) => state.badges.filter((b) => b.user === uid).map((b) => b.key);
export const badgeDef = (key) => (state.cfg.badges || []).find((b) => b.key === key);
export const forfeitOf = (uid, week) => state.forfeits.find((f) => f.user === uid && f.week === week);

/** Avancement d'un membre dans un défi. */
export function challengeState(c, uid) {
  const entries = state.entries.filter((e) => e.challenge === c.id && e.user === uid);
  const member = state.members.find((m) => m.challenge === c.id && m.user === uid);
  return { member, entries, today: entries.some((e) => e.day === today()), ...R.challengeDone(c, entries, state.cfg.xp.challengeJokersPerWeek) };
}

// Temps réel : on recharge discrètement quand le groupe bouge.
let timer;
export function live() {
  const watched = ["sessions", "users", "config", "feed", "messages", "reactions", "comments", "duels", "challenges", "challenge_members", "challenge_entries", "user_badges", "goals"];
  pb.subscribe(watched, (col, action, rec) => {
    rawListeners.forEach((fn) => fn(col, action, rec));
    if (col === "messages") return;
    clearTimeout(timer);
    timer = setTimeout(() => load().catch(() => {}), 400);
  });
  addEventListener("online", () => load().catch(() => {}));
  document.addEventListener("visibilitychange", () => { if (!document.hidden) load().catch(() => {}); });
}
