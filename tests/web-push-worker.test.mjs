import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const workerSource = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const origin = "https://crm.example";

function loadWorker(windows = []) {
  const listeners = new Map();
  const shown = [];
  const opened = [];
  runInNewContext(workerSource, {
    URL,
    self: {
      location: { origin },
      addEventListener: (name, listener) => listeners.set(name, listener),
      registration: { showNotification: async (title, options) => shown.push({ title, options }) },
      clients: { matchAll: async () => windows, openWindow: async (url) => opened.push(url) },
    },
  });
  const emit = async (name, event) => {
    let pending;
    listeners.get(name)({ ...event, waitUntil: (promise) => { pending = promise; } });
    assert.ok(pending, "worker keeps the event alive");
    await pending;
  };
  return { shown, opened, emit };
}

test("shows and opens an assigned conversation with no CRM window", async () => {
  const { shown, opened, emit } = loadWorker();
  await emit("push", {
    data: { json: () => ({ title: "Nova mensagem", url: "/tenant?pushChat=42", tag: "whatsapp:tenant:42" }) },
  });
  assert.equal(shown[0].title, "Nova mensagem");
  assert.equal(shown[0].options.tag, "whatsapp:tenant:42");
  let closed = false;
  await emit("notificationclick", {
    notification: { data: shown[0].options.data, close() { closed = true; } },
  });
  assert.equal(closed, true);
  assert.deepEqual(opened, [origin + "/tenant?pushChat=42"]);
});

test("reuses the matching CRM tab and keeps its frontend path", async () => {
  const calls = [];
  const { emit, opened } = loadWorker([
    { url: origin + "/other", navigate: async () => assert.fail("must leave another tenant's tab alone") },
    {
      url: origin + "/nova/tenant/reports",
      async navigate(url) {
        calls.push(url);
        return { async focus() { calls.push("focus"); } };
      },
    },
  ]);
  await emit("notificationclick", {
    notification: { data: { url: "/tenant?pushChat=42" }, close() {} },
  });
  assert.deepEqual(calls, [origin + "/nova/tenant?pushChat=42", "focus"]);
  assert.deepEqual(opened, []);
});

test("displays a generic notification for unreadable payloads and blocks cross-origin clicks", async () => {
  const { shown, opened, emit } = loadWorker();
  await emit("push", { data: { json() { throw new Error("invalid JSON"); } } });
  assert.equal(shown[0].title, "InPulse");
  await emit("notificationclick", {
    notification: { data: { url: "//other.example/tenant" }, close() {} },
  });
  assert.deepEqual(opened, [origin + "/"]);
});
