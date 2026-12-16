"use client";

import { useEffect, useState } from "react";
import { monitorMessageDate, type MonitorHistoryPage } from "../history";
import { mergeMonitorHistoryMessages } from "../history-state";
import { displayTime } from "./monitor-model";
import { MonitorAccessDenied, userMonitor } from "@/lib/services/user-monitor.service";

export default function AuthorizedConversation({ instance, chatId, onAccessDenied }: {
  instance: string;
  chatId: number;
  onAccessDenied: () => void;
}) {
  const [before, setBefore] = useState<number | null | undefined>(undefined);
  const [messages, setMessages] = useState<MonitorHistoryPage["messages"]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (before === undefined) return;
    const controller = new AbortController();
    setLoading(true);
    void userMonitor.conversation(instance, chatId, before, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return;
        setMessages((previous) => mergeMonitorHistoryMessages(before === null ? [] : previous, page.messages));
        setNext(page.nextCursor);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setError(true);
          setMessages([]);
          setNext(null);
          if (cause instanceof MonitorAccessDenied) onAccessDenied();
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [before, instance, chatId, onAccessDenied]);

  return <div className="um-messages">
    {before === undefined && <button type="button" className="um-button" onClick={() => setBefore(null)}>Consultar mensagens do atendimento</button>}
    {loading && <p role="status">Consultando mensagens…</p>}
    {error && <p role="alert">O histórico deste atendimento está indisponível para sua sessão.</p>}
    {before !== undefined && !loading && !error && !messages.length && <p>Nenhuma mensagem disponível.</p>}
    {next !== null && <button type="button" className="um-button" disabled={loading} onClick={() => setBefore(next)}>Mensagens anteriores</button>}
    {!!messages.length && <ul>{messages.map((message) => <li key={message.id}>
      <small>{displayTime(monitorMessageDate(message).toJSON(), true)}</small>
      <p>{message.body || ("fileId" in message && message.fileId ? "Mensagem com anexo" : "Mensagem sem texto")}</p>
    </li>)}</ul>}
  </div>;
}
