import { WhatsappClient, WppMessage } from "@/lib/sdk-local";
import { Formatter, Logger } from "@in.pulse-crm/utils";
import { Dispatch, RefObject, SetStateAction, startTransition } from "react";
import { DetailedChat } from "@/app/(private)/[instance]/whatsapp-context";
import { DetailedInternalChat } from "@/app/(private)/[instance]/internal-context";
import {
  canonicalMentionIdentity,
  EMPTY_MENTION_DIRECTORY,
  MentionDirectory,
  mentionDisplayText,
  preserveMessageMentionMetadata,
} from "../utils/message-mentions";
import mergeMessageUpdate from "../merge-message-update";
import mergeMessagesById, { compareMessageChronology } from "../merge-messages-by-id";

interface ReceiveMessageCallbackProps {
  message: WppMessage;
  pushUserId?: number;
}

const types: Record<string, string> = {
  image: "Enviou uma imagem.",
  video: "Enviou um vídeo.",
  audio: "Enviou um áudio.",
  ptt: "Enviou uma mensagem de voz.",
  document: "Enviou um documento.",
  file: "Enviou um arquivo.",
};

export default function ReceiveMessageHandler(
  api: WhatsappClient,
  setMessages: Dispatch<SetStateAction<Record<number, WppMessage[]>>>,
  setCurrentChatMessages: Dispatch<SetStateAction<WppMessage[]>>,
  setChats: Dispatch<SetStateAction<DetailedChat[]>>,
  chatRef: RefObject<DetailedChat | DetailedInternalChat | null>,
  chats: DetailedChat[],
  notify?: (payload: {
    event: "new_message";
    title: string;
    body: string;
    isChatFocused: boolean;
    pushUserId?: number;
  }) => void,
  getMentionDirectory: () => MentionDirectory = () => EMPTY_MENTION_DIRECTORY,
) {
  return ({ message, pushUserId }: ReceiveMessageCallbackProps) => {
    if (!message.from.startsWith("me") && !message.from.startsWith("system")) {
      const matchedChat = chats.find((chat) => {
        return chat.contactId === message.contactId;
      });
      const parts = message.from.split(":");
      let raw = message.from;
      if (parts.length === 3) {
        raw = parts[2];
      } else if (parts.length === 2) {
        raw = parts[1];
      }
      const contactName = matchedChat?.contact?.name;
      let title = contactName || "Nova mensagem";
      // An unknown/LID sender must not be formatted as a phone or prevent message ingestion.
      const identity = canonicalMentionIdentity(raw);
      if (!contactName && identity?.endsWith("@s.whatsapp.net")) {
        try {
          title = Formatter.phone(identity.split("@")[0]);
        } catch {
          /* Keep neutral title. */
        }
      }

      const isTextMsg = ["chat", "text"].includes(message.type);
      const isCurrentWppChat =
        chatRef.current?.chatType === "wpp" && chatRef.current.contactId === message.contactId;

      notify?.({
        event: "new_message",
        title,
        body:
          isTextMsg || (message.type !== "vcard" && message.body?.trim())
            ? mentionDisplayText(message.body || "", message.mentionEntities, getMentionDirectory())
            : types[message.type] || "Enviou um arquivo",
        isChatFocused: !!isCurrentWppChat,
        pushUserId,
      });
    }

    startTransition(() => {
      setMessages((prev) => {
        const contactId = message.contactId || 0;
        const previous = prev[contactId] ?? [];
        return {
          ...prev,
          [contactId]: mergeMessagesById(previous, [message], mergeMessageUpdate),
        };
      });

      const x = chatRef.current;

      setChats((prev) =>
        prev
          .map((chat) => {
            if (chat.contactId === message.contactId) {
              const isCurrentWppChat = x?.chatType === "wpp" && x.contactId === message.contactId;
              const isFromMe = message.from.startsWith("me");
              const isUnread = !isCurrentWppChat && (chat.isUnread || !isFromMe);

              return {
                ...chat,
                isUnread: isUnread,
                lastMessage:
                  chat.lastMessage && compareMessageChronology(message, chat.lastMessage) < 0
                    ? chat.lastMessage
                    : chat.lastMessage?.id === message.id
                      ? mergeMessageUpdate(chat.lastMessage, message)
                      : preserveMessageMentionMetadata(chat.lastMessage ?? undefined, message),
              };
            }

            return chat;
          })
          .sort((a, b) =>
            (a.lastMessage?.timestamp || 0) < (b.lastMessage?.timestamp || 0) ? 1 : -1,
          ),
      );

      if (x && x.chatType === "wpp" && x.contactId === message.contactId) {
        setCurrentChatMessages((prev) => mergeMessagesById(prev, [message], mergeMessageUpdate));

        // TODO: Change the logic to only update the received message;
        if (message.to.startsWith("me") && message.status !== "READ" && message.contactId) {
          api.markContactMessagesAsRead(message.contactId || 0).catch((error) => {
            Logger.error(
              `[WPP_MESSAGE] markContactMessagesAsRead error | chatId: ${message.chatId} | contactId: ${message.contactId}`,
              error,
            );
          });
        }
      }
    });
  };
}
