"use client";

import { Alert, Button, CircularProgress } from "@mui/material";
import { MessageSquareReply } from "lucide-react";
import { OperationalPanel, UiIcon } from "@/lib/ui-system";
import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { InternalMessage, WppMessage } from "@/lib/sdk-local";
import { AuthContext } from "@/app/auth-context";
import { readRequestLimitMessage } from "@/lib/utils/read-request-limit";
import toDateString from "@/lib/utils/date-string";
import { AppContext } from "../../app-context";
import useInternalChatContext, { type DetailedInternalChat } from "../../internal-context";
import { useWhatsappContext, type DetailedChat } from "../../whatsapp-context";
import ChatMessagesList from "../../(main)/(chat)/chat-messages-list";
import ChatSendMessageArea from "../../(main)/(chat)/chat-send-message-area";
import Message from "../../(main)/(chat)/message";
import GroupMessage from "../../(main)/(chat)/group-message";
import { getMonitorParticipants } from "../(functions)/get-card-props";
import { loadMonitorHistory, monitorMessageDate } from "../history";
import { mergeMonitorHistoryMessages } from "../history-state";
import { MonitorRequestGate } from "../request-gate";
import type { MonitorOperational } from "../types";
import { lastMessageChannelLabel } from "../channel-label";
import { AttendanceActionTimeline } from "@/lib/components/attendance-action-timeline";
import { parseAttendanceTransferNotice } from "@/lib/components/attendance-transfer-notice";
import { ChatPriorityMark, chatPriorityHighlight } from "@/lib/components/chat-priority";
import ConversationActionsMenu from "./conversation-actions-menu";
import type { WppChatPriority } from "@/lib/sdk-local/types/whatsapp.types";

