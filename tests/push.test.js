// Service push : chiffrement RFC 8291 (vecteur officiel + déchiffrement indépendant) et signature VAPID.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { generateKeys, encrypt, vapidAuth } = require("../push/server.js");

/** Déchiffrement côté navigateur, écrit indépendamment à partir de la RFC 8291. */
function decrypt(body, uaPrivate, uaPublic, auth) {
  const salt = body.subarray(0, 16), idlen = body[20], asPublic = body.subarray(21, 21 + idlen);
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.setPrivateKey(Buffer.from(uaPrivate, "base64url"));
  const shared = ecdh.computeSecret(asPublic);
  const prkKey = crypto.createHmac("sha256", Buffer.from(auth, "base64url")).update(shared).digest();
  const ikm = crypto.createHmac("sha256", prkKey)
    .update(Buffer.concat([Buffer.from("WebPush: info\0"), Buffer.from(uaPublic, "base64url"), asPublic, Buffer.from([1])])).digest();
  const prk = crypto.createHmac("sha256", salt).update(ikm).digest();
  const expand = (info, n) => crypto.createHmac("sha256", prk).update(Buffer.concat([Buffer.from(info), Buffer.from([1])])).digest().subarray(0, n);
  const d = crypto.createDecipheriv("aes-128-gcm", expand("Content-Encoding: aes128gcm\0", 16), expand("Content-Encoding: nonce\0", 12));
  const ct = body.subarray(21 + idlen);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  return plain.subarray(0, plain.lastIndexOf(2)).toString();
}

test("vecteur d'exemple de la RFC 8291 (annexe A)", () => {
  const body = encrypt("When I grow up, I want to be a watermelon", {
    p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
    auth: "BTBZMqHH6r4Tts7J_aSIgg"
  }, "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", Buffer.from("DGv6ra1nlYgDCS1FRnbzlw", "base64url"));
  assert.equal(body.toString("base64url"),
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
});

test("aller-retour : un navigateur abonné relit le message", () => {
  const ua = generateKeys(), auth = crypto.randomBytes(16).toString("base64url");
  const msg = JSON.stringify({ title: "AGP Motivation", body: "Mehdi a validé une séance 💪" });
  const body = encrypt(msg, { p256dh: ua.publicKey, auth });
  assert.equal(decrypt(body, ua.privateKey, ua.publicKey, auth), msg);
});

test("VAPID : JWT ES256 vérifiable avec la clé publique, audience = origine", () => {
  const k = generateKeys();
  const h = vapidAuth("https://web.push.apple.com/abc/def", { ...k, subject: "mailto:a@b.fr" }, 1_800_000_000_000);
  const [, jwt, key] = h.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(key, k.publicKey);
  const [head, claims, sig] = jwt.split(".");
  const pub = Buffer.from(k.publicKey, "base64url");
  const pubKey = crypto.createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") } });
  assert.ok(crypto.verify("sha256", Buffer.from(`${head}.${claims}`), { key: pubKey, dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "base64url")));
  const c = JSON.parse(Buffer.from(claims, "base64url"));
  assert.equal(c.aud, "https://web.push.apple.com");
  assert.equal(c.sub, "mailto:a@b.fr");
  assert.equal(c.exp, 1_800_000_000 + 12 * 3600);
});
