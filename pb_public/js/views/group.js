// Écran du groupe : la semaine de chacun (couloirs), ce qui est en cours, classements, fil d'activité.
import { html, fmt, avatar } from "../ui.js";
import { state, me, weekOf, level, forfeitOf, challengeState, user, today } from "../store.js";
import { refresh } from "../app.js";
import { loadFeed, feedHtml, feedActions } from "./feed.js";

const R = window.Rules;
let board = "week";

function lane(u) {
  const w = weekOf(u), slots = Math.max(w.goal, w.done), lv = level(u.xp);
  const gage = forfeitOf(u.id, R.shiftWeek(state.week, -1));
  return html`
    <a class="lane ${w.done >= w.goal ? "done" : ""} ${u.id === me().id ? "mine" : ""}" href="#/u/${u.id}">
      ${avatar(u)}
      <div class="lane-body">
        <div class="lane-head"><strong>${u.name || "Sans nom"}</strong><span class="muted">niv. ${lv.level}</span>
          <span class="lane-count">${w.done}/${w.goal}</span></div>
        <div class="track" style="--n:${slots}">
          ${Array.from({ length: slots }, (_, i) => html`<i class="${i < w.done ? (i >= w.goal ? "on extra" : "on") : ""}"></i>`)}
        </div>
        ${gage ? html`<p class="gage">Gage en cours : ${gage.text}</p>` : ""}
      </div>
    </a>`;
}

function current() {
  const mine = me().id, day = today();
  const invites = state.duels.filter((d) => d.status === "pending" && d.opponent === mine);
  const duels = state.duels.filter((d) => d.status === "active" && (d.challenger === mine || d.opponent === mine));
  const chals = state.challenges.filter((c) => R.challengeOpen(c, day) && challengeState(c, mine).member);
  const open = state.challenges.filter((c) => R.challengeOpen(c, day) && !challengeState(c, mine).member);
  if (!invites.length && !duels.length && !chals.length && !open.length) return "";
  return html`<section><h2>En cours</h2><div class="current">
    ${invites.map((d) => html`<a class="pill warn" href="#/defis">⚔️ ${user(d.challenger)?.name} te provoque en duel</a>`)}
    ${duels.map((d) => html`<a class="pill" href="#/defis">⚔️ Duel contre ${user(d.challenger === mine ? d.opponent : d.challenger)?.name}, premier à ${d.target}</a>`)}
    ${chals.map((c) => { const s = challengeState(c, mine); return html`<a class="pill ${s.today || s.done ? "ok" : ""}" href="#/defis/${c.id}">
      ${s.done ? "✓" : s.today ? "✓" : "○"} ${c.title} <span class="muted">${s.got}/${s.need}</span></a>`; })}
    ${open.map((c) => html`<a class="pill dashed" href="#/defis/${c.id}">Rejoindre : ${c.title}</a>`)}
  </div></section>`;
}

function ranking() {
  const rows = state.users.map((u) => ({ u, v: board === "week" ? weekOf(u).xp : u.xp || 0 })).sort((a, b) => b.v - a.v);
  return html`
    <div class="seg" role="tablist">
      <button role="tab" aria-selected="${board === "week"}" data-act="board" data-v="week">Cette semaine</button>
      <button role="tab" aria-selected="${board === "all"}" data-act="board" data-v="all">Depuis le début</button>
    </div>
    <ol class="ranking">
      ${rows.map(({ u, v }, i) => html`
        <li class="${u.id === me().id ? "mine" : ""}"><span class="rank">${i + 1}</span>${avatar(u, "sm")}
          <a href="#/u/${u.id}">${u.name}</a>
          ${board === "all" ? html`<span class="muted">${level(u.xp).title}</span>` : ""}
          <b>${fmt.n(v)} XP</b></li>`)}
    </ol>`;
}

export default {
  live: true,
  nav: "group",
  async render() {
    await loadFeed();
    // Couloirs triés par avancement vers son propre objectif (pas en valeur brute)
    const pct = (u) => { const w = weekOf(u); return Math.min(1, w.done / w.goal); };
    const users = [...state.users].sort((a, b) => pct(b) - pct(a) || weekOf(b).done - weekOf(a).done);
    const start = R.weekStart(state.week), end = new Date(start.getTime() + 7 * 864e5);
    const daysLeft = Math.max(0, Math.ceil((end - Date.now()) / 864e5));
    const cheers = state.cfg.texts.cheers || [];
    const cheer = cheers[(new Date().getDate() + me().id.length) % (cheers.length || 1)] || "";
    return html`
      <main class="page">
        <header class="page-head">
          <h1>Semaine du ${fmt.short(start)}</h1>
          <p class="muted">${daysLeft > 1 ? `Encore ${daysLeft} jours.` : "Dernier jour de la semaine."} ${cheer}</p>
        </header>
        <section class="lanes" aria-label="Séances de la semaine">${users.map(lane)}</section>
        ${current()}
        <section><h2>Classement</h2>${ranking()}</section>
        <section><h2>Fil du groupe</h2><div id="feed">${feedHtml()}</div></section>
      </main>`;
  },
  on: {
    board(el) { board = el.dataset.v; refresh(); },
    ...feedActions
  }
};
