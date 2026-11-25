import { expect, it } from "vitest";
import { incomingChannel } from "./incoming-channel";

const incoming = (id: number, clientId: number) => ({
  id,
  clientId,
  chatId: 1,
  from: "5511900000000",
  type: "text",
  agentId: null,
});
it("identifica o canal pela última mensagem recebida do próprio atendimento", () => {
  const messages = [
    incoming(3, 12),
    { ...incoming(8, 23), chatId: 2 },
    { ...incoming(9, 23), agentId: 5 },
    { ...incoming(10, 23), from: "grupo@g.us" },
    { ...incoming(11, 23), from: "bot:triagem" },
    { ...incoming(12, 23), from: "me:10" },
    { ...incoming(13, 23), type: "reaction" },
  ];
  expect(incomingChannel(1, messages)).toBe(12);
  expect(incomingChannel(1, messages, incoming(14, 31))).toBe(31);
  expect(incomingChannel(4, messages)).toBeNull();
});
