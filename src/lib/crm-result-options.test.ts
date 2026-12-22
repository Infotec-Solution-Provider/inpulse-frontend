import { describe, expect, it } from "vitest";
import { crmDraft, crmExpected, crmPayload } from "./crm-marketing-form";
import { resultCell, resultOptionLabel, resultOptions } from "./crm-result-options";
import type { CrmMarketingField } from "./sdk-local/types/crm-marketing.types";

const actions = {
  supported: true,
  data: [{ CODIGO: 10, NOME: "Concluir sem reagendar", DESCRICAO: "Finaliza a ligação." }],
  whatsapp: [],
};
const action: CrmMarketingField = {
  key: "COD_ACAO",
  type: "number",
  nullable: true,
  defaultValue: null,
  readOnly: false,
};
const fields: CrmMarketingField[] = [
  { ...action, key: "NOME", type: "text" },
  action,
  { ...action, key: "NOME_ACAO", type: "text", readOnly: true },
  { ...action, key: "WHATS_ACAO", type: "text" },
];

describe("result actions and choices", () => {
  it("uses the supported label even if the historical label disagrees", () => {
    const row = { CODIGO: 3, COD_ACAO: 10, NOME_ACAO: "Reagendar", NOME: "SIM" };
    expect(resultCell(row, "COD_ACAO", actions)).toBe("Concluir sem reagendar (10)");
    expect(resultCell(row, "NOME", actions)).toBe("SIM");
    expect(resultCell({ ...row, COD_ACAO: null }, "COD_ACAO", actions)).toBe("Sem ação definida");
  });
  it("distinguishes a legacy action from a catalog that is still loading", () => {
    const row = { CODIGO: 3, COD_ACAO: 97, NOME_ACAO: "Retorno antigo" };
    expect(resultCell(row, "COD_ACAO", null)).toBe("Retorno antigo (97)");
    expect(resultCell(row, "COD_ACAO", actions)).toBe("Retorno antigo (97) · ação anterior");
  });
  it("sends only changes while preserving legacy values in the concurrency snapshot", () => {
    const row = { CODIGO: 3, NOME: "A", COD_ACAO: 97, NOME_ACAO: "Antigo", WHATS_ACAO: "old" };
    const draft = crmDraft(fields, row);
    expect(crmPayload(fields, { ...draft, NOME: "B" }, row)).toEqual({ NOME: "B" });
    expect(crmExpected(fields, row)).toEqual({
      NOME: "A",
      COD_ACAO: 97,
      NOME_ACAO: "Antigo",
      WHATS_ACAO: "old",
    });
    expect(crmPayload(fields, { ...draft, COD_ACAO: null }, row)).toEqual({ COD_ACAO: null });
    expect(crmPayload(fields, { ...draft, COD_ACAO: "10" }, row)).toEqual({ COD_ACAO: 10 });
    expect(crmPayload(fields, { ...crmDraft(fields), NOME: "C" })).not.toHaveProperty("NOME_ACAO");
  });
  it("uses the instance's enum choices and translates fixed yes/no fields", () => {
    const values = ["ATIVO", "RECEP", "AMBOS"];
    const type = { ...action, key: "TIPO", type: "enum" as const, values };
    expect(resultOptions(type)?.map(resultOptionLabel)).toEqual([
      "Ativo",
      "Receptivo",
      "Ativo e receptivo",
    ]);
    expect(resultOptions({ ...action, key: "WHATS_ALTERAR_AGENDAMENTO" })).toEqual(["1", "0"]);
    expect(resultOptions({ ...action, key: "ALTERA_DURACAO", type: "text" })).toEqual(["S", "N"]);
    expect(resultOptions({ ...action, key: "QTDE_FIDELIZARCOTACAO" })).toBeNull();
  });
});
