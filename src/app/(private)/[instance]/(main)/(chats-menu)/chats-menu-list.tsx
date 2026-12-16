import { AuthContext } from "@/app/auth-context";
import MessageMentionText from "@/lib/components/message-mention-text";
import filesService from "@/lib/services/files.service";
import { isExternalOperator } from "@/lib/permissions/operator-access";
import { availableWalletFilter } from "@/lib/reducers/chats-filter.reducer";
import { mentionDisplayText, type MentionDirectory } from "@/lib/utils/message-mentions";
import { useContext, useMemo } from "react";
import { toast } from "react-toastify";
import { DetailedInternalChat, InternalChatContext } from "../../internal-context";
import { DetailedChat, WhatsappContext } from "../../whatsapp-context";
import ChatsMenuItem, { type ConversationOwner } from "./chats-menu-item";
import { Virtuoso } from "react-virtuoso";
import { MonitorEmptyState } from "@/lib/ui-system/components";
import ChatListMessagePreview from "./chat-list-message-preview";

type CombinedChat = DetailedChat | DetailedInternalChat;

function getMessagePreview(chat: CombinedChat, directory: MentionDirectory) {
  const lastMessage = chat.lastMessage;
  if (!lastMessage) return { message: "Nenhuma mensagem" };
  if (lastMessage.type === "vcard" || !lastMessage.body?.trim()) {
    return { message: <ChatListMessagePreview type={lastMessage.type} /> };
  }

  const messageText = mentionDisplayText(lastMessage.body, lastMessage.mentionEntities, directory);
  if (chat.chatType === "wpp" || chat.wppGroupId) {
    return {
      message: (
        <MessageMentionText
          text={lastMessage.body}
          mentionEntities={lastMessage.mentionEntities}
          format="whatsapp"
          compact
        />
      ),
      mentionText: messageText,
    };
  }
  return { message: messageText };
}

const matchesFilter = (chat: CombinedChat, search: string) => {
  if (chat.chatType === "wpp") {
    const onlyDigits = search.replace(/\D/g, "");
    const matchCnpj = chat.customer?.CPF_CNPJ?.includes(search);
    const matchCompanyName = chat.customer?.RAZAO?.toLowerCase().includes(search.toLowerCase());
    const matchTradeName = chat.customer?.FANTASIA?.toLowerCase().includes(search.toLowerCase());
    const matchCustomerErp = chat.customer?.COD_ERP === search;
    const matchCustomerId = chat.customer?.CODIGO?.toString() === search;
    const matchName = chat.contact?.name?.toLowerCase().includes(search.toLowerCase());
    const matchContactPhone =
      onlyDigits && chat.contact?.phone && chat.contact.phone.includes(onlyDigits);

    return (
      matchCnpj ||
      matchCompanyName ||
      matchTradeName ||
      matchCustomerErp ||
      matchCustomerId ||
      matchName ||
      matchContactPhone
    );
  }

  if (chat.chatType === "internal") {
    const matchName = chat.users.some((u) => u.NOME.toLowerCase().includes(search.toLowerCase()));
    const matchGroupName = chat?.groupName?.toLowerCase().includes(search.toLowerCase());

    return matchName || matchGroupName;
  }
  return false;
};

