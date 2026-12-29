import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EmailCustomerLookup, readEmailCustomer } from "./email-recipient-picker";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/services/customers.service", () => ({ default: { ax: { get } } }));
vi.mock("@/app/auth-context", () => ({
  useAuthContext: () => ({ instance: "tenant-a", token: "test-token", user: { CODIGO: 1 } }),
}));

const customer = {
  CODIGO: 42,
  RAZAO: "Solar Móveis",
  EMAIL: "comercial@solar.example",
  OBS_ADMIN: "Observação interna",
  OBS_OPERADOR: "Nota da equipe",
};
const detail = { customer, contacts: [], callHistory: [{ OBS: "Observação de outra ligação" }] };

describe("Busca dos destinatários de e-mail", () => {
  beforeEach(() => {
    get.mockReset();
  });

  it("não seleciona nem carrega um cadastro ao abrir a busca", () => {
    const onSelect = vi.fn();
    const html = renderToStaticMarkup(<EmailCustomerLookup onSelect={onSelect} />);
    expect(html).toContain("Buscar cliente no CRM");
    expect(onSelect).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
  });

  it("consulta na empresa da sessão e não repassa histórico ou notas internas à composição", async () => {
    const signal = new AbortController().signal;
    get.mockResolvedValueOnce({ data: { data: detail } });
    const result = await readEmailCustomer(
      42,
      { instance: "tenant-a", token: "test-token" },
      signal,
    );
    expect(get).toHaveBeenLastCalledWith(
      "/api/customers/42/full",
      expect.objectContaining({
        headers: { Authorization: "Bearer test-token", "x-crm-instance": "tenant-a" },
        signal,
        skipAuthRefresh: true,
      }),
    );
    expect(result.customer.EMAIL).toBe(customer.EMAIL);
    expect(result.customer).not.toHaveProperty("OBS_ADMIN");
    expect(result.customer).not.toHaveProperty("OBS_OPERADOR");
    expect(result).not.toHaveProperty("callHistory");
  });

  it("recusa respostas que identificam outra ficha", async () => {
    get.mockResolvedValueOnce({ data: { data: detail } });
    await expect(
      readEmailCustomer(43, { instance: "tenant-a", token: "test-token" }),
    ).rejects.toThrow("Ficha indisponível");
  });
});
