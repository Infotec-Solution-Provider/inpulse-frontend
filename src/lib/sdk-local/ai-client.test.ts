import { describe, expect, it, vi } from "vitest";
import AiClient from "./ai.client";

const sessionPath = "/api/ai/supervisor-chat/sessions/4";
const actionPath = `${sessionPath}/actions/7`;
const auth = { headers: { Authorization: "Bearer abc" } };

describe("contrato de revisão e consulta de ações do Assistente", () => {
  it("confirma a revisão exibida mantendo o endpoint de decisão", async () => {
    const client = new AiClient("http://localhost:8008");
    const post = vi.spyOn(client.ax, "post").mockResolvedValue({ data: { data: { id: 7, status: "EXECUTED" } } });
    const decision = { decision: "CONFIRM", revision: "rev-1" } as const;
    await expect(client.decideSupervisorAction(4, 7, decision, "abc")).resolves.toMatchObject({ status: "EXECUTED" });
    expect(post).toHaveBeenCalledExactlyOnceWith(`${actionPath}/decision`, decision, auth);
  });

  it("consulta e devolve o estado atual da ação", async () => {
    const client = new AiClient("http://localhost:8008");
    const get = vi.spyOn(client.ax, "get").mockResolvedValue({ data: { data: { id: 7, status: "UNKNOWN" } } });
    await expect(client.getSupervisorAction(4, 7, "abc")).resolves.toMatchObject({ status: "UNKNOWN" });
    expect(get).toHaveBeenCalledExactlyOnceWith(actionPath, auth);
  });

  it("recupera a ação pelo detalhe da sessão quando o servidor antigo não conhece a rota", async () => {
    const client = new AiClient("http://localhost:8008");
    const get = vi.spyOn(client.ax, "get")
      .mockRejectedValueOnce(new Error("Rota não encontrada", { cause: { isAxiosError: true, response: { status: 404 } } }))
      .mockResolvedValueOnce({ data: { data: { actions: [{ id: 7, status: "EXECUTED" }] } } });
    const post = vi.spyOn(client.ax, "post");
    await expect(client.getSupervisorAction(4, 7, "abc")).resolves.toMatchObject({ status: "EXECUTED" });
    expect(get).toHaveBeenNthCalledWith(1, actionPath, auth);
    expect(get).toHaveBeenNthCalledWith(2, sessionPath, auth);
    expect(post).not.toHaveBeenCalled();
  });

  it("propaga o bloqueio de acesso sem tentar outra rota", async () => {
    const client = new AiClient("http://localhost:8008");
    const forbidden = new Error("Acesso bloqueado", { cause: { isAxiosError: true, response: { status: 403 } } });
    const get = vi.spyOn(client.ax, "get").mockRejectedValue(forbidden);
    await expect(client.getSupervisorAction(4, 7, "abc")).rejects.toBe(forbidden);
    expect(get).toHaveBeenCalledTimes(1);
  });
});
