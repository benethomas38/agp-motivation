// Défis communs (proposés par n'importe qui) et duels en un contre un.
import { pb } from "../pb.js";
import { html, fmt, avatar, toast, sheet, closeSheet, busy } from "../ui.js";
import { state, me, user, load, challengeState, today, isAdmin } from "../store.js";
import { go, refresh } from "../app.js";

const R = window.Rules;
const nameOf = (id) => user(id)?.name || "?";
const dateFr = (key) => fmt.short(key + "T12:00:00Z");
let duelCounts = {};

async function countDuels() {
  duelCounts = {};
  await Promise.all(state.duels.filter((d) => d.status === "active").flatMap((d) => [d.challenger, d.opponent].map(async (u) => {
    // Compte les séances FAITES depuis le début du duel (heure réelle), comme le serveur
    const l = await pb.list("sessions", { filter: pb.f("user = {:u} && counted = true && void = false && created >= {:t}", { u, t: d.startedAt }) });
    duelCounts[d.id + u] = l.filter((s) => R.sessionTime(s) >= R.sessionTime({ created: d.startedAt })).length;
  })));
}

function duelCard(d) {
  const mine = me().id, other = d.challenger === mine ? d.opponent : d.challenger;
  if (d.status === "pending") {
    return d.opponent === mine
      ? html`<div class="card duel"><p>⚔️ <b>${nameOf(d.challenger)}</b> te provoque : le premier à ${d.target} séances en ${d.days} jours.</p>
          <div class="row"><button class="btn primary small" data-act="answer" data-id="${d.id}" data-a="1">J'accepte</button>
          <button class="btn ghost small" data-act="answer" data-id="${d.id}" data-a="">Pas cette fois</button></div></div>`
      : html`<div class="card duel"><p>⚔️ En attente de <b>${nameOf(d.opponent)}</b> : premier à ${d.target} séances en ${d.days} jours.</p>
          ${d.challenger === mine ? html`<button class="link" data-act="cancelDuel" data-id="${d.id}">Annuler</button>` : ""}</div>`;
  }
  const side = (u) => html`<div class="duel-side">${avatar(user(u), "sm")}<b>${nameOf(u)}</b>
    <div class="track" style="--n:${d.target}">${Array.from({ length: d.target }, (_, i) => html`<i class="${i < (duelCounts[d.id + u] || 0) ? "on" : ""}"></i>`)}</div></div>`;
  return html`<div class="card duel"><p class="muted small">Premier à ${d.target} séances, jusqu'au ${fmt.short(d.endsAt)}${mine === d.challenger || mine === d.opponent ? "" : ""}</p>
    ${side(d.challenger)}${side(d.opponent)}</div>`;
}

function challengeRow(c) {
  const s = challengeState(c, me().id), n = state.members.filter((m) => m.challenge === c.id).length;
  return html`<a class="card challenge-row" href="#/defis/${c.id}">
    <div><strong>${c.title}</strong><span class="muted small">${c.kind === "daily" ? "Chaque jour" : `${fmt.n(c.target)} ${c.unit} au total`}, du ${dateFr(c.start)} au ${dateFr(c.end)}, ${fmt.plural(n, "participant", "participants")}</span></div>
    ${s.member ? html`<span class="xp-chip">${s.done ? "réussi" : `${s.got}/${s.need}`}</span>` : html`<span class="muted small">Rejoindre</span>`}</a>`;
}

function listView() {
  const day = today(), mine = me().id;
  const duels = state.duels.filter((d) => d.status === "active" || d.status === "pending");
  const running = state.challenges.filter((c) => R.challengeOpen(c, day));
  const soon = state.challenges.filter((c) => c.start > day);
  const past = state.challenges.filter((c) => c.end < day).reverse();
  return html`<main class="page">
    <header class="page-head"><h1>Défis</h1><p class="muted">Des défis à part de l'objectif de la semaine : chacun en propose, tout le monde peut s'y mettre.</p></header>
    <div class="row"><button class="btn primary" data-act="newChallenge">Proposer un défi</button><button class="btn ghost" data-act="newDuel">Lancer un duel</button></div>
    <section><h2>Duels</h2>${duels.length ? duels.map(duelCard) : html`<p class="empty">Aucun duel en cours. Le gagnant empoche ${state.cfg.xp.duelWinBonus} XP, le perdant ne perd rien.</p>`}</section>
    <section><h2>En cours</h2>${running.length ? running.map(challengeRow) : html`<p class="empty">Aucun défi en cours. Lance le premier !</p>`}</section>
    ${soon.length ? html`<section><h2>À venir</h2>${soon.map(challengeRow)}</section>` : ""}
    ${past.length ? html`<section><h2>Terminés</h2>${past.map(challengeRow)}</section>` : ""}
  </main>`;
}

