import { expect, test, type Page } from "@playwright/test";

test.use({ launchOptions: { args: [
  "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
  "--autoplay-policy=no-user-gesture-required",
] } });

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

test.beforeEach(async ({page}) => {
  await page.route("**/api/whatsapp/channel-sector-access", route=>route.fulfill({json:{sectors:[{id:1,name:"Suporte técnico"}],channels:{1:[1]}}}));
});

async function openChannelSettings(page: Page) {
  await page.goto("/tests/channels/index.html");
  const settings = page.getByRole("region", { name: "Configurações do canal" });
  await expect(settings).toBeVisible();
  return settings;
}

function sessionFixture() {
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now()+3_600_000).toISOString();
  const principal = {sessionId:"principal",library:"ZAPO",monitorRole:"PRIMARY",monitorGroupId:"grupo",available:true,enabled:true,connectionState:"CONNECTED",stability:"STABLE",stabilityReason:"Recebimento confirmado.",lastObservedAt:now,connectedSince:now,disconnections24h:1,receiveCheck:{status:"PASSED",completedAt:now,expiresAt,latencyMs:1340},events:[{state:"CONNECTED",occurredAt:now,reason:"Evento da principal"}]};
  const shadow = {...principal,sessionId:"apoio",library:"BAILEYS",monitorRole:"SHADOW",connectionState:"DISCONNECTED",stability:"UNSTABLE",stabilityReason:"O apoio perdeu a conexão.",connectedSince:null,disconnections24h:2,receiveCheck:{status:"FAILED",completedAt:now,expiresAt,latencyMs:null},events:[{state:"DISCONNECTED",occurredAt:now,reason:"Evento do apoio"}]};
  return [principal,shadow];
}

