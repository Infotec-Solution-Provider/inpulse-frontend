import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdvancedFilters, filterSections } from "./filters";
import {
  type CustomerOption,
  customerCriteria,
  customerLabels,
  filterError,
  selectCustomer,
  selectionText,
  updateFilter,
} from "./model";
import { CustomerRow } from "./results";

const aurora: CustomerOption = {
  id: 90001,
  name: "Aurora Comércio Ltda.",
  tradeName: "Casa Aurora",
  document: "12345678000100",
  city: "Caxias do Sul",
  state: "RS",
  phone: null,
  email: null,
  ownerName: null,
  campaignName: null,
  erpCode: null,
  status: null,
  count: 3,
  historicalNames: [],
  removed: false,
};
const other = { ...aurora, id: 90002, document: "98765432000100", city: "Farroupilha", count: 2 };
const transfer = ["identity", "contact", "location", "registration", "commercial"] as const;

function row(item: CustomerOption, multiple: boolean) {
  return renderToStaticMarkup(
    <CustomerRow
      item={item}
      groupName="customers"
      multiple={multiple}
      checked={true}
      disabled={false}
      onChange={() => {}}
    />,
  );
}

describe("Seletor de clientes", () => {
  it("substitui no modo único e diferencia homônimos no múltiplo sem alterar o filtro aplicado", () => {
    const applied = [aurora];
    expect(row(aurora, false)).toContain('type="radio"');
    expect(selectCustomer(applied, other, false)).toEqual([other]);
    expect(row(aurora, true)).toContain('type="checkbox"');
    const draft = selectCustomer(applied, other, true);
    expect(draft).toEqual([aurora, other]);
    expect(customerLabels(draft)).toEqual([
      "Casa Aurora · Caxias do Sul/RS · 12345678000100",
      "Casa Aurora · Farroupilha/RS · 98765432000100",
    ]);
    expect(selectionText(draft)).toContain("Farroupilha");
    expect(selectCustomer(draft, { ...aurora, name: "Aurora atualizada" }, true)).toEqual([other]);
    expect(applied).toEqual([aurora]);
  });

  it("mostra o documento formatado e o nome histórico quando divergente", () => {
    const html = row({ ...aurora, historicalNames: [aurora.name, "Aurora Antiga"] }, true);
    expect(html).toContain("12.345.678/0001-00");
    expect(html).toContain("Casa Aurora");
    expect(html).toContain("Na transferência · Aurora Antiga");
    expect(html).not.toContain(String(aurora.id));
  });

  it("identifica cadastros excluídos pelo nome disponível sem campos fictícios", () => {
    const html = row(
      {
        ...aurora,
        removed: true,
        name: "",
        tradeName: null,
        city: null,
        state: null,
        document: null,
        historicalNames: ["Loja antiga"],
      },
      true,
    );
    expect(html).toContain("Loja antiga");
    expect(html).toContain("Cadastro removido");
    expect(html).not.toContain("Ver detalhes");
    expect(html).not.toContain(String(aurora.id));
  });

  it("habilita apenas os grupos e campos definidos pela tela", () => {
    const sections = filterSections(transfer);
    expect(sections.map((s) => s.key)).toEqual(transfer);
    expect(filterSections(transfer, ["ddd", "city"]).map((s) => s.key)).toEqual([
      "contact",
      "location",
    ]);
    const html = renderToStaticMarkup(
      <AdvancedFilters
        sections={sections}
        values={{ state: "RS" }}
        onChange={() => {}}
        loadCatalog={async () => []}
      />,
    );
    for (const label of [
      "Identificação",
      "Contato",
      "Localização (1)",
      "Cadastro",
      "Comercial",
      "Código ERP",
    ])
      expect(html).toContain(label);
    expect(html).not.toContain("Compras");
    expect(filterSections([...transfer, "purchases"])).toHaveLength(6);
  });

  it("mantém a UF disponível para cidade e limpa só o município quando a UF muda", () => {
    expect(filterSections(["location"], ["city"])[0].fields.map((f) => f.name)).toEqual([
      "state",
      "cityExact",
    ]);
    const current = { state: "RS", cityExact: "Caxias do Sul", neighborhood: "Centro" };
    expect(updateFilter(current, "state", "rs")).toEqual(current);
    expect(updateFilter(current, "state", "SC")).toEqual({ state: "SC", neighborhood: "Centro" });
    expect(updateFilter(current, "state", "")).toEqual({ neighborhood: "Centro" });
  });

  it("remove só o vínculo incompatível com o operador ou a campanha selecionada", () => {
    expect(updateFilter({ ownerId: "11", unitId: "1" }, "assignment", "representative")).toEqual({
      assignment: "representative",
      unitId: "1",
    });
    expect(updateFilter({ assignment: "none" }, "ownerId", "11")).toEqual({ ownerId: "11" });
    expect(updateFilter({ assignment: "operator" }, "ownerId", "11")).toEqual({
      assignment: "operator",
      ownerId: "11",
    });
    expect(updateFilter({ campaignId: "2" }, "hasCampaign", "no")).toEqual({ hasCampaign: "no" });
    expect(updateFilter({ hasCampaign: "no" }, "campaignId", "2")).toEqual({ campaignId: "2" });
  });

  it("remove o período e bloqueia as datas ao escolher Sem compras", () => {
    const before = {
      purchaseStatus: "yes",
      purchaseFrom: "2026-01-01",
      purchaseTo: "2026-02-01",
    } as const;
    const after = updateFilter(before, "purchaseStatus", "no");
    expect(after).toEqual({ purchaseStatus: "no" });
    expect(updateFilter(after, "purchaseFrom", "2026-01-01")).toEqual(after);
    const html = renderToStaticMarkup(
      <AdvancedFilters
        sections={filterSections(["purchases"])}
        loadCatalog={async () => []}
        values={{ purchaseStatus: [{ value: "no", label: "Sem compras" }] }}
        onChange={() => {}}
      />,
    );
    expect(html.match(/disabled=""/g)).toHaveLength(2);
    expect(html).toContain("Sem compras");
    expect(filterError({ ...before, purchaseTo: "2025-01-01" })).toContain("compras");
    expect(filterError(before)).toBeUndefined();
  });

  it("conserva o par cidade e UF mesmo quando há municípios homônimos", () => {
    const states = ["PR", "SP"].map((value) => ({ value, label: value }));
    const cities = states.map(({ value: state }) => ({
      value: "Flórida",
      label: "Flórida",
      state,
    }));
    const both = { state: states, cityExact: cities };
    expect(customerCriteria(both)).toEqual({
      state: ["PR", "SP"],
      cityExact: [
        { city: "Flórida", state: "PR" },
        { city: "Flórida", state: "SP" },
      ],
    });
    expect(customerCriteria(updateFilter(both, "state", [states[1]]))).toEqual({
      state: "SP",
      cityExact: "Flórida",
    });
    expect(customerCriteria(updateFilter(both, "state", []))).toEqual({});
  });

  it("combina listas por vínculo e trata todas as alternativas de presença como qualquer", () => {
    const choices = (...items: string[]) => items.map((value) => ({ value, label: "descrição" }));
    const values = {
      assignment: choices("none", "representative"),
      hasDocument: choices("yes", "no"),
      unitId: choices("9", "10"),
      campaignId: choices("22"),
    };
    expect(customerCriteria(values)).toEqual({
      assignment: ["none", "representative"],
      unitId: ["9", "10"],
      campaignId: "22",
    });
    expect(customerCriteria(updateFilter(values, "ownerId", choices("42", "33")))).toEqual({
      unitId: ["9", "10"],
      campaignId: "22",
      ownerId: ["42", "33"],
    });
    expect(customerCriteria(updateFilter(values, "hasCampaign", choices("no")))).toEqual({
      assignment: ["none", "representative"],
      unitId: ["9", "10"],
      hasCampaign: "no",
    });
  });

  it("remove só as restrições incompatíveis ao alterar dados de cadastro", () => {
    const changed = updateFilter({ ddd: "11", phone: "98123", city: "Salvador" }, "hasPhone", "no");
    expect(changed).toEqual({ city: "Salvador", hasPhone: "no" });
    expect(updateFilter(changed, "phone", "99123")).toEqual({ city: "Salvador", phone: "99123" });
    expect(updateFilter({ hasDocument: "no" }, "document", "123")).toEqual({ document: "123" });
    expect(updateFilter({ owner: "Ana" }, "assignment", "none")).toEqual({ assignment: "none" });
    expect(updateFilter({ hasErpCode: "no" }, "erpCode", "01")).toEqual({ erpCode: "01" });
    expect(updateFilter({ email: "@org" }, "hasEmail", "no")).toEqual({ hasEmail: "no" });
    expect(updateFilter({ campaign: "Varejo" }, "hasCampaign", "no")).toEqual({
      hasCampaign: "no",
    });
  });

  it("aceita o início do CEP e o número formatado, preservando zeros à esquerda", () => {
    for (const zipCode of ["0", "01.2", "01.234-567", "01234 567"])
      expect(filterError({ zipCode })).toBeUndefined();
    for (const zipCode of ["--", "01x", "123456789"])
      expect(filterError({ zipCode })).toContain("CEP");
    expect(filterError({ stateRegistration: "./" })).toContain("RG");
  });

  it("aceita telefone e documento formatados e evita consultas com valores inválidos", () => {
    expect(updateFilter({}, "state", "rs")).toEqual({ state: "RS" });
    expect(
      filterError({
        document: "12.345.678/0001-00",
        phone: "+55 (54) 3000-0180",
        ddd: "54",
        crmCode: "0123",
        state: "RS",
      }),
    ).toBeUndefined();
    for (const filters of [
      { document: "..." },
      { phone: "ABC" },
      { ddd: "123" },
      { crmCode: "12x" },
      { state: "R" },
      { registeredFrom: "2026-02-01", registeredTo: "2026-01-31" },
    ])
      expect(filterError(filters)).toBeTruthy();
  });
});
