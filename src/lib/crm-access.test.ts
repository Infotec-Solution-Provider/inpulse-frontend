import { describe, it, expect, vi, afterEach } from "vitest";
import { accessChange, crmToday } from "./crm-access";
import { userRegistrationDraft, validateUserRegistration } from "./crm-user-registration-form";
import type { CrmUserRegistrationField } from "./sdk-local/types/crm-users.types";
import AuthClient from "./sdk-local/auth.client";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("permissões do cadastro", () => {
  const fields: CrmUserRegistrationField[] = [
    "CADASTRO",
    "EDITA_CONTATOS",
    "EXCLUI_CONTATOS",
    "ALTERA_SENHA",
    "EXPIRA_EM",
  ].map((name) => ({
    name,
    label: name,
    group: "Acesso",
    nullable: true,
    type: name === "EXPIRA_EM" ? "date" : "select",
    options: name === "CADASTRO" ? ["NULOS", "TOTAL"] : ["SIM", "NAO"],
  }));
  const original = {
    record: {
      CODIGO: 3,
      CADASTRO: null,
      EDITA_CONTATOS: null,
      ALTERA_SENHA: null,
      EXPIRA_EM: "2020-01-01",
    },
    fields,
    version: "v1",
  };
  it("aplica padrões no cadastro novo e sem definição, sem regravar nulos anteriores", () => {
    const expected = {
      CADASTRO: "TOTAL",
      EDITA_CONTATOS: "SIM",
      EXCLUI_CONTATOS: "NAO",
      ALTERA_SENHA: "NAO",
    };
    expect(userRegistrationDraft(fields)).toMatchObject(expected);
    const draft = userRegistrationDraft(fields, original);
    expect(draft).toMatchObject(expected);
    expect(validateUserRegistration(fields, draft, original).hasChanges).toBe(false);
    expect(
      validateUserRegistration(
        fields,
        { ...draft, EXCLUI_CONTATOS: "SIM", EXPIRA_EM: "2030-01-01" },
        original,
      ).changes,
    ).toEqual({ EXCLUI_CONTATOS: "SIM" });
  });
  it("preserva escolhas explícitas e separa edição de exclusão", () => {
    const record = {
      ...original.record,
      EDITA_CONTATOS: "NAO",
      EXCLUI_CONTATOS: "SIM",
      ALTERA_SENHA: "SIM",
      CADASTRO: "NULOS",
    };
    expect(userRegistrationDraft(fields, { ...original, record })).toMatchObject({
      EDITA_CONTATOS: "NAO",
      EXCLUI_CONTATOS: "SIM",
      ALTERA_SENHA: "SIM",
      CADASTRO: "NULOS",
    });
  });
});

describe("validade do operador", () => {
  const pending = { status: "pending", version: "v1", date: "2020-01-01" } as const;
  it("trata confirmação da mesma data como uma ação explícita", () => {
    expect(accessChange(pending, "2020-01-01")).toEqual({
      version: "v1",
      action: "confirm",
      date: "2020-01-01",
    });
    expect(accessChange(pending, "2030-02-23")).toEqual({
      version: "v1",
      action: "set",
      date: "2030-02-23",
    });
    expect(accessChange({ ...pending, status: "valid" }, pending.date)).toBeNull();
    expect(accessChange({ ...pending, status: "exempt" }, "2030-02-23")).toBeNull();
  });
  it.each(["", "2020-02-31", "0000-00-00", "0999-03-11", "2021-02-29"])("não salva %s", (date) => {
    expect(accessChange(pending, date)).toBeNull();
  });
  it("trata o último dia inteiro conforme o horário de Brasília", () => {
    expect(crmToday(new Date("2026-02-01T02:59:59.999Z"))).toBe("2026-01-31");
    expect(crmToday(new Date("2026-02-01T03:00:00.000Z"))).toBe("2026-02-01");
  });
});

it("envia a troca de senha somente com a identidade da própria sessão, sem nova tentativa automática", async () => {
  const client = new AuthClient("http://localhost");
  const post = vi.spyOn(client.ax, "post").mockResolvedValue({ data: {} });
  const input = { currentPassword: " a ", newPassword: " b ", confirmPassword: " b " };
  await client.changePassword({ instance: "tenant-a", token: "token-a" }, input);
  expect(post).toHaveBeenCalledWith("/api/auth/change-password", input, {
    headers: { "x-crm-instance": "tenant-a", Authorization: "Bearer token-a" },
    skipAuthInjection: true,
    skipAuthRefresh: true,
  });
});