for (const width of [1440,390]) {
  test(`shows individual session health, history and channel totals at ${width}px`, async ({page},info)=>{
    await page.setViewportSize({width,height:900});
    const sessions = sessionFixture();
    const item = {...channel(), sessions, sessionId:"principal", monitorGroupId:"grupo"};
    const errors:string[]=[];
    page.on("pageerror",err=>errors.push(err.message));
    await page.route("**/api/whatsapp/session-monitor/**", route=>{
      const path=new URL(route.request().url()).pathname;
      if(path.endsWith("/topology")) return route.fulfill({json:{group:{groupId:"grupo"},primarySessionId:"principal",sessions}});
      return route.fulfill({json:path.endsWith("/1") ? item : [item]});
    });
    await page.goto("/tests/channels/index.html");
    await expect(page.getByText("1 sessão instável")).toBeVisible();
    await expect(page.getByRole("button", { name: "Editar setores de Canal de atendimento" })).toBeVisible();
    const sessionsPanel = page.getByRole("region", { name: "Sessões do canal" });
    await expect(sessionsPanel.getByRole("button", { name: "Gerenciar sessões do canal", exact: true })).toHaveCount(0);
    await expect(sessionsPanel.getByRole("button", { name: "Autenticar grupo", exact: true })).toHaveCount(0);
    await page.getByRole("button",{name:"Ver saúde da sessão Baileys · Apoio"}).click();
    const details=page.getByRole("region",{name:"Saúde da sessão"});
    await expect(details.getByText("O apoio perdeu a conexão.")).toBeVisible();
    await expect(details.getByText("Falhou",{exact:true})).toBeVisible();
    await details.getByRole("tab",{name:"Histórico"}).click();
    await expect(details.getByText("Evento do apoio")).toBeVisible();
    await expect(details.getByText("Evento da principal")).toHaveCount(0);
    await details.getByRole("tab",{name:"Mensagens"}).click();
    await expect(details.getByText("Mensagens do canal",{exact:true})).toBeVisible();
    await expect(details.getByText("Envios sem confirmação")).toBeVisible();
    await details.getByText("Teste funcional do grupo").click();
    await expect(details.getByText("Envio do grupo")).toBeVisible();
    await details.getByRole("tab",{name:"Resumo"}).click();
    await page.mouse.move(0,0);
    await page.screenshot({path:info.outputPath("channel-health.png"),fullPage:false,animations:"disabled"});
    if(width<960) {
      await page.keyboard.press("Escape");
      await expect(page.getByRole("button",{name:"Ver saúde da sessão Baileys · Apoio"})).toBeFocused();
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("keeps unknown sessions and unavailable message data distinct", async ({page})=>{
  const item = {...channel(),sessions:null,messageHealth:null,functionalHealth:null};
  await page.route("**/api/whatsapp/session-monitor/**",route=>{
    const path=new URL(route.request().url()).pathname;
    if (path.endsWith("/topology")) return route.fulfill({status:503});
    return route.fulfill({json:path.endsWith("/1") ? item : [item]});
  });
  await page.goto("/tests/channels/index.html");
  await expect(page.getByRole("button", { name: "Ver dados do canal", exact: true })).toBeVisible();
  const details=page.getByRole("region",{name:"Dados do canal"});
  await expect(details.getByText("Informações das sessões indisponíveis.")).toBeVisible();
  await details.getByRole("tab",{name:"Mensagens"}).click();
  await expect(details.getByText("Dados de mensagens indisponíveis.")).toBeVisible();
  await expect(details.getByText("Falhas técnicas de envio")).toHaveCount(0);
});

test("operates only on the chosen support and excludes it from the summary when off", async ({page})=>{
  const sessions = sessionFixture();
  const writes:string[]=[];
  let enabled=true;
  await page.route("**/api/whatsapp/session-monitor/**",route=>{
    const path=new URL(route.request().url()).pathname;
    if(route.request().method()==="POST"){
      writes.push(path);
      if(path.endsWith("/disable")) enabled=false;
      if(path.endsWith("/enable")) enabled=true;
      return route.fulfill({json:{}});
    }
    const members=sessions.map((member,i)=>i===0 ? member : {...member,enabled,canDisable:enabled,canEnable:!enabled});
    const item={...channel(),sessionId:"principal",monitorGroupId:"grupo",sessions:members};
    if(path.endsWith("/topology")) return route.fulfill({json:{group:{groupId:"grupo"},primarySessionId:"principal",sessions:members}});
    return route.fulfill({json:path.endsWith("/1") ? item : [item]});
  });
  await page.goto("/tests/channels/index.html");
  const action=page.getByRole("button",{name:"Desligar sessão · Baileys · Apoio"});
  await action.click();
  await page.getByRole("button",{name:"Cancelar",exact:true}).click();
  expect(writes).toEqual([]);
  await action.click();
  await page.getByRole("button",{name:"Confirmar",exact:true}).click();
  await expect(page.getByText("Sessão estável",{exact:true})).toBeVisible();
  await expect(page.getByText("Fora da avaliação",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Ligar sessão · Baileys · Apoio"}).click();
  await page.getByRole("button",{name:"Confirmar",exact:true}).click();
  await expect(action).toBeEnabled();
  expect(writes).toEqual(["/api/whatsapp/session-monitor/clients/1/topology/sessions/apoio/disable","/api/whatsapp/session-monitor/clients/1/topology/sessions/apoio/enable"]);
});

test("limits read-only users to session health and the channel totals", async ({ page }) => {
  const sessions = sessionFixture();
  const requests: string[] = [];
  await page.route("**/api/whatsapp/**", route => {
    const path = new URL(route.request().url()).pathname;
    requests.push(path);
    const data = { ...channel(), sessions };
    return route.fulfill({ json:path.endsWith("/1") ? data : [data] });
  });
  await page.goto("/tests/channels/index.html?operator");
  await page.getByRole("button", {name: "Ver saúde da sessão Baileys · Apoio"}).click();
  await expect(page.getByRole("region",{name:"Saúde da sessão"}).getByText("O apoio perdeu a conexão.")).toBeVisible();
  await expect(page.getByRole("button", {name:/Editar setores|Reiniciar sessão|Gerar novo QR|Autenticar apoio por QR/})).toHaveCount(0);
  await expect(page.getByText("Configurações do canal", { exact: true })).toHaveCount(0);
  expect(requests.some(path=>path.includes("/topology") || path.includes("/channel-sector-access"))).toBe(false);
});

test("sends session-specific restart and QR requests only after confirmation",async ({page})=>{
  const sessions = sessionFixture();
  const writes:Array<{path:string;body:unknown}>=[];
  await page.route("**/api/whatsapp/session-monitor/**", route=>{
    const req=route.request();
    const path = new URL(req.url()).pathname;
    if (req.method()==="POST") {writes.push({path,body:req.postDataJSON()}); return route.fulfill({json:{}});}
    if(path.endsWith("/qr")) return route.fulfill({json:{qr:"pareamento-de-teste",expiresAt:new Date(Date.now()+60000).toISOString()}});
    if(path.endsWith("/topology")) return route.fulfill({json:{group:{groupId:"grupo"},primarySessionId:"principal",sessions}});
    const item={...channel(),sessions,sessionId:"principal",monitorGroupId:"grupo"};
    return route.fulfill({json:path.endsWith("/1") ? item : [item]});
  });
  await page.goto("/tests/channels/index.html");
  await page.getByRole("button",{name:"Reiniciar sessão · Baileys · Apoio"}).click();
  await page.getByRole("button",{name:"Confirmar",exact:true}).click();
  await page.getByRole("button",{name:"Gerar novo QR · Zapo · Principal"}).click();
  await page.getByRole("button",{name:"Cancelar",exact:true}).click();
  await page.getByRole("button",{name:"Gerar novo QR · Zapo · Principal"}).click();
  await page.getByRole("button",{name:"Confirmar",exact:true}).click();
  await expect(page.getByLabel("Código QR para conectar a sessão")).toBeVisible();
  expect(writes).toEqual([
    {path:"/api/whatsapp/session-monitor/clients/1/topology/sessions/apoio/restart",body:null},
    {path:"/api/whatsapp/session-monitor/clients/1/topology/sessions/principal/reset-qr",body:{confirm:true}},
  ]);
});

for (const enabled of [true, false]) test(`pairs the selected support while the primary needs authentication (enabled=${enabled})`, async ({ page }) => {
  const [primary, supportMember] = sessionFixture();
  const support = { ...supportMember, enabled, canEnable: true, connectionState: enabled ? "CONNECTED" : null };
  const sessions = [{ ...primary, connectionState: "QR_PENDING" }, support];
  const item = { ...channel(), sessions, sessionId: "principal", monitorGroupId: "grupo" };
  const basePath = "/api/whatsapp/session-monitor/clients/1/auth-batches";
  const batch = {
    id: "batch-1", groupId: "grupo", groupName: "Grupo de atendimento", status: "ACTIVE",
    items: [{ id: 2, sessionId: "apoio", instance: "Apoio de teste", library: "BAILEYS", role: "SHADOW", status: "QR_PENDING" }],
  };
  const writes: Array<{ path: string; body: unknown }> = [];
  await page.route("**/api/whatsapp/session-monitor/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === "POST") writes.push({ path, body: request.postDataJSON() });
    if (path.endsWith("/sessions/apoio/enable")) {
      support.enabled = true;
      return route.fulfill({ json: { sessions } });
    }
    if (path === basePath || path === basePath + "/batch-1") return route.fulfill({ json: batch });
    if (path === basePath + "/batch-1/qr") {
      return route.fulfill({ json: { qr: "pareamento-do-apoio", expiresAt: new Date(Date.now() + 60000).toISOString() } });
    }
    if (path.endsWith("/topology")) return route.fulfill({ json: { group: { groupId: "grupo" }, primarySessionId: "principal", sessions } });
    return route.fulfill({ json: path.endsWith("/1") ? item : [item] });
  });
  await page.goto("/tests/channels/index.html");
  const card = page.getByRole("article", { name: "Baileys · Apoio" });
  const pair = card.getByRole("button", { name: "Autenticar apoio por QR · Baileys · Apoio" });
  await pair.click();
  const confirmation = page.getByRole("dialog", { name: enabled ? "Parear sessão por QR?" : "Ligar apoio e gerar QR?" });
  await confirmation.getByRole("button", { name: "Cancelar" }).click();
  expect(writes).toEqual([]);
  await pair.click();
  const qr = page.waitForResponse(response => new URL(response.url()).pathname === basePath + "/batch-1/qr");
  await confirmation.getByRole("button", { name: "Confirmar" }).click();
  expect((await qr).ok()).toBe(true);
  await expect(page.getByText("Leia o QR de Apoio de teste (SHADOW)")).toBeVisible();
  const enable = { path: "/api/whatsapp/session-monitor/clients/1/topology/sessions/apoio/enable", body: null };
  expect(writes).toEqual([
    ...(enabled ? [] : [enable]),
    { path: basePath, body: { monitorGroupId: "grupo", sessionId: "apoio" } },
  ]);
  await page.getByRole("button", { name: "Cancelar pareamento" }).click();
  await expect(page.getByRole("heading", { name: "Parear sessão" })).toBeHidden();
  expect(writes.at(-1)).toEqual({ path: basePath + "/batch-1/cancel", body: null });
});

test("offers pairing for a pending first primary and allows cancellation without resetting its QR", async ({ page }) => {
  const [primary] = sessionFixture();
  const sessions = [{ ...primary, enrollmentPending: true, available: false, connectionState: "DISCONNECTED" }];
  const item = { ...channel(), sessions, sessionId: primary.sessionId, monitorGroupId: "grupo" };
  const writes: string[] = [];
  await page.route("**/api/whatsapp/session-monitor/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET") writes.push(path);
    if (path.endsWith("/topology")) {
      return route.fulfill({ json: { group: { groupId: "grupo" }, primarySessionId: primary.sessionId, sessions } });
    }
    return route.fulfill({ json: path.endsWith("/1") ? item : [item] });
  });
  await page.goto("/tests/channels/index.html");
  const card = page.getByRole("article", { name: "Zapo · Principal" });
  const pair = card.getByRole("button", { name: "Autenticar principal por QR · Zapo · Principal" });
  await expect(pair).toBeEnabled();
  await expect(card.getByRole("button", { name: /Gerar novo QR/ })).toHaveCount(0);
  await pair.click();
  const confirmation = page.getByRole("dialog", { name: "Parear sessão por QR?" });
  await confirmation.getByRole("button", { name: "Cancelar" }).click();
  await expect(confirmation).toBeHidden();
  expect(writes).toEqual([]);
});

test("adds whatsmeow support from the channel settings and shows it on its own card", async ({ page }) => {
  const requests: Array<{ path: string; data: unknown }> = [];
  const primary = { sessionId: "primary-1", library: "ZAPO", enabled: true, monitorRole: "PRIMARY", available: true, connectionState: "CONNECTED" };
  const shadow = { sessionId: "shadow-1", title: "Apoio comercial", library: "WHATSMEOW", enabled: true, monitorRole: "SHADOW", available: false, enrollmentPending: true, canPromote: false };
  const group = { groupId: "group-1", expectedPhone: "5511900000000", inboundDeliveryEnabled: false };
  const topology = { group, primarySessionId: primary.sessionId, availableLibraries: ["BAILEYS", "WHATSMEOW"] };
  let added = false;
  await page.route("**/api/whatsapp/session-monitor/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/topology")) return route.fulfill({ json: { ...topology, sessions: added ? [primary, shadow] : [primary] } });
    if (path.endsWith("/topology/contact-import")) return route.fulfill({ status: 404 });
    if (path.includes("/topology/")) {
      requests.push({ path, data: request.postDataJSON() });
      added = path.endsWith("/shadows");
      return route.fulfill({ json: { ...topology, sessions: added ? [primary, shadow] : [primary] } });
    }
    return route.fulfill({ json: path.endsWith("/1") ? channel() : [channel()] });
  });

  await openChannelSettings(page);
  await page.getByRole("button", { name: "Novo apoio" }).click();
  await page.getByRole("textbox", { name: "Título da sessão" }).fill(shadow.title);
  await page.getByRole("combobox", { name: "Biblioteca do apoio" }).click();
  await page.getByRole("option", { name: "whatsmeow" }).click();
  await page.getByRole("button", { name: "Adicionar sessão de apoio" }).click();
  const support = page.getByRole("article", { name: "Apoio comercial · Apoio" });
  await expect(support.getByText(/Aguardando autenticação/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Sessão principal" })).toBeDisabled();
  expect(requests).toEqual([
    { path: "/api/whatsapp/session-monitor/clients/1/topology/shadows", data: { library: "WHATSMEOW", title: shadow.title } },
  ]);
  const remove = page.getByRole("button", { name: "Remover apoio " + shadow.title });
  await remove.click();
  await page.getByRole("dialog", { name: "Remover apoio" }).getByRole("button", { name: "Cancelar" }).click();
  expect(requests).toHaveLength(1);
  await remove.click();
  await page.getByRole("button", { name: "Confirmar remoção" }).click();
  await expect(support).toHaveCount(0);
  expect(requests[1]).toEqual({ path: "/api/whatsapp/session-monitor/clients/1/topology/sessions/shadow-1/remove", data: { confirm: true } });
});

test("explains when the selected channel cannot make WhatsApp calls", async ({ page }) => {
  await page.route("**/api/whatsapp/chats/4/calls?*", route => route.fulfill({ json: { available: false, calls: [], media: [], cursor: 0 } }));
  await page.goto("/tests/channels/index.html?calls");
  await page.getByRole("button", { name: /Chamadas pelo WhatsApp/ }).click();
  await expect(page.getByText("Este canal não oferece chamadas pelo WhatsApp.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ligar por voz" })).toBeDisabled();
});

test("shows eligible supports in the primary selector without writing until a choice", async ({ page }) => {
  const [primary, support] = sessionFixture();
  const sessions = [primary, { ...support, connectionState: "CONNECTED", canPromote: true }];
  const item = { ...channel(), sessions, sessionId: primary.sessionId, monitorGroupId: "grupo" };
  const topology = { group: { groupId: "grupo" }, primarySessionId: primary.sessionId, availableLibraries: [], sessions };
  const writes: string[] = [];
  await page.route("**/api/whatsapp/session-monitor/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET") writes.push(path);
    if (path.endsWith("/topology")) return route.fulfill({ json: topology });
    if (path.endsWith("/contact-import")) return route.fulfill({ status: 404 });
    return route.fulfill({ json: path.endsWith("/1") ? item : [item] });
  });
  const settings = await openChannelSettings(page);
  const promote = settings.getByRole("combobox", { name: "Sessão principal" });
  await promote.click();
  await expect(page.getByRole("option", { name: "Baileys" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(promote).toBeEnabled();
  expect(writes).toEqual([]);
});

test("confirms canonical shadow delivery and preserves the mode on conflict", async ({ page }) => {
  const primary = { sessionId: "primary-1", library: "ZAPO", enabled: true, monitorRole: "PRIMARY", available: true, connectionState: "CONNECTED" };
  const topology = { group: { groupId: "group-1", expectedPhone: "5511900000000", inboundDeliveryEnabled: false }, primarySessionId: primary.sessionId, availableLibraries: [], sessions: [primary] };
  let attempts = 0;
  await page.route("**/api/whatsapp/session-monitor/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/topology")) return route.fulfill({ json: { ...topology, group: { ...topology.group, inboundDeliveryEnabled: attempts === 2 } } });
    if (path.endsWith("/topology/delivery")) {
      expect(request.method()).toBe("PUT");
      expect(request.postDataJSON()).toEqual({ enabled: true, expectedPrimarySessionId: "primary-1" });
      attempts += 1;
      if (attempts === 1) return route.fulfill({ status: 409, json: { message: "Autentique uma sessão de apoio para habilitar a entrega." } });
      return route.fulfill({ json: { ...topology, group: { ...topology.group, inboundDeliveryEnabled: true } } });
    }
    return route.fulfill({ json: [channel()] });
  });
  await openChannelSettings(page);
  await expect(page.getByText("Somente a principal", { exact: true })).toBeVisible();
  const edit = page.getByRole("combobox", { name: "Recebimento no CRM" });
  await edit.click();
  expect(attempts).toBe(0);
  await page.getByRole("option", { name: "Principal e apoios" }).click();
  await expect(page.getByText("Autentique uma sessão de apoio para habilitar a entrega.")).toBeVisible();
  await expect(page.getByText("Somente a principal", { exact: true }).first()).toBeVisible();
  await edit.click();
  await page.getByRole("option", { name: "Principal e apoios" }).click();
  await expect(edit).toHaveText("Principal e apoios");
  expect(attempts).toBe(2);
});

