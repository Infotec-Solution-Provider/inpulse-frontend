import { describe, expect, it, vi } from "vitest";
import WhatsappClient from "./whatsapp.client";
import { WppChatPriority } from "./types/whatsapp.types";

describe("urgência da conversa", () => {
  it.each(Object.values(WppChatPriority))("confirma o nível %s no atendimento escolhido", async (priority) => {
    const client = new WhatsappClient("http://fixture.invalid");
    const patch = vi.spyOn(client.ax, "patch").mockResolvedValue({ data: { data: { id: 42, priority } } });
    const { signal } = new AbortController();
    await expect(client.updateChatPriority(42, priority, signal)).resolves.toBe(priority);
    expect(patch).toHaveBeenCalledWith("/api/whatsapp/chats/42/priority", { priority }, { signal });
  });

  it.each([
    { id: 43, priority: WppChatPriority.HIGH },
    { id: 42, priority: WppChatPriority.LOW },
    null,
  ])("rejeita uma confirmação divergente", async (response) => {
    const client = new WhatsappClient("http://fixture.invalid");
    vi.spyOn(client.ax, "patch").mockResolvedValue({ data: { data: response } });
    await expect(client.updateChatPriority(42, WppChatPriority.HIGH)).rejects.toThrow("não confirmou");
  });
});
