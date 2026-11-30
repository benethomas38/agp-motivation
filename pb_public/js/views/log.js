// Valider une séance : type, durée, ressenti, exercices et séries, note, photo. Brouillon gardé localement.
import { pb } from "../pb.js";
import { html, $, toast, busy, sheet, closeSheet, str } from "../ui.js";
import { state, me, exercises, load, badgesOf, badgeDef } from "../store.js";
import { go } from "../app.js";
import { celebrate } from "./celebrate.js";

const R = window.Rules;
const KEY = "spot.draft";
const blank = () => ({ type: state.types[0]?.id || "", duration: 60, rpe: 6, exercises: [], note: "" });
let draft = null, photo = null, filters = { q: "", muscle: "", equipment: "" };
const persist = () => localStorage.setItem(KEY, JSON.stringify(draft));
const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const cat = (list, key) => (state.cfg.library[list].find((x) => x.key === key) || { label: key }).label;

// ---------- Rendu ----------
const SET_FIELDS = { weight: [["reps", "reps"], ["kg", "kg"]], reps: [["reps", "reps"]], time: [["sec", "s"]], skill: [["reps", "reps"], ["sec", "s"]] };
function setRow(e, i, s, j) {
  return html`
    <div class="set">
      <span class="set-n">${j + 1}</span>
      ${e.tracking === "skill" ? html`<select name="ex.${i}.sets.${j}.step" aria-label="Palier">
        ${(e.steps || []).map((st, k) => html`<option value="${k + 1}" ${s.step === k + 1 ? "selected" : ""}>${st}</option>`)}</select>` : ""}
      ${SET_FIELDS[e.tracking].map(([f, unit]) => html`
        <label class="num"><input name="ex.${i}.sets.${j}.${f}" type="number" inputmode="decimal" min="0" step="${f === "kg" ? "0.5" : "1"}"
          value="${s[f] || ""}" placeholder="0"><span>${unit}</span></label>`)}
      <button type="button" class="icon-btn" data-act="delSet" data-i="${i}" data-j="${j}" aria-label="Supprimer la série">−</button>
    </div>`;
}
const exerciseList = () => html`${draft.exercises.map((e, i) => html`
  <div class="exo">
    <div class="exo-head"><strong>${e.name}</strong>
      <button type="button" class="link" data-act="delEx" data-i="${i}">Retirer</button></div>
    ${e.sets.map((s, j) => setRow(e, i, s, j))}
    <button type="button" class="btn ghost small" data-act="addSet" data-i="${i}">Ajouter une série</button>
  </div>`)}`;

function preview() {
  const mine = state.sessions.filter((s) => s.user === me().id && s.day === R.dayKey(new Date()) && s.counted).length;
  const counted = R.isCounted(mine, state.cfg.xp);
  const sets = R.countSets(R.sanitizeExercises(draft.exercises));
  const x = R.sessionXp({ duration: draft.duration, rpe: draft.rpe, sets, streak: R.streakBefore(state.goalWeeks, state.week), counted }, state.cfg.xp);
  if (!counted) return html`<p>Tu as déjà ${state.cfg.xp.dailyLimit} séances comptées aujourd'hui : celle-ci sera enregistrée sans XP.</p>`;
  return html`<p class="xp-total">+${x.total} XP</p>
    <p class="muted small">${x.base} de base, ${x.effort} d'effort, ${x.volume} de volume${x.multiplier > 1 ? `, série ×${String(x.multiplier).replace(".", ",")}` : ""}.
    +${state.cfg.xp.prBonus} si tu bats un record.</p>`;
}