const importPath = "/api/whatsapp/session-monitor/clients/1/topology/contact-import";
const importTopology = {
  group: null,
  primarySessionId: "primary-1",
  availableLibraries: [],
  sessions: [{ sessionId: "primary-1", library: "ZAPO", enabled: true, monitorRole: "PRIMARY", available: true, connectionState: "CONNECTED" }],
};
const importRun = {
  id: "import-1",
  createdAt: "2026-12-03T15:00:00.000Z",
  updatedAt: "2026-12-03T15:00:01.000Z",
  totals: { scanned: 21, created: 8, existing: 11, skipped: 2 },
  error: null,
};

test("imports contacts only after confirming and shows the completed totals", async ({ page }) => {
  let posts = 0;
  let finished = false;
  await page.route("**/api/whatsapp/session-monitor/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/topology")) return route.fulfill({ json: importTopology });
    if (path === importPath) {
      if (request.method() === "POST") {
        posts += 1;
        expect(request.postData()).toBeNull();
        return route.fulfill({ status: 202, json: { run: { ...importRun, state: "PENDING" } } });
      }
      const run = posts ? { ...importRun, state: finished ? "COMPLETED" : "RUNNING" } : null;
      return route.fulfill({ json: { available: true, run } });
    }
    return route.fulfill({ json: [channel()] });
  });

  await openChannelSettings(page);
  const panel = page.getByRole("group", { name: "Contatos do WhatsApp" });
  const start = panel.getByRole("button", { name: "Importar contatos do WhatsApp" });
  await start.click();
  await panel.getByRole("button", { name: "Cancelar" }).click();
  expect(posts).toBe(0);
  await start.click();
  await panel.getByRole("button", { name: "Confirmar importação" }).click();
  await expect(panel.getByRole("status")).toContainText("Em andamento");
  await expect(start).toBeDisabled();
  finished = true;
  await expect(panel.getByRole("status")).toContainText("Concluída");
  for (const [label, value] of Object.entries({ Verificados: 21, Cadastrados: 8, "Já existentes": 11, Ignorados: 2 })) {
    await expect(panel.getByText(label, { exact: true }).locator("..").locator("dd")).toHaveText(String(value));
  }
  expect(posts).toBe(1);
});

