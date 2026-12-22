import { describe, expect, it } from "vitest";
import type { User } from "@/lib/sdk-local";
import type { DetailedInternalChat } from "../../internal-context";
import type { DetailedChat } from "../../whatsapp-context";
import { sortChats } from "./sort-chats";

const whatsapp = {
  chatType: "wpp",
  userId: 1,
  isPinned: false,
  startedAt: new Date(3000),
  lastMessage: { timestamp: "1000" },
} as DetailedChat;
const group = {
  chatType: "internal",
  isGroup: true,
  creatorId: 2,
  users: [] as User[],
  startedAt: new Date(2000),
  lastMessage: { timestamp: "2000" },
} as DetailedInternalChat;

describe("ordenação das conversas no Atendimento", () => {
  it("intercala o grupo recebido por socket e as conversas já carregadas pela última mensagem", () => {
    const olderGroup = { ...group, isPinned: false, lastMessage: null };
    for (const chats of [[whatsapp, olderGroup, group], [group, whatsapp, olderGroup]]) {
      expect(sortChats(chats, "lastMessage", "desc", [])).toEqual([group, whatsapp, olderGroup]);
    }
  });

  it("mantém as fixadas primeiro nos dois sentidos e após recarregar o grupo", () => {
    const pinned = { ...whatsapp, isPinned: true, lastMessage: null };
    for (const chat of [group, { ...group, isPinned: false }]) {
      const chats = [whatsapp, chat, pinned];
      expect(sortChats(chats, "lastMessage", "desc", [])).toEqual([pinned, chat, whatsapp]);
      expect(sortChats(chats, "lastMessage", "asc", [])).toEqual([pinned, whatsapp, chat]);
    }
  });

  it("mantém a ordem de entrada em caso de empate, com ou sem preferência explícita", () => {
    const emptyChat = { ...whatsapp, lastMessage: null };
    const emptyGroup = { ...group, lastMessage: null };
    for (const chats of [[emptyChat, emptyGroup], [emptyGroup, emptyChat]]) {
      expect(sortChats(chats, "lastMessage", "desc", [])).toEqual(chats);
    }
  });

  it("respeita o critério escolhido e desempata pela mensagem mais recente", () => {
    const users = [{ CODIGO: 1, NOME: "Ana" }, { CODIGO: 2, NOME: "Bia" }] as User[];
    const chats = [whatsapp, group];
    expect(sortChats(chats, "startedAt", "desc", users)).toEqual([whatsapp, group]);
    expect(sortChats(chats, "userCreator", "desc", users)).toEqual([group, whatsapp]);
    expect(sortChats(chats, "finishedAt", "asc", users)).toEqual([group, whatsapp]);
  });
});