export default function MonitorConversationPreview({
  chat,
  onPriorityChange,
}: {
  chat: (DetailedChat | DetailedInternalChat) & { operational?: MonitorOperational };
  onPriorityChange?: (priority: WppChatPriority) => Promise<void>;
}) {
  const { closeModal } = useContext(AppContext);
  const { instance, user, token, impersonating } = useContext(AuthContext);
  const { openChat, isReadOnlyMode } = useWhatsappContext();
  const { openInternalChat, users } = useInternalChatContext();
  const [messages, setMessages] = useState<(WppMessage | InternalMessage)[]>([]);
  const [quotedMessages, setQuotedMessages] = useState<(WppMessage | InternalMessage)[]>([]);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replying, setReplying] = useState(false);
  const [actionsVisible, setActionsVisible] = useState(false);
  const [priority, setPriority] = useState(chat.chatType === "wpp" ? chat.priority : undefined);
  const priorityColor = chat.chatType === "wpp" ? chatPriorityHighlight(priority) : undefined;
  const [attempt, setAttempt] = useState(0);
  const [requestedCursor, setRequestedCursor] = useState<number | null>(null);
  const [retryUntil, setRetryUntil] = useState(0);
  const [now, setNow] = useState(Date.now);
  const requestGate = useRef(new MonitorRequestGate());
  const currentScope = JSON.stringify([instance, user?.CODIGO, user?.NIVEL, user?.SETOR, user?.ATIVO, impersonating]);
  const [scope] = useState(currentScope);
  const sameScope = scope === currentScope && Boolean(token);
  const onClose = useRef(closeModal);
  onClose.current = closeModal;
  const container = useRef<HTMLDivElement>(null);
  const scrollToLatest = useRef(false);
  const requestKey = JSON.stringify([
    instance,
    user?.CODIGO,
    token,
    chat.chatType,
    chat.id,
    requestedCursor,
    attempt,
  ]);
  const liveRequestKey = useRef(requestKey);
  liveRequestKey.current = requestKey;

  useEffect(() => {
    if (retryUntil <= Date.now()) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, [retryUntil]);

  useEffect(() => {
    if (!sameScope) {
      onClose.current();
      return;
    }
    if (retryUntil > Date.now()) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const isCurrent = () => !controller.signal.aborted && liveRequestKey.current === requestKey;
    setLoading(true);
    setError(null);
    void loadMonitorHistory(chat.chatType, chat.id, requestedCursor, controller.signal)
      .then((result) => {
        if (!isCurrent()) return;
        if (!requestedCursor) scrollToLatest.current = true;
        setMessages((previous) =>
          mergeMonitorHistoryMessages(requestedCursor ? previous : [], result.messages),
        );
        setNextCursor(result.nextCursor);
        setQuotedMessages((previous) =>
          requestedCursor
            ? [...previous, ...(result.quotedMessages ?? [])]
            : (result.quotedMessages ?? []),
        );
      })
      .catch((failure) => {
        if (isCurrent()) {
          setRetryUntil(requestGate.current.recordFailure(failure));
          setNow(Date.now());
          setError(
            readRequestLimitMessage(failure) ||
              "Não foi possível carregar as mensagens desta conversa.",
          );
        }
      })
      .finally(() => {
        if (isCurrent()) setLoading(false);
      });
    return () => controller.abort();
  }, [requestKey, sameScope]);

  useLayoutEffect(() => {
    if (actionsVisible || !scrollToLatest.current || !container.current) return;
    container.current.scrollTop = container.current.scrollHeight;
    scrollToLatest.current = false;
  }, [actionsVisible, messages]);

  if (!sameScope) return null;
  const retrySeconds = Math.max(0, Math.ceil((retryUntil - now) / 1_000));
  const quoteById = new Map(
    [...quotedMessages, ...messages].map((message) => [message.id, message]),
  );
  const participants = chat.chatType === "internal" ? getMonitorParticipants(chat, users) : [];
  const title =
    chat.chatType === "wpp"
      ? chat.contact?.name || "Contato excluído"
      : chat.groupName ||
        participants.map((participant) => participant.NOME).join(" e ") ||
        "Conversa interna";
  const lastMessageAt = chat.operational?.lastMessageAt;
  const waitingSince = chat.chatType === "wpp" && chat.operational?.status === "waiting_agent"
    ? chat.operational.waitingSince
    : null;
  const contextItems = [
    {
      label: "Cliente",
      value: chat.chatType === "wpp" ? chat.customer?.RAZAO : null,
      color: priorityColor,
    },
    {
      label: "CPF/CNPJ",
      value: chat.chatType === "wpp" ? chat.customer?.CPF_CNPJ : null,
    },
    {
      label: "Grupo",
      value:
        chat.chatType === "internal" && chat.isGroup
          ? `${participants.length} ${participants.length === 1 ? "participante" : "participantes"}`
          : null,
    },
    { label: "Canal da última mensagem", value: lastMessageChannelLabel(chat.operational) },
    { label: "Tipo de conexão", value: chat.operational?.channel },
    {
      label: "Última mensagem",
      value: lastMessageAt && Number.isFinite(Date.parse(lastMessageAt)) ? toDateString(lastMessageAt) : null,
      dateTime: lastMessageAt,
    },
    {
      label: "Aguardando resposta desde",
      value: waitingSince && Number.isFinite(Date.parse(waitingSince)) ? toDateString(waitingSince) : null,
      dateTime: waitingSince,
    },
    {
      label: "Descrição do grupo",
      value: chat.chatType === "internal" && chat.isGroup ? chat.groupDescription : null,
      wide: true,
    },
  ].filter((item) => item.value);
  const enableReply = () => {
    if (chat.chatType === "wpp") openChat({ ...chat, priority: priority ?? chat.priority }, messages as WppMessage[], false);
    else openInternalChat(chat, false, messages as InternalMessage[]);
    setReplying(true);
  };
  const isWhatsapp = chat.chatType === "wpp";
  const changePriority = isWhatsapp && !chat.isFinished && onPriorityChange
    ? async (next: WppChatPriority) => {
        await onPriorityChange(next);
        setPriority(next);
      }
    : undefined;
  const canRefreshMessages = !replying && !actionsVisible;
  const description = replying ? "Intervenção na conversa" : "Visualização de supervisão · sem marcar mensagens como lidas";

  return (
    <OperationalPanel
      open
      embedded
      width={720}
      title={title}
      titleColor={priorityColor}
      titleAdornment={isWhatsapp && <ChatPriorityMark value={priority} variant="badge" />}
      description={description}
      onClose={closeModal}
      closeLabel="Fechar conversa"
      headerAction={
        (canRefreshMessages || changePriority) && (
          <div className="flex flex-wrap items-center gap-1">
            {canRefreshMessages && (
              <Button
                size="small"
                startIcon={<UiIcon name="refresh" scale="row" />}
                disabled={loading || retrySeconds > 0}
                onClick={() => {
                  setRequestedCursor(null);
                  setAttempt((value) => value + 1);
                }}
              >
                Atualizar histórico
              </Button>
            )}
            {changePriority && (
              <ConversationActionsMenu inline title={title} priority={priority} onPriorityChange={changePriority} />
            )}
          </div>
        )
      }
      footer={
        replying ? (
          <div className="w-full">
            <ChatSendMessageArea />
          </div>
        ) : !actionsVisible && !chat.isFinished && !isReadOnlyMode ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <p className="ip-muted max-w-80 text-[13px]">
              A leitura do histórico não interfere no atendimento. Para intervir, ative a resposta.
            </p>
            <Button
              variant="contained"
              startIcon={<UiIcon icon={MessageSquareReply} scale="row" />}
              disabled={loading || !!error}
              onClick={enableReply}
            >
              Responder nesta conversa
            </Button>
          </div>
        ) : undefined
      }
    >
      {!actionsVisible && error && (
        <Alert
          severity="error"
          action={
            <Button
              color="inherit"
              disabled={loading || retrySeconds > 0}
              onClick={() => setAttempt((value) => value + 1)}
            >
              {retrySeconds ? `Aguarde ${retrySeconds}s` : "Tentar novamente"}
            </Button>
          }
        >
          {error}
        </Alert>
      )}
      {!replying && contextItems.length > 0 && (
        <section className="ip-conversation-context" aria-label="Contexto da conversa">
          <dl>
            {contextItems.map((item) => (
              <div
                key={item.label}
                className={item.wide ? "ip-conversation-context-wide" : undefined}
              >
                <dt>{item.label}</dt>
                <dd style={{ color: item.color }}>
                  {item.dateTime ? <time dateTime={item.dateTime}>{item.value}</time> : item.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {isWhatsapp && (
        <div className="flex flex-wrap gap-1" role="group" aria-label="Histórico do atendimento">
          <Button
            size="small"
            variant={actionsVisible ? "text" : "outlined"}
            aria-pressed={!actionsVisible}
            onClick={() => setActionsVisible(false)}
          >
            Mensagens
          </Button>
          <Button
            size="small"
            variant={actionsVisible ? "outlined" : "text"}
            aria-pressed={actionsVisible}
            onClick={() => setActionsVisible(true)}
          >
            Ações
          </Button>
        </div>
      )}
      {isWhatsapp && actionsVisible && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <AttendanceActionTimeline key={priority} chatId={chat.id} scope="monitor" />
        </div>
      )}
      {replying ? (
        <>
          <div className="min-h-0 flex-1" hidden={actionsVisible}>
            <ChatMessagesList showAttendanceActions={false} />
          </div>
        </>
      ) : (
        <>
          <div
            ref={container}
            className="scrollbar-whatsapp min-h-0 flex-1 overflow-y-auto rounded-lg p-3"
            style={{ background: "var(--ip-surface-muted)" }}
            hidden={actionsVisible}
          >
            {nextCursor && (
              <div className="mb-3 text-center">
                <Button
                  disabled={loading || retrySeconds > 0}
                  onClick={() => setRequestedCursor(nextCursor)}
                >
                  Carregar mensagens anteriores
                </Button>
              </div>
            )}
            {loading && (
              <div role="status" aria-label="Carregando histórico" className="p-4 text-center">
                <CircularProgress size={24} />
              </div>
            )}
            {!loading && !error && messages.length === 0 && (
              <p className="ip-muted p-8 text-center text-sm">Nenhuma mensagem nesta conversa.</p>
            )}
            <ul className="flex flex-col gap-2">
              {messages.map((message, index) => {
                const quoted = message.quotedId ? quoteById.get(message.quotedId) : undefined;
                const quoteSent =
                  quoted &&
                  (chat.chatType === "internal"
                    ? quoted.from === `user:${user?.CODIGO}`
                    : /^(me:|user:|bot|thirdparty)/.test(quoted.from));
                const quotedMessage = quoted
                  ? {
                      id: quoted.id,
                      text: quoted.body,
                      mentionEntities: quoted.mentionEntities,
                      style: quoteSent ? ("sent" as const) : ("received" as const),
                      fileId: quoted.fileId,
                      fileType: quoted.fileType,
                      fileName: quoted.fileName,
                      author:
                        users.find((item) => `user:${item.CODIGO}` === quoted.from)?.NOME || title,
                    }
                  : null;
                const props = {
                  id: message.id,
                  type: message.type,
                  text: message.body,
                  mentionEntities: message.mentionEntities,
                  date: monitorMessageDate(message),
                  status: message.status,
                  fileId: message.fileId,
                  fileName: message.fileName,
                  fileType: message.fileType,
                  fileSize: message.fileSize,
                  isReadOnly: true,
                  reactions: message.reactions,
                  isEdited: message.isEdited,
                  isForwarded: message.isForwarded,
                  quotedMessage,
                  showMediaByDefault: index >= messages.length - 10,
                  showQuotedMediaByDefault: false,
                };
                const system = message.from.startsWith("system");
                if (chat.chatType === "internal") {
                  const authorId = Number(message.from.split(":")[1]);
                  return (
                    <GroupMessage
                      key={message.id}
                      {...props}
                      style={system ? "system" : authorId === user?.CODIGO ? "sent" : "received"}
                      format={chat.wppGroupId ? "whatsapp" : undefined}
                      groupFirst
                      sentBy={
                        users.find((item) => item.CODIGO === authorId)?.NOME || "Participante"
                      }
                    />
                  );
                }
                const sent = /^(me:|user:|bot|thirdparty)/.test(message.from);
                return (
                  <Message
                    key={message.id}
                    {...props}
                    channelId={message.clientId}
                    attendanceTransfer={parseAttendanceTransferNotice(message)}
                    format="whatsapp"
                    style={system ? "system" : sent ? "sent" : "received"}
                  />
                );
              })}
            </ul>
          </div>
        </>
      )}
    </OperationalPanel>
  );
}
