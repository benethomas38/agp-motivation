// Faux PocketBase en mémoire : juste ce qu'utilise pb_hooks/lib/server.js, pour tester sa logique avec Node.
const path = require("node:path");
const defaults = require("../pb_hooks/lib/defaults.js");

let seq = 0;
class Record {
  constructor(col, data) { this.col = col && col.col ? col.col : col; this.data = Object.assign({}, data); this.id = this.data.id || "r" + ++seq; this._orig = null; }
  get(f) { return this.data[f]; }
  set(f, v) { this.data[f] = v; }
  getString(f) { const v = this.data[f]; return v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v); }
  getInt(f) { return Math.trunc(Number(this.data[f]) || 0); }
  getFloat(f) { return Number(this.data[f]) || 0; }
  getBool(f) { return !!this.data[f]; }
  getStringSlice(f) { return [].concat(this.data[f] || []); }
  original() { return this._orig; }
  isNew() { return !this._saved; }
}
class BadRequestError extends Error {}

/** Mini-parseur des filtres utilisés : `a = {:p} && b = false && c != '' && d < {:x} && e >= {:y}` */
function matches(rec, filter, params) {
  return filter.split("&&").every((part) => {
    const m = part.trim().match(/^(\w+)\s*(>=|!=|=|<)\s*(.+)$/);
    let v = m[3].trim();
    if (v.startsWith("{:")) v = params[v.slice(2, -1)];
    else if (v === "true" || v === "false") v = v === "true";
    else v = v.replace(/^'|'$/g, "");
    const cur = m[1] === "id" ? rec.id : rec.data[m[1]] ?? (typeof v === "boolean" ? false : "");
    return m[2] === "=" ? cur === v : m[2] === "!=" ? cur !== v : m[2] === ">=" ? cur >= v : cur < v;
  });
}

function createApp() {
  const db = {};
  ["users", "config", "sessions", "xp_events", "records", "exercises", "session_types", "feed", "messages", "comments", "reactions",
    "user_badges", "goals", "challenges", "challenge_members", "challenge_entries", "duels", "forfeits", "notif_log", "push_subs"].forEach((c) => (db[c] = []));
  for (const k of Object.keys(defaults)) db.config.push(new Record("config", { key: k, value: defaults[k] }));
  const all = (c) => db[c.col || c];
  const app = {
    db,
    findCollectionByNameOrId: (n) => ({ col: n }),
    findAllRecords: (c) => all(c).slice(),
    findRecordsByFilter: (c, f, sort, limit, _o, p) => {
      let out = all(c).filter((r) => matches(r, f, p || {}));
      if (sort === "-created") out = out.slice().reverse();
      return limit ? out.slice(0, limit) : out;
    },
    findFirstRecordByFilter: (c, f, p) => { const r = app.findRecordsByFilter(c, f, "", 0, 0, p)[0]; if (!r) throw new Error("not found"); return r; },
    findRecordById: (c, id) => { const r = all(c).find((x) => x.id === id); if (!r) throw new Error("not found"); return r; },
    countRecords: (c, exp) => all(c).filter((r) => !exp || Object.entries(exp).every(([k, v]) => (r.data[k] ?? (typeof v === "boolean" ? false : "")) === v)).length,
    save: (r) => {
      if (r.col === "notif_log" && db.notif_log.some((x) => x !== r && x.data.key === r.data.key)) throw new Error("unique");
      if (!db[r.col].includes(r)) { r.data.created = r.data.created || new Date().toISOString().replace("T", " "); db[r.col].push(r); }
      r._saved = true;
    },
    delete: (r) => { const l = db[r.col]; if (l.includes(r)) l.splice(l.indexOf(r), 1); }
  };
  return app;
}

const pushes = [];
function install() {
  Object.assign(global, {
    __hooks: path.join(__dirname, "..", "pb_hooks"),
    Record, BadRequestError,
    $dbx: { hashExp: (o) => o },
    $os: { getenv: () => "" },
    // Le service push est simulé : on garde les notifications envoyées
    $http: { send: (req) => { const b = JSON.parse(req.body); pushes.push(b); return { statusCode: 200, json: { sent: b.subs.length, gone: [] } }; } }
  });
  return require("../pb_hooks/lib/server.js");
}

/** Simule un événement de hook ; `next` est appelé comme le ferait PocketBase. */
function event(app, record, extra) {
  return Object.assign({ app, record, next: () => true, hasSuperuserAuth: () => false, requestInfo: () => ({ body: {} }) }, extra);
}

module.exports = { createApp, install, event, Record, BadRequestError, pushes };
