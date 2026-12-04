// Administration (réservée aux admins, protégée côté serveur par les règles d'accès) :
// paramètres du jeu, types de séance, bibliothèque d'exercices, membres.
import { pb } from "../pb.js";
import { html, str, $, toast, busy, sheet, closeSheet, avatar } from "../ui.js";
import { state, me, isAdmin, exercises, load, level } from "../store.js";
import { refresh } from "../app.js";

let tab = "config", configs = [], q = "";
const LABELS = {
  xp: "XP des séances", base: "XP de base", rpeBands: "Paliers de ressenti (RPE)", max: "Jusqu'à", label: "Nom", coef: "Coefficient",
  perSet: "XP par série notée", setsCap: "Plafond du bonus de volume", prBonus: "Bonus record battu", weeklyGoalBonus: "Bonus objectif de la semaine (fixe, si le bonus par séance visée est à 0)", weeklyGoalPerSession: "Bonus objectif de la semaine par séance visée (objectif 4 × 35 = 140)",
  effortHalfAfter: "Effort : minutes comptées à moitié au-delà de (min, 0 = jamais)",
  streakStep: "Bonus de série par semaine (0,1 = 10 %)", streakCap: "Plafond du bonus de série (0,5 = 50 %)", dailyLimit: "Séances comptées par jour",
  maxDuration: "Durée max d'une séance (min)", levels: "Niveaux", exponent: "Exposant", titles: "Titres", from: "Dès le niveau", title: "Titre",
  goal: "Objectif de la semaine", min: "Minimum", default: "Par défaut", contest: "Contestation",
  ratio: "Part des autres membres nécessaire (0,5 = majorité)", photos: "Photos", retentionDays: "Durée de conservation (jours)",
  access: "Inscription", inviteCode: "Code d'invitation (vide = inscription libre)", texts: "Textes", tagline: "Accroche",
  cheers: "Encouragements (un par ligne)", goalDone: "Objectif atteint", goalLeft: "Objectif en cours ({n} = séances restantes)",
  emptyWeek: "Semaine vide", library: "Catégories de la bibliothèque", muscles: "Groupes musculaires", equipment: "Matériel", key: "Code",
  comebackBonus: "Bonus de retour", comebackDays: "Pause donnant droit au bonus de retour (jours)", backdateHours: "Saisie après coup : délai maximum (heures, même semaine)", surpriseChance: "Chance de bonus surprise (0,12 = 12 %)",
  surpriseBonus: "Bonus surprise", goalBonus: "Bonus objectif perso réussi", challengeDayXp: "XP par jour de défi validé",
  challengeBonus: "Bonus défi réussi", challengeJokersPerWeek: "Jokers par semaine dans un défi", duelWinBonus: "Bonus duel gagné",
  badges: "Badges",
  icon: "Icône", name: "Nom", description: "Description", type: "Type", value: "Seuil", param: "Heure (early/late)",
  forfeits: "Gages (un par ligne)", schedule: "Rappels et récap (heures de Paris)", reminderDays: "Jours de rappel par défaut (0 = lundi … 6 = dimanche, un par ligne)",
  reminderTime: "Heure du rappel par défaut", saturdayTime: "Rappel du samedi si objectif non atteint", dangerTime: "Alerte objectif en danger",
  recapTime: "Récap du dimanche", habit: "Habitude", weeks: "Semaines pour ancrer une habitude", reminder: "Texte du rappel",
  saturday: "Texte du samedi ({n} = séances restantes)", danger: "Texte objectif en danger ({n})", "texts.habit": "Texte habitude", "goal.max": "Maximum"
};
// Ordre d'affichage : celui des libellés ci-dessus (les clés JSON arrivent triées par ordre alphabétique)
const ORDER = Object.keys(LABELS);
const ordered = (keys) => keys.slice().sort((a, b) => (ORDER.indexOf(a) + 1 || 999) - (ORDER.indexOf(b) + 1 || 999));
const ROW_ORDER = ["key", "icon", "name", "label", "title", "from", "max", "coef", "description", "type", "value", "param", "xp"];
const rowOrdered = (keys) => keys.slice().sort((a, b) => (ROW_ORDER.indexOf(a) + 1 || 99) - (ROW_ORDER.indexOf(b) + 1 || 99));
const lab = (path) => LABELS[path] || LABELS[path.split(".").pop()] || path.split(".").pop();
const TRACK = { weight: "Répétitions et charge", reps: "Répétitions", time: "Temps de maintien", skill: "Paliers de progression" };

