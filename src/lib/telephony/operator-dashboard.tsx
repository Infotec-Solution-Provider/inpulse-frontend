"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { Alert, Dialog, DialogContent, IconButton, Tooltip } from "@mui/material";
import {
  CalendarClock,
  CalendarDays,
  ChartNoAxesColumnIncreasing,
  FileText,
  PhoneIncoming,
  PhoneOutgoing,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { UiIcon } from "@/lib/ui-system/icons";
import type { RuntimeOperatorState } from "./runtime-client";
import type { PhoneState } from "./types";
import { TelephonyDialogTitle } from "./dialog-title";

export interface OperatorDashboardMetrics {
  serverNow: string;
  crmDay: string;
  conversationSeconds: number;
  attempts: number;
  outgoingCalls?: number | null;
  outgoingUnansweredCalls?: number | null;
  receptiveReceivedCalls?: number | null;
  pauseSeconds: number;
  productivePauseSeconds: number;
  connectedSeconds: number | null;
  crmSessionSeconds?: number | null;
  contacts: number | null;
  closedOrders: number | null;
  closedOrderValue: string | null;
  productivityPercent: number | null;
  quotesToClose: number | null;
  scheduledCustomers: number | null;
  scheduledAppointments?: number | null;
  overdueSchedules: number | null;
  expectedSeconds: number | null;
  expectedSource: "campaign" | "receptive" | null;
  minimumConversationSeconds: number | null;
  incompleteCalls: number;
  visibility: { orders: boolean; productivity: boolean };
  availability: Record<string, boolean>;
}
export function operatorDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "Indisponível";
  const value = Math.max(0, Math.floor(seconds));
  return `${Math.floor(value / 3600)
    .toString()
    .padStart(
      2,
      "0",
    )}:${Math.floor(value / 60) % 60 < 10 ? "0" : ""}${Math.floor(value / 60) % 60}:${(value % 60).toString().padStart(2, "0")}`;
}
function count(value: number | null | undefined) {
  return value == null ? "Indisponível" : value.toLocaleString("pt-BR");
}
export function operatorDashboardCards(metrics: OperatorDashboardMetrics) {
  const cards: Array<[string, string]> = [
    ["Tempo conectado", operatorDuration(metrics.connectedSeconds)],
    ["Conversa hoje", operatorDuration(metrics.conversationSeconds)],
    ["Pausas", operatorDuration(metrics.pauseSeconds)],
    ["Ligações", count(metrics.attempts)],
    ["Contatos", count(metrics.contacts)],
    ["Clientes agendados", count(metrics.scheduledCustomers)],
  ];
  if (metrics.visibility.orders)
    cards.push([
      "Pedidos fechados",
      metrics.closedOrders == null || metrics.closedOrderValue == null
        ? "Indisponível"
        : `${count(metrics.closedOrders)} · ${Number(metrics.closedOrderValue).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`,
    ]);
  if (metrics.visibility.productivity)
    cards.push([
      "Produtividade",
      metrics.productivityPercent == null
        ? "Indisponível"
        : `${metrics.productivityPercent.toLocaleString("pt-BR")}%`,
    ]);
  return cards;
}

const metricTone = {
  agenda: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  neutral: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  warning: "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100",
  quotes: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
  outgoing: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200",
  incoming: "bg-cyan-100 text-cyan-900 dark:bg-cyan-950 dark:text-cyan-100",
  session: "bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-100",
};

function Indicator({
  icon,
  tone,
  label,
  value,
  detail,
}: {
  icon: LucideIcon;
  tone: keyof typeof metricTone;
  label: string;
  value: string;
  detail?: ReactNode;
}) {
  return (
    <div className={`flex min-h-12 items-center justify-between gap-2 rounded-lg p-2 ${tone === "warning"
      ? "bg-amber-50 dark:bg-amber-950/50"
      : "bg-white dark:bg-slate-900"}`}>
      <dt className="flex min-w-0 items-center gap-2 text-sm font-medium">
        <span className={`grid size-8 shrink-0 place-items-center rounded-md ${metricTone[tone]}`}>
          <UiIcon icon={icon} scale="metadata" />
        </span>
        <span className="min-w-0 break-words">
          {label}
          {detail && <span className="block text-xs font-normal text-slate-600 dark:text-slate-300">{detail}</span>}
        </span>
      </dt>
      <dd className={`shrink-0 font-semibold tabular-nums ${value === "Indisponível"
        ? "text-xs font-medium text-slate-600 dark:text-slate-300"
        : "text-base"}`}>{value}</dd>
    </div>
  );
}

