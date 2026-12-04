// Statistiques : séances et minutes par semaine, progression par exercice, records, historique complet.
import { pb } from "../pb.js";
import { html, fmt, str, $, doneAt } from "../ui.js";
import { state, user, type } from "../store.js";

const R = window.Rules;
const W = 340, H = 150, PAD = { l: 30, r: 8, t: 14, b: 22 };
let sessions = [], uid = null, exId = "";

/** Barres sur une échelle unique ; une ligne de référence facultative (objectif). */
function bars(rows, { unit, ref, refLabel }) {
  const max = Math.max(1, ref || 0, ...rows.map((r) => r.v)), iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const bw = iw / rows.length, y = (v) => PAD.t + ih - (v / max) * ih;
  return html`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Graphique en barres">
    <line class="axis" x1="${PAD.l}" x2="${W - PAD.r}" y1="${PAD.t + ih}" y2="${PAD.t + ih}"/>
    <text class="tick" x="${PAD.l - 6}" y="${y(max) + 4}" text-anchor="end">${fmt.n(max)}</text>
    <text class="tick" x="${PAD.l - 6}" y="${PAD.t + ih + 4}" text-anchor="end">0</text>
    ${rows.map((r, i) => html`
      <rect class="mark-hit" x="${PAD.l + i * bw}" y="${PAD.t}" width="${bw}" height="${ih}" data-tip="${r.label} : ${fmt.n(r.v)} ${unit}"/>
      <rect class="mark" x="${PAD.l + i * bw + 1}" y="${y(r.v)}" width="${Math.max(1, bw - 2)}" height="${Math.max(0, PAD.t + ih - y(r.v))}" rx="3"/>
      ${(rows.length - 1 - i) % 4 === 0 ? html`<text class="tick" x="${PAD.l + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle">${r.short}</text>` : ""}`)}
    ${ref ? html`<line class="ref" x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(ref)}" y2="${y(ref)}"/>
      <text class="tick ref-label" x="${W - PAD.r}" y="${y(ref) - 4}" text-anchor="end">${refLabel}</text>` : ""}
  </svg>`;
}