function render() {
  if (!draft) draft = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || "null"));
  const b = R.band(draft.rpe, state.cfg.xp);
  return html`
    <main class="page log">
      <header class="page-head"><h1>Nouvelle séance</h1></header>
      <form data-act="save" class="stack" id="log-form">
        <fieldset><legend>Type</legend><div class="chips">
          ${state.types.map((t) => html`<label class="chip"><input type="radio" name="type" value="${t.id}" ${draft.type === t.id ? "checked" : ""}>
            <span>${t.icon} ${t.name}</span></label>`)}</div></fieldset>
        <fieldset><legend>Durée</legend>
          <div class="duration"><button type="button" class="icon-btn" data-act="dur" data-d="-15" aria-label="Moins 15 minutes">−</button>
            <label class="num big"><input name="duration" type="number" inputmode="numeric" min="1" max="${state.cfg.xp.maxDuration}" value="${draft.duration}" required><span>min</span></label>
            <button type="button" class="icon-btn" data-act="dur" data-d="15" aria-label="Plus 15 minutes">+</button></div></fieldset>
        <fieldset><legend>Ressenti : <span id="rpe-label">${draft.rpe}/10, ${b.label.toLowerCase()}</span></legend>
          <div class="rpe">${Array.from({ length: 10 }, (_, i) => html`<label><input type="radio" name="rpe" value="${i + 1}" ${draft.rpe === i + 1 ? "checked" : ""}><span>${i + 1}</span></label>`)}</div></fieldset>
        <fieldset><legend>Exercices</legend>
          <div id="ex-list">${exerciseList()}</div>
          <button type="button" class="btn ghost" data-act="pick">Ajouter un exercice</button></fieldset>
        <fieldset><legend>Note</legend><textarea name="note" rows="2" maxlength="500" placeholder="Facultatif">${draft.note}</textarea></fieldset>
        <fieldset><legend>Photo</legend>
          <label class="photo-in"><input type="file" accept="image/*" name="photo">
            <span id="photo-label">${photo ? "Photo prête, touche pour changer" : "Ajouter une photo (facultatif)"}</span></label></fieldset>
        <div class="xp-preview" id="xp-preview" aria-live="polite">${preview()}</div>
        <button class="btn primary big" type="submit">Valider ma séance</button>
      </form>
    </main>`;
}

const redrawExercises = () => { $("#ex-list").innerHTML = str(exerciseList()); sync(); };

/** Lit le formulaire dans le brouillon (noms de champs du type ex.0.sets.1.kg). */
function sync() {
  const form = $("#log-form");
  if (!form) return;
  const fd = new FormData(form);
  draft.type = fd.get("type") || draft.type;
  draft.duration = Math.max(0, parseInt(fd.get("duration"), 10) || 0);
  draft.rpe = parseInt(fd.get("rpe"), 10) || draft.rpe;
  draft.note = fd.get("note") || "";
  for (const [k, v] of fd) {
    const m = k.match(/^ex\.(\d+)\.sets\.(\d+)\.(\w+)$/);
    if (m) draft.exercises[m[1]].sets[m[2]][m[3]] = Number(v) || 0;
  }
  persist();
  $("#rpe-label").textContent = `${draft.rpe}/10, ${R.band(draft.rpe, state.cfg.xp).label.toLowerCase()}`;
  $("#xp-preview").innerHTML = str(preview());
}

// ---------- Sélecteur d'exercices ----------
function pickerList(all) {
  const q = norm(filters.q);
  const res = all.filter((e) => (!e.owner || e.owner === me().id)
    && (!q || norm(e.name).includes(q)) && (!filters.muscle || e.muscle === filters.muscle)
    && (!filters.equipment || e.equipment === filters.equipment)).slice(0, 80);
  return res.length ? html`${res.map((e) => html`
    <button type="button" class="pick-row" data-act="choose" data-id="${e.id}">
      <strong>${e.name}</strong><span class="muted small">${cat("muscles", e.muscle)}, ${cat("equipment", e.equipment).toLowerCase()}${e.owner ? ", perso" : ""}</span>
    </button>`)}` : html`<p class="empty">Aucun exercice trouvé. Crée-le ci-dessous.</p>`;
}
const filterChips = (list, key) => html`<div class="chips scroll">
  <button type="button" class="chip-btn" aria-pressed="${!filters[key]}" data-act="filter" data-k="${key}" data-v="">Tous</button>
  ${state.cfg.library[list].map((c) => html`<button type="button" class="chip-btn" aria-pressed="${filters[key] === c.key}" data-act="filter" data-k="${key}" data-v="${c.key}">${c.label}</button>`)}</div>`;

