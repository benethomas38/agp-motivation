// Abonnement aux notifications push (Web Push, clés VAPID du serveur).
import { pb } from "./pb.js";

const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

/** État lisible : "unsupported" | "install-first" | "denied" | "on" | "off" */
export async function pushState() {
  if (ios && !standalone()) return "install-first";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await ready().catch(() => null);
  if (!reg) return "unsupported";
  return (await reg.pushManager.getSubscription()) && Notification.permission === "granted" ? "on" : "off";
}

/** Service worker prêt, ou erreur au bout de 4 s (sinon un SW absent bloquerait l'écran). */
const ready = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error("Service worker indisponible.")), 4000))]);

const toKey = (b64) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4)), (c) => c.charCodeAt(0));

/** À appeler depuis un geste de l'utilisateur (obligatoire sur iPhone). */
export async function enablePush() {
  if (await Notification.requestPermission() !== "granted") throw new Error("Notifications refusées. Tu peux les réactiver dans les réglages du téléphone.");
  const { key } = await pb.send("/api/agp/push/key");
  if (!key) throw new Error("Le serveur n'a pas encore de clés de notification (voir docs/VPS.md).");
  const reg = await ready();
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(key) });
  const { endpoint, keys } = sub.toJSON();
  await pb.create("push_subs", { user: pb.user.id, endpoint, keys, ua: navigator.userAgent.slice(0, 300) });
}

export async function disablePush() {
  const reg = await ready(), sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  const mine = await pb.list("push_subs", { filter: pb.f("endpoint = {:e}", { e: sub.endpoint }) });
  await Promise.all(mine.map((s) => pb.remove("push_subs", s.id)));
  await sub.unsubscribe();
}