function line(points, unit) {
  if (points.length < 2) return html`<p class="empty">Il faut au moins deux séances avec cet exercice pour voir une courbe.</p>`;
  const ys = points.map((p) => p.v), flat = Math.min(...ys) === Math.max(...ys);
  const min = Math.min(...ys) - (flat ? 1 : 0), max = Math.max(...ys) + (flat ? 1 : 0), span = max - min;
  const t0 = points[0].t, t1 = points.at(-1).t, iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const x = (t) => PAD.l + ((t - t0) / (t1 - t0 || 1)) * iw, y = (v) => PAD.t + ih - ((v - min) / span) * ih;
  return html`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbe de progression">
    <line class="axis" x1="${PAD.l}" x2="${W - PAD.r}" y1="${PAD.t + ih}" y2="${PAD.t + ih}"/>
    <text class="tick" x="${PAD.l - 6}" y="${y(max) + 4}" text-anchor="end">${fmt.n(max)}</text>
    <text class="tick" x="${PAD.l - 6}" y="${y(min) + 4}" text-anchor="end">${fmt.n(min)}</text>
    <text class="tick" x="${PAD.l}" y="${H - 6}">${fmt.short(new Date(t0))}</text>
    <text class="tick" x="${W - PAD.r}" y="${H - 6}" text-anchor="end">${fmt.short(new Date(t1))}</text>
    <polyline class="line" points="${points.map((p) => `${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ")}"/>
    ${points.map((p) => html`<circle class="dot" cx="${x(p.t)}" cy="${y(p.v)}" r="4"/>
      <circle class="mark-hit" cx="${x(p.t)}" cy="${y(p.v)}" r="14" data-tip="${fmt.short(new Date(p.t))} : ${p.label}"/>`)}
  </svg>`;
}

const chartBox = (title, svg, rows, cols) => html`<figure class="chart-box">
  <figcaption>${title}</figcaption>${svg}<p class="tip muted small" aria-live="polite">Touchez une barre ou un point pour le détail.</p>
  <details><summary>Voir les données</summary><table class="data"><thead><tr>${cols.map((c) => html`<th>${c}</th>`)}</tr></thead>
    <tbody>${rows.map((r) => html`<tr>${r.map((c) => html`<td>${c}</td>`)}</tr>`)}</tbody></table></details></figure>`;

/** Meilleure série d'un exercice pour une séance, en unité lisible. */
function best(e) {
  const b = R.bestSet(e);
  if (!b) return null;
  const s = b.set;
  if (e.tracking === "weight") return { v: b.value, label: `${String(s.kg).replace(".", ",")} kg × ${s.reps} (1RM estimé ${fmt.n(b.value)} kg)`, unit: "kg (1RM estimé)" };
  if (e.tracking === "time") return { v: s.sec, label: `${s.sec} s`, unit: "secondes" };
  if (e.tracking === "skill") return { v: s.step, label: `palier ${s.step}${s.sec ? `, ${s.sec} s` : ""}${s.reps ? `, ${s.reps} reps` : ""}`, unit: "palier" };
  return { v: s.reps, label: `${s.reps} reps`, unit: "répétitions" };
}

function progression() {
  const done = {};
  sessions.filter((s) => !s.void).forEach((s) => s.exercises.forEach((e) => { done[e.exercise] = e.name; }));
  const ids = Object.keys(done).sort((a, b) => done[a].localeCompare(done[b]));
  if (!ids.length) return html`<p class="empty">Note des exercices dans tes séances pour suivre leur progression.</p>`;
  if (!ids.includes(exId)) exId = ids[0];
  const pts = [];
  [...sessions].reverse().filter((s) => !s.void).forEach((s) => s.exercises.filter((e) => e.exercise === exId).forEach((e) => {
    const b = best(e);
    if (b) pts.push({ t: new Date(doneAt(s).replace(" ", "T")).getTime(), ...b });
  }));
  return html`<label class="field"><span>Exercice</span><select id="ex-select">${ids.map((id) => html`<option value="${id}" ${id === exId ? "selected" : ""}>${done[id]}</option>`)}</select></label>
    ${chartBox(`Progression, ${pts[0]?.unit || ""}`, line(pts, pts[0]?.unit), pts.map((p) => [fmt.short(new Date(p.t)), p.label]), ["Date", "Meilleure série"])}`;
}

export default {
  nav: "me",
  async render({ id }) {
    uid = id || state.users[0]?.id;
    sessions = await pb.list("sessions", { filter: pb.f("user = {:u}", { u: uid }), sort: "-created" });
    const u = user(uid), goal = u?.weeklyGoal || state.cfg.goal.default;
    const weeks = Array.from({ length: 12 }, (_, i) => R.shiftWeek(state.week, i - 11)).map((w) => {
      const l = sessions.filter((s) => s.week === w && !s.void);
      return { w, label: `Semaine du ${fmt.short(R.weekStart(w))}`, short: fmt.short(R.weekStart(w)), n: l.filter((s) => s.counted).length, m: l.reduce((a, s) => a + s.duration, 0) };
    });
    return html`<main class="page stats">
      <a class="back" href="#/u/${uid}">Retour</a>
      <header class="page-head"><h1>Statistiques</h1><p class="muted">${u?.name}, les 12 dernières semaines.</p></header>
      ${chartBox("Séances par semaine", bars(weeks.map((w) => ({ v: w.n, label: w.label, short: w.short })), { unit: "séance(s)", ref: goal, refLabel: `objectif ${goal}` }),
        weeks.map((w) => [w.label, w.n]), ["Semaine", "Séances"])}
      ${chartBox("Minutes d'entraînement par semaine", bars(weeks.map((w) => ({ v: w.m, label: w.label, short: w.short })), { unit: "min" }),
        weeks.map((w) => [w.label, w.m]), ["Semaine", "Minutes"])}
      <section><h2>Progression par exercice</h2><div id="progression">${progression()}</div></section>
      <section><h2>Historique complet</h2>
        <table class="data history-table"><thead><tr><th>Date</th><th>Séance</th><th>Durée</th><th>XP</th></tr></thead><tbody>
        ${sessions.map((s) => html`<tr><td><a href="#/s/${s.id}">${fmt.short(doneAt(s))}</a></td><td>${type(s.type)?.name || "Séance"}</td>
          <td>${fmt.mins(s.duration)}</td><td>${s.void ? "contestée" : s.xp}</td></tr>`)}</tbody></table></section>
    </main>`;
  },
  mount(root) {
    root.addEventListener("click", (e) => {
      const m = e.target.closest("[data-tip]");
      if (m) m.closest(".chart-box").querySelector(".tip").textContent = m.dataset.tip;
    });
    root.addEventListener("change", (e) => {
      if (e.target.id === "ex-select") { exId = e.target.value; $("#progression").innerHTML = str(progression()); }
    });
  }
};
