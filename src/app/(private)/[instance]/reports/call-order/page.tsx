"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Autocomplete, Button, MenuItem, TextField } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { ReportPageShell } from "@/components/reports/ReportWorkflow";
import { ReportFormControls, ReportQueryStatus } from "@/components/reports/ReportFormControls";
import { SearchableEntityFilter, type EntityOption } from "@/components/reports/SearchableEntityFilter";
import { reportOperatorOptions } from "@/lib/reports/operator-options";
import { printReportDocument } from "@/lib/reports/print-document";
import { useReportForm } from "@/lib/reports/use-report-form";
import { getCallOrderCampaigns, getCallOrderReport } from "@/lib/reports/call-order";
import type { CallOrderResult, CallPriority, OperatorStatus } from "@/lib/reports/call-order";
import { canAccessCallOrder } from "@/lib/reports/call-order-access";
import { UserRole } from "@/lib/sdk-local";

const title = "Ordem prevista de ligações";
const priorityLabels: Record<CallPriority, string> = {
  supervisor: "Supervisor",
  high: "Alta prioridade",
  normal: "Normal",
};
const statusLabels: Record<OperatorStatus, string> = {
  available: "",
  paused: "Em pausa",
  "in-call": "Em chamada",
  pending: "Aguardando finalização",
  unavailable: "Status de telefonia indisponível",
};
const printStyles = `
  @page { size: A4 portrait; margin: 12mm; }
  body { color: #111; font: 10pt system-ui, sans-serif; }
  h1 { font-size: 16pt; margin: 0 0 6pt; }
  p { margin: 0 0 6pt; }
  table { width: 100%; border-collapse: collapse; margin-top: 12pt; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th, td { text-align: left; padding: 4pt 3pt; border-bottom: 1px solid #d3d3d3; }
  th h2 { font-size: 12pt; margin: 0 0 4pt; }
  th p { font-weight: normal; }
  th:nth-child(5), td:nth-child(5) { white-space: nowrap; }
`;

type Filters = { operator: EntityOption | null; campaign: EntityOption | null; priority: CallPriority | "" };
const validateFilters = () => null;

export default function CallOrderPage() {
  const { status, instance, user, token } = useAuthContext();
  if (status === "loading") return <p className="p-6" role="status">Carregando sessão…</p>;
  if (!token || !user || user.NIVEL === UserRole.EXTERNAL) {
    return <Alert severity="warning">Acesso restrito aos operadores do CRM.</Alert>;
  }
  if (!canAccessCallOrder(instance)) {
    return <Alert severity="warning">Ordem de ligações indisponível nesta empresa em homologação.</Alert>;
  }
  const scope = instance + ":" + user.CODIGO + ":" + user.NIVEL;
  return <CallOrderReport key={scope} scope={scope} instance={instance} token={token}
    operatorId={user.CODIGO} operatorName={user.NOME} admin={user.NIVEL === UserRole.ADMIN} />;
}

