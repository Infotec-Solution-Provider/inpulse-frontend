import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";

const fixturePath = "/tests/qr-notices/";
const channelName = "Canal Pareamento Fixture";
const firstQr = "test-pairing-payload-aaaaaaaaaaaaaaaa";
const rotatedQr = "test-pairing-payload-bbbbbbbbbbbbbbbb";

async function mockSocket(page: Page) {
  let connection: WebSocketRoute | undefined;
  let authenticatedConnections = 0;
  await page.routeWebSocket(/\/socket\.io\//, (socket) => {
    connection = undefined;
    socket.send(`0${JSON.stringify({ sid: "engine-fixture", upgrades: [], pingInterval: 20_000, pingTimeout: 20_000 })}`);
    socket.onMessage((message) => {
      if (String(message) === '40{"token":"qr-test-token"}') {
        socket.send('40{"sid":"socket-fixture"}');
        connection = socket;
        authenticatedConnections++;
      }
    });
  });
  return {
    waitForConnection: (minimum = 1) => expect.poll(() => connection ? authenticatedConnections : 0).toBeGreaterThanOrEqual(minimum),
    emit: (event: string, payload: object) => {
      if (!connection) throw new Error("The fixture socket has not authenticated");
      connection.send(`42${JSON.stringify([event, payload])}`);
    },
  };
}

const getBell = (page: Page) => page.getByRole("button", { name: "notificações" });
const getNotice = (page: Page) => page.getByRole("menuitem", { name: new RegExp(channelName) });
const getQr = (page: Page) => page.getByRole("img", { name: "QR de pareamento" });

test.describe("notificações no celular", () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });

  test("mantém o nome do canal e os filtros legíveis na menor largura", async ({ page }) => {
    const socket = await mockSocket(page);
    const channel = "CanalSemEspaços".repeat(12);
    await page.goto(fixturePath);
    await socket.waitForConnection();
    socket.emit("wwebjs_qr", { phone: channel, qr: firstQr });
    await expect(getBell(page).getByText("1", { exact: true })).toBeVisible();
    await getBell(page).tap();
    const notice = page.getByRole("menuitem", { name: new RegExp(channel) });
    await expect(notice).toBeVisible();
    const paper = page.getByRole("menu").locator("..");
    await expect.poll(() => paper.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
    await page.getByRole("button", { name: "Não lidas", exact: true }).tap();
    await expect(notice).toBeVisible();
    await notice.tap();
    await expect(getQr(page)).toBeInViewport({ ratio: 1 });
  });
});

test("QR pelo socket avisa no sino, abre pelo clique, atualiza a imagem e termina após autenticação", async ({ page, context }) => {
  const socket = await mockSocket(page);
  const otherTab = await context.newPage();
  const otherSocket = await mockSocket(otherTab);
  await Promise.all([page.goto(fixturePath), otherTab.goto(fixturePath)]);
  await Promise.all([socket.waitForConnection(), otherSocket.waitForConnection()]);

  for (const destination of [socket, otherSocket]) {
    destination.emit("wwebjs_qr", { phone: channelName, qr: firstQr });
  }

  for (const tab of [page, otherTab]) {
    await expect(getBell(tab).getByText("1", { exact: true })).toBeVisible();
    await expect(getQr(tab)).toHaveCount(0);
  }
  await getBell(page).click();
  await expect(getNotice(page)).toHaveCount(1);
  await expect(page.getByText(firstQr, { exact: true })).toHaveCount(0);
  await expect(getQr(page)).toHaveCount(0);

  await getNotice(page).click();
  await expect(page.getByRole("heading", { name: "Parear WhatsApp" })).toBeVisible();
  await expect(getQr(page)).toBeVisible();
  const firstDrawing = await getQr(page).locator("path").last().getAttribute("d");
  expect(firstDrawing).toBeTruthy();
  await expect(getQr(otherTab)).toHaveCount(0);

  socket.emit("wwebjs_qr", { phone: channelName, qr: rotatedQr });
  await expect.poll(() => getQr(page).locator("path").last().getAttribute("d")).not.toBe(firstDrawing);
  await page.keyboard.press("Escape");
  await expect(getQr(page)).toHaveCount(0);
  await getBell(page).click();
  await expect(getNotice(page)).toHaveCount(1);

  await getNotice(page).click();
  await expect(getQr(page)).toBeVisible();
  socket.emit("wwebjs_auth", { phone: channelName, success: true });
  await expect(getQr(page)).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("Este código não está mais disponível.");
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await getBell(page).click();
  await expect(getNotice(page)).toHaveCount(0);
});

test("recarregar a aba descarta o QR e a repetição do socket mantém um aviso por canal", async ({ page }) => {
  const socket = await mockSocket(page);
  await page.goto(fixturePath);
  await socket.waitForConnection();
  socket.emit("wwebjs_qr", { phone: channelName, qr: firstQr });
  await expect(getBell(page).getByText("1", { exact: true })).toBeVisible();

  await page.reload();
  await socket.waitForConnection(2);
  await getBell(page).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(getNotice(page)).toHaveCount(0);
  await expect(getQr(page)).toHaveCount(0);

  socket.emit("wwebjs_qr", { phone: channelName, qr: firstQr });
  socket.emit("wwebjs_qr", { phone: channelName, qr: rotatedQr });
  await expect(getNotice(page)).toHaveCount(1);
  await expect(getQr(page)).toHaveCount(0);
  socket.emit("wwebjs_session_status", { name: channelName, state: "CONNECTED" });
  await expect(getNotice(page)).toHaveCount(0);
});

test("uma sessão de operador ignora um evento QR recebido no socket", async ({ page }) => {
  const socket = await mockSocket(page);
  await page.goto(`${fixturePath}?operator`);
  await socket.waitForConnection();
  await getBell(page).click();
  await expect(page.getByRole("menu")).toBeVisible();

  socket.emit("wwebjs_qr", { phone: channelName, qr: firstQr });
  socket.emit("telephony_call_received", { callerName: "Confirmação da fixture", callerNumber: "000", ramal: "1" });
  await expect(page.getByText(/Confirmação da fixture/)).toBeVisible();
  await expect(getNotice(page)).toHaveCount(0);
  await expect(getQr(page)).toHaveCount(0);
});
