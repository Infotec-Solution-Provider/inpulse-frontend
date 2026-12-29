import { describe, expect, it } from "vitest";
import {
  access,
  blankTemplate,
  campaignRows,
  changesFor,
  duplicate,
  personalize,
  validAttachments,
  variableKeys,
} from "./model";

const model = {
  ...blankTemplate(),
  id: 14,
  description: "Orçamento",
  subject: "Proposta",
  expected: "version",
  html: "<p>{CONTATO_MAIL}</p>",
  cc: ["CC@example.test"],
  bcc: ["Oculta <Bcc@example.test>"],
  userIds: [11],
  blockedIds: [5],
  profiles: ["ATIVO"],
  sectorIds: [18],
  editorIds: [2],
  attachments: [{ name: "anexo.txt", content: "YQ==" }],
};
const user = { id: 2, active: true, name: "Ana", sectorId: 20, profile: "RECEP" };

describe("Regras dos modelos compartilhados", () => {
  it("herda por setor OU perfil, mantém acesso direto e dá prioridade a bloqueios", () => {
    expect(access(model, user).granted).toBe(false);
    expect(access(model, { ...user, sectorId: 18 }).granted).toBe(true);
    expect(access(model, { ...user, profile: "ATIVO" }).granted).toBe(true);
    expect(access(model, { ...user, id: 11 }).granted).toBe(true);
    expect(access(model, { ...user, id: 11, active: false }).granted).toBe(false);
    expect(access(model, { ...user, id: 11, profile: "EXTERNO" }).granted).toBe(false);
    expect(
      access({ ...model, userIds: [5] }, { ...user, id: 5, sectorId: 18, profile: "ATIVO" }),
    ).toMatchObject({ direct: true, blocked: true, granted: false });
  });
  it("não regrava HTML, endereços legados, anexos ou vínculos inalterados ao desativar", () => {
    const original = { ...model, compatibilityWarning: true, invalidCopies: true };
    expect(changesFor({ ...structuredClone(original), active: false }, original, true)).toEqual({
      subject: "Proposta",
      active: false,
    });
    expect(changesFor({ ...original, cc: [] }, original, true)).toEqual({
      subject: "Proposta",
      cc: [],
    });
    expect(
      changesFor({ ...original, html: "Novo", description: "Outro", bcc: [] }, original, false),
    ).toEqual({ subject: "Proposta", html: "Novo" });
  });
  it("começa a cópia sem acesso ou identidade do original", () => {
    const copy = duplicate(model);
    expect(copy).toMatchObject({
      id: 0,
      expected: "",
      profiles: [],
      sectorIds: [],
      editorIds: [],
      userIds: [],
      blockedIds: [],
      html: model.html,
    });
    const changes = changesFor(copy, undefined, true);
    expect(changes).not.toHaveProperty("expected");
    expect(changes).toMatchObject({
      bcc: model.bcc,
      attachments: model.attachments,
      html: model.html,
    });
  });
  it("mantém dados inseridos como texto, sem interpretar outras variáveis ou HTML", () => {
    const html = "<p>{contato_mail} {OBS_DIGITADA} {CONTATO_MAIL} {EXTRA}</p>";
    expect(variableKeys(html, "{CODIGO_CLI}")).toEqual([
      "CODIGO_CLI",
      "CONTATO_MAIL",
      "OBS_DIGITADA",
      "EXTRA",
    ]);
    expect(
      personalize(html, {
        CONTATO_MAIL: "A & B",
        OBS_DIGITADA: "<img>\r\n{CODIGO_CLI}",
        CODIGO_CLI: "7",
      }),
    ).toBe("<p>A &amp; B &lt;img&gt;<br>{CODIGO_CLI} A &amp; B {EXTRA}</p>");
  });
  it("não usa dados pessoais em endereços de imagens de modelos antigos", () => {
    const source = '<img src="https://example.test/{CONTATO_MAIL}">';
    expect(personalize(source, { CONTATO_MAIL: "Ana" })).toBe(source);
  });
  it("exige escolher o cadastro para um mesmo endereço e mantém os dados por linha", () => {
    const email = "loja@example.test";
    const contacts = [
      { key: "1", email, variables: { CONTATO_MAIL: "Marina" } },
      { key: "2", email, variables: { CONTATO_MAIL: "Gabriel" } },
    ];
    const keys = ["CONTATO_MAIL", "ASSINATURA"];
    const rows = campaignRows(
      [email, email.toUpperCase(), "outro@example.test"],
      [],
      contacts,
      {},
      keys,
      { ASSINATURA: "Equipe" },
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ conflict: true, pending: true });
    const filled = campaignRows(
      rows.map((row) => row.email),
      ["OUTRO@example.test"],
      contacts,
      { [email]: { selected: "2", values: { ASSINATURA: "Outra" } } },
      keys,
      { ASSINATURA: "Equipe" },
    );
    expect(filled[0]).toMatchObject({
      conflict: false,
      pending: false,
      variables: { CONTATO_MAIL: "Gabriel", ASSINATURA: "Equipe" },
    });
    expect(filled[1]).toMatchObject({ excluded: true, variables: { ASSINATURA: "Equipe" } });
  });
  it("soma o tamanho dos arquivos de modelo e dos anexos desta mensagem", () => {
    expect(validAttachments(model.attachments, [{ size: 2_000_000 }, { size: 1_999_999 }])).toBe(
      true,
    );
    expect(validAttachments(model.attachments, [{ size: 2_000_000 }, { size: 2_000_000 }])).toBe(
      false,
    );
    expect(validAttachments(model.attachments, [{ size: 2_000_001 }])).toBe(false);
  });
});
