// Profil : niveau et XP, objectif de la semaine, stats, records, historique.
import { pb } from "../pb.js";
import { html, fmt, avatar, toast, sheet, closeSheet, doneAt } from "../ui.js";
import { state, me, user, type, level, isAdmin, weekOf, streak, load, badgesOf } from "../store.js";
import { go, refresh } from "../app.js";

const RING = 2 * Math.PI * 70;
let current = [];

const recordText = (r) => {
  const s = r.set || {}, ex = r.expand?.exercise;
  if (!ex) return "";
  if (ex.tracking === "weight") return `${String(s.kg).replace(".", ",")} kg × ${s.reps}`;
  if (ex.tracking === "time") return `${s.sec} s`;
  if (ex.tracking === "skill") return [ex.steps?.[s.step - 1], s.reps && `${s.reps} reps`, s.sec && `${s.sec} s`].filter(Boolean).join(", ");
  return `${s.reps} reps`;
};

export default {
  nav: "me",
  async render({ id }) {
    const uid = id || me().id, u = user(uid), mine = uid === me().id;
    if (!u) return html`<main class="page"><p class="empty">Membre introuvable.</p></main>`;
    const [sessions, records, goals, objectives] = await Promise.all([
      pb.list("sessions", { filter: pb.f("user = {:u}", { u: uid }), sort: "-created" })
        .then((l) => l.sort((a, b) => doneAt(b).localeCompare(doneAt(a)))),
      pb.list("records", { filter: pb.f("user = {:u}", { u: uid }), sort: "-updated", expand: "exercise" }),
      mine ? state.goalWeeks : pb.list("xp_events", { filter: pb.f("user = {:u} && kind = 'weekly_goal'", { u: uid }) }).then((l) => l.map((e) => e.week)),
      pb.list("goals", { filter: pb.f("user = {:u}", { u: uid }), sort: "done,-created" })
    ]);
    current = objectives;
    const owned = badgesOf(uid), habit = state.cfg.habit.weeks, st = streak(goals);
    const lv = level(u.xp), w = weekOf(u), g = state.cfg.goal;
    const minutes = sessions.filter((s) => !s.void).reduce((a, s) => a + s.duration, 0);
    return html`
      <main class="page profile">
        ${!mine ? html`<a class="back" href="#/">Retour</a>` : ""}
        <section class="hero">
          <div class="ring" style="--p:${lv.pct}">
            <svg viewBox="0 0 160 160" aria-hidden="true"><circle class="ring-bg" cx="80" cy="80" r="70"/>
              <circle class="ring-fg" cx="80" cy="80" r="70" stroke-dasharray="${RING}" stroke-dashoffset="${RING}" data-offset="${RING * (1 - lv.pct)}"/></svg>
            <div class="ring-in"><span class="lvl">${lv.level}</span><span class="small muted">niveau</span></div>
          </div>
          <div class="hero-text">
            <h1>${u.name}</h1>
            <p class="title">${lv.title}</p>
            <p class="muted small">${fmt.n(lv.into)} / ${fmt.n(lv.need)} XP vers le niveau ${lv.level + 1}<br>${fmt.n(u.xp || 0)} XP au total</p>
          </div>
        </section>

        <dl class="facts">
          <div><dt>Séances</dt><dd>${sessions.filter((s) => !s.void).length}</dd></div>
          <div><dt>Temps</dt><dd>${Math.round(minutes / 60)}<small>heures</small></dd></div>
          <div><dt>Série</dt><dd>${st}<small>sem. réussies</small></dd></div>
        </dl>

        <section class="habit">
          <p><b>Habitude en construction</b> <span class="muted">${Math.min(st, habit)}/${habit} semaines</span></p>
          <div class="bar"><i style="width:${Math.min(100, (st / habit) * 100)}%"></i></div>
          <p class="muted small">${state.cfg.texts.habit}</p>
        </section>

        <section>
          <h2>Cette semaine</h2>
          <p>${w.done >= w.goal ? state.cfg.texts.goalDone : state.cfg.texts.goalLeft.replace("{n}", w.goal - w.done)}</p>
          ${mine ? html`<p class="muted small">Mon objectif (séances par semaine) :</p>
            <div class="chips">${Array.from({ length: g.max - g.min + 1 }, (_, i) => g.min + i).map((n) => html`
              <button class="chip-btn" aria-pressed="${w.goal === n}" data-act="goal" data-n="${n}">${n}</button>`)}</div>` : ""}
        </section>

        <section>
          <h2>Objectifs perso</h2>
          ${objectives.length ? html`<ul class="goals">${objectives.map((g) => html`
            <li class="${g.done ? "done" : ""}">
              <div class="goal-head"><span>${g.kind === "movement" ? "🤸" : "🎯"} <b>${g.title}</b></span>
                <span class="muted small">${g.done ? "réussi" : `${fmt.n(g.current)}/${fmt.n(g.target)} ${g.unit}`}${g.deadline && !g.done ? `, avant le ${fmt.short(g.deadline + "T12:00:00Z")}` : ""}</span></div>
              <div class="bar"><i style="width:${Math.min(100, (g.current / g.target) * 100)}%"></i></div>
              ${mine && !g.done ? html`<button class="link" data-act="editGoal" data-id="${g.id}">Mettre à jour</button>` : ""}
            </li>`)}</ul>` : html`<p class="empty">${mine ? "Un mouvement à décrocher, une charge à atteindre ?" : "Pas d'objectif pour l'instant."}</p>`}
          ${mine ? html`<button class="btn ghost small" data-act="editGoal">Ajouter un objectif</button>` : ""}
        </section>

        <section>
          <h2>Badges <span class="muted small">${owned.length}/${(state.cfg.badges || []).length}</span></h2>
          ${(() => {
            const all = state.cfg.badges || [], badge = (b) => html`<div class="badge ${owned.includes(b.key) ? "on" : ""}" title="${b.description}">
              <span class="badge-icon">${b.icon}</span><b>${b.name}</b><small>${b.description}</small></div>`;
            const got = all.filter((b) => owned.includes(b.key)), rest = all.filter((b) => !owned.includes(b.key));
            return html`${got.length ? html`<div class="badges">${got.map(badge)}</div>` : html`<p class="empty">Aucun badge pour l'instant.</p>`}
              ${rest.length ? html`<details class="more-badges"><summary>${fmt.plural(rest.length, "badge", "badges")} à débloquer</summary>
                <div class="badges">${rest.map(badge)}</div></details>` : ""}`;
          })()}
        </section>

        <section>
          <h2>Records</h2>
          ${records.length ? html`<ul class="records">${records.slice(0, 12).map((r) => html`
            <li><span>${r.expand?.exercise?.name || "Exercice supprimé"}</span><b>${recordText(r)}</b></li>`)}</ul>`
            : html`<p class="empty">Les records apparaissent dès que des exercices sont notés dans une séance.</p>`}
        </section>

        <section>
          <h2>Historique</h2>
          ${sessions.length ? html`<ul class="history">${sessions.slice(0, 40).map((s) => html`
            <li><a href="#/s/${s.id}"><span>${type(s.type)?.icon || "•"} ${type(s.type)?.name || "Séance"}</span>
              <span class="muted small">${fmt.short(doneAt(s))}, ${fmt.mins(s.duration)}</span>
              <b>${s.void ? "contestée" : s.counted ? `+${s.xp}` : "0"}</b></a></li>`)}</ul>`
            : html`<p class="empty">Aucune séance pour l'instant. ${mine ? html`<a href="#/log">Valider ma première séance</a>` : ""}</p>`}
        </section>

        <a class="btn ghost wide" href="#/stats/${uid}">Statistiques détaillées</a>
        ${mine ? html`<section class="actions">
          <a class="btn ghost" href="#/notifs">Notifications et rappels</a>
          <a class="btn ghost" href="#/install">Installer l'appli sur mon téléphone</a>
          ${isAdmin() ? html`<a class="btn ghost" href="#/admin">Administration</a>` : ""}
          <button class="btn ghost danger" data-act="logout">Me déconnecter</button></section>` : ""}
      </main>`;
  },
  mount(root) {
    const c = root.querySelector(".ring-fg");
    if (c) requestAnimationFrame(() => requestAnimationFrame(() => { c.style.strokeDashoffset = c.dataset.offset; }));
  },
  on: {
    async goal(el) {
      try { await pb.update("users", me().id, { weeklyGoal: +el.dataset.n }); await load(); refresh(); }
      catch (e) { toast(e.message, "error"); }
    },
    logout() { pb.logout(); go("/login"); },
    editGoal(el) {
      const g = current.find((x) => x.id === el.dataset.id) || { title: "", kind: "movement", target: 1, current: 0, unit: "", deadline: "" };
      sheet(html`<h2>${g.id ? "Mettre à jour l'objectif" : "Nouvel objectif"}</h2>
        <form class="stack" data-act="saveGoal" data-id="${g.id || ""}">
          <label class="field"><span>Objectif</span><input name="title" value="${g.title}" maxlength="100" required placeholder="Ex. 10 tractions strictes, 100 kg au squat"></label>
          <div class="chips"><label class="chip"><input type="radio" name="kind" value="movement" ${g.kind === "movement" ? "checked" : ""}><span>Mouvement</span></label>
            <label class="chip"><input type="radio" name="kind" value="number" ${g.kind === "number" ? "checked" : ""}><span>Chiffré</span></label></div>
          <div class="row-form"><label class="field"><span>Où j'en suis</span><input name="current" type="number" step="any" min="0" value="${g.current}"></label>
            <label class="field"><span>Cible</span><input name="target" type="number" step="any" min="0.1" value="${g.target}" required></label>
            <label class="field"><span>Unité</span><input name="unit" value="${g.unit}" maxlength="20" placeholder="reps, kg…"></label></div>
          <label class="field"><span>Date limite (facultatif)</span><input name="deadline" type="date" value="${g.deadline}"></label>
          <p class="muted small">Pour un mouvement à décrocher (ex. un saut de bras), mets une cible de 1 et passe à 1 le jour où c'est fait. Réussi : +${state.cfg.xp.goalBonus} XP.</p>
          <button class="btn primary" type="submit">Enregistrer</button>
          ${g.id ? html`<button type="button" class="btn ghost danger" data-act="delGoal" data-id="${g.id}">Supprimer</button>` : ""}
        </form>`);
    },
    async saveGoal(form) {
      const d = Object.fromEntries(new FormData(form));
      const body = { user: me().id, title: d.title.trim(), kind: d.kind, current: +d.current || 0, target: +d.target, unit: d.unit.trim(), deadline: d.deadline };
      try {
        const before = me().xp || 0;
        await (form.dataset.id ? pb.update("goals", form.dataset.id, body) : pb.create("goals", body));
        closeSheet(); await load(); refresh();
        if ((me().xp || 0) > before) toast(`Objectif réussi : +${(me().xp || 0) - before} XP !`);
      } catch (e) { toast(e.message, "error"); }
    },
    async delGoal(el) {
      if (!confirm("Supprimer cet objectif ?")) return;
      try { await pb.remove("goals", el.dataset.id); closeSheet(); refresh(); } catch (e) { toast(e.message, "error"); }
    }
  }
};
