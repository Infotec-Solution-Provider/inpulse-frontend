import usersService, { type PushSubscriptionPayload } from "@/lib/services/users.service";
import type { CrmRequestContext } from "@/lib/sdk-local/crm-request-context";

const DEVICE_SUBSCRIPTION = "@inpulse/push-device";

export interface PushAccount {
  instance: string;
  userId: number;
}

interface PushSession extends PushAccount, CrmRequestContext {}

interface DeviceSubscription {
  account: PushAccount;
  endpoint: string;
}

export interface DevicePushSettings {
  publicKey: string | null;
  registration: ServiceWorkerRegistration;
  subscription: PushSubscription | null;
}

function usesSameAccount(left: PushAccount, right: PushAccount) {
  return left.instance === right.instance && left.userId === right.userId;
}

function readDeviceSubscription(): DeviceSubscription | null {
  try {
    return JSON.parse(localStorage.getItem(DEVICE_SUBSCRIPTION) || "null") as DeviceSubscription | null;
  } catch {
    return null;
  }
}

export function isDevicePushEnabled(account: PushAccount) {
  const device = readDeviceSubscription();
  return !!device && usesSameAccount(device.account, account) &&
    "Notification" in window && Notification.permission === "granted";
}

export async function isDevicePushRegistered(account: PushAccount) {
  const device = readDeviceSubscription();
  if (!device || !usesSameAccount(device.account, account) || !supportsDevicePush() ||
      Notification.permission !== "granted") return false;

  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  return subscription?.endpoint === device.endpoint;
}

export function supportsDevicePush() {
  return window.isSecureContext && "serviceWorker" in navigator &&
    "PushManager" in window && "Notification" in window;
}

function decodeKey(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(window.atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")), (char) =>
    char.charCodeAt(0),
  );
}

function toPayload(subscription: PushSubscription): PushSubscriptionPayload {
  const { keys } = subscription.toJSON();
  if (!keys?.auth || !keys.p256dh) throw new Error("Assinatura de notificações inválida.");

  return {
    endpoint: subscription.endpoint,
    expirationTime: subscription.expirationTime,
    keys: { auth: keys.auth, p256dh: keys.p256dh },
  };
}

export async function getDevicePushSettings(session: PushSession): Promise<DevicePushSettings> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  if (!registration?.active) {
    throw new Error("O serviço de notificações está iniciando. Reabra as configurações em instantes.");
  }
  const [subscription, publicKey] = await Promise.all([
    registration.pushManager.getSubscription(),
    usersService.getPushVapidPublicKey(session).catch(() => null),
  ]);
  return { publicKey, registration, subscription };
}

export async function subscribeToPushNotifications(
  session: PushSession,
  settings: DevicePushSettings,
  isCurrent: () => boolean,
): Promise<PushSubscription> {
  if (!settings.publicKey) throw new Error("As notificações push ainda não foram configuradas no servidor.");

  const applicationServerKey = decodeKey(settings.publicKey);
  const device = readDeviceSubscription();
  let subscription = settings.subscription;
  if (subscription) {
    const subscriptionKey = new Uint8Array(subscription.options.applicationServerKey ?? new ArrayBuffer(0));
    const sameKey = subscriptionKey.length === applicationServerKey.length &&
      subscriptionKey.every((value, index) => value === applicationServerKey[index]);
    if (!sameKey || !device || !usesSameAccount(device.account, session) ||
        subscription.endpoint !== device.endpoint) {
      await subscription.unsubscribe();
      subscription = null;
    }
  }

  try {
    subscription ??= await settings.registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    });
  } catch (error) {
    if (Notification.permission !== "granted") {
      throw new Error("Permita notificações para o CRM nas configurações do navegador ou do aparelho.");
    }
    throw error;
  }

  const { endpoint } = subscription;
  const account = { instance: session.instance, userId: session.userId };
  try {
    if (!isCurrent()) throw new Error("A sessão mudou. Abra as configurações novamente.");
    await usersService.upsertPushSubscription(session.userId, toPayload(subscription), session);
    if (!isCurrent()) throw new Error("A sessão mudou. Abra as configurações novamente.");
    localStorage.setItem(DEVICE_SUBSCRIPTION, JSON.stringify({ account, endpoint }));
    return subscription;
  } catch (error) {
    if (device?.endpoint !== endpoint || !isCurrent()) {
      await subscription.unsubscribe().catch(() => undefined);
      await usersService.removePushSubscription(session.userId, endpoint, session).catch(() => undefined);
    }
    throw error;
  }
}

export async function unsubscribeFromPushNotifications(session: PushSession): Promise<void> {
  const device = readDeviceSubscription();
  if (device && !usesSameAccount(device.account, session)) return;
  if (!("serviceWorker" in navigator)) return;

  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager?.getSubscription();
  const endpoint = device?.endpoint ?? subscription?.endpoint;
  if (!endpoint) return;
  const removedFromBrowser = subscription?.endpoint === endpoint
    ? await subscription.unsubscribe().catch(() => false)
    : true;
  try {
    await usersService.removePushSubscription(session.userId, endpoint, session);
  } catch (error) {
    if (!removedFromBrowser) throw error;
  }
  if (readDeviceSubscription()?.endpoint === device?.endpoint) {
    localStorage.removeItem(DEVICE_SUBSCRIPTION);
  }
}

export async function clearDevicePushForAnotherAccount(account: PushAccount) {
  const device = readDeviceSubscription();
  if (!device || usesSameAccount(device.account, account)) return;

  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager?.getSubscription();
  if (subscription?.endpoint === device.endpoint) await subscription.unsubscribe();
  localStorage.removeItem(DEVICE_SUBSCRIPTION);
}

export function getPushChatId(query: string): number | null {
  const value = new URLSearchParams(query).get("pushChat");
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}
