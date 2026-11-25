import { expect, test } from "@playwright/test";

test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });

function channel() {
  const now = new Date().toISOString();
  return {
    id: 1,
    name: "Canal de atendimento",
    phone: "5511900000000",
    stability: "ATTENTION",
    stabilityReason: "2 envios sem confirmação nos últimos 15 minutos.",
    disconnections24h: 8,
    connectedUptimeSeconds: 7200,
    snapshot: {
      state: "CONNECTED",
      lastObservedAt: now,
      lastConnectedAt: now,
      lastDisconnectedAt: null,
      processStartedAt: now,
    },
    functionalHealth: {
      completedAt: now,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      latencyMs: 1200,
      dispatchStatus: "PASSED",
      officialReceiveStatus: "PASSED",
      responseDispatchStatus: "PASSED",
      receiveStatus: "PASSED",
    },
    messageHealth: {
      windowMinutes: 15,
      observedAt: now,
      dataStatus: "COMPLETE",
      sendFailed: 0,
      sendTechnicalFailed: 0,
      sendMessageFailed: 0,
      sendUnclassifiedFailed: 0,
      sendUnknown: 2,
      sendDelayed: 0,
      receiveFailed: 0,
      receiveDelayed: 0,
      oldestSendPendingAt: null,
      oldestReceivePendingAt: null,
    },
    events: [],
  };
}