function detailView(c) {
  const day = today(), mine = me().id, s = challengeState(c, mine), open = R.challengeOpen(c, day);
  const members = state.members.filter((m) => m.challenge === c.id);
  const days = Array.from({ length: R.dayDiff(c.start, c.end) + 1 }, (_, i) => R.shiftDay(c.start, i));
  const xp = state.cfg.xp;
  return html`<main class="page challenge">
    <a class="back" href="#/defis">Retour</a>
    <header class="page-head"><h1>${c.title}</h1>
      <p class="muted">Proposé par ${nameOf(c.creator)}, du ${dateFr(c.start)} au ${dateFr(c.end)}</p></header>
    ${c.description ? html`<p class="note">${c.description}</p>` : ""}
    <p class="muted small">${c.kind === "daily"
      ? `Chaque jour validé : +${xp.challengeDayXp} XP. Défi réussi avec ${R.challengeRequired(c, xp.challengeJokersPerWeek)} jours sur ${days.length} (${xp.challengeJokersPerWeek} joker par semaine) : +${xp.challengeBonus} XP.`
      : `Objectif : ${fmt.n(c.target)} ${c.unit} au total. Défi réussi : +${xp.challengeBonus} XP.`}</p>
    <div class="challenge-action">
      ${!s.member ? (c.end >= day ? html`<button class="btn primary big" data-act="join" data-id="${c.id}">Je relève le défi</button>` : "")
        : s.done ? html`<p class="banner ok">Défi réussi, bravo !</p>` : ""}
      ${s.member && open && c.kind === "daily" ? (s.today ? html`<p class="banner ok">Ta part est faite aujourd'hui.</p>`
        : html`<button class="btn primary big" data-act="entry" data-id="${c.id}">J'ai fait ma part aujourd'hui</button>`) : ""}
      ${s.member && open && c.kind === "total" ? html`<form class="row-form" data-act="entry" data-id="${c.id}">
        <label class="num"><input name="amount" type="number" inputmode="decimal" min="0" step="any" required placeholder="0" aria-label="Quantité"><span>${c.unit}</span></label>
        <button class="btn primary" type="submit">Ajouter</button></form>` : ""}
      ${s.member && !open && c.start > day ? html`<p class="muted">Le défi commence le ${dateFr(c.start)}.</p>` : ""}
    </div>
    <section><h2>Participants</h2>
      ${members.length ? members.map((m) => {
        const st = challengeState(c, m.user);
        if (c.kind === "total") return html`<div class="ch-member">${avatar(user(m.user), "sm")}<b>${nameOf(m.user)}</b>
          <div class="bar"><i style="width:${Math.min(100, (st.got / st.need) * 100)}%"></i></div><span class="muted small">${fmt.n(st.got)}/${fmt.n(st.need)}</span></div>`;
        return html`<div class="ch-member">${avatar(user(m.user), "sm")}<b>${nameOf(m.user)}</b><span class="muted small">${st.got}/${st.need}${st.done ? ", réussi" : ""}</span>
          <div class="days" style="--n:${days.length}">${days.map((d) => html`<i class="${st.entries.some((e) => e.day === d) ? "on" : d < day ? "miss" : d === day ? "now" : ""}" title="${dateFr(d)}"></i>`)}</div></div>`;
      }) : html`<p class="empty">Personne pour l'instant.</p>`}
    </section>
    <section class="actions">
      ${s.member && !s.done && !s.entries.length ? html`<button class="btn ghost" data-act="leave" data-id="${s.member.id}">Quitter le défi</button>` : ""}
      ${c.creator === mine || isAdmin() ? html`<button class="btn ghost danger" data-act="delChallenge" data-id="${c.id}">Supprimer le défi</button>` : ""}
    </section>
  </main>`;
}

async function act(fn, ok) {
  try { await fn(); if (ok) toast(ok); await load(); refresh(); } catch (e) { toast(e.message, "error"); }
}

export default {
  nav: "defis",
  live: true,
  async render({ id }) {
    if (!id) { await countDuels(); return listView(); }
    const c = state.challenges.find((x) => x.id === id) || await pb.get("challenges", id).catch(() => null);
    return c ? detailView(c) : html`<main class="page"><p class="empty">Défi introuvable.</p></main>`;
  },
  on: {
    newChallenge() {
      sheet(html`<h2>Proposer un défi</h2>
        <form class="stack" data-act="createChallenge">
          <label class="field"><span>Titre</span><input name="title" maxlength="80" required placeholder="Ex. 10 min d'équilibre sur les mains"></label>
          <label class="field"><span>Description (facultatif)</span><textarea name="description" rows="2" maxlength="500" placeholder="Les règles, le pourquoi…"></textarea></label>
          <fieldset><legend>Type</legend><div class="chips">
            <label class="chip"><input type="radio" name="kind" value="daily" checked><span>Chaque jour</span></label>
            <label class="chip"><input type="radio" name="kind" value="total"><span>Un total à atteindre</span></label></div></fieldset>
          <div class="row-form total-only"><label class="field"><span>Total visé</span><input name="target" type="number" min="1" step="any" placeholder="100"></label>
            <label class="field"><span>Unité</span><input name="unit" maxlength="20" placeholder="pompes"></label></div>
          <div class="row-form"><label class="field"><span>Début</span><input name="start" type="date" value="${today()}" required></label>
            <label class="field"><span>Durée</span><select name="days">${[7, 14, 21, 30, 60].map((n) => html`<option value="${n}" ${n === 14 ? "selected" : ""}>${n} jours</option>`)}</select></label></div>
          <button class="btn primary" type="submit">Lancer le défi</button>
        </form>`);
    },
    async createChallenge(form) {
      const d = Object.fromEntries(new FormData(form)), btn = form.querySelector("[type=submit]");
      busy(btn, true);
      try {
        const c = await pb.create("challenges", { creator: me().id, title: d.title.trim(), description: d.description.trim(), kind: d.kind,
          target: d.kind === "total" ? +d.target : 0, unit: d.kind === "total" ? d.unit.trim() : "", start: d.start, end: R.shiftDay(d.start, +d.days - 1) });
        closeSheet(); await load(); go(`/defis/${c.id}`);
      } catch (e) { toast(e.message, "error"); } finally { busy(btn, false); }
    },
    newDuel() {
      const others = state.users.filter((u) => u.id !== me().id);
      if (!others.length) return toast("Il faut au moins un autre membre pour un duel.");
      sheet(html`<h2>Lancer un duel</h2>
        <form class="stack" data-act="createDuel">
          <label class="field"><span>Adversaire</span><select name="opponent">${others.map((u) => html`<option value="${u.id}">${u.name}</option>`)}</select></label>
          <div class="row-form"><label class="field"><span>Premier à</span><select name="target">${[2, 3, 4, 5].map((n) => html`<option value="${n}" ${n === 3 ? "selected" : ""}>${n} séances</option>`)}</select></label>
            <label class="field"><span>En</span><select name="days">${[5, 7, 10, 14].map((n) => html`<option value="${n}" ${n === 7 ? "selected" : ""}>${n} jours</option>`)}</select></label></div>
          <p class="muted small">Le gagnant gagne ${state.cfg.xp.duelWinBonus} XP. Le perdant ne perd rien.</p>
          <button class="btn primary" type="submit">Envoyer le défi</button>
        </form>`);
    },
    createDuel: (form) => act(async () => {
      const d = Object.fromEntries(new FormData(form));
      await pb.create("duels", { challenger: me().id, opponent: d.opponent, target: +d.target, days: +d.days });
      closeSheet();
    }, "Duel envoyé."),
    answer: (el) => act(() => pb.send(`/api/agp/duels/${el.dataset.id}/answer`, { method: "POST", body: { accept: !!el.dataset.a } })),
    cancelDuel: (el) => act(() => pb.remove("duels", el.dataset.id), "Duel annulé."),
    join: (el) => act(() => pb.create("challenge_members", { challenge: el.dataset.id, user: me().id }), "C'est parti !"),
    leave: (el) => confirm("Quitter ce défi ?") && act(() => pb.remove("challenge_members", el.dataset.id)),
    entry: (el) => act(() => pb.create("challenge_entries", {
      challenge: el.dataset.id, user: me().id, amount: el.tagName === "FORM" ? +new FormData(el).get("amount") : 1
    }), "Validé !"),
    delChallenge: (el) => confirm("Supprimer ce défi pour tout le monde ?") && act(async () => { await pb.remove("challenges", el.dataset.id); go("/defis"); })
  }
};
