import { toPayload, urlBase64ToUint8Array } from "./push-notifications";

const scope = (process.env.NEXT_PUBLIC_FRONTEND_BASE_PATH || "") + "/nunes/";
const ownerKey = "@inpulse/nunes/push-owner";
const usersUrl = process.env.NEXT_PUBLIC_USERS_URL || "http://localhost:8001";

async function registration() {
  if (!("serviceWorker" in navigator)) return undefined;
  const worker = await navigator.serviceWorker.getRegistration(scope);
  return worker?.scope === new URL(scope, location.origin).href ? worker : undefined;
}

export async function nunesPushEnabled(userId: number) {
  if (localStorage.getItem(ownerKey) !== String(userId)) return false;
  return Boolean(await (await registration())?.pushManager?.getSubscription());
}

async function activate(worker: ServiceWorkerRegistration) {
  if (worker.active?.state === "activated") return;
  const candidate = worker.installing || worker.waiting || worker.active;
  if (!candidate) throw new Error("Não foi possível iniciar o serviço de notificações.");
  await new Promise<void>((resolve, reject) => {
    const changed = () => {
      if (candidate.state !== "activated" && candidate.state !== "redundant") return;
      candidate.removeEventListener("statechange", changed);
      if (candidate.state === "activated") resolve();
      else reject(new Error("O serviço de notificações não iniciou."));
    };
    candidate.addEventListener("statechange", changed);
    changed();
  });
}

async function callUsers(path: string, token: string, method = "GET", body?: unknown) {
  const response = await fetch(usersUrl + "/api/users/" + path, {
    method,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    if (response.status === 400 && method === "POST") {
      const reason = await response.json().catch(() => null);
      if (reason?.message === "invalid push subscription") {
        throw new Error("O servidor recusou a inscrição deste navegador. Abra o CRM diretamente no Chrome, Edge, Firefox ou pelo ícone na Tela de Início do iPhone e tente novamente.");
      }
    }
    throw new Error("Não foi possível atualizar as notificações no servidor.");
  }
  return response;
}

async function updateDevice(action: () => Promise<void>): Promise<void> {
  if (navigator.locks) await navigator.locks.request(ownerKey, action);
  else await action();
}

export async function enableNunesPush(userId: number, token: string, isCurrent: () => boolean) {
  if (!window.isSecureContext || !("PushManager" in window) || !("Notification" in window) ||
      !("serviceWorker" in navigator)) throw new Error("Este navegador não oferece notificações push.");
  if (await Notification.requestPermission() !== "granted") throw new Error("Permita notificações neste navegador.");
  return updateDevice(() => registerDevice(userId, token, isCurrent));
}

async function registerDevice(userId: number, token: string, isCurrent: () => boolean) {
  const keyResponse = await callUsers("push/vapid-public-key", token);
  const key = (await keyResponse.json()).data?.publicKey;
  if (!key) throw new Error("O servidor ainda não configurou o envio de notificações.");
  const publicKey = urlBase64ToUint8Array(key);
  const worker = await navigator.serviceWorker.register(scope + "sw.js", { scope, updateViaCache: "none" });
  await activate(worker);
  let sub = await worker.pushManager.getSubscription();
  if (sub) {
    const previousKey = new Uint8Array(sub.options.applicationServerKey || new ArrayBuffer(0));
    const sameKey = publicKey.length === previousKey.length && publicKey.every((v, i) => v === previousKey[i]);
    if (!sameKey || localStorage.getItem(ownerKey) !== String(userId)) {
      if (!await sub.unsubscribe()) throw new Error("Não foi possível trocar a inscrição deste aparelho.");
      sub = null;
    }
  }
  if (!isCurrent()) throw new Error("A sessão mudou. Abra as preferências novamente.");
  sub ??= await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
  try {
    await callUsers(userId + "/push-subscriptions", token, "POST", toPayload(sub));
    if (!isCurrent()) throw new Error("A sessão mudou. Abra as preferências novamente.");
    localStorage.setItem(ownerKey, String(userId));
  } catch (error) {
    await sub.unsubscribe();
    localStorage.removeItem(ownerKey);
    throw error;
  }
}

export function disableNunesPush(userId: number, token?: string) {
  return updateDevice(() => removeDevice(userId, token));
}

async function removeDevice(userId: number, token?: string) {
  if (localStorage.getItem(ownerKey) !== String(userId)) return;
  const worker = await registration();
  const sub = await worker?.pushManager?.getSubscription();
  if (sub && !await sub.unsubscribe()) throw new Error("Não foi possível desativar a inscrição neste aparelho.");
  localStorage.removeItem(ownerKey);
  for (const item of await worker?.getNotifications() || []) item.close();
  if (sub && token) await callUsers(userId + "/push-subscriptions", token, "DELETE", { endpoint: sub.endpoint });
}

export async function releasePreviousNunesDevice(userId: number) {
  const owner = localStorage.getItem(ownerKey);
  if (owner && owner !== String(userId)) await disableNunesPush(Number(owner));
}