function CallOrderReport({ scope, instance, token, operatorId, operatorName, admin }: {
  scope: string;
  instance: string;
  token: string;
  operatorId: number;
  operatorName: string;
  admin: boolean;
}) {
  const context = useMemo(() => ({ instance, token }), [instance, token]);
  const defaults = useCallback((): Filters => ({
    operator: { id: operatorId, label: operatorName },
    campaign: null,
    priority: "",
  }), [operatorId, operatorName]);
  const execute = useCallback((filters: Filters, signal: AbortSignal) => getCallOrderReport(context, {
    operator: admin ? filters.operator?.id ?? "all" : operatorId,
    campaign: filters.campaign?.id,
    priority: filters.priority || undefined,
  }, signal), [context, operatorId, admin]);
  const form = useReportForm({ scope, defaults, execute, validate: validateFilters });
  const operators = useMemo(() => reportOperatorOptions(token), [token]);
  const [campaigns, setCampaigns] = useState<EntityOption[]>([]);
  const [campaignStatus, setCampaignStatus] = useState<"loading" | "ready" | "error">("loading");
  const [campaignRetry, setCampaignRetry] = useState(0);
  const [printError, setPrintError] = useState(false);
  const preview = useRef<HTMLElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setCampaignStatus("loading");
    void getCallOrderCampaigns(context, controller.signal).then(options => {
      if (controller.signal.aborted) return;
      setCampaigns(options);
      setCampaignStatus("ready");
    }).catch(() => {
      if (!controller.signal.aborted) setCampaignStatus("error");
    });
    return () => controller.abort();
  }, [context, campaignRetry]);

  const print = () => {
    const content = preview.current;
    if (form.locked || !content) return;
    const printed = printReportDocument(title, printStyles, document => {
      const heading = document.createElement("h1");
      heading.textContent = title;
      document.body.append(heading, document.importNode(content, true));
    });
    setPrintError(!printed);
  };

  return (
    <ReportPageShell instance={instance} category="Atendimento" title={title}
      description="Veja as agendas que já chegaram ao horário e a sequência prevista por operador."
      actions={<Button variant="outlined" onClick={print} disabled={form.locked}>Imprimir</Button>}>
      <ReportFormControls form={form} submitLabel="Gerar prévia" cancelable>
        {admin && (
          <SearchableEntityFilter scope={scope} label="Operador" value={form.draft.operator}
            loadOptions={operators} scopeHint="Limpe a seleção para incluir todos os operadores."
            onChange={operator => form.setDraft(draft => ({ ...draft, operator }))} />
        )}
        <Autocomplete options={campaigns} value={form.draft.campaign}
          getOptionLabel={option => option.label} isOptionEqualToValue={(option, value) => option.id === value.id}
          loading={campaignStatus === "loading"} disabled={campaignStatus === "error"}
          onChange={(_, campaign) => form.setDraft(draft => ({ ...draft, campaign }))}
          renderInput={params => <TextField {...params} label="Campanha" size="small"
            placeholder="Todas as campanhas" />} />
        <TextField select label="Prioridade" size="small" value={form.draft.priority}
          slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          onChange={event => form.setDraft(draft => ({ ...draft, priority: event.target.value as Filters["priority"] }))}>
          <MenuItem value="">Todas</MenuItem>
          {Object.entries(priorityLabels).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
        </TextField>
      </ReportFormControls>
      {campaignStatus === "error" && (
        <Alert severity="warning" action={<Button onClick={() => setCampaignRetry(value => value + 1)}>Tentar novamente</Button>}>
          Não foi possível carregar as opções de campanha.
        </Alert>
      )}
      <ReportQueryStatus query={{ ...form, generatedAt: null }} labels={[]} />
      {printError && <Alert severity="error" onClose={() => setPrintError(false)}>Não foi possível abrir a impressão.</Alert>}
      {form.result && form.applied && (
        <article ref={preview} aria-label="Prévia para impressão" className="ip-report-panel p-4">
          <CallOrderPreview result={form.result} applied={form.applied} />
        </article>
      )}
    </ReportPageShell>
  );
}

function CallOrderPreview({ result, applied }: { result: CallOrderResult; applied: Filters }) {
  const [date, time] = result.referenceAt.split(" ");
  const reference = date.split("-").reverse().join("/") + " às " + time;
  const total = result.operators.reduce((count, operator) => count + operator.rows.length, 0);
  return (
    <>
      <p>Referência no CRM em {reference} · {total} {total === 1 ? "ligação prevista" : "ligações previstas"}</p>
      <p>Operador: {applied.operator?.label ?? "Todos"} · Campanha: {applied.campaign?.label ?? "Todas"}
        {" · "}Prioridade: {applied.priority ? priorityLabels[applied.priority] : "Todas"}</p>
      {result.operators.length === 0 && <p className="mt-4">Nenhuma ligação prevista para os filtros selecionados.</p>}
      {result.operators.map(operator => (
        <div key={operator.id} className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm" aria-label={"Fila de " + operator.name}>
            <thead>
              <tr>
                <th colSpan={5} className="border-b py-2 font-normal">
                  <h2 className="font-semibold">{operator.name}</h2>
                  {statusLabels[operator.status] && (
                    <p>{statusLabels[operator.status]}{operator.status === "paused" && operator.pauseReason
                      ? " · " + operator.pauseReason : ""}</p>
                  )}
                  {operator.inProgress && (
                    <p>Agenda #{operator.inProgress.scheduleId} · {operator.inProgress.customer} · {operator.inProgress.campaign}</p>
                  )}
                </th>
              </tr>
              {operator.rows.length > 0 && (
                <tr>{["Posição", "Prioridade", "Campanha", "Cliente", "Telefone"].map(label => (
                  <th scope="col" key={label} className="border-b px-2 py-2">{label}</th>
                ))}</tr>
              )}
            </thead>
            <tbody>
              {operator.rows.length === 0 && (
                <tr><td colSpan={5} className="py-2">Nenhuma ligação prevista para os filtros selecionados.</td></tr>
              )}
              {operator.rows.map((row, index) => (
                <tr key={row.scheduleId}>
                  <td className="border-b px-2 py-2">{index + 1}</td>
                  <td className="border-b px-2 py-2">{priorityLabels[row.priority]}</td>
                  <td className="border-b px-2 py-2">{row.campaign}</td>
                  <td className="border-b px-2 py-2">{row.customer}</td>
                  <td className="whitespace-nowrap border-b px-2 py-2">{row.phone}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </>
  );
}