export default function ChatsMenuList({ walletNames }: { walletNames?: ReadonlyMap<number, string> | null }) {
  const { instance, user } = useContext(AuthContext);
  const isExternal = isExternalOperator(user?.NIVEL);
  const {
    chats,
    openChat,
    currentChat,
    chatFilters,
    changeChatFilters,
    updateChatPreference: updateWppPreference,
  } = useContext(WhatsappContext);
  const {
    internalChats,
    openInternalChat,
    users,
    mentionDirectory,
    updateChatPreference: updateInternalPreference,
  } = useContext(InternalChatContext);
  const operatorId = user?.CODIGO;
  const canViewSupervision = user?.NIVEL === "ADMIN";
  const walletFilter = availableWalletFilter(chatFilters.walletFilter, walletNames, canViewSupervision);

  const updatePreference = async (
    type: "wpp" | "internal",
    chatId: number,
    action: "pin" | "unpin" | "read" | "unread",
  ) => {
    try {
      await (type === "wpp" ? updateWppPreference : updateInternalPreference)(type, chatId, action);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Não foi possível atualizar a conversa.",
      );
    }
  };

  const filteredChats = useMemo(() => {
    const validChats = Array.isArray(chats) ? chats : [];
    const validInternalChats = Array.isArray(internalChats) ? internalChats : [];

    const combinedChats: (DetailedInternalChat | DetailedChat)[] = [
      ...validChats,
      ...validInternalChats,
    ];

    const result = combinedChats.filter((chat) => {
      if (isExternal && chat.chatType !== "internal") {
        return false;
      }

      if (isExternal && chat.chatType === "internal" && chat.isGroup) {
        return false;
      }

      if (chatFilters.showingType === "scheduled" && !("schedule" in chat)) {
        return false;
      }
      if (chatFilters.showingType === "internal" && chat.chatType !== "internal") {
        return false;
      }
      if (chatFilters.showingType === "external" && chat.chatType !== "wpp") {
        return false; /*  */
      }
      if (chatFilters.showingType === "unread" && !chat.isUnread) {
        return false;
      }
      if (chatFilters.showingType === "mine" &&
          (chat.chatType !== "wpp" || chat.instance !== instance || !operatorId || chat.userId !== operatorId || chat.walletId)) {
        return false;
      }
      if (chatFilters.showingType === "wallets") {
        if (chat.chatType !== "wpp") return false;
        const supervised = canViewSupervision && chat.instance === instance && chat.userId === -1;
        if (walletFilter === "supervision") {
          if (!supervised) return false;
        } else if (walletFilter != null) {
          if (chat.instance !== instance || chat.walletId !== walletFilter) return false;
        } else if (!chat.walletId && !supervised) {
          return false;
        }
      }
      return chatFilters.search.length === 0 || matchesFilter(chat, chatFilters.search);
    });
    return result;
  }, [chats, internalChats, chatFilters, isExternal, instance, operatorId, canViewSupervision, walletFilter]);

  const sortedChats = useMemo(() => {
    const getUserCreatorName = (chat: CombinedChat): string => {
      if (chat.chatType === "wpp") {
        // For WhatsApp chats, prefer assigned user name via userId
        const uid = (chat as any).userId as number | undefined;
        const assigned = uid ? users.find((u) => u.CODIGO === uid)?.NOME : undefined;
        return String(assigned || "").toLowerCase();
      }
      // Internal chats: use creatorId if available, else first participant's name
      const internal = chat as DetailedInternalChat;
      const creatorId = (internal as any).creatorId as number | undefined;
      const creator = creatorId ? users.find((u) => u.CODIGO === creatorId)?.NOME : undefined;
      return String(creator || internal.users?.[0]?.NOME || "").toLowerCase();
    };

    const getDate = (
      chat: CombinedChat,
      key: "startedAt" | "finishedAt" | "lastMessage",
    ): number => {
      if (key === "lastMessage") {
        return chat.lastMessage ? Number((chat as any).lastMessage.timestamp) : 0;
      }
      const value = (chat as any)[key];
      if (!value) return 0;
      try {
        return new Date(value).getTime();
      } catch {
        const num = Number(value);
        return Number.isFinite(num) ? num : 0;
      }
    };

    const multiplier = chatFilters.sortOrder === "asc" ? 1 : -1;
    const sortBy = chatFilters.sortBy;

    const result = [...filteredChats].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (sortBy === "userCreator") {
        const an = getUserCreatorName(a);
        const bn = getUserCreatorName(b);
        if (an < bn) return -1 * multiplier;
        if (an > bn) return 1 * multiplier;
        // tie-breaker by last message desc
        const at = getDate(a, "lastMessage");
        const bt = getDate(b, "lastMessage");
        return (bt - at) * (multiplier === 1 ? 1 : 1); // keep consistent tiebreaker
      }

      // date-based
      const at = getDate(a, sortBy as any);
      const bt = getDate(b, sortBy as any);
      if (at < bt) return -1 * multiplier;
      if (at > bt) return 1 * multiplier;
      // tie-breaker: last message desc
      const alt = getDate(a, "lastMessage");
      const blt = getDate(b, "lastMessage");
      return blt - alt;
    });
    return result;
  }, [filteredChats, chatFilters.sortBy, chatFilters.sortOrder]);

  if (!sortedChats.length) {
    const hasFilters =
      Boolean(chatFilters.search) || chatFilters.showingType !== (isExternal ? "internal" : "all");
    return (
      <div className="attendance-conversation-empty">
        <MonitorEmptyState
          title={hasFilters ? "Nenhuma conversa encontrada" : "Nenhuma conversa disponível"}
          description={
            hasFilters
              ? "Tente outro nome, telefone ou documento, ou ajuste os filtros."
              : "Suas conversas aparecerão aqui quando um atendimento for iniciado."
          }
          onReset={
            hasFilters
              ? () => {
                  changeChatFilters({ type: "change-search", search: "" });
                  changeChatFilters({
                    type: "change-showing-type",
                    showingType: isExternal ? "internal" : "all",
                  });
                }
              : undefined
          }
        />
      </div>
    );
  }

  return (
    <Virtuoso
      className="attendance-conversation-list scrollbar-whatsapp"
      role="list"
      aria-label="Lista de conversas"
      data={sortedChats}
      increaseViewportBy={240}
      computeItemKey={(_, chat) => `${chat.chatType}:${chat.id}`}
      itemContent={(_, chat) => {
        const preview = getMessagePreview(chat, mentionDirectory);
        if (chat.chatType === "internal") {
          const names = chat.isGroup ? chat.groupName! : chat.users.map((u) => u.NOME).join(" e ");
          let avatar: string | undefined = undefined;

          if (chat.isGroup && chat.groupImageFileId) {
            avatar = filesService.getFileDownloadUrl(chat.groupImageFileId);
          }

          if (!chat.isGroup) {
            const otherUser = chat.users.find((u) => u.CODIGO !== user?.CODIGO);
            const avatarUrl =
              otherUser?.AVATAR_ID && filesService.getFileDownloadUrl(otherUser.AVATAR_ID);
            avatar = avatarUrl || undefined;
          }

          return (
            <ChatsMenuItem
              isUnread={chat.isUnread}
              isPinned={chat.isPinned}
              onTogglePin={() =>
                void updatePreference("internal", chat.id, chat.isPinned ? "unpin" : "pin")
              }
              onToggleUnread={() =>
                void updatePreference("internal", chat.id, chat.isUnread ? "read" : "unread")
              }
              isOpen={currentChat?.id === chat.id && currentChat?.chatType === "internal"}
              key={`internal-chat:${chat.id}`}
              name={names}
              {...preview}
              messageDate={chat.lastMessage ? new Date(+chat.lastMessage.timestamp) : null}
              kind={chat.isGroup ? "group" : "internal"}
              onClick={() => openInternalChat(chat)}
              avatar={avatar}
            />
          );
        }
        const sameTenant = chat.instance === instance;
        const walletName = sameTenant && chat.walletId
          ? walletNames?.get(chat.walletId)
          : undefined;
        let owner: ConversationOwner | undefined;
        if (chat.walletId) {
          owner = { kind: "wallet", label: walletName || "Carteira compartilhada" };
        } else if (chat.userId === -1) {
          owner = { kind: "supervision", label: "Supervisão" };
        } else if (sameTenant && operatorId && chat.userId === operatorId) {
          owner = { kind: "personal", label: "Minha" };
        }
        return (
          <ChatsMenuItem
            priority={chat.priority}
            owner={owner}
            isUnread={chat.isUnread}
            isPinned={chat.isPinned}
            onTogglePin={() =>
              void updatePreference("wpp", chat.id, chat.isPinned ? "unpin" : "pin")
            }
            onToggleUnread={() =>
              void updatePreference("wpp", chat.id, chat.isUnread ? "read" : "unread")
            }
            isOpen={currentChat?.id === chat.id && currentChat?.chatType === "wpp"}
            key={`chat:${chat.id}`}
            name={chat.contact?.name || "Contato excluído"}
            customer={chat.customer?.FANTASIA?.trim() || chat.customer?.RAZAO?.trim() || undefined}
            avatar={chat.avatarEligible && chat.instance !== instance ? undefined : chat.avatarUrl ?? undefined}
            lazyAvatar={chat.avatarEligible}
            {...preview}
            messageDate={chat.lastMessage ? new Date(+chat.lastMessage.timestamp) : null}
            kind="whatsapp"
            isScheduled={Boolean(chat.schedule)}
            onClick={() => openChat(chat)}
          />
        );
      }}
    />
  );
}
