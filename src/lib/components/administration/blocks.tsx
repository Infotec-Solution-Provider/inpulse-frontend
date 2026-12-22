"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Tooltip,
} from "@mui/material";
import { ArrowLeft, ArrowRight, Check, ShieldAlert, X } from "lucide-react";
import type {
  AdminOption,
  AdminPreview,
  BlockChange,
  BlockDecision,
  BlockRequest,
} from "@/lib/sdk-local/crm-administration.client";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { StableResults, useStableResults } from "@/lib/ui-system/stable-results";
import type { CustomerOption } from "../advanced-customer-picker";
import { dateText, failure, name } from "../schedule-transfers/model";
import {
  AdminCustomerFilter,
  AdminList,
  AdminLookup,
  useAdminPages,
  type DecisionProps,
} from "./shared";
import "./blocks.css";

const actions = {
  approve: { noun: "aprovação", verb: "Aprovar" },
  reject: { noun: "reprovação", verb: "Reprovar" },
};
const requests = (n: number) => n + (n === 1 ? " solicitação" : " solicitações");
const clients = (n: number) => n + (n === 1 ? " cliente" : " clientes");
const status = (active?: string | null) =>
  active === "SIM" ? "Ativo" : active === "NAO" ? "Inativo" : "Não informado";
const campaignName = (row: BlockRequest) =>
  row.campaignName?.trim() || (row.campaignId ? "Campanha indisponível" : "Sem campanha");
const resultName = (row: BlockRequest) =>
  row.resultName?.trim() || (row.result ? "Resultado indisponível" : "Sem resultado registrado");
const place = (row: BlockRequest) => [row.city, row.state].filter(Boolean).join(" / ");
const customerName = (row: BlockRequest) => name(row.customerName?.trim() || row.tradeName);
const requestedAt = (row: BlockRequest) =>
  dateText(row.createdAt) +
  (row.createdAt?.length >= 19 && row.createdAt.slice(17, 19) !== "00"
    ? row.createdAt.slice(16, 19)
    : "");

function rowLabel(row: BlockRequest, rows: BlockRequest[]) {
  const label = customerName(row);
  if (!rows.some((other) => row.id !== other.id && customerName(other) === label)) return label;
  return [label + " em " + requestedAt(row), campaignName(row), place(row), row.operatorName]
    .filter(Boolean)
    .join(" · ");
}

function RequestRow({ row }: { row: BlockRequest }) {
  const label = customerName(row);
  const context = [row.tradeName !== label && row.tradeName, place(row)]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="ab-request">
      <div className="st-stack">
        <strong>{label}</strong>
        {context && <span className="st-meta">{context}</span>}
      </div>
      <div className="st-stack">
        <span>{resultName(row)}</span>
        <span className="st-meta">{campaignName(row)}</span>
      </div>
      <div className="st-stack">
        <span>{requestedAt(row)}</span>
        <span className="st-meta">{row.operatorName?.trim() || "Operador não informado"}</span>
      </div>
    </div>
  );
}

function RequestDetails({ row }: { row: BlockRequest }) {
  return (
    <dl className="st-details">
      <div>
        <dt>Situação do cadastro</dt>
        <dd>{status(row.active)}</dd>
      </div>
      <div>
        <dt>Código ERP</dt>
        <dd>{row.erp || "Não informado"}</dd>
      </div>
      <div>
        <dt>Campanha da solicitação</dt>
        <dd>{campaignName(row)}</dd>
      </div>
      <div>
        <dt>Operador do atendimento</dt>
        <dd>{row.operatorName?.trim() || "Não informado"}</dd>
      </div>
    </dl>
  );
}

function DecisionButtons({
  value,
  onChange,
  disabled,
}: {
  value: BlockDecision;
  onChange: (decision: BlockDecision) => void;
  disabled: boolean;
}) {
  return (
    <div className="st-row ab-decisions" role="group" aria-label="Decisão sobre as solicitações">
      {(["approve", "reject"] as const).map((choice) => (
        <Button
          key={choice}
          size="small"
          disabled={disabled}
          aria-pressed={value === choice}
          aria-label={"Prévia de " + actions[choice].noun}
          variant={value === choice ? "outlined" : "text"}
          onClick={() => onChange(choice)}
          startIcon={choice === "approve" ? <Check size={15} /> : <X size={15} />}
        >
          <span className="ab-action-label">
            <span className="ab-action-prefix">Prévia de </span>
            {actions[choice].noun}
          </span>
        </Button>
      ))}
    </div>
  );
}

