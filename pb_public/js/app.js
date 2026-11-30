// Routeur, navigation, délégation d'événements et démarrage.
import { pb } from "./pb.js";
import { html, str, toast, closeSheet } from "./ui.js";
import { state, load, live, onChange } from "./store.js";
import * as auth from "./views/auth.js";
import group from "./views/group.js";
import log from "./views/log.js";
import session from "./views/session.js";
import profile from "./views/profile.js";
import admin from "./views/admin.js";
import install, { standalone } from "./views/install.js";
import chat, { unread, preloadChat } from "./views/chat.js";
import challenges from "./views/challenges.js";
import stats from "./views/stats.js";
import notifs from "./views/notifs.js";

const routes = [
  ["/login", auth.login], ["/register", auth.register], ["/forgot", auth.forgot], ["/reset/:token", auth.reset],
  ["/", group], ["/log", log], ["/s/:id", session], ["/u/:id", profile], ["/me", profile], ["/admin", admin], ["/install", install],
  ["/chat", chat], ["/defis", challenges], ["/defis/:id", challenges], ["/stats/:id", stats], ["/notifs", notifs]
];
const root = document.getElementById("app");
let view = null, params = {}, seq = 0;

export const go = (path) => { if (location.hash === `#${path}`) render(); else location.hash = path; };
export const refresh = () => render(true);

function match(path) {
  for (const [pattern, v] of routes) {
    const keys = [], re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), "([^/]+)"))}$`);
    const m = path.match(re);
    if (m) return [v, Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]))];
  }
  return [group, {}];
}

const nav = (active) => html`
  <nav class="tabbar" aria-label="Navigation">
    <a href="#/" aria-current="${active === "group"}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V9m5.3 10V5m5.4 14v-7M20 19v-4"/></svg>Groupe</a>
    <a href="#/defis" aria-current="${active === "defis"}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20 19 6m-4-1h4v4M5 4l5 5m4 4 5 5m-4 1h4v-4"/></svg>Défis</a>
    <a href="#/log" class="tab-main" aria-current="${active === "log"}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Séance</a>
    <a href="#/chat" class="${active !== "chat" && unread() ? "dot" : ""}" aria-current="${active === "chat"}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>Chat</a>
    <a href="#/me" aria-current="${active === "me"}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-5 8-5s6.5 1 8 5"/></svg>Profil</a>
  </nav>`;

async function render(keepScroll) {
  const path = location.hash.slice(1) || "/";
  const [v, p] = match(path);
  if (!v.public && !pb.token) return go("/login");
  if (v.public && pb.token && !path.startsWith("/reset")) return go("/");
  const id = ++seq, y = scrollY;
  closeSheet();
  try {
    const out = await v.render(p);
    if (id !== seq) return; // un autre écran a été demandé entre-temps
    view = v; params = p;
    root.innerHTML = str(out) + (v.public ? "" : str(nav(v.nav)));
    v.mount?.(root, p);
    scrollTo(0, keepScroll ? y : 0);
  } catch (e) {
    if (id !== seq) return;
    root.innerHTML = str(html`<main class="page"><p class="empty">${e.offline || !state.ready ? "Pas de connexion et cet écran n'a pas encore été chargé. Réessaie quand le réseau revient." : e.message}</p>
      <a class="btn ghost" href="#/">Retour au groupe</a></main>`) + str(nav());
  }
}

// Délégation : data-act sur un bouton (clic) ou un formulaire (envoi) appelle view.on[nom](élément, événement).
const dispatch = (el, ev) => {
  const name = el.dataset.act;
  if (name === "closeSheet") return closeSheet();
  const fn = view?.on?.[name];
  if (fn) { ev.preventDefault(); fn.call(view, el, ev, params); }
};
document.addEventListener("click", (ev) => {
  const el = ev.target.closest("[data-act]");
  if (el && el.tagName !== "FORM") dispatch(el, ev);
});
document.addEventListener("submit", (ev) => { if (ev.target.dataset.act) dispatch(ev.target, ev); });
addEventListener("hashchange", () => render());

/** Après connexion : profil à jour, données, temps réel. Hors ligne, on garde la session locale. */
export async function start() {
  try { await pb.refresh(); } catch (e) { if (!e.offline) throw e; }
  await Promise.all([load(), preloadChat().catch(() => {})]);
  live();
}

onChange(() => { if (view?.live && !document.querySelector(".sheet-wrap")) render(true); });

(async function boot() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  if (pb.token) {
    try { await start(); }
    catch (e) { toast(e.message, "error"); }
    if (!standalone() && !localStorage.getItem("spot.installSeen")) {
      localStorage.setItem("spot.installSeen", "1");
      if (!location.hash || location.hash === "#/") location.hash = "/install";
    }
  }
  document.body.classList.remove("loading");
  render();
})();
