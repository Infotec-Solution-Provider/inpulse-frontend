import { test, expect, type Page } from "@playwright/test";
type Request = { method: string; path: string; body: any; headers: Record<string, string> };
async function fixture(
  page: Page,
  individualOnly?: boolean,
  smtp?: { smtpEnabled: boolean; senderSmtpEnabled: boolean },
) {
  const calls: Request[] = [],
    jobs: any[] = [];
  let failCreate = false;
  const model = {
    id: 9,
    description: "Proposta",
    subject: "Pedido de {CONTATO_MAIL}",
    html: "<p>Olá {CONTATO_MAIL}!</p><p>{ASSINATURA}</p>",
    expected: "v1",
    active: true,
    editable: false,
    compatibilityWarning: false,
    locations: ["INDIVIDUAL", "CALL", "WHATSAPP", "CAMPAIGN"],
    cc: ["copy@example.test"],
    bcc: ["hidden@example.test"],
    attachments: [{ name: "guia.txt", content: "YQ==" }],
    userIds: [12],
    sectorIds: [],
    profiles: [],
    blockedIds: [],
    editorIds: [],
  };
  const settings = {
    mode: "GENERAL",
    version: 1,
    individualOnly,
    ...smtp,
    accounts: [
      {
        id: "account",
        scope: "GENERAL",
        version: 1,
        fromEmail: "sender@example.test",
        fromName: "Empresa",
        host: "smtp.example.test",
        port: 587,
        username: "login",
        active: true,
      },
    ],
  };
  await page.route("http://email.fixture/**", async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname.replace("/api/marketing/email", "");
    const body = request.postDataJSON();
    if (request.method() === "OPTIONS") {
      await route.fulfill({
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "*",
          "Access-Control-Allow-Methods": "*",
        },
      });
      return;
    }
    calls.push({ method: request.method(), path, body, headers: request.headers() });
    let data: any = {};
    let status = 200;
    if (path === "/settings") {
      if (request.method() === "PUT") {
        settings.mode = body.mode;
        settings.version++;
      }
      data = settings;
    } else if (path === "/account") {
      data = settings;
    } else if (path === "/types") {
      const call = new URL(request.url()).searchParams.get("location") === "CALL";
      data = {
        types: [
          {
            ...model,
            html: model.html + (call ? "<p>{OBS_DIGITADA}</p>" : ""),
            hasAttachments: true,
          },
        ],
        defaults: { ASSINATURA: "Equipe" },
      };
    } else if (path === "/types/9") {
      data = { attachments: model.attachments };
    } else if (path === "/templates/9") {
      data = model;
    } else if (path === "/templates" && request.method() === "PUT") {
      Object.assign(model, body.changes);
      data = { id: model.id };
    } else if (path === "/templates") {
      data = {
        admin: !page.url().includes("operator"),
        templates: [model],
        users: [
          { id: 12, name: "Ana", profile: "ATIVO", sectorId: 8, active: true },
          { id: 15, name: "Pedro", profile: "ATIVO", sectorId: 8, active: false },
        ],
        profiles: ["ATIVO", "RECEP"],
        sectors: [{ id: 8, name: "Comercial" }],
      };
    } else if (path === "/preview")
      data = {
        ...body,
        to: [...new Set(body.to.map((v: string) => v.toLowerCase()))].filter(
          (v) => !body.excluded.includes(v),
        ),
        sender: { email: "sender@example.test", name: "Empresa", id: "account" },
        token: "preview-token",
        ...(body.recipients
          ? { template: { html: "<p>Revisado para {CONTATO_MAIL}</p>", subject: body.subject } }
          : {}),
        total: 1,
        html: body.html.replace(/<script>.*?<\/script>/g, ""),
        attachments: body.attachments.map((a: any) => ({ name: a.name, bytes: 1 })),
      };
    else if (path === "/jobs" && request.method() === "POST") {
      if (failCreate) {
        failCreate = false;
        status = 503;
        data = { message: "Falha de confirmação; repita com a mesma chave." };
      } else {
        data = {
          id: "job1",
          name: body.content.name,
          kind: body.content.kind,
          state: body.content.kind === "CAMPAIGN" ? "DRAFT" : "RUNNING",
          version: 1,
          fromEmail: "sender@example.test",
          deliveries: [
            {
              id: "d1",
              recipient: "one@example.test",
              state: "PENDING",
              attempt: 0,
              errorCode: null,
            },
          ],
        };
        jobs.push(data);
      }
    } else if (path === "/jobs") data = { data: jobs };
    else if (path.endsWith("/actions")) {
      jobs[0].state = body.action === "START" ? "RUNNING" : "PAUSED";
      jobs[0].version++;
      data = jobs[0];
    } else if (path.startsWith("/jobs/")) data = jobs[0];
    else if (path === "/importer")
      data = {
        supported: true,
        writable: false,
        maxLength: 150,
        reason: "Inclusão e edição exigem índice único completo em EMAIL.",
        data: [{ CODIGO: 1, EMAIL: "import@example.test", ATIVO: "S" }],
        page: 1,
        hasNext: false,
      };
    else {
      status = 404;
      data = { message: "Fixture desconhecida" };
    }
    await route.fulfill({
      status,
      headers: { "Access-Control-Allow-Origin": "*", "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  });
  return {
    calls,
    jobs,
    failNextCreate: () => {
      failCreate = true;
    },
  };
}
async function compose(page: Page) {
  await page.getByLabel("Para (separe").fill("one@example.test");
  await page.getByLabel("Assunto", { exact: true }).fill("Olá");
  await page
    .getByLabel("Texto formatado (HTML)", { exact: true })
    .fill("<p>Mensagem <strong>formatada</strong></p>");
}

test("email section links open the requested screen without submitting anything", async ({
  page,
}) => {
  const f = await fixture(page);
  for (const [query, label] of [
    ["", "Enviar"],
    ["?tab=tracking", "Acompanhar"],
    ["?tab=templates", "Modelos"],
    ["?tab=accounts", "Contas"],
    ["?tab=importer", "Importador"],
    ["?tab=invalid", "Enviar"],
  ]) {
    await page.goto(`/tests/crm-email/index.html${query}`);
    await expect(page.getByRole("tab", { name: label, exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByText("Remetente: Empresa", { exact: false })).toBeVisible();
    if (label === "Enviar") await expect(page.getByLabel("Assunto", { exact: true })).toBeVisible();
    if (label === "Acompanhar")
      await expect(
        page.getByRole("button", { name: "Atualizar acompanhamento", exact: true }),
      ).toBeVisible();
    if (label === "Contas")
      await expect(page.getByLabel("Email remetente", { exact: true })).toBeVisible();
    if (label === "Importador")
      await expect(page.getByText("import@example.test", { exact: false })).toBeVisible();
  }
  expect(f.calls.filter((call) => call.method !== "GET")).toHaveLength(0);
});
test("individual preview shows sender/CC/BCC/attachment, pins session and queues exactly once", async ({
  page,
}, info) => {
  const f = await fixture(page);
  await page.goto("/tests/crm-email/index.html");
  await compose(page);
  await page.getByLabel("CC", { exact: true }).fill("copy@example.test");
  await page.getByLabel("CCO", { exact: true }).fill("blind@example.test");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("a") });
  await expect(page.getByText("a.txt", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Revisar prévia", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Empresa <sender@example.test>");
  await expect(page.getByRole("dialog")).toContainText("CCO: blind@example.test");
  await expect(page.frameLocator("iframe").getByText("Mensagem formatada")).toBeVisible();
  await expect(page.locator(".MuiDialog-container")).toHaveCSS("opacity", "1");
  await page.screenshot({
    path: info.outputPath("desktop-preview.png"),
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Confirmar envio", exact: true }).click();
  await expect(page.getByText("Envio colocado na fila", { exact: false })).toBeVisible();
  expect(f.calls.filter((c) => c.path === "/jobs" && c.method === "POST")).toHaveLength(1);
  for (const c of f.calls) {
    expect(c.headers.authorization).toBe("Bearer test-token");
    expect(c.headers["x-crm-instance"]).toBe("tenant-a");
  }
});
test("uncertain confirmation preserves idempotency key and preview for a deliberate retry", async ({
  page,
}) => {
  const f = await fixture(page);
  f.failNextCreate();
  await page.goto("/tests/crm-email/index.html");
  await compose(page);
  await page.getByRole("button", { name: "Revisar prévia", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar envio", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Falha de confirmação");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Confirmar envio", exact: true }).click();
  await expect(page.getByText("Envio colocado na fila", { exact: false })).toBeVisible();
  const posts = f.calls.filter((c) => c.path === "/jobs" && c.method === "POST");
  expect(posts).toHaveLength(2);
  expect(posts[0].body.requestKey).toBe(posts[1].body.requestKey);
});
test("individual-only mode removes campaign sends and retains campaign history and pause", async ({
  page,
}) => {
  const f = await fixture(page, true);
  f.jobs.push({
    id: "campaign1",
    name: "Campanha existente",
    kind: "CAMPAIGN",
    state: "DRAFT",
    version: 1,
    fromEmail: "sender@example.test",
  });
  await page.goto("/tests/crm-email/index.html");
  await expect(page.getByText("Remetente: Empresa", { exact: false })).toBeVisible();
  await expect(page.getByLabel("Tipo de envio")).toHaveCount(0);
  await compose(page);
  await page.getByRole("button", { name: "Revisar prévia", exact: true }).click();
  await expect(page.getByRole("button", { name: "Confirmar envio", exact: true })).toBeVisible();
  expect(f.calls.find((call) => call.path === "/preview")?.body.kind).toBe("INDIVIDUAL");
  await page.getByRole("button", { name: "Voltar", exact: true }).click();

  await page.getByRole("tab", { name: "Acompanhar" }).click();
  await page.getByRole("button", { name: "Ver destinatários e ações" }).click();
  await expect(page.getByRole("heading", { name: "Campanha existente" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Iniciar campanha" })).toHaveCount(0);
  f.jobs[0].state = "RUNNING";
  await page.getByRole("button", { name: "Atualizar acompanhamento" }).click();
  await page.getByRole("button", { name: "Pausar", exact: true }).click();
  await expect(page.getByText("Campanha existente — Pausado", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retomar pendentes" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Tentar rejeitados novamente" })).toHaveCount(0);
  expect(
    f.calls.filter((call) => call.path.endsWith("/actions")).map((call) => call.body.action),
  ).toEqual(["PAUSE"]);
});
test("campaign review creates draft, starts with version and test preview isolates recipient", async ({
  page,
}) => {
  const f = await fixture(page);
  await page.goto("/tests/crm-email/index.html");
  await page.getByLabel("Tipo de envio").click();
  await page.getByRole("option", { name: "Campanha", exact: true }).click();
  await compose(page);
  await page.getByLabel("Nome da campanha").fill("Campanha A");
  await page.getByLabel("Endereço para envio de teste").fill("test@example.test");
  await page.getByRole("button", { name: "Revisar envio de teste" }).click();
  expect(f.calls.find((c) => c.path === "/preview")!.body.to).toEqual(["test@example.test"]);
  await page.getByRole("button", { name: "Voltar", exact: true }).click();
  await page.getByRole("button", { name: "Revisar prévia", exact: true }).click();
  await page.getByRole("button", { name: "Salvar campanha revisada" }).click();
  await page.getByRole("button", { name: "Ver destinatários e ações" }).click();
  await page.getByRole("button", { name: "Iniciar campanha" }).click();
  expect(f.calls.find((c) => c.path.endsWith("/actions"))!.body).toEqual({
    action: "START",
    expectedVersion: 1,
  });
});
test("campaign review and tracking remain available while SMTP blocks dispatch", async ({
  page,
}) => {
  const f = await fixture(page, false, { smtpEnabled: false, senderSmtpEnabled: false });
  await page.goto("/tests/crm-email/index.html");
  await page.getByLabel("Tipo de envio").click();
  await page.getByRole("option", { name: "Campanha", exact: true }).click();
  await compose(page);
  await page.getByLabel("Nome da campanha").fill("Campanha em revisão");
  await page.getByLabel("Endereço para envio de teste").fill("test@example.test");
  await page.getByRole("button", { name: "Revisar envio de teste" }).click();
  const preview = page.getByRole("dialog");
  await expect(preview).toContainText("O envio aguarda a habilitação do SMTP.");
  await expect(preview.getByRole("button", { name: "Confirmar envio" })).toBeDisabled();
  await preview.getByRole("button", { name: "Voltar" }).click();
  await page.getByRole("button", { name: "Revisar prévia", exact: true }).click();
  await preview.getByRole("button", { name: "Salvar campanha revisada" }).click();
  await page.getByRole("button", { name: "Ver destinatários e ações" }).click();
  await expect(page.getByText("one@example.test — Pendente", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Iniciar campanha" })).toBeDisabled();
  expect(f.calls.filter((call) => call.path.endsWith("/actions"))).toHaveLength(0);
  expect(f.jobs.map(({ kind, state }) => ({ kind, state }))).toEqual([
    { kind: "CAMPAIGN", state: "DRAFT" },
  ]);
});
test("mobile account choice is explicit and legacy importer is read only without safe capability", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixture(page);
  await page.goto("/tests/crm-email/index.html");
  await page.getByRole("tab", { name: "Contas", exact: true }).click();
  await expect(page.getByText("Como a empresa enviará emails?")).toBeVisible();
  await page.getByRole("tab", { name: "Importador", exact: true }).click();
  await expect(page.getByText("import@example.test", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cadastrar endereço" })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({
    path: info.outputPath("mobile-importer.png"),
    fullPage: true,
    animations: "disabled",
  });
});
test("operator cannot access company configuration or campaigns", async ({ page }) => {
  await fixture(page);
  await page.goto("/tests/crm-email/index.html?operator&tab=importer");
  await expect(page.getByRole("tab", { name: "Enviar", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByLabel("Tipo de envio")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Importador", exact: true })).toHaveCount(0);
  await page.getByRole("tab", { name: "Contas", exact: true }).click();
  await expect(page.getByLabel("Modo de contas")).toHaveCount(0);
  await expect(page.getByLabel("Conta a configurar")).toHaveCount(0);
  await expect(page.getByLabel("Email remetente", { exact: true })).toBeVisible();
});

async function chooseTemplate(page: Page) {
  await page.getByLabel("Modelo de e-mail").click();
  await page.getByRole("option", { name: "Proposta" }).click();
  await page.getByRole("button", { name: "Aplicar modelo" }).click();
  await expect(page.getByText("guia.txt", { exact: true })).toBeVisible();
}
async function saveTemplate(page: Page) {
  await page.getByRole("button", { name: "Salvar modelo" }).click();
  await page.getByRole("button", { name: "Confirmar alterações" }).click();
  await expect(page.getByText("Modelo salvo.", { exact: true })).toBeVisible();
}

test("call dialog keeps the in-progress draft and sends the complete observation to preview", async ({
  page,
}) => {
  const f = await fixture(page);
  await page.goto("/tests/crm-email/index.html?call");
  await chooseTemplate(page);
  await page.getByLabel("CC", { exact: true }).fill("custom@example.test");
  await page.getByRole("button", { name: "Voltar ao atendimento" }).click();
  await page.getByRole("button", { name: "Retomar ligação" }).click();
  await expect(page.getByLabel("CC", { exact: true })).toHaveValue("custom@example.test");
  await page.getByRole("button", { name: "Revisar prévia" }).click();
  await expect(page.getByRole("button", { name: "Confirmar envio" })).toBeVisible();
  expect(f.calls.find((c) => c.path === "/preview")?.body).toMatchObject({
    kind: "INDIVIDUAL",
    typeId: 9,
    location: "CALL",
    variables: {
      OBS_DIGITADA: "Pedido de orçamento\nDetalhes da ligação",
      CONTATO_MAIL: "Marina",
      ASSINATURA: "Equipe",
    },
  });
});

test("catalog preserves direct grants while blocking web use and identifies inactive users", async ({
  page,
}) => {
  const f = await fixture(page);
  await page.goto("/tests/crm-email/index.html?tab=templates");
  await page.getByRole("tab", { name: "Acessos" }).click();
  await expect(page.getByText("Usuário inativo", { exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "Acesso de Ana" }).click();
  await page.getByRole("option", { name: "Bloquear" }).click();
  await expect(page.getByText("Mantém vínculo no Delphi", { exact: false })).toBeVisible();
  await saveTemplate(page);
  expect(f.calls.find((c) => c.method === "PUT")?.body).toEqual({
    id: 9,
    expected: "v1",
    changes: { subject: "Pedido de {CONTATO_MAIL}", blockedIds: [12] },
  });
});

test("delegated editor inserts variables and links without rewriting other fields", async ({
  page,
}) => {
  const f = await fixture(page);
  await page.goto("/tests/crm-email/index.html?operator&tab=templates");
  const editor = page.getByRole("textbox", { name: "Mensagem", exact: true });
  await expect(editor).toContainText("Nome do contato");
  await expect(page.getByRole("tab", { name: "Acessos" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Novo modelo" })).toHaveCount(0);
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.getByRole("button", { name: "Variável", exact: true }).click();
  await page.getByRole("menuitem", { name: "Código ERP" }).click();
  await expect(editor).toContainText("Código ERP");
  await page.getByRole("button", { name: "Inserir link", exact: true }).click();
  await page.getByLabel("Endereço do link").fill("https://exemplo.test/loja");
  await page.getByLabel("Texto do link").fill("Link");
  await page.getByRole("button", { name: "Inserir", exact: true }).click();
  await expect(editor.getByRole("link", { name: "Link" })).toBeVisible();
  await saveTemplate(page);
  const changed = f.calls.find((c) => c.method === "PUT")?.body.changes;
  expect(Object.keys(changed).sort()).toEqual(["html", "subject"]);
  expect(changed.html).toContain("{CONTATO_MAIL}");
  expect(changed.html).toContain("{ASSINATURA}");
  expect(changed.html).toContain("{CODIGO_ERP}");
  expect(changed.html).not.toContain("data-variable");
  expect(changed.html).toContain('href="https://exemplo.test/loja"');
});

test("locked individual template uses CRM data, fixed BCC and editable copies", async ({
  page,
}) => {
  const f = await fixture(page);
  await page.goto("/tests/crm-email/index.html");
  await chooseTemplate(page);
  await expect(page.getByText("Assunto e corpo bloqueados pelo modelo")).toBeVisible();
  await expect(page.getByLabel("CCO", { exact: true })).not.toBeEditable();
  await page.getByLabel("CC", { exact: true }).fill("changed@example.test");
  await page.getByRole("button", { name: "Buscar cliente no CRM" }).click();
  await page.getByRole("combobox", { name: "Buscar cliente no CRM" }).fill("Solar");
  await page.getByRole("option", { name: /Loja Solar/ }).click();
  await page.getByLabel("Escolher destinatário do CRM").click();
  await page.getByRole("option", { name: /solar@example.test/ }).click();
  await page.getByRole("button", { name: "Revisar prévia" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(f.calls.find((c) => c.path === "/preview")?.body).toMatchObject({
    kind: "INDIVIDUAL",
    typeId: 9,
    location: "INDIVIDUAL",
    expected: "v1",
    to: ["solar@example.test"],
    cc: ["changed@example.test"],
    bcc: ["hidden@example.test"],
    variables: { CONTATO_MAIL: "Marina", ASSINATURA: "Equipe" },
    attachments: [{ name: "guia.txt", content: "YQ==" }],
  });
});

test("campaign requires missing values, excludes addresses and previews the sanitized content per row", async ({
  page,
}) => {
  const f = await fixture(page);
  await page.goto("/tests/crm-email/index.html");
  await page.getByLabel("Tipo de envio").click();
  await page.getByRole("option", { name: "Campanha", exact: true }).click();
  await chooseTemplate(page);
  await page.getByLabel("Para (separe").fill("a@example.test;b@example.test;c@example.test");
  await page.getByRole("button", { name: "Revisar prévia" }).click();
  await expect(page.getByText("Complete os dados ou retire", { exact: false })).toBeVisible();
  expect(f.calls.some((c) => c.path === "/preview")).toBe(false);
  await page.getByLabel("Nome do contato de a@example.test").fill("Ana");
  await page.getByLabel("Nome do contato de b@example.test").fill("Beto");
  await page.getByLabel("Excluir endereços da campanha").fill("c@example.test");
  await page.getByRole("button", { name: "Revisar prévia" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.frameLocator("iframe").getByText("Revisado para Ana")).toBeVisible();
  await dialog.getByRole("button", { name: "Próximo destinatário" }).click();
  await expect(dialog.frameLocator("iframe").getByText("Revisado para Beto")).toBeVisible();
  expect(f.calls.find((c) => c.path === "/preview")?.body).toMatchObject({
    kind: "CAMPAIGN",
    typeId: 9,
    expected: "v1",
    location: "CAMPAIGN",
    cc: [],
    bcc: [],
    excluded: ["c@example.test"],
    recipients: [
      { email: "a@example.test", variables: { CONTATO_MAIL: "Ana", ASSINATURA: "Equipe" } },
      { email: "b@example.test", variables: { CONTATO_MAIL: "Beto", ASSINATURA: "Equipe" } },
    ],
  });
});
