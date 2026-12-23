"use-client";

// --- 1. IMPORTAÇÕES ---
import { AuthContext } from "@/app/auth-context";
import { skipAuthInterceptors } from "@/lib/auth-session";
import { WppMessage } from "@/lib/sdk-local";
import { Button } from "@mui/material";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useWhatsappContext } from "../../whatsapp-context";
import getQuotedMsgProps from "./(utils)/getQuotedMsgProps";
import { ChatContext } from "./chat-context";
import TemplateHistory from "./template-history";
import Message from "./message";
import ChatPendingSends from "./chat-pending-sends";
import PendingSendStatus from "./pending-send-status";
import { canReactToWhatsappMessage } from "@/lib/utils/message-reactions";
import { History, Phone } from "lucide-react";
import { AttendanceActionTimeline } from "@/lib/components/attendance-action-timeline";
import { AttendanceTransferNoticeText, parseAttendanceTransferNotice } from "@/lib/components/attendance-transfer-notice";
import { HistoryRecordingPlayer, RecordingTrack, useConversationRecordings } from "@/lib/telephony/call-recordings";
import { useWhatsAppCallHistory, whatsappRecordingPath } from "@/lib/whatsapp-calling/call-history";
import type { AttendanceHistory } from "../integrated-call-history";
import "./attendance-history.css";

const CANT_EDIT_MESSAGE_TYPES = ["audio", "sticker", "ptt"];

interface RenderWhatsappChatMessagesProps {
  selectedMessageIds: Set<string | number>;
  isSelectionMode: boolean;
  toggleSelectMessage: (id: string | number) => void;
  openManualForward: (msg: WppMessage) => void;
  isReadOnlyMode: boolean;
  attendanceHistory?: AttendanceHistory;
  showAttendanceActions?: boolean;
}

const historyFilters = { all: "Tudo", whatsapp: "WhatsApp", calls: "Ligações", actions: "Ações" } as const;
type HistoryFilter = keyof typeof historyFilters;
const callDateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });
const attendanceNotice = /^(?:Atendimento iniciado (?:por|pelo) |Atendimento transferido por |Transferido para (?:a fila do|o) setor |Atendimento finalizado (?:por|pelo) )/;

function getWppMessageStyle(msg: WppMessage) {
  if (msg.from.startsWith("system")) {
    return "system";
  }
  if (msg.from.startsWith("me:") || msg.from.startsWith("bot:")) {
    return "sent";
  }
  if (msg.from.startsWith("thirdparty")) {
    return "thirdparty";
  }
  return "received";
}