test("retries a failed import only on request and reads the result of an unconfirmed submission", async ({ page }) => {
  let posts = 0;
  let successfulReads = 0;
  await page.route("**/api/whatsapp/session-monitor/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/topology")) return route.fulfill({ json: importTopology });
    if (path === importPath) {
      if (request.method() === "POST") {
        posts += 1;
        return route.fulfill({ status: 503, json: { message: "Operação sem confirmação" } });
      }
      if (posts) successfulReads += 1;
      const run = posts
        ? { ...importRun, id: "import-2", state: "COMPLETED" }
        : { ...importRun, state: "FAILED", error: "A sessão do WhatsApp ficou indisponível durante a importação." };
      return route.fulfill({ json: { available: true, run } });
    }
    return route.fulfill({ json: [channel()] });
  });

  await openChannelSettings(page);
  const panel = page.getByRole("group", { name: "Contatos do WhatsApp" });
  await expect(panel.getByRole("status")).toContainText("Falhou");
  await expect(panel.getByText("A sessão do WhatsApp ficou indisponível durante a importação.")).toBeVisible();
  await panel.getByRole("button", { name: "Tentar importação novamente" }).click();
  expect(posts).toBe(0);
  await panel.getByRole("button", { name: "Confirmar importação" }).click();
  await expect(panel.getByRole("status")).toContainText("Concluída");
  await expect(panel.getByText("Não foi possível confirmar a solicitação.", { exact: false })).toHaveCount(0);
  expect(posts).toBe(1);
  expect(successfulReads).toBe(1);
});