// A decisão encerra solicitações individuais, mas altera cada cadastro uma única vez.
function prepareReview(preview: AdminPreview, selection: BlockRequest[], decision: BlockDecision) {
  const byRequest = new Map(selection.map((row) => [row.id, row]));
  const byCustomer = new Map<number, BlockRequest[]>();
  const changes = preview.effects?.changes ?? [];
  if (preview.decision !== decision || preview.items?.length !== selection.length) return null;
  for (const item of preview.items) {
    const row = byRequest.get(item.id);
    if (
      !row ||
      row.customerId !== item.customerId ||
      row.scheduleId !== item.scheduleId ||
      row.result !== item.result ||
      row.campaignId !== item.campaignId
    )
      return null;
    byRequest.delete(item.id);
    const rows = byCustomer.get(item.customerId) ?? [];
    rows.push({ ...row, ...item });
    byCustomer.set(item.customerId, rows);
  }
  if (
    byCustomer.size !== changes.length ||
    new Set(changes.map((item) => item.customerId)).size !== changes.length ||
    changes.some(
      (item) =>
        !byCustomer.has(item.customerId) ||
        item.afterActive !==
          (decision === "approve" && item.beforeActive === "SIM" ? "NAO" : item.beforeActive),
    )
  )
    return null;
  const inactivated = changes.filter(
    (change) => change.beforeActive === "SIM" && change.afterActive === "NAO",
  ).length;
  return {
    preview,
    changes,
    byCustomer,
    impact:
      inactivated === 0
        ? "Nenhum cadastro será alterado."
        : inactivated === 1
          ? "1 cliente será inativado."
          : clients(inactivated) + " serão inativados.",
  };
}

function CustomerImpact({
  change,
  rows,
  outside,
  remove,
  disabled,
}: {
  change: BlockChange;
  rows: BlockRequest[];
  outside: (row: BlockRequest) => boolean;
  remove: (id: number) => void;
  disabled: boolean;
}) {
  return (
    <tbody>
      <tr>
        <td>
          <strong>{name(change.customerName?.trim() || rows[0]?.tradeName)}</strong>
          {place(rows[0]) && <div className="st-meta">{place(rows[0])}</div>}
        </td>
        <td>{status(change.beforeActive)}</td>
        <td>
          <span className={change.beforeActive !== change.afterActive ? "st-badge" : ""}>
            {status(change.afterActive)}
          </span>
        </td>
      </tr>
      <tr>
        <td colSpan={3}>
          {rows.map((row) => (
            <div className="ab-review-row" key={row.id}>
              <div className="st-row">
                <span>{requestedAt(row)}</span>
                <span>{campaignName(row)}</span>
                <span>{resultName(row)}</span>
                {row.operatorName && <span>{row.operatorName}</span>}
                {outside(row) && <span className="st-badge">Fora do filtro</span>}
              </div>
              <Tooltip title="Retirar da seleção">
                <span>
                  <IconButton
                    aria-label={
                      "Retirar solicitação de " +
                      customerName(row) +
                      " em " +
                      requestedAt(row) +
                      " · " +
                      campaignName(row)
                    }
                    size="small"
                    disabled={disabled}
                    onClick={() => remove(row.id)}
                  >
                    <X size={16} />
                  </IconButton>
                </span>
              </Tooltip>
            </div>
          ))}
        </td>
      </tr>
    </tbody>
  );
}

type ReviewProps = Pick<DecisionProps, "api" | "disabled" | "onSubmit"> & {
  selection: BlockRequest[];
  decision: BlockDecision;
  onChange: (value: BlockDecision) => void;
  outside: (row: BlockRequest) => boolean;
  remove: (id: number) => void;
  back: () => void;
};