// ---------- Éditeur générique d'une valeur de config ----------
function field(path, v) {
  if (Array.isArray(v) && v.length && v.every((x) => typeof x === "number"))
    return html`<label class="field"><span>${lab(path)}</span><textarea name="${path}" data-t="nlines" rows="${Math.max(3, v.length)}">${v.join("\n")}</textarea></label>`;
  if (Array.isArray(v) && v.every((x) => typeof x === "string"))
    return html`<label class="field"><span>${lab(path)}</span><textarea name="${path}" data-t="lines" rows="${Math.max(3, v.length)}">${v.join("\n")}</textarea></label>`;
  if (Array.isArray(v)) {
    const hint = path === "badges" ? html`<small class="muted">Types : sessions, minutes, streak, records, level, early, late, goals, challenges, duels, weeklyGoals, comebacks.</small>` : "";
    const keys = rowOrdered(Object.keys(v[0] || {}));
    const del = (i) => html`<button type="button" class="icon-btn" data-act="delRow" data-path="${path}" data-i="${i}" aria-label="Supprimer la ligne">−</button>`;
    const add = html`<button type="button" class="btn ghost small" data-act="addRow" data-path="${path}">Ajouter une ligne</button>`;
    // Peu de colonnes : petit tableau qui tient dans l'écran. Beaucoup (badges) : une fiche par ligne.
    if (keys.length <= 3) return html`<div class="field"><span>${lab(path)}</span><table class="rows"><thead><tr>${keys.map((k) => html`<th>${lab(k)}</th>`)}<th></th></tr></thead><tbody>
      ${v.map((row, i) => html`<tr>${keys.map((k) => html`<td>${input(`${path}.${i}.${k}`, row[k])}</td>`)}<td>${del(i)}</td></tr>`)}
      </tbody></table>${add}</div>`;
    return html`<div class="field"><span>${lab(path)}</span>${hint}<div class="row-cards">
      ${v.map((row, i) => html`<div class="row-card"><div class="row-card-grid">${keys.map((k) => html`<label class="${k === "description" || k === "name" ? "wide" : ""}"><small>${k === "xp" ? "XP" : lab(k)}</small>${input(`${path}.${i}.${k}`, row[k])}</label>`)}</div>${del(i)}</div>`)}
      </div>${add}</div>`;
  }
  if (v && typeof v === "object") return html`<fieldset><legend>${lab(path)}</legend>${ordered(Object.keys(v)).map((k) => field(`${path}.${k}`, v[k]))}</fieldset>`;
  return html`<label class="field"><span>${lab(path)}</span>${input(path, v)}</label>`;
}
const input = (path, v) => typeof v === "number"
  ? html`<input name="${path}" data-t="n" type="number" step="any" value="${v}">`
  : typeof v === "boolean" ? html`<input name="${path}" data-t="b" type="checkbox" ${v ? "checked" : ""}>`
  : String(v).length > 60 ? html`<textarea name="${path}" data-t="s" rows="2">${v}</textarea>`
  : html`<input name="${path}" data-t="s" value="${v}">`;

function setPath(obj, path, val) {
  const parts = path.split(".");
  let o = obj;
  parts.slice(0, -1).forEach((p, i) => { o = o[p] ??= /^\d+$/.test(parts[i + 1]) ? [] : {}; });
  o[parts.at(-1)] = val;
}
/** Reconstruit la valeur depuis le formulaire (les chemins commencent par la clé de config). */
function collect(form) {
  const out = {};
  form.querySelectorAll("[name][data-t]").forEach((el) => {
    const t = el.dataset.t;
    setPath(out, el.name, t === "n" ? Number(el.value) : t === "b" ? el.checked
      : t === "lines" ? el.value.split("\n").map((s) => s.trim()).filter(Boolean)
      : t === "nlines" ? el.value.split("\n").map((s) => s.trim()).filter(Boolean).map(Number).filter((n) => !isNaN(n)) : el.value);
  });
  const v = out[form.dataset.key];
  const fix = (x) => (Array.isArray(x) ? x.filter((r) => r != null).map(fix) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, fix(y)])) : x);
  return fix(v);
}
const getPath = (obj, path) => path.split(".").reduce((o, k) => o?.[k], obj);
const configForm = (c, value = c.value) => html`
  <form class="stack config" data-act="saveConfig" data-id="${c.id}" data-key="${c.key}">
    ${typeof value === "object" && !Array.isArray(value) ? ordered(Object.keys(value)).map((k) => field(`${c.key}.${k}`, value[k])) : field(c.key, value)}
    <button class="btn primary" type="submit">Enregistrer</button></form>`;