for (const unsupportedStatus of [200, 404]) {
  test(`keeps channel management available when contact import is unsupported (${unsupportedStatus})`, async ({ page }) => {
    await page.route("**/api/whatsapp/session-monitor/**", route => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/topology")) return route.fulfill({ json: importTopology });
      if (path === importPath) return route.fulfill({ status: unsupportedStatus, json: { available: false, run: null } });
      return route.fulfill({ json: [channel()] });
    });
    const contacted = page.waitForResponse(response => new URL(response.url()).pathname === importPath);
    await openChannelSettings(page);
    expect((await contacted).status()).toBe(unsupportedStatus);
    await expect(page.getByRole("button", { name: "Importar contatos do WhatsApp" })).toHaveCount(0);
    await page.getByRole("button", { name: "Vincular número" }).click();
    await expect(page.getByRole("button", { name: "Criar grupo" })).toBeVisible();
  });
}

const toneState = (page: Page) => page.evaluate(() => {
  const audio = document.querySelector<HTMLAudioElement>("audio[hidden]");
  return audio?.srcObject ? (audio.paused ? "paused" : "playing") : "off";
});

test("offers an incoming call and rejects it in the same tab", async ({ page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    let blocked = false;
    HTMLMediaElement.prototype.play = function () {
      if (!blocked && this instanceof HTMLAudioElement && this.srcObject instanceof MediaStream) {
        blocked = true;
        return Promise.reject(new DOMException("Toque bloqueado na simulação", "NotAllowedError"));
      }
      return play.call(this);
    };
  });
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
  const activateSound = page.getByRole("button", { name: "Ativar som", exact: true });
  await expect(activateSound).toBeVisible();
  await activateSound.click();
  await expect.poll(() => toneState(page)).toBe("playing");
  await page.getByRole("button", { name: "Rejeitar" }).click();
  await expect(page.getByRole("button", { name: "Ligar por voz" })).toBeVisible();
  await expect.poll(() => toneState(page)).toBe("off");
  await expect(page.getByRole("button", { name: "Ligar por vídeo" })).toHaveCount(0);
  expect(ids.length).toBeGreaterThanOrEqual(2);
  expect(new Set(ids).size).toBe(1);
  expect(ids[0]).toMatch(/^[\da-f-]{36}$/);
});