function Review({
  api,
  disabled,
  onSubmit,
  selection,
  decision,
  onChange,
  outside,
  remove,
  back,
}: ReviewProps) {
  const [confirm, setConfirm] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    heading.current?.focus();
  }, []);
  const ids = useMemo(() => selection.map((row) => row.id), [selection]);
  const query = useStableResults(
    useCallback(
      async () => prepareReview(await api.blockPreview(ids, decision), selection, decision),
      [api, ids, decision, selection],
    ),
    { scopeKey: "blocks" },
  );
  const result = query.display;
  const { verb, noun } = actions[decision];
  const count = requests(selection.length);
  const blocked =
    disabled ||
    !query.data?.preview.version ||
    !query.data.preview.executionAvailable ||
    !!query.data.preview.blockedReason;
  function apply() {
    const version = query.data?.preview.version;
    if (!version || blocked) return;
    setConfirm(false);
    onSubmit({ mode: "blocks", ids, decision, version });
  }
  return (
    <>
      <div className="st-between st-pad">
        <div className="st-stack">
          <h2 ref={heading} tabIndex={-1}>
            Revisar solicitações de bloqueio
          </h2>
          <span className="st-meta">
            {count} · {clients(new Set(selection.map((row) => row.customerId)).size)}
          </span>
        </div>
        <Button size="small" startIcon={<ArrowLeft size={16} />} onClick={back} disabled={disabled}>
          Voltar à lista
        </Button>
      </div>
      <div className="st-controls">
        <DecisionButtons value={decision} onChange={onChange} disabled={disabled} />
      </div>
      <StableResults
        loading={query.loading}
        refreshing={query.refreshing}
        label="Atualizando a prévia das solicitações"
        className="ab-preview"
      >
        {query.failed && (
          <Alert
            severity="error"
            action={
              <Button color="inherit" onClick={query.retry}>
                Tentar novamente
              </Button>
            }
          >
            {failure(query.error).message}
          </Alert>
        )}
        {result === null && (
          <Alert severity="warning">
            As solicitações mudaram. Volte à lista, consulte os pedidos e refaça a seleção.
          </Alert>
        )}
        {result && (
          <>
            {result.preview.blockedReason && (
              <Alert severity="warning">{result.preview.blockedReason}</Alert>
            )}
            {!result.preview.blockedReason &&
              (!result.preview.executionAvailable || !result.preview.version) && (
                <Alert severity="warning">A confirmação desta decisão está indisponível.</Alert>
              )}
            <div className="st-stack st-pad">
              <strong>{result.impact}</strong>
              <span className="st-meta">Os resultados dos atendimentos serão preservados.</span>
            </div>
            <div className="ab-scroll">
              <table className="ab-table" aria-label="Situação dos clientes">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Atual</th>
                    <th>Após a decisão</th>
                  </tr>
                </thead>
                {result.changes.map((change) => (
                  <CustomerImpact
                    key={change.customerId}
                    change={change}
                    rows={result.byCustomer.get(change.customerId)!}
                    outside={outside}
                    disabled={disabled || !query.data}
                    remove={remove}
                  />
                ))}
              </table>
            </div>
          </>
        )}
      </StableResults>
      <div className="st-between st-foot">
        <span>
          {count} para {noun}
        </span>
        <Button disabled={blocked} variant="contained" onClick={() => setConfirm(true)}>
          {verb}
        </Button>
      </div>
      <CrmDialog
        open={confirm && !blocked}
        fullWidth
        maxWidth="xs"
        onClose={() => setConfirm(false)}
        aria-labelledby="ab-confirm"
      >
        <DialogTitle id="ab-confirm">
          {verb} {count}?
        </DialogTitle>
        <DialogContent>
          <strong>{query.data?.impact}</strong>
          <p>
            Esta decisão encerra{" "}
            {selection.length === 1 ? "a solicitação selecionada" : "as solicitações selecionadas"}{" "}
            e preserva os resultados dos atendimentos.
          </p>
          {selection.some(outside) && (
            <Alert severity="warning">A seleção inclui solicitações fora do filtro atual.</Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)}>Voltar à prévia</Button>
          <Button
            variant="contained"
            color={decision === "approve" ? "error" : "primary"}
            disabled={blocked}
            onClick={apply}
          >
            Confirmar {noun}
          </Button>
        </DialogActions>
      </CrmDialog>
    </>
  );
}

