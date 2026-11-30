// Service d'envoi Web Push (RFC 8030 / 8291 / 8292), sans dépendance : Node 18+ suffit.
// PocketBase lui transmet les abonnements et le message ; il chiffre, signe (VAPID) et envoie.
//   node push/server.js            démarre le service sur 127.0.0.1:8091 (variables VAPID_* requises)
//   node push/server.js --keys     génère une paire de clés VAPID
const crypto = require("node:crypto");
const http = require("node:http");

const b64u = (buf) => Buffer.from(buf).toString("base64url");
const unb64u = (s) => Buffer.from(s, "base64url");

function generateKeys() {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  return { publicKey: b64u(ecdh.getPublicKey()), privateKey: b64u(ecdh.getPrivateKey()) };
}

/** Chiffrement aes128gcm du message pour un abonnement (RFC 8291). `local` et `salt` : pour les tests. */
function encrypt(plaintext, { p256dh, auth }, local, salt = crypto.randomBytes(16)) {
  const uaPublic = unb64u(p256dh), authSecret = unb64u(auth);
  const ecdh = crypto.createECDH("prime256v1");
  if (local) ecdh.setPrivateKey(unb64u(local)); else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", shared, authSecret, keyInfo, 32));
  const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(plaintext), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, body]);
}

/** En-tête Authorization VAPID (JWT ES256) pour l'origine du service push. */
function vapidAuth(endpoint, { publicKey, privateKey, subject }, now = Date.now()) {
  const pub = unb64u(publicKey);
  const key = crypto.createPrivateKey({
    format: "jwk",
    key: { kty: "EC", crv: "P-256", d: privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }
  });
  const head = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claims = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject }));
  const sig = crypto.sign("sha256", Buffer.from(`${head}.${claims}`), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${publicKey}`;
}

/** Envoie un message à plusieurs abonnements ; renvoie les abonnements expirés à supprimer. */
async function sendAll(subs, payload, vapid) {
  const data = JSON.stringify(payload), gone = [];
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      const res = await fetch(s.endpoint, {
        method: "POST",
        headers: {
          TTL: "86400", Urgency: "normal", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
          Authorization: vapidAuth(s.endpoint, vapid), ...(payload.tag ? { Topic: payload.tag.replace(/[^\w-]/g, "").slice(0, 32) } : {})
        },
        body: encrypt(data, s.keys)
      });
      if (res.status === 404 || res.status === 410) gone.push(s.endpoint);
      else if (res.ok) sent++;
      else console.warn("push refusé", res.status, await res.text().catch(() => ""));
    } catch (e) { console.warn("push impossible", e.message); }
  }));
  return { sent, gone };
}

if (require.main === module) {
  if (process.argv.includes("--keys")) {
    const k = generateKeys();
    console.log(`VAPID_PUBLIC=${k.publicKey}\nVAPID_PRIVATE=${k.privateKey}`);
    process.exit(0);
  }
  const vapid = { publicKey: process.env.VAPID_PUBLIC, privateKey: process.env.VAPID_PRIVATE, subject: process.env.VAPID_SUBJECT || "mailto:admin@example.com" };
  if (!vapid.publicKey || !vapid.privateKey) { console.error("VAPID_PUBLIC et VAPID_PRIVATE manquantes (node push/server.js --keys)."); process.exit(1); }
  const port = +process.env.PUSH_PORT || 8091;
  http.createServer(async (req, res) => {
    if (req.method !== "POST" || req.url !== "/send") { res.writeHead(404); return res.end(); }
    let raw = "";
    for await (const c of req) raw += c;
    try {
      const { subs, payload } = JSON.parse(raw);
      const out = await sendAll(subs || [], payload || {}, vapid);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(out));
    } catch (e) {
      res.writeHead(400); res.end(JSON.stringify({ error: e.message }));
    }
  }).listen(port, process.env.PUSH_HOST || "127.0.0.1", () => console.log(`Service push sur le port ${port}`));
}

module.exports = { generateKeys, encrypt, vapidAuth, sendAll };