for (const video of [false, true]) {
  test(`controls and releases ${video ? "video" : "voice"} tracks in the browser media host`, async ({ page }) => {
    const outgoing = { id: "outgoing-1", direction: "OUTGOING", video, state: "active", isOwner: true };
    let call: typeof outgoing | null = null;
    let mediaEvent: unknown;
    let starts = 0;
    let ends = 0;
    await page.addInitScript(() => {
      const getUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async constraints => {
        const stream = await getUserMedia(constraints);
        Reflect.set(window, "whatsappTestStream", stream);
        return stream;
      };
    });
    const trackState = (kind: "audio" | "video") => page.evaluate(kind => {
      const stream = Reflect.get(window, "whatsappTestStream") as MediaStream | undefined;
      const track = stream?.getTracks().find(track => track.kind === kind);
      return track ? { enabled: track.enabled, state: track.readyState } : null;
    }, kind);
    await page.route("**/api/whatsapp/chats/4/calls**", route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path.endsWith("/start")) {
        expect(request.postDataJSON()).toEqual({ video });
        starts += 1;
        call = { ...outgoing, id: `outgoing-${starts}`, state: "ringing" };
        return route.fulfill({ json: { call } });
      }
      if (path.endsWith("/media")) {
        mediaEvent = JSON.parse(request.postDataJSON().event);
        return route.fulfill({ json: {} });
      }
      if (path.endsWith("/end")) {
        ends += 1;
        const ended = { ...call, state: "ended" };
        call = null;
        return route.fulfill({ json: { call: ended } });
      }
      return route.fulfill({ json: { available: true, ready: true, canVideo: video, calls: call ? [call] : [], media: [], cursor: 0 } });
    });
    await page.goto("/tests/channels/index.html?calls");
    const trigger = page.getByRole("button", { name: "Chamadas pelo WhatsApp: Contato de teste", exact: true });
    await expect(trigger.getByTestId("WhatsAppIcon")).toBeVisible();
    await expect(trigger).toHaveAttribute("data-action-tone", "success");
    await expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await trigger.click();
    const start = page.getByRole("button", { name: video ? "Ligar por vídeo" : "Ligar por voz" });
    const microphone = page.getByRole("button", { name: "Microfone", exact: true });
    const camera = page.getByRole("button", { name: "Câmera", exact: true });
    const end = page.getByRole("button", { name: "Encerrar chamada" });
    await start.click();
    await expect.poll(() => toneState(page)).toBe("playing");
    call = { ...outgoing, id: `outgoing-${starts}` };
    await expect.poll(() => toneState(page)).toBe("off");
    await expect.poll(() => mediaEvent).not.toBeUndefined();
    await expect(end).toBeEnabled();
    await expect(microphone).toHaveAttribute("aria-pressed", "true");
    await microphone.click();
    await expect(microphone).toHaveAttribute("aria-pressed", "false");
    expect(await trackState("audio")).toEqual({ enabled: false, state: "live" });
    await microphone.click();
    expect(await trackState("audio")).toEqual({ enabled: true, state: "live" });
    if (video) {
      const preview = page.getByLabel("Preview da sua câmera");
      await expect(preview).toBeVisible();
      await expect(camera).toHaveAttribute("aria-pressed", "true");
      await camera.click();
      await expect(camera).toHaveAttribute("aria-pressed", "false");
      await expect(preview).toBeHidden();
      expect(await trackState("video")).toEqual({ enabled: false, state: "live" });
      expect(await trackState("audio")).toEqual({ enabled: true, state: "live" });
      await camera.click();
      await expect(preview).toBeVisible();
      expect(await trackState("video")).toEqual({ enabled: true, state: "live" });
      await camera.click();
    } else {
      await expect(camera).toHaveCount(0);
    }
    await microphone.click();
    expect({ starts, ends }).toEqual({ starts: 1, ends: 0 });
    await end.click();
    await expect(start).toBeEnabled();
    await expect(microphone).toHaveCount(0);
    expect((await trackState("audio"))?.state).toBe("ended");

    await start.click();
    await expect(microphone).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => toneState(page)).toBe("playing");
    if (video) await expect(camera).toHaveAttribute("aria-pressed", "true");
    await end.click();
    await expect(page.getByRole("button", { name: "Ligar por voz" })).toBeEnabled();
    await expect.poll(() => toneState(page)).toBe("off");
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

