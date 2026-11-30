// Réglages des notifications : activation sur ce téléphone, jours et heure des rappels, types de messages.
import { pb } from "../pb.js";
import { html, toast, busy } from "../ui.js";
import { state, me, load } from "../store.js";
import { refresh } from "../app.js";
import { pushState, enablePush, disablePush } from "../push.js";

const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const TYPES = [
  ["reminders", "Rappels de séance", "Aux jours et à l'heure choisis, et le samedi si l'objectif n'est pas atteint."],
  ["danger", "Objectif en danger", "Quand il faut s'entraîner chaque jour restant pour boucler la semaine."],
  ["friends", "Séances des potes", "Quand quelqu'un valide une séance."],
  ["chat", "Messages du chat", ""],
  ["social", "Niveaux, badges, défis et duels", "Ce qui se passe dans le groupe, et les commentaires sur tes posts."],
  ["recap", "Récap du dimanche soir", "Le bilan de la semaine et les gages."]
];
const STATE_TEXT = {
  "install-first": "Sur iPhone, les notifications marchent une fois l'appli installée sur l'écran d'accueil (iOS 16.4 ou plus).",
  unsupported: "Ce navigateur ne gère pas les notifications. Essaie avec Chrome sur Android ou Safari sur iPhone.",
  denied: "Les notifications sont bloquées pour cette appli : réactive-les dans les réglages du téléphone.",
  on: "Les notifications sont actives sur ce téléphone.",
  off: "Les notifications ne sont pas encore actives sur ce téléphone."
};

export default {
  nav: "me",
  async render() {
    const st = await pushState(), s = state.cfg.schedule, p = me().prefs || {};
    const days = p.reminderDays || s.reminderDays, notify = p.notify || {};
    return html`<main class="page notifs">
      <a class="back" href="#/me">Retour</a>
      <header class="page-head"><h1>Notifications</h1><p class="muted">${STATE_TEXT[st]}</p></header>
      ${st === "off" ? html`<button class="btn primary big" data-act="enable">Activer les notifications</button>` : ""}
      ${st === "on" ? html`<button class="btn ghost small" data-act="disable">Désactiver sur ce téléphone</button>` : ""}
      ${st === "install-first" ? html`<a class="btn ghost" href="#/install">Voir comment installer l'appli</a>` : ""}
      <form class="stack" data-act="save">
        <fieldset><legend>Jours de rappel</legend><div class="chips">
          ${DAYS.map((d, i) => html`<label class="chip"><input type="checkbox" name="day" value="${i}" ${days.includes(i) ? "checked" : ""}><span>${d}</span></label>`)}</div></fieldset>
        <label class="field"><span>Heure du rappel</span><input type="time" name="time" value="${p.reminderTime || s.reminderTime}" required></label>
        <fieldset><legend>Je veux être prévenu·e pour</legend>
          ${TYPES.map(([k, t, d]) => html`<label class="toggle"><input type="checkbox" name="n_${k}" ${notify[k] === false ? "" : "checked"}>
            <span><b>${t}</b>${d ? html`<small class="muted">${d}</small>` : ""}</span></label>`)}</fieldset>
        <button class="btn primary" type="submit">Enregistrer</button>
      </form></main>`;
  },
  on: {
    async enable(btn) {
      busy(btn, true);
      try { await enablePush(); toast("Notifications activées."); refresh(); }
      catch (e) { toast(e.message, "error"); } finally { busy(btn, false); }
    },
    async disable() { try { await disablePush(); refresh(); } catch (e) { toast(e.message, "error"); } },
    async save(form) {
      const fd = new FormData(form);
      const prefs = { reminderDays: fd.getAll("day").map(Number), reminderTime: fd.get("time"), notify: Object.fromEntries(TYPES.map(([k]) => [k, fd.has(`n_${k}`)])) };
      try { await pb.update("users", me().id, { prefs }); await load(); toast("Réglages enregistrés."); }
      catch (e) { toast(e.message, "error"); }
    }
  }
};