for (const width of [1440, 390]) {
  test(`shows real-message health and functional checks at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/api/whatsapp/session-monitor/**", (route) =>
      route.fulfill({ json: route.request().url().endsWith("/1") ? channel() : [channel()] }),
    );
    await page.goto("/tests/channels/index.html");
    await expect(page.getByText("2 envios sem confirmação nos últimos 15 minutos.")).toBeVisible();
    await expect(page.getByText(/Teste aprovado/)).toBeVisible();
    await page
      .getByRole("button", { name: "Saúde do canal e histórico de 24 horas", exact: true })
      .click();
    const modal = page.locator(".MuiModal-root");
    await expect(modal.getByText("Healthcheck funcional")).toBeVisible();
    await expect(modal.getByText("Recebimento na sessão")).toBeVisible();
    await expect(modal.getByText("Envios sem confirmação", { exact: true })).toBeVisible();
    await expect(modal.getByText(/Mensagens · últimos 15 minutos/)).toBeVisible();
    await page.screenshot({ path: info.outputPath("channel-health.png"), fullPage: true });
    await modal.getByRole("button", { name: "Fechar" }).click();
    expect(errors).toEqual([]);
  });
}

test("shows unavailable data without presenting zero failures", async ({ page }) => {
  const item = {
    ...channel(),
    messageHealth: null,
    functionalHealth: null,
    stabilityReason: "Não foi possível consultar a saúde das mensagens.",
  };
  await page.route("**/api/whatsapp/session-monitor/**", (route) =>
    route.fulfill({ json: route.request().url().endsWith("/1") ? item : [item] }),
  );
  await page.goto("/tests/channels/index.html");
  await expect(page.getByText(/Sem teste/)).toBeVisible();
  await page
    .getByRole("button", { name: "Saúde do canal e histórico de 24 horas", exact: true })
    .click();
  await expect(page.getByText("Dados de mensagens indisponíveis.")).toBeVisible();
  await expect(page.getByText("Falhas técnicas de envio", { exact: true })).toHaveCount(0);
});

test("creates and disables whatsmeow support using the channel topology", async ({ page }) => {
  const requests: Array<{ path: string; data: unknown }> = [];
  const primary = { sessionId: "primary-1", library: "ZAPO", enabled: true, monitorRole: "PRIMARY", available: true, connectionState: "CONNECTED" };
  const shadow = { sessionId: "shadow-1", library: "WHATSMEOW", enabled: true, monitorRole: "SHADOW", available: false, enrollmentPending: true, canPromote: false };
  const group = { groupId: "group-1", expectedPhone: "5511900000000", inboundDeliveryEnabled: false };
  const topology = { group, primarySessionId: primary.sessionId, availableLibraries: ["BAILEYS", "WHATSMEOW"] };
  await page.route("**/api/whatsapp/session-monitor/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/topology")) return route.fulfill({ json: { ...topology, sessions: [primary] } });
    if (path.includes("/topology/")) {
      requests.push({ path, data: request.postDataJSON() });
      const enabled = path.endsWith("/shadows");
      return route.fulfill({ json: { ...topology, sessions: [primary, { ...shadow, enabled }] } });
    }
    return route.fulfill({ json: [channel()] });
  });

  await page.goto("/tests/channels/index.html");
  await page.getByRole("button", { name: "Gerenciar sessões do canal" }).click();
  await page.getByRole("combobox", { name: "Biblioteca" }).click();
  await page.getByRole("option", { name: "whatsmeow" }).click();
  await page.getByRole("button", { name: "Adicionar sessão de apoio" }).click();
  await expect(page.getByText("Aguardando autenticação")).toBeVisible();
  await expect(page.getByRole("button", { name: "Tornar principal" })).toHaveCount(0);
  await page.getByRole("button", { name: "Desativar apoio" }).click();
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.getByText("Desativada", { exact: true })).toBeVisible();
  expect(requests).toEqual([
    { path: "/api/whatsapp/session-monitor/clients/1/topology/shadows", data: { library: "WHATSMEOW" } },
    { path: "/api/whatsapp/session-monitor/clients/1/topology/sessions/shadow-1/disable", data: null },
  ]);
});

test("hides WhatsApp call actions for conversations outside the pilot", async ({ page }) => {
  await page.route("**/api/whatsapp/chats/4/calls?*", route => route.fulfill({ json: { available: false, calls: [], media: [], cursor: 0 } }));
  await page.goto("/tests/channels/index.html?calls");
  await expect(page.getByRole("button", { name: /Chamadas pelo WhatsApp/ })).toHaveCount(0);
});

test("confirms canonical shadow delivery and preserves the mode on conflict", async ({ page }) => {
  const primary = { sessionId: "primary-1", library: "ZAPO", enabled: true, monitorRole: "PRIMARY", available: true, connectionState: "CONNECTED" };
  const topology = { group: { groupId: "group-1", expectedPhone: "5511900000000", inboundDeliveryEnabled: false }, primarySessionId: primary.sessionId, availableLibraries: [], sessions: [primary] };
  let attempts = 0;
  await page.route("**/api/whatsapp/session-monitor/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/topology")) return route.fulfill({ json: topology });
    if (path.endsWith("/topology/delivery")) {
      expect(request.method()).toBe("PUT");
      expect(request.postDataJSON()).toEqual({ enabled: true, expectedPrimarySessionId: "primary-1" });
      attempts += 1;
      if (attempts === 1) return route.fulfill({ status: 409, json: { message: "Autentique uma sessão de apoio para habilitar a entrega." } });
      return route.fulfill({ json: { ...topology, group: { ...topology.group, inboundDeliveryEnabled: true } } });
    }
    return route.fulfill({ json: [channel()] });
  });
  await page.goto("/tests/channels/index.html");
  await page.getByRole("button", { name: "Gerenciar sessões do canal" }).click();
  const compare = page.getByRole("button", { name: "Somente comparar" });
  const delivery = page.getByRole("button", { name: "Entregar também pelo shadow" });
  const confirm = page.getByRole("button", { name: "Confirmar modo de recebimento" });
  await expect(compare).toHaveAttribute("aria-pressed", "true");
  await delivery.click();
  expect(attempts).toBe(0);
  await confirm.click();
  await expect(page.getByText("Autentique uma sessão de apoio para habilitar a entrega.")).toBeVisible();
  await expect(compare).toHaveAttribute("aria-pressed", "true");
  await delivery.click();
  await confirm.click();
  await expect(delivery).toHaveAttribute("aria-pressed", "true");
  expect(attempts).toBe(2);
});

test("offers an incoming call and rejects it in the same tab", async ({ page }) => {
  const incoming = { id: "incoming-1", direction: "INCOMING", video: false, state: "incoming_ringing", isOwner: false };
  const ids: string[] = [];
  let rejected = false;
  await page.route("**/api/whatsapp/chats/4/calls**", route => {
    const request = route.request();
    ids.push(request.headers()["x-whatsapp-call-tab"] || "");
    expect(request.headers()["authorization"]).toBe("Bearer test-token");
    if (request.method() === "POST") {
      expect(new URL(request.url()).pathname).toBe("/api/whatsapp/chats/4/calls/incoming-1/reject");
      rejected = true;
      return route.fulfill({ json: { call: { ...incoming, state: "ended" } } });
    }
    return route.fulfill({ json: { available: true, ready: true, canVideo: false, calls: rejected ? [] : [incoming], media: [], cursor: 0 } });
  });
  await page.goto("/tests/channels/index.html?calls");
  await expect(page.getByRole("status").getByText("Chamada recebida · Voz")).toBeVisible();
  await page.getByRole("button", { name: "Rejeitar" }).click();
  await expect(page.getByRole("button", { name: "Ligar por voz" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ligar por vídeo" })).toHaveCount(0);
  expect(ids.length).toBeGreaterThanOrEqual(2);
  expect(new Set(ids).size).toBe(1);
  expect(ids[0]).toMatch(/^[\da-f-]{36}$/);
});

for (const video of [false, true]) {
  test(`starts and stops the ${video ? "video" : "voice"} media host after signaling`, async ({ page }) => {
    const outgoing = { id: "outgoing-1", direction: "OUTGOING", video, state: "active", isOwner: true };
    let call: typeof outgoing | null = null;
    let mediaEvent: unknown;
    await page.route("**/api/whatsapp/chats/4/calls**", route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path.endsWith("/start")) {
        expect(request.postDataJSON()).toEqual({ video });
        call = outgoing;
        return route.fulfill({ json: { call } });
      }
      if (path.endsWith("/media")) {
        mediaEvent = JSON.parse(request.postDataJSON().event);
        return route.fulfill({ json: {} });
      }
      if (path.endsWith("/end")) {
        call = null;
        return route.fulfill({ json: { call: { ...outgoing, state: "ended" } } });
      }
      return route.fulfill({ json: { available: true, ready: true, canVideo: video, calls: call ? [call] : [], media: [], cursor: 0 } });
    });
    await page.goto("/tests/channels/index.html?calls");
    await page.getByRole("button", { name: /Chamadas pelo WhatsApp/ }).click();
    await page.getByRole("button", { name: video ? "Ligar por vídeo" : "Ligar por voz" }).click();
    await expect.poll(() => mediaEvent).not.toBeUndefined();
    await expect(page.getByRole("button", { name: "Encerrar chamada" })).toBeEnabled();
    if (video) await expect(page.getByLabel("Preview da sua câmera")).toBeVisible();
    await page.getByRole("button", { name: "Encerrar chamada" }).click();
    await expect(page.getByRole("button", { name: "Ligar por voz" })).toBeEnabled();
  });
}

test("consults the call state after an ambiguous start without starting another call", async ({ page }) => {
  let starts = 0;
  await page.route("**/api/whatsapp/chats/4/calls**", route => {
    const request = route.request();
    if (new URL(request.url()).pathname.endsWith("/start")) {
      starts += 1;
      return route.fulfill({ status: 503, json: {} });
    }
    const calls = starts ? [{ id: "started-on-host", direction: "OUTGOING", video: false, state: "active", isOwner: true }] : [];
    return route.fulfill({ json: { available: true, ready: true, canVideo: false, calls, media: [], cursor: 0 } });
  });
  await page.goto("/tests/channels/index.html?calls");
  await page.getByRole("button", { name: /Chamadas pelo WhatsApp/ }).click();
  await page.getByRole("button", { name: "Ligar por voz" }).click();
  await expect(page.getByText(/Não foi possível confirmar a chamada/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Encerrar chamada" })).toBeVisible();
  await expect(page.getByText(/A chamada está aberta sem mídia nesta aba/)).toBeVisible();
  expect(starts).toBe(1);
});
