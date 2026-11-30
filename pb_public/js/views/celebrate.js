// Le moment "nuage de magnésie" : gain d'XP animé, et montée de niveau le cas échéant.
import { html, str } from "../ui.js";
import { level } from "../store.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

export function celebrate(beforeXp, afterXp, session, badges = []) {
  const a = level(beforeXp), b = level(afterXp), up = b.level > a.level, gain = afterXp - beforeXp;
  const prs = (session.records || []).filter((r) => r.beaten), d = session.xpDetail || {};
  const el = document.createElement("div");
  el.className = `celebrate ${up ? "level-up" : ""}`;
  el.innerHTML = str(html`
    <div class="chalk" aria-hidden="true">${Array.from({ length: calm ? 0 : 28 }, () => html`<i style="--dx:${rnd(-160, 160)}px;--dy:${rnd(-190, 60)}px;--s:${rnd(6, 26)}px;--d:${rnd(0, 180)}ms"></i>`)}</div>
    <div class="celebrate-card" role="status">
      ${up ? html`<p class="lvl-label">Niveau supérieur</p><p class="lvl-big">${b.level}</p><p class="lvl-title">${b.title}</p>`
        : html`<p class="gain"><span data-count="${gain}">+${calm ? gain : 0}</span><small> XP</small></p>`}
      ${!session.counted ? html`<p class="muted">Séance enregistrée, hors quota du jour.</p>` : ""}
      ${prs.length ? html`<p class="pr-line">Record battu : ${prs.map((p) => p.name).join(", ")}</p>` : ""}
      ${d.surprise ? html`<p class="bonus-line">Bonus surprise : +${d.surprise} XP</p>` : ""}
      ${d.comeback ? html`<p class="bonus-line">Content de te revoir : +${d.comeback} XP de retour</p>` : ""}
      ${badges.map((b) => html`<p class="badge-won">${b.icon} Badge débloqué : <b>${b.name}</b></p>`)}
      <div class="bar"><i style="width:${up ? 0 : a.pct * 100}%"></i></div>
      <p class="muted small">${b.into} / ${b.need} XP vers le niveau ${b.level + 1}</p>
      <button class="btn primary" data-act="closeCelebrate">Continuer</button>
    </div>`);
  document.body.append(el);
  el.querySelector("[data-act=closeCelebrate]").addEventListener("click", () => el.remove());
  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.classList.add("in");
    el.querySelector(".bar i").style.width = `${b.pct * 100}%`;
    const n = el.querySelector("[data-count]");
    if (n && !calm) countUp(n, gain);
  }));
}

function countUp(node, to) {
  const t0 = performance.now(), dur = 900;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    node.textContent = `+${Math.round(to * (1 - Math.pow(1 - k, 3)))}`;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const rnd = (a, b) => Math.round(a + Math.random() * (b - a));
