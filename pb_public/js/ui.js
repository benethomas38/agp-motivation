// Petits outils d'interface : gabarits HTML échappés, formats, toasts, feuilles modales.
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const SAFE = Symbol("safe");
const safe = (s) => ({ [SAFE]: s });
const esc = (v) => (v && v[SAFE] !== undefined ? v[SAFE] : String(v ?? "").replace(/[&<>"']/g, (c) => ESC[c]));
const part = (v) => (Array.isArray(v) ? v.map(part).join("") : v === false || v == null ? "" : esc(v));

/** html`<p>${valeur}</p>` : échappe tout sauf les fragments déjà produits par html``. */
export const html = (strings, ...vals) => safe(strings.reduce((out, s, i) => out + s + (i < vals.length ? part(vals[i]) : ""), ""));
export const raw = safe;
export const str = (frag) => part(frag);

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---------- Formats ----------
const dtf = (o) => new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", ...o });
const fDay = dtf({ weekday: "long", day: "numeric", month: "long" });
const fTime = dtf({ hour: "2-digit", minute: "2-digit" });
const fShort = dtf({ day: "numeric", month: "short" });
const pbDate = (d) => new Date(typeof d === "string" ? d.replace(" ", "T") : d);
export const fmt = {
  day: (d) => fDay.format(pbDate(d)),
  short: (d) => fShort.format(pbDate(d)),
  time: (d) => fTime.format(pbDate(d)),
  when(d) {
    const t = pbDate(d), diff = (Date.now() - t) / 60000;
    if (diff < 1) return "à l'instant";
    if (diff < 60) return `il y a ${Math.round(diff)} min`;
    if (diff < 24 * 60 && t.getDate() === new Date().getDate()) return `aujourd'hui, ${fTime.format(t)}`;
    return `${fDay.format(t)}, ${fTime.format(t)}`;
  },
  n: (x) => new Intl.NumberFormat("fr-FR").format(Math.round(x)),
  mins: (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}` : `${m} min`),
  plural: (n, one, many) => `${n} ${n > 1 ? many : one}`
};

/** Heure réelle d'une séance (doneAt), sinon date de publication (séances d'avant la mise à jour). */
export const doneAt = (s) => s.doneAt || s.created;
/** Vrai si la séance a été publiée nettement après avoir été faite. */
export const late = (s) => !!s.doneAt && (new Date(s.created.replace(" ", "T")) - new Date(s.doneAt.replace(" ", "T"))) > 30 * 60000;

export const initial = (name) => (name || "?").trim().charAt(0).toUpperCase();
export const avatar = (u, cls = "") => html`<span class="avatar ${cls}" style="--h:${hue(u?.id)}">${initial(u?.name)}</span>`;
function hue(id = "") { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }

// ---------- Toasts et feuilles ----------
export function toast(msg, kind = "") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = msg;
  document.body.append(el);
  setTimeout(() => el.classList.add("out"), 2600);
  setTimeout(() => el.remove(), 3000);
}

/** Ouvre une feuille modale ; renvoie l'élément. Fermeture par le fond, le bouton ou Échap. */
export function sheet(content, cls = "") {
  closeSheet();
  const el = document.createElement("div");
  el.className = "sheet-wrap";
  el.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true"><button class="sheet-close" data-act="closeSheet" aria-label="Fermer">×</button>${str(content)}</div>`;
  el.addEventListener("click", (e) => { if (e.target === el) closeSheet(); });
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add("in"));
  return el.querySelector(".sheet");
}
export function closeSheet() { document.querySelector(".sheet-wrap")?.remove(); }
addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });

export const busy = (btn, on) => { if (btn) { btn.disabled = on; btn.classList.toggle("busy", on); } };
