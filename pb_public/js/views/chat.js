// Chat de groupe en temps réel.
import { pb } from "../pb.js";
import { html, str, fmt, avatar, toast, $ } from "../ui.js";
import { me, user, onRealtime } from "../store.js";

const SEEN = "agp.chatSeen";
let messages = [], active = false;

/** Pastille « non lu » dans la barre d'onglets. */
export function unread() {
  const last = messages.at(-1);
  return !!last && last.user !== me()?.id && last.created > (localStorage.getItem(SEEN) || "");
}
export async function preloadChat() {
  messages = (await pb.list("messages", { sort: "-created", perPage: 1 })).reverse();
}
const markSeen = () => { const last = messages.at(-1); if (last) localStorage.setItem(SEEN, last.created); };

function bubble(m, prev) {
  const mine = m.user === me().id, cont = prev && prev.user === m.user && (new Date(m.created.replace(" ", "T")) - new Date(prev.created.replace(" ", "T"))) < 5 * 60000;
  return html`<div class="msg ${mine ? "mine" : ""} ${cont ? "cont" : ""}">
    ${!mine && !cont ? avatar(user(m.user), "xs") : html`<span class="avatar-gap"></span>`}
    <div class="bubble">${!mine && !cont ? html`<b>${user(m.user)?.name || "?"}</b>` : ""}<p>${m.text}</p>
      <small>${fmt.time(m.created)}</small></div></div>`;
}
const list = () => html`${messages.map((m, i) => bubble(m, messages[i - 1]))}`;
const scrollDown = () => requestAnimationFrame(() => scrollTo(0, document.body.scrollHeight));

onRealtime((col, action, rec) => {
  if (col !== "messages") return;
  if (action === "create" && !messages.some((m) => m.id === rec.id)) messages.push(rec);
  if (action === "delete") messages = messages.filter((m) => m.id !== rec.id);
  const box = $("#chat-list");
  if (active && box) { box.innerHTML = str(list()); markSeen(); scrollDown(); }
  document.querySelector(".tabbar [href='#/chat']")?.classList.toggle("dot", !active && unread());
});

export default {
  nav: "chat",
  async render() {
    messages = (await pb.list("messages", { sort: "-created", perPage: 150 })).reverse();
    return html`<main class="page chat">
      <header class="page-head"><h1>Chat</h1></header>
      <div id="chat-list" class="chat-list" aria-live="polite">${messages.length ? list() : html`<p class="empty">Lance la discussion : un mot pour motiver la troupe ?</p>`}</div>
      <form class="chat-form" data-act="send">
        <textarea name="text" rows="1" maxlength="1000" placeholder="Message" aria-label="Message" required></textarea>
        <button class="btn primary" type="submit" aria-label="Envoyer">Envoyer</button>
      </form></main>`;
  },
  mount(root) {
    active = true;
    markSeen();
    scrollDown();
    const ta = root.querySelector("textarea");
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && matchMedia("(pointer: fine)").matches) { e.preventDefault(); ta.form.requestSubmit(); } });
    addEventListener("hashchange", () => { active = false; }, { once: true });
  },
  on: {
    async send(form) {
      const ta = form.text, text = ta.value.trim();
      if (!text) return;
      ta.value = "";
      try { const m = await pb.create("messages", { user: me().id, text }); if (!messages.some((x) => x.id === m.id)) messages.push(m); $("#chat-list").innerHTML = str(list()); markSeen(); scrollDown(); }
      catch (e) { ta.value = text; toast(e.message, "error"); }
    }
  }
};
