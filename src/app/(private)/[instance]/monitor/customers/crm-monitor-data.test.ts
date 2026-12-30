import { describe, expect, it, vi } from "vitest";
import instancesService from "@/lib/services/instances.service";
import { createCrmStateLookup } from "./crm-monitor-data";
import { emptyCrmDraft, toCrmFilters } from "./filter-values";

vi.mock("@/lib/services/instances.service", () => ({ default: { getStates: vi.fn() } }));

describe("Filtro de UF da Monitoria do CRM", () => {
  it("pagina as 27 UFs do GEO e pesquisa o catálogo inteiro por nome ou sigla", async () => {
    const codes = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
    const getStates = vi.mocked(instancesService.getStates).mockResolvedValue(
      codes.map(code => ({ code, name: code === "SP" ? "São Paulo" : code === "RS" ? "Rio Grande do Sul" : code })),
    );
    const load = createCrmStateLookup();
    const request = { page: 1, pageSize: 20, search: "", searchColumn: "all" as const, signal: new AbortController().signal };
    const first = await load(request);
    const second = await load({ ...request, page: 2 });
    expect(first.totalCount).toBe(27);
    expect(first.items).toHaveLength(20);
    expect(second.items).toHaveLength(7);
    expect([...first.items, ...second.items].map(item => item.id)).toEqual(codes);

    const byName = await load({ ...request, search: "sao paulo" });
    const byCode = await load({ ...request, search: "rs" });
    expect(byName.totalCount).toBe(1);
    expect(byName.items).toEqual([{ id: "SP", label: "SP · São Paulo" }]);
    expect(byCode.items).toEqual([{ id: "RS", label: "RS · Rio Grande do Sul" }]);
    expect(getStates).toHaveBeenCalledTimes(1);

    const draft = emptyCrmDraft();
    draft.lookups.states = [...byName.items, ...byCode.items];
    expect(toCrmFilters(draft)).toEqual({ states: ["SP", "RS"] });
    draft.missing = ["state"];
    expect(toCrmFilters(draft)).toEqual({ missing: ["state"] });
  });
});
