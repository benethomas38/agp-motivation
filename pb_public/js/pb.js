// Client PocketBase minimal (REST + temps réel SSE), sans dépendance.
const KEY = "spot.auth";
const saved = JSON.parse(localStorage.getItem(KEY) || "null");

export const pb = {
  token: saved?.token || "",
  user: saved?.user || null,

  save(token, user) {
    Object.assign(this, { token, user });
    localStorage.setItem(KEY, JSON.stringify({ token, user }));
  },
  logout() {
    this.token = ""; this.user = null; localStorage.removeItem(KEY); this.realtime?.close();
    self.caches?.delete("spot-data"); // pas de données d'un autre compte hors ligne
  },

  async send(path, { method = "GET", body, query } = {}) {
    const url = new URL(path, location.origin);
    for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== "") url.searchParams.set(k, v);
    const headers = {};
    if (this.token) headers.Authorization = this.token;
    if (body && !(body instanceof FormData)) { headers["Content-Type"] = "application/json"; body = JSON.stringify(body); }
    let res;
    try { res = await fetch(url, { method, headers, body }); }
    catch { throw Object.assign(new Error("Pas de connexion. Réessaie quand le réseau revient."), { offline: true }); }
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status === 401 && this.token) { this.logout(); location.hash = "#/login"; }
      const fields = Object.values(data?.data || {}).map((f) => f.message).filter(Boolean);
      throw Object.assign(new Error(fields[0] || data?.message || `Erreur ${res.status}`), { status: res.status, data });
    }
    return data;
  },

  /** Filtre avec paramètres échappés : f("user = {:u}", { u: id }) */
  f: (filter, params = {}) => filter.replace(/\{:(\w+)\}/g, (_, k) => JSON.stringify(String(params[k]))),

  async list(col, { filter, sort, expand, perPage = 500, page = 1 } = {}) {
    const res = await this.send(`/api/collections/${col}/records`, { query: { filter, sort, expand, perPage, page, skipTotal: 1 } });
    return res.items;
  },
  get: (col, id, expand) => pb.send(`/api/collections/${col}/records/${id}`, { query: { expand } }),
  create: (col, body) => pb.send(`/api/collections/${col}/records`, { method: "POST", body }),
  update: (col, id, body) => pb.send(`/api/collections/${col}/records/${id}`, { method: "PATCH", body }),
  remove: (col, id) => pb.send(`/api/collections/${col}/records/${id}`, { method: "DELETE" }),
  fileUrl: (rec, name, thumb) => `/api/files/${rec.collectionName}/${rec.id}/${encodeURIComponent(name)}${thumb ? `?thumb=${thumb}` : ""}`,

  async login(email, password) {
    const r = await this.send("/api/collections/users/auth-with-password", { method: "POST", body: { identity: email, password } });
    this.save(r.token, r.record);
    return r.record;
  },
  async refresh() {
    const r = await this.send("/api/collections/users/auth-refresh", { method: "POST" });
    this.save(r.token, r.record);
    return r.record;
  },
  requestReset: (email) => pb.send("/api/collections/users/request-password-reset", { method: "POST", body: { email } }),
  confirmReset: (token, password) => pb.send("/api/collections/users/confirm-password-reset",
    { method: "POST", body: { token, password, passwordConfirm: password } }),

  /** Abonnement temps réel aux collections ; cb(collection, action, record). Se reconnecte tout seul. */
  subscribe(collections, cb) {
    this.realtime?.close();
    const es = (this.realtime = new EventSource("/api/realtime"));
    es.addEventListener("PB_CONNECT", (e) => {
      const { clientId } = JSON.parse(e.data);
      this.send("/api/realtime", { method: "POST", body: { clientId, subscriptions: collections.map((c) => `${c}/*`) } }).catch(() => {});
    });
    for (const c of collections) es.addEventListener(`${c}/*`, (e) => { const d = JSON.parse(e.data); cb(c, d.action, d.record); });
  }
};
