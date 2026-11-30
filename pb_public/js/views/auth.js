// Connexion, inscription, mot de passe oublié, nouveau mot de passe.
import { pb } from "../pb.js";
import { html, raw, toast, busy } from "../ui.js";
import { go, start } from "../app.js";

const shell = (title, sub, body, foot) => html`
  <main class="auth">
    <div class="auth-brand"><span class="logo" aria-hidden="true"></span><h1>AGP Motivation</h1></div>
    <h2>${title}</h2>
    ${sub ? html`<p class="muted">${sub}</p>` : ""}
    ${body}
    <p class="auth-foot">${foot}</p>
  </main>`;

const field = (name, label, type = "text", extra = "") =>
  html`<label class="field"><span>${label}</span><input name="${name}" type="${type}" ${raw(extra)} required></label>`;

async function submit(form, fn) {
  const btn = form.querySelector("button[type=submit]");
  busy(btn, true);
  try { await fn(Object.fromEntries(new FormData(form))); }
  catch (e) { toast(e.message, "error"); }
  finally { busy(btn, false); }
}

export const login = {
  public: true,
  render: () => shell("Connexion", "On s'entraîne ensemble, on progresse chacun.", html`
    <form data-act="login" class="stack">
      ${field("email", "E-mail", "email", 'autocomplete="email"')}
      ${field("password", "Mot de passe", "password", 'autocomplete="current-password"')}
      <button class="btn primary" type="submit">Me connecter</button>
      <a class="link" href="#/forgot">Mot de passe oublié ?</a>
    </form>`, html`Pas encore de compte ? <a href="#/register">Créer mon compte</a>`),
  on: {
    login: (form) => submit(form, async (d) => { await pb.login(d.email.trim(), d.password); await start(); go("/"); })
  }
};

export const register = {
  public: true,
  render: () => shell("Créer mon compte", "Le code d'invitation t'est donné par l'admin du groupe.", html`
    <form data-act="register" class="stack">
      ${field("name", "Prénom ou surnom", "text", 'autocomplete="nickname" maxlength="30"')}
      ${field("email", "E-mail", "email", 'autocomplete="email"')}
      ${field("password", "Mot de passe (8 caractères minimum)", "password", 'autocomplete="new-password" minlength="8"')}
      <label class="field"><span>Code d'invitation</span><input name="invite" autocomplete="off"></label>
      <button class="btn primary" type="submit">Créer mon compte</button>
    </form>`, html`Déjà inscrit ? <a href="#/login">Me connecter</a>`),
  on: {
    register: (form) => submit(form, async (d) => {
      await pb.create("users", { name: d.name.trim(), email: d.email.trim(), password: d.password, passwordConfirm: d.password, invite: d.invite.trim() });
      await pb.login(d.email.trim(), d.password);
      await start();
      go("/install");
    })
  }
};

export const forgot = {
  public: true,
  render: () => shell("Mot de passe oublié", "Tu vas recevoir un lien par e-mail pour en choisir un nouveau.", html`
    <form data-act="forgot" class="stack">
      ${field("email", "E-mail", "email", 'autocomplete="email"')}
      <button class="btn primary" type="submit">Envoyer le lien</button>
    </form>`, html`<a href="#/login">Retour à la connexion</a>`),
  on: {
    forgot: (form) => submit(form, async (d) => {
      await pb.requestReset(d.email.trim());
      toast("Lien envoyé. Pense à regarder dans les spams.");
      go("/login");
    })
  }
};

export const reset = {
  public: true,
  render: ({ token }) => shell("Nouveau mot de passe", "", html`
    <form data-act="reset" class="stack" data-token="${token}">
      ${field("password", "Nouveau mot de passe", "password", 'autocomplete="new-password" minlength="8"')}
      <button class="btn primary" type="submit">Enregistrer le mot de passe</button>
    </form>`, html`<a href="#/login">Retour à la connexion</a>`),
  on: {
    reset: (form) => submit(form, async (d) => {
      await pb.confirmReset(form.dataset.token, d.password);
      toast("Mot de passe enregistré. Tu peux te connecter.");
      go("/login");
    })
  }
};
