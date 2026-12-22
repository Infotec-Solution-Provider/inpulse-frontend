import type { ChatsFiltersState } from "@/lib/reducers/chats-filter.reducer";
import type { User } from "@/lib/sdk-local";
import type { DetailedInternalChat } from "../../internal-context";
import type { DetailedChat } from "../../whatsapp-context";

export type CombinedChat = DetailedChat | DetailedInternalChat;

function lastMessageTime(chat: CombinedChat) {
  return Number(chat.lastMessage?.timestamp ?? 0);
}

function creatorName(chat: CombinedChat, users: User[]) {
  const id = chat.chatType === "wpp" ? chat.userId : chat.creatorId;
  const name = id ? users.find((user) => user.CODIGO === id)?.NOME : undefined;
  const fallback = chat.chatType === "internal" ? chat.users?.[0]?.NOME : undefined;
  return (name || fallback || "").toLowerCase();
}

export function sortChats(
  chats: readonly CombinedChat[],
  sortBy: ChatsFiltersState["sortBy"],
  sortOrder: ChatsFiltersState["sortOrder"],
  users: User[],
) {
  const direction = sortOrder === "asc" ? 1 : -1;
  return [...chats].sort((a, b) => {
    // O evento de criação pode chegar sem a preferência de fixação da sessão.
    const aPinned = a.isPinned ?? false;
    const bPinned = b.isPinned ?? false;
    if (aPinned !== bPinned) return aPinned ? -1 : 1;

    if (sortBy === "userCreator") {
      const first = creatorName(a, users);
      const second = creatorName(b, users);
      if (first !== second) return first < second ? -direction : direction;
    } else if (sortBy === "lastMessage") {
      return (lastMessageTime(a) - lastMessageTime(b)) * direction;
    } else {
      const first = a[sortBy];
      const second = b[sortBy];
      const difference =
        (first ? new Date(first).getTime() : 0) - (second ? new Date(second).getTime() : 0);
      if (difference) return difference * direction;
    }
    return lastMessageTime(b) - lastMessageTime(a);
  });
}
