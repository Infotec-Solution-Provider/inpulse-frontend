import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { disableNunesPush, enableNunesPush, nunesPushEnabled } from "./nunes-device-push";

vi.mock("./push-notifications", () => ({
  toPayload: (sub: { toJSON(): unknown }) => sub.toJSON(),
  urlBase64ToUint8Array: () => new Uint8Array([1]),
}));
const owner = new Map<string, string>();
const sub = { endpoint: "https://fcm.googleapis.com/wp/test", options: { applicationServerKey: new Uint8Array([1]).buffer },
  toJSON: () => ({ endpoint: "https://fcm.googleapis.com/wp/test" }), unsubscribe: vi.fn() };
const scope = (process.env.NEXT_PUBLIC_FRONTEND_BASE_PATH || "") + "/nunes/";
const worker = { active: { state: "activated" }, scope: "https://crm.example" + scope, getNotifications: async () => [],
  pushManager: { getSubscription: vi.fn(), subscribe: vi.fn() } };
const sw = { getRegistration: vi.fn(), register: vi.fn() };
const api = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  owner.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => owner.get(k), setItem: (k: string,v: string) => owner.set(k,v),
    removeItem: (k: string) => owner.delete(k) });
  vi.stubGlobal("location", { origin: "https://crm.example" });
  vi.stubGlobal("navigator", { serviceWorker: sw });
  vi.stubGlobal("Notification", { requestPermission: async () => "granted" });
  vi.stubGlobal("window", { isSecureContext: true, PushManager: {}, Notification: {} });
  vi.stubGlobal("fetch", api);
  sw.register.mockResolvedValue(worker);
  sw.getRegistration.mockResolvedValue(worker);
  worker.pushManager.getSubscription.mockResolvedValue(null);
  worker.pushManager.subscribe.mockResolvedValue(sub);
  sub.unsubscribe.mockResolvedValue(true);
  api.mockResolvedValue({ ok: true, json: async () => ({ data: { publicKey: "test" } }) });
});
afterEach(() => vi.unstubAllGlobals());

it("registers the tenant worker and removes only the signed-in operator's device", async () => {
  await enableNunesPush(7, "operator-token", () => true);
  expect(sw.register).toHaveBeenCalledWith(scope + "sw.js", { scope, updateViaCache: "none" });
  expect(api.mock.calls[1]?.[0]).toMatch(/\/7\/push-subscriptions$/);
  worker.pushManager.getSubscription.mockResolvedValue(sub);
  expect(await nunesPushEnabled(7)).toBe(true);
  await disableNunesPush(8, "another-token");
  expect(sub.unsubscribe).not.toHaveBeenCalled();
  await disableNunesPush(7, "operator-token");
  expect(sub.unsubscribe).toHaveBeenCalledOnce();
  expect(api.mock.calls[2]?.[1]?.method).toBe("DELETE");
  expect(await nunesPushEnabled(7)).toBe(false);
});

it("undoes a subscription when its authenticated registration fails", async () => {
  api.mockResolvedValueOnce({ ok: true, json: async () => ({ data: { publicKey: "test" } }) }).mockResolvedValueOnce({ ok: false });
  await expect(enableNunesPush(7, "operator-token", () => true)).rejects.toThrow();
  expect(sub.unsubscribe).toHaveBeenCalledOnce();
  expect(owner.size).toBe(0);
});

it("explains when the provider refuses the browser subscription and clears the device", async () => {
  api.mockResolvedValueOnce({ ok: true, json: async () => ({ data: { publicKey: "test" } }) })
    .mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ message: "invalid push subscription" }) });
  await expect(enableNunesPush(7, "operator-token", () => true)).rejects.toThrow("recusou a inscrição deste navegador");
  expect(sub.unsubscribe).toHaveBeenCalledOnce();
  expect(owner.size).toBe(0);
});

it("never mistakes the shared root worker for a Nunes device", async () => {
  owner.set("@inpulse/nunes/push-owner", "7");
  sw.getRegistration.mockResolvedValue({ ...worker, scope: "https://crm.example/" });
  expect(await nunesPushEnabled(7)).toBe(false);
  await disableNunesPush(7);
  expect(worker.pushManager.getSubscription).not.toHaveBeenCalled();
});
