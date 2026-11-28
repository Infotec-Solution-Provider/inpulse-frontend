import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const origin = "https://crm.example";
function worker(windows = []) {
  const handlers = {};
  const displayed = [];
  const opened = [];
  const self = {
    addEventListener: (type, handler) => { handlers[type] = handler; },
    registration: { scope: origin + "/nova/nunes/", showNotification: (...args) => displayed.push(args) },
    clients: { matchAll: async () => windows, openWindow: url => opened.push(url) },
  };
  vm.runInNewContext(readFileSync(new URL("../public/nunes/sw.js", import.meta.url), "utf8"), { self, URL });
  return { displayed, opened, emit(type, event) {
    let pending;
    handlers[type]({ ...event, waitUntil: result => { pending = result; } });
    return pending;
  } };
}

test("receives production messages without exposing their text or trusting a destination", async () => {
  const sw = worker();
  await sw.emit("push", { data: { json: () => ({
    event: "new_message", body: "private customer text", tag: "chat-8", url: "/nova/odim",
  }) } });
  const [[title, options]] = sw.displayed;
  assert.equal(title, "Nova mensagem");
  assert.equal(options.tag, "chat-8");
  assert.doesNotMatch(options.body, /private customer text/);
  await sw.emit("notificationclick", { notification: { close() {} } });
  assert.deepEqual(sw.opened, [origin + "/nova/nunes"]);
});

test("focuses only the Nunes inbox even with other tenant windows open", async () => {
  const focused = [];
  const windows = ["/nova/nunes-extra", "/nova/odim", "/nova/nunes"].map(path => ({
    url: origin + path, focus: () => focused.push(path),
  }));
  const sw = worker(windows);
  await sw.emit("notificationclick", { notification: { close() {} } });
  assert.deepEqual(focused, ["/nova/nunes"]);
  assert.deepEqual(sw.opened, []);
});
