// Détail d'une séance : exercices, calcul de l'XP, photo, contestation.
import { pb } from "../pb.js";
import { html, fmt, avatar, toast, doneAt, late } from "../ui.js";
import { state, me, user, type, load } from "../store.js";
import { refresh } from "../app.js";

const R = window.Rules;
let current = null;

const setText = (e, s) => {
  const bits = [];
  if (e.tracking === "skill" && e.steps?.[s.step - 1]) bits.push(e.steps[s.step - 1]);
  if (s.reps) bits.push(`${s.reps} reps`);
  if (s.kg) bits.push(`${String(s.kg).replace(".", ",")} kg`);
  if (s.sec) bits.push(`${s.sec} s`);
  return bits.join(", ");
};

export default {
  async render({ id }) {
    current = await pb.get("sessions", id);
    if (!state.exercises && current.exercises.some((e) => e.tracking === "skill")) {
      state.exercises = await pb.list("exercises", { sort: "name" });
    }
    const s = current, u = user(s.user) || { name: "?" }, t = type(s.type), b = R.band(s.rpe, state.cfg.xp), d = s.xpDetail || {};
    const steps = (id) => state.exercises?.find((x) => x.id === id)?.steps;
    const mine = s.user === me().id, contested = s.contestedBy.includes(me().id);
    const need = R.contestThreshold(state.users.length, state.cfg.contest.ratio);
    return html`
      <main class="page">
        <a class="back" href="#/">Retour</a>
        <header class="session-hero">${avatar(u, "lg")}
          <div><h1>${t?.icon || ""} ${t?.name || "Séance"}</h1>
          <p class="muted"><a href="#/u/${u.id}">${u.name}</a>, ${fmt.day(doneAt(s))} à ${fmt.time(doneAt(s))}</p>
          ${late(s) ? html`<p class="muted small">Publiée ${fmt.when(s.created)}</p>` : ""}</div></header>
        ${s.void ? html`<p class="banner warn">Séance contestée par la majorité du groupe : son XP ne compte pas.</p>` : ""}
        <dl class="facts">
          <div><dt>Durée</dt><dd>${fmt.mins(s.duration)}</dd></div>
          <div><dt>Ressenti</dt><dd>${s.rpe}/10<small>${b.label}</small></dd></div>
          <div><dt>XP</dt><dd>${s.counted ? `+${s.xp}` : "0"}<small>${s.counted ? "" : "hors quota"}</small></dd></div>
        </dl>
        ${s.counted ? html`<p class="muted small">${d.base} de base + ${d.effort} d'effort + ${d.volume} de volume${d.record ? ` + ${d.record} de record` : ""}${d.multiplier > 1 ? `, le tout ×${String(d.multiplier).replace(".", ",")} grâce à ${fmt.plural(d.streak, "semaine réussie", "semaines réussies")} d'affilée` : ""}.</p>` : ""}
        ${s.exercises.length ? html`<section><h2>Exercices</h2>${s.exercises.map((e) => {
          const pr = (s.records || []).find((r) => r.exercise === e.exercise && r.beaten);
          return html`<div class="exo read"><div class="exo-head"><strong>${e.name}</strong>${pr ? html`<span class="pr-tag">record</span>` : ""}</div>
            <ol class="sets">${e.sets.map((x) => html`<li>${setText({ ...e, steps: steps(e.exercise) }, x)}</li>`)}</ol></div>`;
        })}</section>` : ""}
        ${s.note ? html`<section><h2>Note</h2><p class="note">${s.note}</p></section>` : ""}
        ${s.photo ? html`<img class="session-photo full" alt="Photo de la séance" src="${pb.fileUrl(s, s.photo, "600x0")}">` : ""}
        ${!mine ? html`<section class="contest">
          <p class="muted small">Un doute sur cette séance ? Si ${fmt.plural(need, "membre la conteste", "membres la contestent")}, elle ne rapporte plus d'XP. Contestations : ${s.contestedBy.length}/${need}.</p>
          <button class="btn ghost small" data-act="contest">${contested ? "Retirer ma contestation" : "Contester cette séance"}</button></section>` : ""}
      </main>`;
  },
  on: {
    async contest() {
      try {
        const r = await pb.send(`/api/spot/sessions/${current.id}/contest`, { method: "POST" });
        toast(r.void ? "Séance contestée par la majorité." : "C'est noté.");
        await load();
        refresh();
      } catch (e) { toast(e.message, "error"); }
    }
  }
};
