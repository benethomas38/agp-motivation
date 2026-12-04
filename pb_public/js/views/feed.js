// Fil d'activité : séances, niveaux, badges, objectifs, défis, duels, récaps ; réactions et commentaires.
import { pb } from "../pb.js";
import { html, str, fmt, avatar, sheet, toast, $, doneAt, late } from "../ui.js";
import { state, me, user, type } from "../store.js";

const R = window.Rules;
const EMOJIS = ["🔥", "💪", "👏", "😂", "🫡"];
let items = [], reactions = [], comments = [], pages = 1;
const nameOf = (id) => user(id)?.name || "Quelqu'un";

export const xpChip = (s) => html`<span class="xp-chip ${s.void ? "void" : ""}">${s.void ? "contestée" : s.counted ? `+${s.xp} XP` : "hors quota"}</span>`;
export function sessionCard(s, inner) {
  const u = user(s.user) || { name: "?" }, t = type(s.type), b = R.band(s.rpe, state.cfg.xp);
  const prs = (s.records || []).filter((r) => r.beaten), d = s.xpDetail || {};
  return html`
    <a class="session-link" href="#/s/${s.id}">
      ${inner ? "" : html`<header>${avatar(u, "sm")}<div><strong>${u.name}</strong><span class="muted">${fmt.when(doneAt(s))}</span></div></header>`}
      <p class="session-line"><span class="type-icon">${t?.icon || "•"}</span>${t?.name || "Séance"}, ${fmt.mins(s.duration)}, ${b.label.toLowerCase()}</p>
      ${s.exercises?.length ? html`<p class="muted small">${s.exercises.map((e) => e.name).join(", ")}</p>` : ""}
      ${prs.length ? html`<p class="pr-line">Record battu : ${prs.map((p) => p.name).join(", ")}</p>` : ""}
      ${d.surprise ? html`<p class="bonus-line">Bonus surprise +${d.surprise}</p>` : ""}
      ${d.comeback ? html`<p class="bonus-line">Bonus de retour +${d.comeback}</p>` : ""}
      ${s.note ? html`<p class="note small">${s.note}</p>` : ""}
      ${s.photo ? html`<img class="session-photo" loading="lazy" alt="Photo de la séance" src="${pb.fileUrl(s, s.photo, "600x0")}">` : ""}
    </a>`;
}

function body(it) {
  const d = it.data || {}, who = html`<a href="#/u/${it.user}">${nameOf(it.user)}</a>`;
  switch (it.kind) {
    case "session": return it.expand?.session ? sessionCard(it.expand.session, true) : html`<p class="muted">Séance supprimée.</p>`;
    case "weekly_goal": return html`${who} boucle son objectif de la semaine <b class="accent">+${d.bonus || state.cfg.xp.weeklyGoalBonus} XP</b>`;
    case "level": return html`${who} passe niveau ${d.level} : <b class="accent">${d.title}</b>`;
    case "badge": return html`${who} débloque ${d.icon} <b>${d.name}</b>`;
    case "goal": return html`🎯 ${who} réussit son objectif perso : <b>${d.title}</b>`;
    case "challenge_new": return html`${who} lance un défi : <a href="#/defis/${it.ref}"><b>${d.title}</b></a>. Tu es dedans ?`;
    case "challenge_done": return html`🤝 ${who} réussit le défi <a href="#/defis/${it.ref}"><b>${d.title}</b></a>`;
    case "duel_start": return html`⚔️ ${who} et <a href="#/u/${d.opponent}">${nameOf(d.opponent)}</a> s'affrontent : premier à ${d.target} séances`;
    case "duel": return html`⚔️ ${who} remporte son duel contre ${nameOf(d.loser)}`;
    case "duel_draw": return html`⚔️ Duel nul entre ${who} et ${nameOf(d.opponent)}`;
    case "recap": return html`
      <p class="big-line">Récap de la semaine du ${fmt.short(R.weekStart(d.week))}</p>
      <ul class="recap">${(d.rows || []).sort((a, b) => b.xp - a.xp).map((r) => html`
        <li><span>${nameOf(r.user)}</span><span class="muted">${r.done}/${r.goal}</span><b>${r.xp} XP</b></li>`)}</ul>
      ${(d.forfeits || []).length ? html`<p class="forfeit-title">Gages</p>${d.forfeits.map((f) => html`<p class="forfeit">${nameOf(f.user)} : ${f.text}</p>`)}`
        : html`<p class="muted">Tout le monde a tenu son objectif : pas de gage.</p>`}`;
    default: return html``;
  }
}

/** Réactions : seules celles déjà données s'affichent ; « + » ouvre le choix des émojis. */
function reactBar(it) {
  const mine = reactions.filter((r) => r.feed === it.id);
  const n = comments.filter((c) => c.feed === it.id).length;
  const btn = (e) => {
    const list = mine.filter((r) => r.emoji === e), me_ = list.some((r) => r.user === me().id);
    return html`<button class="react ${me_ ? "on" : ""}" data-act="react" data-id="${it.id}" data-e="${e}" aria-pressed="${me_}"
      aria-label="Réagir ${e}">${e}${list.length ? html`<span>${list.length}</span>` : ""}</button>`;
  };
  const used = EMOJIS.filter((e) => mine.some((r) => r.emoji === e));
  return html`<div class="react-bar">
    ${used.map(btn)}
    <button class="react add" data-act="reactOpen" aria-label="Ajouter une réaction">${used.length ? "+" : "Réagir"}</button>
    <span class="react-pick">${EMOJIS.filter((e) => !used.includes(e)).map(btn)}</span>
    <button class="react comments" data-act="comments" data-id="${it.id}">${n ? fmt.plural(n, "commentaire", "commentaires") : "Commenter"}</button>
  </div>`;
}

