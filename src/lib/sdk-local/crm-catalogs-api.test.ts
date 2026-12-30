import { crmMutationConfig } from "./crm-request-context";
const context = { instance: "local-test", token: "fixture-original-token" };
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { describe, expect, it, vi } from "vitest";
import CustomersClient from "./customers.client";

describe("CRM catalog transport", () => {
  it("pins the tenant for phone digit rules and patches only the expected revision and mode", async () => {
    const client = new CustomersClient("http://localhost:8002");
    const rules = { active: false, rules: [] };
    const result = { ddd: "61", mode: "apply-nine", revision: 4 };
    const get = vi.spyOn(client.ax, "get").mockResolvedValue({ data: { data: rules } });
    const patch = vi.spyOn(client.ax, "patch").mockResolvedValue({ data: { data: result } });
    const changes = { mode: "apply-nine" as const, expectedRevision: 3 };

    await expect(client.listPhoneDigitRules(context)).resolves.toEqual(rules);
    await expect(client.updatePhoneDigitRule("61/../", changes, context)).resolves.toEqual(result);
    expect(get).toHaveBeenCalledExactlyOnceWith("/api/crm-catalogs/phone-digit-rules", crmMutationConfig(context));
    expect(patch).toHaveBeenCalledExactlyOnceWith(
      "/api/crm-catalogs/phone-digit-rules/61%2F..%2F",
      changes,
      crmMutationConfig(context),
    );
  });

  it("sends explicit reviewed mappings with pinned tenant and never retries an uncertain coverage write", async () => {
    const client = new CustomersClient("http://localhost:8002");
    const input = { uf: "SP", reviewed: true as const, links: [{ cityId: 1, expectedName: "São Paulo", providerCity: "SÃO PAULO" }] };
    const post = vi.spyOn(client.ax, "post").mockResolvedValue({ data: { data: { added: 1, existing: 0 } } });
    await client.associateDddCities("11", input, context);
    expect(post).toHaveBeenCalledExactlyOnceWith("/api/crm-catalogs/phone-areas/11/cities", input, crmMutationConfig(context));
    post.mockRestore();
    const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => { throw new AxiosError("timeout", AxiosError.ECONNABORTED, config); });
    client.ax.defaults.adapter = adapter;
    await expect(client.associateDddCities("11", input, context)).rejects.toBeInstanceOf(Error);
    expect(adapter).toHaveBeenCalledTimes(1);
  });
  it("pins review credentials and encodes DDD as a single path segment", async () => {
    const client = new CustomersClient("http://localhost:8002");
    const get = vi.spyOn(client.ax, "get").mockResolvedValue({ data: { data: {} } });
    await client.reviewDddCities("11/../../x", context);
    expect(get).toHaveBeenCalledExactlyOnceWith("/api/crm-catalogs/phone-areas/11%2F..%2F..%2Fx/cities", crmMutationConfig(context));
  });
  it("encodes literal search and textual DDD keys without selecting a tenant", async () => {
    const client = new CustomersClient("http://localhost:8002");
    const get = vi
      .spyOn(client.ax, "get")
      .mockResolvedValue({ data: { data: [], page: { totalRows: 0 } } });
    await client.listCrmCatalog("cities", { search: "São & 50%_", id: 0, page: 2, perPage: 20 });
    const url = new URL(get.mock.calls[0][0], "http://localhost");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      search: "São & 50%_",
      id: "0",
      page: "2",
      perPage: "20",
    });
    await client.getCrmCatalog("phone-areas", "A/");
    expect(get.mock.calls[1][0]).toBe("/api/crm-catalogs/phone-areas/A%2F");
  });
  it("sends complete delete preconditions in the body and keeps null values", async () => {
    const client = new CustomersClient("http://localhost:8002");
    const remove = vi
      .spyOn(client.ax, "delete")
      .mockResolvedValue({ data: { message: "Excluído" } });
    const expected = { NOME: null, ORDEM: 0, UF: "SP", ORDEMESTADO: null, ORDEMCIDADE: 9 };
    await client.deleteCrmCatalog("cities", 12, expected, context);
    expect(remove).toHaveBeenCalledExactlyOnceWith("/api/crm-catalogs/cities/12", {
      ...crmMutationConfig(context),
      data: { expected },
    });
  });
  it.each(["create", "update", "delete"])("never retries an uncertain %s", async (operation) => {
    const client = new CustomersClient("http://localhost:8002");
    const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError("timeout", AxiosError.ECONNABORTED, config);
    });
    client.ax.defaults.adapter = adapter;
    const pending =
      operation === "create"
        ? client.createCrmCatalog("origins", { CODIGO: 3, DESCRICAO: "Origem" }, context)
        : operation === "update"
          ? client.updateCrmCatalog("origins", 3, {
              changes: { DESCRICAO: "Outra" },
              expected: { DESCRICAO: null },
            }, context)
          : client.deleteCrmCatalog("origins", 3, { DESCRICAO: null }, context);
    await expect(pending).rejects.toBeInstanceOf(Error);
    expect(adapter).toHaveBeenCalledTimes(1);
  });
});