function OperatorIndicators({ metrics }: { metrics: OperatorDashboardMetrics }) {
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      <section className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800/80">
        <h3 className="px-1 pb-2 pt-1 text-sm font-semibold">Acompanhamento</h3>
        <dl className="space-y-1">
          <Indicator icon={CalendarDays} tone="agenda" label="Agendamentos" value={count(metrics.scheduledAppointments)} />
          <Indicator
            icon={CalendarClock}
            tone={metrics.overdueSchedules != null && metrics.overdueSchedules > 0 ? "warning" : "neutral"}
            label="Agendamentos Atrasados"
            value={count(metrics.overdueSchedules)}
          />
          <Indicator icon={FileText} tone="quotes" label="Cotações para fechar" value={count(metrics.quotesToClose)} />
        </dl>
      </section>
      <section className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800/80">
        <h3 className="px-1 pb-2 pt-1 text-sm font-semibold">Atividade</h3>
        <dl className="space-y-1">
          <Indicator
            icon={PhoneOutgoing}
            tone="outgoing"
            label="Ligações Feitas"
            value={count(metrics.outgoingCalls)}
            detail={`Ligações sem resposta: ${count(metrics.outgoingUnansweredCalls)}`}
          />
          <Indicator
            icon={PhoneIncoming}
            tone="incoming"
            label="Ligações recebidas"
            detail="(RECEPTIVO)"
            value={count(metrics.receptiveReceivedCalls)}
          />
          <Indicator icon={Timer} tone="session" label="Tempo logado" value={operatorDuration(metrics.crmSessionSeconds)} />
        </dl>
      </section>
    </div>
  );
}

export default function OperatorDashboard({
  metrics,
  state,
  phone,
  loading = false,
}: {
  metrics: OperatorDashboardMetrics | null;
  state: RuntimeOperatorState | null;
  phone: PhoneState;
  loading?: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!["dialing", "ringing", "active", "incoming"].includes(phone.phase)) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [phone.phase]);
  const total = phone.startedAt ? Math.max(0, (now - Date.parse(phone.startedAt)) / 1000) : null;
  const answeredAt = (phone as PhoneState & { answeredAt?: string | null }).answeredAt;
  const conversation = answeredAt ? Math.max(0, (now - Date.parse(answeredAt)) / 1000) : null;
  const expected = metrics?.expectedSeconds,
    minimum = metrics?.minimumConversationSeconds;
  if (state?.enabled === false) return null;
  return (
    <section
      aria-label="Meu desempenho na telefonia"
      className="space-y-3"
    >
      <p className="text-xs text-slate-600 dark:text-slate-300">
        {metrics
          ? `Dia do CRM: ${metrics.crmDay.split("-").reverse().join("/")}`
          : loading
            ? "Atualizando indicadores…"
            : "Indicadores indisponíveis"}
      </p>
      {metrics && (
        <>
          <OperatorIndicators metrics={metrics} />
          <dl aria-label="Outros indicadores" className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-200 pt-3 sm:grid-cols-3 dark:border-slate-700">
            {operatorDashboardCards({
              ...metrics,
              conversationSeconds:
                metrics.conversationSeconds + (phone.phase === "active" ? conversation || 0 : 0),
            }).map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-slate-600 dark:text-slate-300">{label}</dt>
                <dd className="break-words text-sm font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {["dialing", "ringing", "active", "incoming"].includes(phone.phase) && (
        <dl className="flex flex-wrap gap-5 border-t border-slate-200 pt-3 dark:border-slate-700">
          <div>
            <dt className="text-xs text-slate-500">Ligação atual</dt>
            <dd className="tabular-nums">{operatorDuration(total)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Conversa atual</dt>
            <dd className="tabular-nums">{operatorDuration(conversation)}</dd>
          </div>
          {expected != null && expected > 0 && (
            <div>
              <dt className="text-xs text-slate-500">
                Previsto ({metrics?.expectedSource === "campaign" ? "campanha" : "receptivo"})
              </dt>
              <dd className="tabular-nums">{operatorDuration(expected)}</dd>
            </div>
          )}
        </dl>
      )}
      {expected != null &&
        expected > 0 &&
        total != null &&
        total > expected &&
        ["dialing", "ringing", "active"].includes(phone.phase) && (
          <Alert severity="warning">A ligação ultrapassou o tempo previsto.</Alert>
        )}
      {minimum != null &&
        minimum > 0 &&
        conversation != null &&
        conversation < minimum &&
        phone.phase === "active" && (
          <Alert severity="info">
            Conversa mínima configurada: {operatorDuration(minimum)}. Faltam{" "}
            {operatorDuration(minimum - conversation)}.
          </Alert>
        )}
      {!!metrics?.incompleteCalls && (
        <p className="text-xs text-slate-500">
          Há ligações sem encerramento confirmado. O total de conversa inclui somente os intervalos
          registrados.
        </p>
      )}
    </section>
  );
}
/** Keep indicators accessible without consuming the chat list's fixed sidebar height. */
export function OperatorDashboardDialog(props: Parameters<typeof OperatorDashboard>[0]) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const close = () => setOpen(false);
  return (
    <>
      <Tooltip title="Meus indicadores de telefonia">
        <IconButton
          size="small"
          aria-label="Meus indicadores de telefonia"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <UiIcon icon={ChartNoAxesColumnIncreasing} />
        </IconButton>
      </Tooltip>
      <Dialog open={open} onClose={close} fullWidth maxWidth="sm" aria-labelledby={titleId}>
        <TelephonyDialogTitle id={titleId} onClose={close}>
          Meus indicadores de telefonia
        </TelephonyDialogTitle>
        <DialogContent sx={{ px: { xs: 1.5, sm: 3 }, pb: 2 }}>
          <OperatorDashboard {...props} />
        </DialogContent>
      </Dialog>
    </>
  );
}