function sessionWhen(it) {
  const s = it.expand?.session;
  if (!s) return fmt.when(it.created);
  return late(s) ? `faite ${fmt.when(s.doneAt)}, publiée à ${fmt.time(s.created)}` : fmt.when(doneAt(s));
}
const item = (it) => {
  if (it.kind === "session") return html`
    <article class="feed-item kind-session" id="f-${it.id}">
      <header class="feed-head">${avatar(user(it.user), "sm")}<div><strong>${nameOf(it.user)}</strong><span class="muted small">${sessionWhen(it)}</span></div>${it.expand?.session ? xpChip(it.expand.session) : ""}</header>
      ${body(it)}${reactBar(it)}
    </article>`;
  if (it.kind === "recap") return html`<article class="feed-item kind-recap" id="f-${it.id}">${body(it)}${reactBar(it)}</article>`;
  // Événements secondaires : une ligne ; les réactions n'apparaissent que si quelqu'un a réagi
  const busy = reactions.some((r) => r.feed === it.id) || comments.some((c) => c.feed === it.id);
  return html`
    <article class="feed-item compact kind-${it.kind}" id="f-${it.id}">
      <p class="line">${avatar(user(it.user), "xs")}<span>${body(it)} <span class="muted small">${fmt.when(it.created)}</span></span>
        ${busy ? "" : html`<button class="react add quiet" data-act="reactOpenLine" data-id="${it.id}" aria-label="Réagir">+</button>`}</p>
      ${busy ? reactBar(it) : html`<div class="react-bar" hidden>${reactBar(it)}</div>`}
    </article>`;
};

/** Charge les pages du fil et leurs réactions/commentaires. */
export async function loadFeed() {
  items = await pb.list("feed", { sort: "-created", perPage: 20 * pages, expand: "session" });
  const filter = items.map((i) => pb.f("feed = {:f}", { f: i.id })).join(" || ");
  [reactions, comments] = filter ? await Promise.all([pb.list("reactions", { filter }), pb.list("comments", { filter, sort: "created" })]) : [[], []];
}

export const feedHtml = () => html`
  ${items.length ? items.map(item) : html`<p class="empty">${state.cfg.texts.emptyWeek} <a href="#/log">Valider une séance</a></p>`}
  ${items.length >= 20 * pages ? html`<button class="btn ghost" data-act="more">Voir plus</button>` : ""}`;

const commentList = (id) => html`${comments.filter((c) => c.feed === id).map((c) => html`
  <p class="comment">${avatar(user(c.user), "xs")}<span><b>${nameOf(c.user)}</b> ${c.text}<small class="muted"> ${fmt.when(c.created)}</small></span></p>`)}`;
const commentsHtml = (id) => html`
  <div class="comments-list">${commentList(id)}</div>
  <form class="comment-form" data-act="comment" data-id="${id}">
    <input name="text" maxlength="500" placeholder="Écrire un commentaire" autocomplete="off" required aria-label="Commentaire">
    <button class="btn primary small" type="submit">Envoyer</button>
  </form>`;

const redrawItem = (id) => { const el = $(`#f-${id}`); const it = items.find((i) => i.id === id); if (el && it) el.outerHTML = str(item(it)); };

export const feedActions = {
  reactOpen(el) { el.closest(".react-bar").classList.add("open"); },
  reactOpenLine(el) {
    const box = el.closest("article").querySelector(".react-bar[hidden]");
    if (!box) return;
    box.hidden = false; box.querySelector(".react-bar").classList.add("open"); el.remove();
  },
  async more() { pages++; await loadFeed(); $("#feed").innerHTML = str(feedHtml()); },
  async react(el) {
    const id = el.dataset.id, e = el.dataset.e, mine = reactions.find((r) => r.feed === id && r.emoji === e && r.user === me().id);
    try {
      if (mine) { await pb.remove("reactions", mine.id); reactions = reactions.filter((r) => r !== mine); }
      else reactions.push(await pb.create("reactions", { feed: id, user: me().id, emoji: e }));
      redrawItem(id);
    } catch (err) { toast(err.message, "error"); }
  },
  comments(el) {
    const s = sheet(html`<h2>Commentaires</h2>${commentsHtml(el.dataset.id)}`);
    s.querySelector("input").focus();
  },
  async comment(form) {
    const id = form.dataset.id, text = new FormData(form).get("text").trim();
    if (!text) return;
    try {
      comments.push(await pb.create("comments", { feed: id, user: me().id, text }));
      form.closest(".sheet").querySelector(".comments-list").innerHTML = str(commentList(id));
      form.reset();
      redrawItem(id);
    } catch (err) { toast(err.message, "error"); }
  }
};