export default function RenderWhatsappChatMessages({
  selectedMessageIds,
  isSelectionMode,
  toggleSelectMessage,
  openManualForward,
  isReadOnlyMode,
  attendanceHistory,
  showAttendanceActions = false,
}: RenderWhatsappChatMessagesProps) {
  const { currentChatMessages, reactToMessage, channels, currentChat, parameters, wppApi } = useWhatsappContext();
  const latestButton = useMemo(() => {
    const result = new Map<number, number>();
    for (const message of currentChatMessages) {
      if (message.type === "button" && message.quotedId) {
        result.set(message.quotedId, Math.max(result.get(message.quotedId) ?? 0, message.id));
      }
    }
    return result;
  }, [currentChatMessages]);
  // Homologação também executa versões do helper que recebem somente mensagem e provedor.
  const canReactInChat: (
    message: WppMessage,
    provider: string | undefined,
    conversation: typeof currentChat,
  ) => boolean = canReactToWhatsappMessage;
  const { getMessageById, handleQuoteMessage, handleEditMessage, pendingSends } =
    useContext(ChatContext);
  const { instance, user, token } = useContext(AuthContext);

  const [visibleCount, setVisibleCount] = useState(30);
  const [visibleFileCount, setVisibleFileCount] = useState(10);
  const [visibleCallCount, setVisibleCallCount] = useState(30);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const latestPendingId = pendingSends.at(-1)?.id;
  const chatId = currentChat?.chatType === "wpp" ? currentChat.id : null;
  const actionsChatId = showAttendanceActions ? chatId : null;
  const { history: whatsappHistory, loadMore: loadMoreWhatsappCalls } = useWhatsAppCallHistory(wppApi.current.ax, chatId, token);
  const newestWhatsappCall = whatsappHistory?.calls[0]?.id;
  const hasWhatsappCalls = Boolean(whatsappHistory?.calls.length);
  const availableFilters: HistoryFilter[] = attendanceHistory || hasWhatsappCalls
    ? ["all", "whatsapp", "calls"]
    : actionsChatId == null ? [] : ["whatsapp"];
  if (actionsChatId != null) availableFilters.push("actions");
  const activeFilter = isSelectionMode ? availableFilters[0] ?? "all"
    : availableFilters.includes(historyFilter) ? historyFilter : availableFilters[0] ?? "all";

  useEffect(() => {
    if (!isSelectionMode && activeFilter !== "actions" && messagesContainerRef.current) {
      const timer = setTimeout(() => {
        // Scroll only the history; scrollIntoView also moves ancestor panels.
        const container = messagesContainerRef.current;
        if (container) container.scrollTop = container.scrollHeight;
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [currentChatMessages, isSelectionMode, latestPendingId, activeFilter, newestWhatsappCall]);

  const messagesToRender = useMemo(
    () =>
      instance === "nunes"
        ? (() => {
            const boolArray = [...currentChatMessages].map(
              (msg) => msg.from === "system" && msg.body?.startsWith("Atendimento transferido"),
            );
            const lastTransferIndex = boolArray.lastIndexOf(true);
            return lastTransferIndex !== -1
              ? currentChatMessages.slice(lastTransferIndex)
              : currentChatMessages;
          })()
        : currentChatMessages,
    [currentChatMessages, instance],
  );

  const visibleMessages = useMemo(
    () => messagesToRender.slice(-visibleCount),
    [messagesToRender, visibleCount],
  );

  useEffect(() => {
    setVisibleFileCount(10);
  }, [currentChatMessages]);

  const visibleMessageFileIds = useMemo(
    () =>
      visibleMessages
        .filter((msg) => typeof msg.fileId === "number")
        .map((msg) => msg.fileId as number),
    [visibleMessages],
  );

  const autoVisibleFileIdSet = useMemo(
    () => new Set(visibleMessageFileIds.slice(-visibleFileCount)),
    [visibleMessageFileIds, visibleFileCount],
  );

  const hiddenFilesCount = Math.max(visibleMessageFileIds.length - visibleFileCount, 0);
  const timeline = useMemo(() => {
    if (activeFilter === "actions") return { entries: [], moreCalls: false };
    const messages = visibleMessages.map((message) => ({ type: "message" as const, time: Number(message.timestamp), message }));
    const earliest = activeFilter !== "calls" && visibleCount < messagesToRender.length
      ? messages[0]?.time ?? -Infinity : -Infinity;
    const phoneCalls = activeFilter === "whatsapp" ? [] : [...(attendanceHistory?.calls ?? [])]
      .sort((a, b) => a.time - b.time || a.id - b.id)
      .map(call => ({ type: "call" as const, time: call.time, call }));
    const whatsappCalls = (whatsappHistory?.calls ?? [])
      .map(call => ({ type: "whatsapp-call" as const, time: Date.parse(call.startedAt), call }))
      .filter(entry => Number.isFinite(entry.time));
    const callEntries = [...phoneCalls, ...whatsappCalls]
      .filter(entry => entry.time >= earliest)
      .sort((a, b) => a.time - b.time);
    const calls = callEntries.slice(-visibleCallCount);
    return {
      entries: activeFilter === "calls" ? calls : [...messages, ...calls].sort((a, b) => a.time - b.time),
      moreCalls: callEntries.length > visibleCallCount,
    };
  }, [activeFilter, attendanceHistory, messagesToRender.length, visibleCallCount, visibleCount, visibleMessages, whatsappHistory]);
  const canListen = user?.NIVEL === "ADMIN" || parameters["feature_conversation_recording_playback_enabled"] === "true";
  const recordingChatId = canListen && attendanceHistory?.status === "ready" && currentChat?.chatType === "wpp"
    ? currentChat.id : null;
  const recordings = useConversationRecordings(recordingChatId,
    timeline.entries.flatMap(entry => entry.type === "call" ? [entry.call.id] : []));
  const moreWhatsappCalls = Boolean(whatsappHistory?.nextCursor) &&
    (activeFilter === "calls" || visibleCount >= messagesToRender.length);

  const history = (
    <div
      ref={messagesContainerRef}
      className="ip-message-history scrollbar-whatsapp min-h-0 w-full flex-1 overflow-y-auto bg-slate-300 p-2 dark:bg-slate-900"
    >
      {attendanceHistory && activeFilter !== "whatsapp" && (
        <>
          {attendanceHistory.status === "loading" && <p className="attendance-history-status" role="status">Buscando ligações do cliente…</p>}
          {attendanceHistory.status === "error" && <p className="attendance-history-status" role="status">Histórico de ligações indisponível.</p>}
          {attendanceHistory.status === "unlinked" && activeFilter === "calls" && !hasWhatsappCalls && <p className="attendance-history-status">Vincule o contato a um cliente para consultar suas ligações no CRM.</p>}
          {attendanceHistory.status === "ready" && activeFilter === "calls" && !attendanceHistory.calls.length && !hasWhatsappCalls && <p className="attendance-history-status">Nenhuma ligação registrada para este cliente.</p>}
        </>
      )}
      {activeFilter !== "calls" && visibleCount < messagesToRender.length && (
        <div className="mb-2 flex justify-center">
          <Button
            variant="outlined"
            size="small"
            onClick={() => setVisibleCount((prev) => Math.min(prev + 30, messagesToRender.length))}
          >
            Carregar mais
          </Button>
        </div>
      )}

      {activeFilter !== "calls" && hiddenFilesCount > 0 && (
        <div className="mb-2 flex justify-center">
          <Button
            variant="outlined"
            size="small"
            onClick={() =>
              setVisibleFileCount((prev) => Math.min(prev + 10, visibleMessageFileIds.length))
            }
          >
            Carregar arquivos antigos ({hiddenFilesCount})
          </Button>
        </div>
      )}
      {(timeline.moreCalls || moreWhatsappCalls) && (
        <div className="mb-2 flex justify-center">
          <Button size="small" variant="outlined" onClick={() => {
            if (!timeline.moreCalls && moreWhatsappCalls) loadMoreWhatsappCalls();
            setVisibleCallCount(count => count + 30);
          }}>
            Carregar mais ligações
          </Button>
        </div>
      )}

      <ul className="flex flex-col gap-2">
        {timeline.entries.map((entry) => {
          if (entry.type === "whatsapp-call") {
            const { call, time } = entry;
            const playback = chatId && token && whatsappHistory?.canPlay && call.hasRecording
              ? { chatId, token } : null;
            const seconds = call.durationSeconds;
            const duration = seconds == null ? null : `${Math.floor(seconds / 60)}min ${seconds % 60}s`;
            return (
              <li
                className={`attendance-history-call${playback ? " attendance-history-call-with-audio" : ""}`}
                key={`whatsapp-call-${chatId}-${call.id}`}
              >
                <span className="attendance-history-icon"><WhatsAppIcon sx={{ fontSize: 15 }} aria-hidden /></span>
                <div>
                  <strong>{call.direction === "INCOMING" ? "Chamada recebida pelo WhatsApp" : "Chamada realizada pelo WhatsApp"}</strong>
                  <p>{[call.video ? "Vídeo" : "Voz", duration ?? (!call.connectedAt ? "Sem conexão" : null)].filter(Boolean).join(" · ")}</p>
                </div>
                <time dateTime={new Date(time).toISOString()}>{callDateTime.format(time)}</time>
                {playback && (
                  <div className="call-recordings">
                    <RecordingTrack
                      expectedDuration={seconds ?? undefined}
                      label="chamada de WhatsApp"
                      load={async signal => {
                        const { data } = await wppApi.current.ax.get<Blob>(whatsappRecordingPath(playback.chatId, call.id), {
                          ...skipAuthInterceptors(),
                          headers: { Authorization: `Bearer ${playback.token}` }, responseType: "blob", signal,
                        });
                        return data;
                      }}
                    />
                  </div>
                )}
              </li>
            );
          }
          if (entry.type === "call") {
            const { call } = entry;
            const seconds = call.end == null ? null : Math.floor((call.end - call.time) / 1000);
            const tracks = recordings?.byHistoryId.get(call.id);
            const hasAudio = Boolean(tracks?.length);
            return (
              <li className={`attendance-history-call${hasAudio ? " attendance-history-call-with-audio" : ""}`} key={`call-${currentChat?.id ?? ""}-${call.id}`}>
                <span className="attendance-history-icon"><Phone size={14} aria-hidden /></span>
                <div>
                  <strong>{call.title}</strong>
                  <p>{[call.result, seconds == null ? null : `${Math.floor(seconds / 60)}min ${seconds % 60}s`].filter(Boolean).join(" · ") || "Registro do CRM"}</p>
                </div>
                <time dateTime={new Date(call.time).toISOString()}>{callDateTime.format(call.time)}</time>
                {recordingChatId && recordings && tracks?.length ? (
                  <HistoryRecordingPlayer session={recordings.session}
                    conversation={{ chatId: recordingChatId, historyId: call.id }} recordings={tracks} />
                ) : null}
              </li>
            );
          }
          const m = entry.message;
          const when = new Date(entry.time);
          const attendanceTransfer = parseAttendanceTransferNotice(m);
          if (attendanceHistory && activeFilter === "all" && !isSelectionMode && actionsChatId != null && m.chatId === actionsChatId &&
              m.from === "system" && m.to === "system" && attendanceNotice.test(m.body) && Number.isFinite(when.getTime())) {
            return (
              <li className="attendance-history-call attendance-history-milestone ip-system-notice" key={m.id}>
                <span className="attendance-history-icon"><History size={14} aria-hidden /></span>
                {attendanceTransfer ? <AttendanceTransferNoticeText {...attendanceTransfer} /> : <p>{m.body}</p>}
                <time dateTime={when.toISOString()}>{callDateTime.format(when)}</time>
              </li>
            );
          }
          const pending = pendingSends.find(
            (attempt) => attempt.messageId === m.id && attempt.clientId === m.clientId,
          );
          const findQuoted = m.contactId && m.quotedId && getMessageById(m.contactId, m.quotedId);
          const quotedMsgProps =
            findQuoted && "to" in findQuoted
              ? getQuotedMsgProps(findQuoted, getWppMessageStyle(findQuoted), [], [])
              : null;

          return (
            <Message
              key={m.id}
              id={m.id}
              style={getWppMessageStyle(m)}
              text={m.body}
              attendanceTransfer={attendanceTransfer}
              mentionEntities={m.mentionEntities}
              format="whatsapp"
              type={m.type}
              templateDetails={!isSelectionMode && m.id > 0 &&
                (m.type === "template" || m.type === "button" || (m.type === "interactive" && m.body === "Formulário recebido")) &&
                <TemplateHistory id={m.id} readOnly={isReadOnlyMode} lastReply={latestButton.get(m.id)} />}
              date={when}
              status={m.status}
              sendError={m.sendError}
              sendStatus={
                pending && (
                  <PendingSendStatus
                    attempt={pending}
                    readOnly={isReadOnlyMode || isSelectionMode}
                  />
                )
              }
              fileId={m.fileId}
              fileName={m.fileName}
              fileType={m.fileType}
              fileSize={m.fileSize}
              showMediaByDefault={!m.fileId || autoVisibleFileIdSet.has(m.fileId)}
              showQuotedMediaByDefault={
                !quotedMsgProps?.fileId || autoVisibleFileIdSet.has(Number(quotedMsgProps.fileId))
              }
              quotedMessage={quotedMsgProps}
              onQuote={isReadOnlyMode ? undefined : () => handleQuoteMessage(m)}
              isSelected={selectedMessageIds.has(m.id)}
              onSelect={isReadOnlyMode ? undefined : toggleSelectMessage}
              onForward={isReadOnlyMode ? undefined : () => openManualForward(m)}
              onCopy={() => navigator.clipboard.writeText(m.body ?? "")}
              isForwarded={m.isForwarded}
              isForwardMode={isSelectionMode}
              isEdited={!!m.isEdited}
              reaction={m.reaction}
              reactions={m.reactions}
              onReaction={
                !isReadOnlyMode &&
                canReactInChat(
                  m,
                  channels.find((channel) => channel.id === m.clientId)?.type,
                  currentChat,
                )
                  ? (emoji) => reactToMessage(m, emoji)
                  : undefined
              }
              channelId={m.clientId}
              agentId={m.agentId}
              isReadOnly={isReadOnlyMode}
              onEdit={
                !isReadOnlyMode &&
                m.from.startsWith("me:") &&
                !CANT_EDIT_MESSAGE_TYPES.includes(m.type)
                  ? () => handleEditMessage(m)
                  : undefined
              }
            />
          );
        })}
        {activeFilter !== "calls" && (
          <ChatPendingSends
            renderedMessages={visibleMessages}
            readOnly={isReadOnlyMode || isSelectionMode}
            format="whatsapp"
          />
        )}
        <div className="h-1" />
      </ul>
    </div>
  );

  return (
    <div className="attendance-history-frame">
      {availableFilters.length > 0 && (
        <div className="attendance-history-toolbar">
          <h3>Histórico do atendimento</h3>
          <div className="attendance-history-tabs" role="group" aria-label="Visões do histórico">
            {availableFilters.map((filter) => (
              <button
                key={filter}
                type="button"
                aria-pressed={activeFilter === filter}
                disabled={isSelectionMode}
                onClick={() => setHistoryFilter(filter)}
              >
                {historyFilters[filter]}
              </button>
            ))}
          </div>
        </div>
      )}
      {activeFilter === "actions" && actionsChatId != null ? (
        <AttendanceActionTimeline
          chatId={actionsChatId}
          scope="attendance"
          refreshKey={currentChat?.chatType === "wpp" ? currentChat.priority : undefined}
          className="min-h-0 flex-1 overflow-y-auto"
        />
      ) : history}
    </div>
  );
}