/** Une section repliable par réglage, pour ne pas dérouler 8 000 px de formulaire. */
const configSection = (c) => html`<details class="config-section"><summary>${lab(c.key)}</summary>${configForm(c)}</details>`;
function reshape(btn, fn) {
  const form = btn.closest("form"), c = configs.find((x) => x.id === form.dataset.id);
  const value = collect(form);
  fn(getPath({ [c.key]: value }, btn.dataset.path));
  form.outerHTML = str(configForm(c, value));
}

// ---------- Onglets ----------
const tabs = { config: "Paramètres", types: "Types de séance", exercises: "Exercices", members: "Membres" };
const panels = {
  config: () => html`<p class="muted small">Les téléphones récupèrent les nouveaux réglages à la prochaine ouverture de l'appli.</p>
    ${ordered(configs.map((c) => c.key)).map((k) => configSection(configs.find((c) => c.key === k)))}`,
  types: () => html`
    ${state.types.map((t) => html`<form class="row-form card" data-act="saveType" data-id="${t.id}">
      <input name="icon" value="${t.icon}" aria-label="Icône" class="w-icon"><input name="name" value="${t.name}" aria-label="Nom" required>
      <input name="order" type="number" value="${t.order}" aria-label="Ordre" class="w-num">
      <button class="btn small" type="submit">OK</button><button type="button" class="icon-btn" data-act="delType" data-id="${t.id}" aria-label="Supprimer">−</button></form>`)}
    <form class="row-form card" data-act="saveType"><input name="icon" placeholder="🏃" class="w-icon" aria-label="Icône">
      <input name="name" placeholder="Nouveau type" required aria-label="Nom"><input name="order" type="number" value="${state.types.length}" class="w-num" aria-label="Ordre">
      <button class="btn small" type="submit">Ajouter</button></form>`,
  exercises: () => html`
    <div class="row-form"><input class="search" type="search" id="admin-q" placeholder="Rechercher dans la bibliothèque" value="${q}">
      <button class="btn small" data-act="editExo">Ajouter</button></div>
    <div id="admin-exos">${exoList()}</div>`,
  members: () => html`<ul class="members">${state.users.map((u) => html`<li class="card">
      ${avatar(u, "sm")}<div><strong>${u.name}</strong><span class="muted small">${u.role === "admin" ? "admin" : "membre"}, niveau ${level(u.xp).level}</span></div>
      <div class="member-actions">
        ${u.id !== me().id ? html`<button class="btn ghost small" data-act="role" data-id="${u.id}">${u.role === "admin" ? "Retirer admin" : "Nommer admin"}</button>` : ""}
        <button class="btn ghost small" data-act="password" data-id="${u.id}">Mot de passe</button></div></li>`)}</ul>
    <p class="muted small">Le serveur de mails (Gmail), les sauvegardes et les journaux se règlent dans le tableau de bord PocketBase : <a href="/_/" target="_blank" rel="noopener">/_/</a>.</p>`
};

function exoList() {
  const n = q.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const list = (state.exercises || []).filter((e) => !e.owner && e.name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().includes(n));
  return html`<p class="muted small">${list.length} exercices</p><div class="pick-list">${list.slice(0, 100).map((e) => html`
    <button class="pick-row" data-act="editExo" data-id="${e.id}"><strong>${e.name}</strong>
      <span class="muted small">${e.muscle}, ${e.equipment}, ${TRACK[e.tracking].toLowerCase()}</span></button>`)}</div>`;
}

