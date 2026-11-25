import type { WppMessage } from "@/lib/sdk-local";

type CandidateMessage = Pick<
  WppMessage,
  "id" | "chatId" | "clientId" | "from" | "type" | "agentId"
>;

export function incomingChannel(
  chatId: number,
  messages: readonly CandidateMessage[],
  lastMessage?: CandidateMessage | null,
) {
  let newest: CandidateMessage | undefined;
  function consider(message: CandidateMessage) {
    if (
      message.chatId !== chatId ||
      !message.clientId ||
      message.agentId != null ||
      !message.from ||
      /^(system|bot:|me:|user:|thirdparty:)/i.test(message.from) ||
      /@(g\.us|broadcast|newsletter)$/i.test(message.from) ||
      /^(system|thirdparty|reaction|revoked|protocol|ciphertext|notification|call_log)(:|$)/i.test(
        message.type,
      )
    )
      return;
    if (!newest || message.id > newest.id) newest = message;
  }
  for (const message of messages) consider(message);
  if (lastMessage) consider(lastMessage);
  return newest?.clientId ?? null;
}