export default function Blocks({ api, disabled, onSubmit, onDirty }: DecisionProps) {
  const [campaign, setCampaign] = useState<AdminOption | null>(null);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [selected, setSelected] = useState<BlockRequest[]>([]);
  const [decision, setDecision] = useState<BlockDecision>("approve");
  const [review, setReview] = useState(false);
  const reviewButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (!review) reviewButton.current?.focus();
  }, [review]);
  useEffect(() => onDirty(!!selected.length), [onDirty, selected.length]);
  const campaignId = campaign?.id;
  const scope = useMemo(() => ({ mode: "blocks" as const, campaignId }), [campaignId]);
  const ids = useMemo(() => new Set(customers.map((c) => c.id)), [customers]);
  const outside = (row: BlockRequest) =>
    (!!ids.size && !ids.has(row.customerId)) || (!!campaignId && row.campaignId !== campaignId);
  const hidden = selected.filter(outside).length;
  const load = useCallback(
    (after: number) =>
      api.blocks({
        ...(campaignId && { campaignId }),
        ...(ids.size && { customerIds: [...ids].join(",") }),
        ...(after && { after }),
      }),
    [api, campaignId, ids],
  );
  const { query, page, hasNext, onPage, started, consult } = useAdminPages(load, "blocks");
  const rows = query.display?.items ?? [];
  return (
    <div className="ip-coverage st-frame">
      <div hidden={review}>
        <div className="st-pad st-stack">
          <div className="st-row">
            <ShieldAlert size={19} aria-hidden />
            <h2>Solicitações de bloqueio</h2>
          </div>
          <span className="st-meta">
            Marque as solicitações e confira o efeito da aprovação ou reprovação no cadastro de cada
            cliente.
          </span>
        </div>
        <div className="st-filters ab-filters">
          <AdminLookup
            api={api}
            kind="campaigns"
            label="Campanha"
            value={campaign}
            onChange={setCampaign}
            disabled={disabled}
          />
          <AdminCustomerFilter
            api={api}
            scope={scope}
            value={customers}
            onChange={(next) => {
              setCustomers(next);
              if (!started) consult();
            }}
            disabled={disabled}
          />
          <Button variant="contained" onClick={consult} disabled={disabled || query.loading}>
            Consultar
          </Button>
        </div>
        {!started ? (
          <div className="st-empty">
            Use os filtros ou clique em Consultar para listar as solicitações pendentes.
          </div>
        ) : (
          <AdminList
            query={query}
            rows={rows}
            selected={selected}
            onSelect={setSelected}
            page={page}
            hasNext={hasNext}
            onPage={onPage}
            disabled={disabled}
            label="Solicitações pendentes"
            selectLabel="Selecionar solicitações desta página"
            rowLabel={(row) => rowLabel(row, rows)}
            errorText={query.failed ? failure(query.error).message : undefined}
            renderRow={(row) => <RequestRow row={row} />}
            details={(row) => <RequestDetails row={row} />}
            notice={
              hidden > 0 ? (
                <Alert severity="warning">{requests(hidden)} fora do filtro</Alert>
              ) : null
            }
          >
            <DecisionButtons value={decision} onChange={setDecision} disabled={disabled} />
            <Button
              ref={reviewButton}
              variant="contained"
              endIcon={<ArrowRight size={16} />}
              disabled={disabled || !selected.length || !query.data}
              onClick={() => setReview(true)}
            >
              Revisar {requests(selected.length)}
            </Button>
          </AdminList>
        )}
      </div>
      {review && (
        <Review
          api={api}
          disabled={disabled}
          onSubmit={onSubmit}
          selection={selected}
          decision={decision}
          onChange={setDecision}
          outside={outside}
          back={() => setReview(false)}
          remove={(id) => {
            setSelected(selected.filter((row) => row.id !== id));
            if (selected.length === 1) setReview(false);
          }}
        />
      )}
    </div>
  );
}