test("rings outside the conversation and clears the alert for the second tab once answered", async ({ page }) => {
  const incoming = { id: "shared-incoming", direction: "INCOMING", video: false, state: "incoming_ringing" };
  let owner = "";
  let ended = false;
  await page.context().route("**/api/whatsapp/calls/incoming", route => route.fulfill({ json: {
    offers: owner ? [] : [{ id: incoming.id, clientId: 23, chatId: 4, name: "Contato compartilhado", video: false }],
  } }));
  await page.context().route("**/api/whatsapp/chats/4/calls**", route => {
    const request = route.request();
    const url = new URL(request.url());
    expect(url.searchParams.get("incomingClientId")).toBe("23");
    expect(url.searchParams.get("incomingCallId")).toBe(incoming.id);
    const tab = request.headers()["x-whatsapp-call-tab"] || "";
    if (url.pathname.endsWith("/accept")) {
      if (owner && owner !== tab) return route.fulfill({ status: 409 });
      owner = tab;
      return route.fulfill({ json: { call: { ...incoming, state: "active", isOwner: true } } });
    }
    if (url.pathname.endsWith("/media")) return route.fulfill({ status: 204 });
    if (url.pathname.endsWith("/end")) {
      expect(tab).toBe(owner);
      ended = true;
      return route.fulfill({ json: { call: { ...incoming, state: "ended", isOwner: true } } });
    }
    return route.fulfill({ json: { available: true, ready: true, media: [], cursor: 0, calls: ended ? [] :
      [{ ...incoming, state: owner ? "active" : incoming.state, isOwner: owner === tab }] } });
  });
  const second = await page.context().newPage();
  const url = "/tests/channels/index.html?global-calls";
  await Promise.all([page.goto(url), second.goto(url)]);
  const dialog = page.getByRole("dialog", { name: "Chamadas pelo WhatsApp" });
  const otherDialog = second.getByRole("dialog", { name: "Chamadas pelo WhatsApp" });
  await expect(dialog.getByText("Contato compartilhado")).toBeVisible();
  await expect(otherDialog.getByRole("button", { name: "Atender" })).toBeEnabled();
  await expect.poll(() => toneState(page)).toBe("playing");
  await dialog.getByRole("button", { name: "Atender" }).click();
  await expect(dialog.getByRole("button", { name: "Microfone", exact: true })).toBeVisible();
  await expect(otherDialog).toBeHidden();
  await expect.poll(() => toneState(second)).toBe("off");
  await dialog.getByRole("button", { name: "Encerrar chamada" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { name: "Outra tela do CRM" })).toBeVisible();
});
