// Guide d'installation de la PWA, propre à iPhone et à Android.
import { html, toast, busy } from "../ui.js";
import { refresh } from "../app.js";
import { pushState, enablePush } from "../push.js";

const ua = navigator.userAgent;
const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const android = /Android/.test(ua);
export const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

let prompt = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); prompt = e; });

const IOS = [
  ["Ouvre AGP Motivation dans Safari", "L'installation ne marche que depuis Safari (iOS 16.4 ou plus récent)."],
  ["Touche le bouton Partager", "Le carré avec une flèche vers le haut, en bas de l'écran (en haut sur iPad)."],
  ["Choisis « Sur l'écran d'accueil »", "Fais défiler la liste si besoin, puis touche Ajouter."],
  ["Ouvre AGP Motivation depuis l'icône", "L'appli s'ouvre en plein écran, comme une vraie appli."]
];
const ANDROID = [
  ["Ouvre AGP Motivation dans Chrome", "Samsung Internet et Firefox marchent aussi, avec des menus un peu différents."],
  ["Touche Installer", "Avec le bouton ci-dessous, ou dans le menu ⋮ de Chrome : « Installer l'application »."],
  ["Confirme", "L'icône AGP apparaît sur ton écran d'accueil et dans le tiroir d'applis."]
];

const steps = (list) => html`<ol class="steps">${list.map(([t, d]) => html`<li><strong>${t}</strong><span class="muted">${d}</span></li>`)}</ol>`;

export default {
  nav: "me",
  async render() {
    const done = standalone(), push = await pushState().catch(() => "unsupported");
    return html`
      <main class="page install">
        <header class="page-head"><h1>Installer AGP Motivation</h1>
          <p class="muted">${done ? "C'est fait : AGP Motivation tourne déjà comme une appli sur ce téléphone." : "Deux minutes pour l'avoir sur ton écran d'accueil, en plein écran."}</p></header>
        ${!done ? html`
          ${ios || !android ? html`<section><h2>iPhone et iPad</h2>${steps(IOS)}</section>` : ""}
          ${android || !ios ? html`<section><h2>Android</h2>${steps(ANDROID)}
            <button class="btn primary" data-act="install">Installer AGP Motivation</button></section>` : ""}` : ""}
        <section><h2>Notifications</h2>
          <p class="muted">Rappels de séance, séances des potes, messages, défis : rien à manquer.</p>
          ${push === "on" ? html`<p class="banner ok">Notifications actives sur ce téléphone.</p>`
            : push === "off" ? html`<button class="btn primary" data-act="push">Activer les notifications</button>`
            : push === "install-first" ? html`<p class="muted">Sur iPhone : installe d'abord l'appli (étapes ci-dessus), ouvre-la depuis l'icône, puis reviens ici pour activer les notifications.</p>`
            : html`<p class="muted">Notifications bloquées ou non gérées par ce navigateur : vérifie les réglages du téléphone.</p>`}
          <a class="link" href="#/notifs">Choisir mes rappels</a></section>
        <a class="btn ghost" href="#/">${done ? "Retour au groupe" : "Plus tard, aller au groupe"}</a>
      </main>`;
  },
  on: {
    async push(btn) {
      busy(btn, true);
      try { await enablePush(); toast("Notifications activées."); refresh(); } catch (e) { toast(e.message, "error"); } finally { busy(btn, false); }
    },
    async install() {
      if (!prompt) return toast("Utilise le menu ⋮ de Chrome, puis « Installer l'application ».");
      prompt.prompt();
      await prompt.userChoice;
      prompt = null;
    }
  }
};
