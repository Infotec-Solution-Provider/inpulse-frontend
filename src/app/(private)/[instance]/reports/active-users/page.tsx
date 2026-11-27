"use client";
import RecordLink from "@/lib/components/record-link";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { authenticatedFetch } from "@/lib/auth-session";
import { MetricCard } from "../_components/report-ui";
import { ReportPageShell } from "@/components/reports/ReportWorkflow";

type User = {
  userId: number;
  name: string | null;
  messageCount: number;
  whatsappCount: number;
  internalCount: number;
  lastSentAt: string;
};
type Report = { from: string; to: string; users: User[] };
const base = process.env.NEXT_PUBLIC_WHATSAPP_URL || "http://localhost:8005";
const dateTime = (value: string) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(value));
function csvCell(value: string | number) {
  const text = String(value);
  return `"${(/^[\s\u0000-\u001f]*[=+\-@]/.test(text) ? "'" : "") + text.replace(/"/g, '""')}"`;
}

export default function ActiveUsersReportPage() {
  const { instance } = useParams<{ instance: string }>();
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError("");
    try {
      const response = await authenticatedFetch(`${base}/api/whatsapp/reports/active-users`, {
        headers: { "X-CRM-Instance": instance }, cache: "no-store", signal,
      });
      if (!response.ok) throw new Error(response.status === 403 ? "Sua conta não tem acesso a este relatório." : response.status === 409 ? "A empresa mudou. Reabra o relatório." : "Não foi possível carregar o relatório.");
      const result = await response.json() as { data: Report };
      if (!signal?.aborted) setReport(result.data);
    } catch (err) {
      if (!signal?.aborted) { setReport(null); setError(err instanceof Error ? err.message : "Não foi possível carregar o relatório."); }
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [instance]);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load]);
  const download = () => {
    if (!report) return;
    const lines = [
      ["Código", "Operador", "WhatsApp", "Chat Interno", "Total de envios", "Último envio (Brasília)"],
      ...report.users.map(user => [
        user.userId, user.name ?? "Cadastro não encontrado", user.whatsappCount,
        user.internalCount, user.messageCount, dateTime(user.lastSentAt),
      ]),
    ];
    const csv = "\ufeff" + lines.map(line => line.map(csvCell).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "usuarios-ativos.csv"; link.click(); URL.revokeObjectURL(url);
  };
  return <ReportPageShell instance={instance} category="Atendimento e WhatsApp" title="Usuários ativos" description="Operadores que enviaram mensagens no WhatsApp ou no Chat Interno nos últimos três meses.">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-slate-600 dark:text-slate-300">{report ? `De ${dateTime(report.from)} até ${dateTime(report.to)} (horário de Brasília).` : "Período calculado no momento da consulta."}</p>
      <div className="flex flex-wrap gap-2">
        <button className="min-h-11 rounded border px-3 py-2 text-sm md:min-h-0" disabled={loading} onClick={() => void load()}>Atualizar</button>
        <button className="min-h-11 rounded bg-blue-700 px-3 py-2 text-sm text-white disabled:opacity-50 md:min-h-0" disabled={!report || loading || report.users.length === 0} onClick={download}>Exportar CSV</button>
      </div>
    </div>
    <p className="text-sm text-slate-600 dark:text-slate-300">Conta envios confirmados com autoria identificada. Mensagens recebidas, automáticas ou sem confirmação ficam fora.</p>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {loading && <p role="status">Carregando relatório...</p>}
    {!loading && report && <><MetricCard label="Usuários ativos" value={report.users.length.toLocaleString("pt-BR")} detail="Com ao menos um envio no período" />
      {report.users.length === 0 ? <p>Nenhum usuário ativo no período.</p> : <>
        <div className="hidden min-w-0 overflow-x-auto rounded border border-slate-200 md:block dark:border-slate-700">
          <table className="w-full text-left text-sm" aria-label="Usuários ativos no período">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800">
                <th scope="col" className="p-3">Código</th>
                <th scope="col" className="p-3">Operador</th>
                <th scope="col" className="p-3">WhatsApp</th>
                <th scope="col" className="p-3">Chat Interno</th>
                <th scope="col" className="p-3">Total de envios</th>
                <th scope="col" className="p-3">Último envio</th>
              </tr>
            </thead>
            <tbody>
              {report.users.map(user => (
                <tr key={user.userId} className="border-t border-slate-200 dark:border-slate-700">
                  <td className="p-3">{user.userId}</td>
                  <td className="p-3"><RecordLink reference={{ kind: "user", id: user.userId }} unavailable={!user.name}>{user.name ?? "Cadastro não encontrado"}</RecordLink></td>
                  <td className="p-3">{user.whatsappCount.toLocaleString("pt-BR")}</td>
                  <td className="p-3">{user.internalCount.toLocaleString("pt-BR")}</td>
                  <td className="p-3">{user.messageCount.toLocaleString("pt-BR")}</td>
                  <td className="p-3">{dateTime(user.lastSentAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="grid min-w-0 gap-3 md:hidden" role="list" aria-label="Usuários ativos no período">
          {report.users.map(user => (
            <li key={user.userId} className="ip-report-panel grid gap-3 text-sm">
              <div className="min-w-0 break-words">
                <div className="font-semibold">
                  <RecordLink reference={{ kind: "user", id: user.userId }} unavailable={!user.name}>
                    {user.name ?? "Cadastro não encontrado"}
                  </RecordLink>
                </div>
                <p className="ip-report-muted">Código {user.userId}</p>
              </div>
              <dl className="grid grid-cols-2 gap-3">
                <div>
                  <dt className="ip-report-muted">WhatsApp</dt>
                  <dd className="tabular-nums">{user.whatsappCount.toLocaleString("pt-BR")}</dd>
                </div>
                <div>
                  <dt className="ip-report-muted">Chat Interno</dt>
                  <dd className="tabular-nums">{user.internalCount.toLocaleString("pt-BR")}</dd>
                </div>
                <div>
                  <dt className="ip-report-muted">Total de envios</dt>
                  <dd className="tabular-nums">{user.messageCount.toLocaleString("pt-BR")}</dd>
                </div>
                <div>
                  <dt className="ip-report-muted">Último envio</dt>
                  <dd><time dateTime={user.lastSentAt}>{dateTime(user.lastSentAt)}</time></dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      </>}
    </>}
  </ReportPageShell>;
}