async function openPicker() {
  const all = await exercises();
  const el = sheet(html`
    <h2>Ajouter un exercice</h2>
    <input class="search" type="search" placeholder="Rechercher (ex. traction, squat…)" value="${filters.q}" id="pick-q" autocomplete="off">
    ${filterChips("muscles", "muscle")}${filterChips("equipment", "equipment")}
    <div class="pick-list" id="pick-list">${pickerList(all)}</div>
    <details class="new-exo"><summary>Créer un exercice perso</summary>
      <form data-act="newExo" class="stack">
        <label class="field"><span>Nom</span><input name="name" required maxlength="80"></label>
        <label class="field"><span>Groupe musculaire</span><select name="muscle">${state.cfg.library.muscles.map((m) => html`<option value="${m.key}">${m.label}</option>`)}</select></label>
        <label class="field"><span>Matériel</span><select name="equipment">${state.cfg.library.equipment.map((m) => html`<option value="${m.key}">${m.label}</option>`)}</select></label>
        <label class="field"><span>Suivi</span><select name="tracking">
          <option value="weight">Répétitions et charge</option><option value="reps">Répétitions</option><option value="time">Temps de maintien</option></select></label>
        <button class="btn" type="submit">Créer et ajouter</button>
      </form></details>`, "tall");
  el.querySelector("#pick-q").addEventListener("input", (e) => { filters.q = e.target.value; el.querySelector("#pick-list").innerHTML = str(pickerList(all)); });
}

function addExercise(e) {
  draft.exercises.push({ exercise: e.id, name: e.name, tracking: e.tracking, steps: e.steps || [],
    sets: [{ reps: 0, kg: 0, sec: 0, step: e.tracking === "skill" ? 1 : 0 }] });
  closeSheet();
  redrawExercises();
}

async function compress(file) {
  const img = await createImageBitmap(file);
  let size = 1600, quality = 0.82, blob;
  do {
    const k = Math.min(1, size / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    blob = await new Promise((r) => c.toBlob(r, "image/jpeg", quality));
    size *= 0.8; quality -= 0.08;
  } while (blob.size > 1.9 * 1024 * 1024 && quality > 0.3);
  return blob;
}

export default {
  nav: "log",
  render,
  mount(root) {
    const form = $("#log-form", root);
    form.addEventListener("input", sync);
    form.addEventListener("change", async (e) => {
      if (e.target.name !== "photo" || !e.target.files[0]) return;
      $("#photo-label").textContent = "Compression…";
      photo = await compress(e.target.files[0]).catch(() => null);
      $("#photo-label").textContent = photo ? `Photo prête (${Math.round(photo.size / 1024)} Ko), touche pour changer` : "Image illisible, essaie une autre photo";
    });
  },
  on: {
    dur(el) { const i = $("#log-form").duration; i.value = Math.min(state.cfg.xp.maxDuration, Math.max(5, (+i.value || 0) + +el.dataset.d)); sync(); },
    pick: openPicker,
    choose: (el) => addExercise(state.exercises.find((e) => e.id === el.dataset.id)),
    filter(el) {
      filters[el.dataset.k] = el.dataset.v;
      el.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b === el));
      $("#pick-list").innerHTML = str(pickerList(state.exercises));
    },
    async newExo(form) {
      const d = Object.fromEntries(new FormData(form));
      try {
        const e = await pb.create("exercises", { ...d, owner: me().id, steps: [] });
        state.exercises.push(e);
        addExercise(e);
      } catch (err) { toast(err.message, "error"); }
    },
    addSet(el) { const e = draft.exercises[el.dataset.i]; e.sets.push({ ...(e.sets.at(-1) || { reps: 0, kg: 0, sec: 0, step: 1 }) }); redrawExercises(); },
    delSet(el) { draft.exercises[el.dataset.i].sets.splice(el.dataset.j, 1); redrawExercises(); },
    delEx(el) { draft.exercises.splice(el.dataset.i, 1); redrawExercises(); },
    async save(form) {
      sync();
      if (!draft.type) return toast("Choisis un type de séance.", "error");
      if (!draft.duration) return toast("Indique la durée de la séance.", "error");
      const btn = form.querySelector("[type=submit]");
      busy(btn, true);
      const before = me().xp || 0, owned = badgesOf(me().id);
      try {
        const fd = new FormData();
        const ex = draft.exercises.map(({ steps, ...e }) => e);
        Object.entries({ user: me().id, type: draft.type, duration: draft.duration, rpe: draft.rpe, note: draft.note, exercises: JSON.stringify(ex) })
          .forEach(([k, v]) => fd.append(k, v));
        if (photo) fd.append("photo", photo, "seance.jpg");
        const s = await pb.create("sessions", fd);
        draft = null; photo = null;
        localStorage.removeItem(KEY);
        await load();
        go("/");
        celebrate(before, me().xp || 0, s, badgesOf(me().id).filter((k) => !owned.includes(k)).map(badgeDef).filter(Boolean));
      } catch (e) {
        toast(e.offline ? "Pas de réseau : ta séance reste en brouillon, réessaie tout à l'heure." : e.message, "error");
      } finally { busy(btn, false); }
    }
  }
};