function exoSheet(e = { name: "", muscle: state.cfg.library.muscles[0].key, equipment: state.cfg.library.equipment[0].key, tracking: "reps", steps: [] }) {
  const opt = (list, cur) => list.map((x) => html`<option value="${x.key}" ${x.key === cur ? "selected" : ""}>${x.label}</option>`);
  sheet(html`<h2>${e.id ? "Modifier l'exercice" : "Nouvel exercice"}</h2>
    <form class="stack" data-act="saveExo" data-id="${e.id || ""}">
      <label class="field"><span>Nom</span><input name="name" value="${e.name}" required></label>
      <label class="field"><span>Groupe musculaire</span><select name="muscle">${opt(state.cfg.library.muscles, e.muscle)}</select></label>
      <label class="field"><span>Matériel</span><select name="equipment">${opt(state.cfg.library.equipment, e.equipment)}</select></label>
      <label class="field"><span>Suivi</span><select name="tracking">${Object.entries(TRACK).map(([k, v]) => html`<option value="${k}" ${k === e.tracking ? "selected" : ""}>${v}</option>`)}</select></label>
      <label class="field"><span>Paliers de progression (un par ligne, du plus facile au plus dur)</span><textarea name="steps" rows="4">${(e.steps || []).join("\n")}</textarea></label>
      <button class="btn primary" type="submit">Enregistrer</button>
      ${e.id ? html`<button type="button" class="btn ghost danger" data-act="delExo" data-id="${e.id}">Supprimer l'exercice</button>` : ""}
    </form>`);
}

async function act(fn, ok) {
  try { await fn(); if (ok) toast(ok); } catch (e) { toast(e.message, "error"); }
}

export default {
  nav: "me",
  async render() {
    if (!isAdmin()) return html`<main class="page"><p class="empty">Cette page est réservée aux admins.</p></main>`;
    const ORDER = ["xp", "levels", "goal", "badges", "forfeits", "schedule", "habit", "contest", "photos", "access", "texts", "library"];
    configs = (await pb.list("config")).sort((a, b) => (ORDER.indexOf(a.key) + 1 || 99) - (ORDER.indexOf(b.key) + 1 || 99));
    if (tab === "exercises") await exercises();
    return html`<main class="page admin">
      <a class="back" href="#/me">Retour</a>
      <header class="page-head"><h1>Administration</h1></header>
      <div class="seg wrap" role="tablist">${Object.entries(tabs).map(([k, v]) => html`<button role="tab" aria-selected="${tab === k}" data-act="tab" data-v="${k}">${v}</button>`)}</div>
      <section>${panels[tab]()}</section></main>`;
  },
  mount(root) {
    $("#admin-q", root)?.addEventListener("input", (e) => { q = e.target.value; $("#admin-exos").innerHTML = str(exoList()); });
  },
  on: {
    tab(el) { tab = el.dataset.v; refresh(); },
    addRow: (btn) => reshape(btn, (arr) => arr.push(Object.fromEntries(Object.entries(arr.at(-1) || {}).map(([k, v]) => [k, typeof v === "number" ? 0 : ""])))),
    delRow: (btn) => reshape(btn, (arr) => arr.splice(+btn.dataset.i, 1)),
    async saveConfig(form) {
      const btn = form.querySelector("[type=submit]");
      busy(btn, true);
      await act(async () => { await pb.update("config", form.dataset.id, { value: collect(form) }); await load(); }, "Réglages enregistrés.");
      busy(btn, false);
    },
    saveType: (form) => act(async () => {
      const d = Object.fromEntries(new FormData(form));
      d.order = +d.order || 0;
      await (form.dataset.id ? pb.update("session_types", form.dataset.id, d) : pb.create("session_types", d));
      await load(); refresh();
    }, "Type enregistré."),
    delType: (el) => confirm("Supprimer ce type de séance ?") && act(async () => { await pb.remove("session_types", el.dataset.id); await load(); refresh(); }),
    editExo: (el) => exoSheet(state.exercises.find((e) => e.id === el.dataset.id)),
    saveExo: (form) => act(async () => {
      const d = Object.fromEntries(new FormData(form));
      d.steps = d.steps.split("\n").map((s) => s.trim()).filter(Boolean);
      if (d.tracking === "skill" && !d.steps.length) throw new Error("Ajoute au moins un palier de progression.");
      await (form.dataset.id ? pb.update("exercises", form.dataset.id, d) : pb.create("exercises", d));
      await exercises(true); closeSheet(); refresh();
    }, "Exercice enregistré."),
    delExo: (el) => confirm("Supprimer cet exercice de la bibliothèque ?") && act(async () => {
      await pb.remove("exercises", el.dataset.id); await exercises(true); closeSheet(); refresh();
    }),
    role: (el) => act(async () => {
      const u = state.users.find((x) => x.id === el.dataset.id);
      await pb.update("users", u.id, { role: u.role === "admin" ? "member" : "admin" });
      await load(); refresh();
    }, "Rôle mis à jour."),
    password(el) {
      const u = state.users.find((x) => x.id === el.dataset.id);
      sheet(html`<h2>Nouveau mot de passe pour ${u.name}</h2>
        <form class="stack" data-act="setPassword" data-id="${u.id}">
          <label class="field"><span>Mot de passe (8 caractères minimum)</span><input name="password" type="text" minlength="8" required autocomplete="off"></label>
          <button class="btn primary" type="submit">Enregistrer</button></form>`);
    },
    setPassword: (form) => act(async () => {
      const p = new FormData(form).get("password");
      await pb.update("users", form.dataset.id, { password: p, passwordConfirm: p });
      closeSheet();
    }, "Mot de passe changé. Transmets-le au membre.")
  }
};
