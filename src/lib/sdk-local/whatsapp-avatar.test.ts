import { expect, it, vi } from "vitest";
import WhatsappClient from "./whatsapp.client";

it("allows a large original photo and keeps the request cancelable without a client deadline", async () => {
  const client = new WhatsappClient("http://fixture.invalid");
  const data = new Blob([new Uint8Array(1024 * 1024 + 1)], { type: "image/png" });
  const get = vi.spyOn(client.ax, "get").mockResolvedValue({ data, status: 200 });
  const { signal } = new AbortController();

  await expect(client.getChatAvatarOriginal(1, signal)).resolves.toBe(data);
  expect(get).toHaveBeenCalledExactlyOnceWith(
    "/api/whatsapp/chats/1/avatar/original",
    expect.objectContaining({ responseType: "blob", timeout: 0, signal }),
  );
});
