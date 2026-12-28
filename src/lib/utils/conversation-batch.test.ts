import { describe, expect, it, vi } from "vitest";
import type { SendTemplateData } from "../components/send-template-modal";
import { runConversationBatch } from "./conversation-batch";

const item = (id: number, transferChatId: number | null = null) => ({ contact: { id, name: `Contato ${id}` }, transferChatId });
const data = (id: number): SendTemplateData => ({
  expectedClientId: 12,
  components: [],
  template: { id: "aviso", name: "aviso", source: "waba", raw: { id: "15" },
    language: "pt_BR", status: "APPROVED", category: "UTILITY", text: "Olá, {{1}}" },
  templateVariables: {
    bodyValues: [`Contato ${id}`], urlValues: { "0": String(id) }, saudação_tempo: "Olá",
    cliente_cnpj: "", cliente_razao: "", contato_primeiro_nome: "Contato", contato_nome_completo: `Contato ${id}`,
    atendente_nome: "Operador", atendente_nome_exibição: "Operador",
  },
});
const actions = () => ({
  isActive: () => true,
  transfer: vi.fn<(id: number) => Promise<void>>().mockResolvedValue(undefined),
  start: vi.fn<(id: number, template?: SendTemplateData) => Promise<void>>().mockResolvedValue(undefined),
  sendAndWait: vi.fn<(id: number, template: SendTemplateData) => Promise<void>>().mockResolvedValue(undefined),
  progress: vi.fn(),
});

describe("Envio em lote", () => {
  it("envia uma única vez a 100 destinatários e informa o resultado incerto sem trocar as variáveis", async () => {
    const contacts = Array.from({ length: 100 }, (_, i) => item(i + 1));
    const templates = contacts.map(({ contact }) => data(contact.id));
    const api = actions();
    api.sendAndWait.mockImplementation(async (id) => {
      if (id === 41) throw new Error("Confira o histórico antes de reenviar.");
    });
    const result = await runConversationBatch(contacts, templates, true, api);
    expect(api.sendAndWait.mock.calls).toEqual(contacts.map(({ contact }) => [contact.id, data(contact.id)]));
    expect(result).toEqual({ started: 0, transferred: 0, preserved: 0, awaiting: 99,
      failures: [{ id: 41, name: "Contato 41", message: "Confira o histórico antes de reenviar." }] });
    expect(api.start).not.toHaveBeenCalled();
    expect(api.transfer).not.toHaveBeenCalled();
    expect(api.progress).toHaveBeenLastCalledWith(100);
  });

  it("preserva atendimentos na espera e mantém a abertura e transferência no modo imediato", async () => {
    const contacts = [item(1, 51), item(2), item(3, 53), item(4)];
    const templates = [data(2), data(4)];
    const api = actions();
    expect(await runConversationBatch(contacts, templates, true, api)).toMatchObject({ preserved: 2, awaiting: 2 });
    expect(api.transfer).not.toHaveBeenCalled();
    expect(api.sendAndWait.mock.calls).toEqual([[2, data(2)], [4, data(4)]]);
    expect(await runConversationBatch(contacts, templates, false, api)).toMatchObject({ started: 2, transferred: 2 });
    expect(api.transfer.mock.calls).toEqual([[51], [53]]);
    expect(api.start.mock.calls).toEqual([[2, data(2)], [4, data(4)]]);
  });

  it("não inicia atendimento com seleção incompleta e interrompe o lote se a sessão mudar", async () => {
    const api = actions();
    const contacts = [item(1), item(2)];
    expect((await runConversationBatch(contacts, [data(2)], true, api)).failures).toHaveLength(2);
    expect(api.sendAndWait).not.toHaveBeenCalled();
    expect(api.start).not.toHaveBeenCalled();
    api.isActive = () => !api.sendAndWait.mock.calls.length;
    await runConversationBatch(contacts, [data(1), data(2)], true, api);
    expect(api.sendAndWait.mock.calls).toEqual([[1, data(1)]]);
  });
});
