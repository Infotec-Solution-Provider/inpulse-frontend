import { AuthContext } from "@/app/auth-context";
import type { InternalMessage } from "@/lib/sdk-local";
import type { InternalMonitorHistory } from "@/lib/sdk-local/whatsapp.client";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AppContext } from "../../app-context";
import { InternalChatContext } from "../../internal-context";
import { useWhatsappContext } from "../../whatsapp-context";
import GroupMessage from "./group-message";

function getMessageStyle(message: InternalMessage, userId: number | undefined) {
  if (message.from.startsWith("system")) return "system";
  return message.from === `user:${userId}` ? "sent" : "received";
}

function messageTime(message: InternalMessage) {
  const timestamp = Number(message.timestamp) || 0;
  return timestamp < 1e11 ? timestamp * 1000 : timestamp;
}

export default function ChatMessagesListMonitor({ chatId }: { chatId: number }) {
  const { wppApi } = useWhatsappContext();
  const { closeModal } = useContext(AppContext);
  const { currentInternalChatMessages, users } = useContext(InternalChatContext);
  const { instance, token, user } = useContext(AuthContext);
  const sessionScope = JSON.stringify([instance, user?.CODIGO, user?.NIVEL]);
  const [initialSessionScope] = useState(sessionScope);
  const sameSession = !!token && sessionScope === initialSessionScope;
  const listRef = useRef<HTMLUListElement>(null);
  const distanceFromBottom = useRef(0);
  const [request, setRequest] = useState<{ beforeId?: number }>({});
  const [history, setHistory] = useState<InternalMonitorHistory | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    if (!sameSession) closeModal();
  }, [sameSession, closeModal]);

  useEffect(() => {
    if (!sameSession) return;
    const controller = new AbortController();
    wppApi.current.getInternalMonitorHistory(chatId, request.beforeId, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return;
        const list = listRef.current;
        const olderPage = request.beforeId !== undefined;
        distanceFromBottom.current = olderPage && list ? list.scrollHeight - list.scrollTop : 0;
        setHistory((current) => olderPage && current ? {
          messages: [...page.messages, ...current.messages],
          quotedMessages: [...page.quotedMessages, ...current.quotedMessages],
          nextCursor: page.nextCursor,
        } : page);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, [chatId, request, sameSession, wppApi]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && history) list.scrollTop = list.scrollHeight - distanceFromBottom.current;
  }, [history]);

  const messages = useMemo(() => {
    if (!history) return [];
    const latest = history.messages.at(-1);
    const latestTime = latest ? messageTime(latest) : 0;
    const newerMessages = currentInternalChatMessages.filter((message) => {
      const time = messageTime(message);
      return message.internalChatId === chatId && (
        !latest || time > latestTime || (time === latestTime && message.id > latest.id)
      );
    });
    return [...history.messages, ...newerMessages];
  }, [chatId, currentInternalChatMessages, history]);
  const quotes = useMemo(() => new Map([
    ...(history?.quotedMessages ?? []), ...messages,
  ].map((message) => [message.id, message])), [history, messages]);
  const usersById = useMemo(() => new Map(users.map((user) => [user.CODIGO, user])), [users]);
  const authorName = (message: InternalMessage) =>
    usersById.get(Number(message.from.split(":")[1]))?.NOME ?? "Desconhecido";

  const load = (beforeId?: number) => {
    setStatus("loading");
    setRequest({ beforeId });
  };

  if (!sameSession) return null;

  return (
    <ul className="scrollbar-whatsapp flex h-full w-full flex-col gap-2 overflow-y-auto p-2" ref={listRef}>
      {status === "loading" && <li role="status" className="p-2 text-center">Carregando mensagens…</li>}
      {status === "error" && (
        <li className="p-2 text-center">
          <p role="alert">Não foi possível carregar as mensagens.</p>
          <button type="button" className="underline" onClick={() => load(request.beforeId)}>
            Tentar novamente
          </button>
        </li>
      )}
      {status === "ready" && history?.nextCursor != null && (
        <li className="p-2 text-center">
          <button type="button" className="underline" onClick={() => load(history.nextCursor ?? undefined)}>
            Carregar mensagens anteriores
          </button>
        </li>
      )}
      {status === "ready" && messages.length === 0 && (
        <li className="p-2 text-center">Esta conversa ainda não tem mensagens.</li>
      )}
      {messages.map((message, index) => {
        const quoted = message.quotedId == null ? undefined : quotes.get(message.quotedId);
        return (
          <GroupMessage
            key={message.id}
            id={message.id}
            style={getMessageStyle(message, user?.CODIGO)}
            groupFirst={messages[index - 1]?.from !== message.from}
            sentBy={authorName(message)}
            text={message.body}
            mentionEntities={message.mentionEntities}
            type={message.type}
            date={new Date(messageTime(message))}
            status={message.status}
            fileId={message.fileId}
            fileName={message.fileName}
            fileType={message.fileType}
            fileSize={message.fileSize}
            isForwarded={message.isForwarded}
            isEdited={message.isEdited}
            reaction={message.reaction}
            reactions={message.reactions}
            quotedMessage={quoted && {
              id: quoted.id,
              style: getMessageStyle(quoted, user?.CODIGO),
              text: quoted.body,
              author: authorName(quoted),
              mentionEntities: quoted.mentionEntities,
              fileId: quoted.fileId,
              fileName: quoted.fileName,
              fileType: quoted.fileType,
            }}
          />
        );
      })}
    </ul>
  );
}
