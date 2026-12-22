import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Switch,
  TextField,
} from "@mui/material";
import { ArrowRight, ChevronLeft, CalendarClock } from "lucide-react";
import type Client from "@/lib/sdk-local/crm-administration.client";
import type {
  Options,
  Person,
  Transfer,
  TransferDetail,
  HistoryItem,
  HistoryRow,
  HistoryScope,
} from "@/lib/sdk-local/schedule-transfers";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { StableResults } from "@/lib/ui-system/stable-results";
import LegacyHistory from "../crm-administration-history";
import type { CustomerOption } from "../advanced-customer-picker";
import { CustomerFilter } from "./customer-filter";
import {
  canAdjust,
  customerFilter,
  dateText,
  deadlineImpact,
  eligibleForReturn,
  itemMatches,
  label,
  MAX_SELECTED,
  name,
  pageSelection,
  rules,
  selectRows,
  statuses,
  toStamp,
} from "./model";
import { Lookup, Pager, Range, RequestState, ReturnTime, useRead } from "./shared";
import { type Operation, OperationNotice } from "./operations";
import "./history.css";

function Summary({ row }: { row: Transfer }) {
  return (
    <div className="st-stack">
      <div className="st-row">
        <strong>{name(row.sourceName)}</strong>
        <ArrowRight size={15} aria-label="para" />
        <span>{row.destinations.map(name).join(", ")}</span>
      </div>
      <span className="st-meta">
        {dateText(row.at)} · Por {name(row.actorName)}
      </span>
    </div>
  );
}

function CustomerName({ row }: { row: HistoryItem }) {
  const current = row.currentCustomerName?.trim();
  return (
    <>
      <strong>{name(current || row.customerName)}</strong>
      {row.removed ? (
        <span className="st-badge">Cadastro removido</span>
      ) : current && row.customerName?.trim() && row.customerName.trim() !== current ? (
        <span className="st-meta">Na transferência · {row.customerName}</span>
      ) : null}
    </>
  );
}

function ManualReturn({
  detail,
  readOnly,
  op,
  scope,
  customers,
}: {
  detail: TransferDetail;
  readOnly: boolean;
  op: Operation;
  scope: HistoryScope;
  customers: CustomerOption[];
}) {
  const [selected, setSelected] = useState<HistoryItem[]>([]);
  const [confirm, setConfirm] = useState(false);
  const { transfer, items } = detail;
  const matches = itemMatches(transfer, scope, customers);
  const eligible = items.filter((row) => matches(row) && eligibleForReturn(row));
  const highlight = items.some((row) => !matches(row));
  const { all, some } = pageSelection(selected, eligible);
  return (
    <>
      <div className="st-controls">
        <Summary row={transfer} />
        <div className="st-pair">
          <div className="st-stack">
            <span className="st-meta">Devolução</span>
            <strong>{transfer.returnAt ? dateText(transfer.returnAt) : "Sem programação"}</strong>
            {transfer.returnAt && transfer.pending > 0 && !canAdjust(transfer) && (
              <span className="st-reason">Revisão manual</span>
            )}
            {transfer.returnAt && (
              <span>
                {transfer.includeRescheduled ? "Incluir remarcados" : "Só pendentes sem alteração"}
              </span>
            )}
            {transfer.changedAt && (
              <span className="st-meta">
                Atualizada por {name(transfer.changedBy)} em {dateText(transfer.changedAt)}
              </span>
            )}
          </div>
          <div className="st-stack">
            <span className="st-meta">Regra confirmada</span>
            {rules[transfer.rule]}
          </div>
        </div>
      </div>
      <div className="st-between st-pad">
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              disabled={op.blocked || readOnly || !eligible.length}
              checked={all}
              indeterminate={some}
              onChange={(_, v) => setSelected(selectRows(selected, eligible, v))}
            />
          }
          label={highlight ? "Selecionar pendências do filtro" : "Selecionar pendências"}
        />
        <Button
          variant="contained"
          disabled={op.blocked || readOnly || !selected.length}
          onClick={() => setConfirm(true)}
        >
          Devolver agora ({selected.length})
        </Button>
      </div>
      {items.map((row) => (
        <div
          className={"st-line st-manual" + (highlight && matches(row) ? " st-active" : "")}
          key={row.id}
        >
          <Checkbox
            size="small"
            inputProps={{
              "aria-label":
                "Devolver " +
                label({ ...row, customerName: row.currentCustomerName || row.customerName }),
            }}
            disabled={op.blocked || readOnly || !eligibleForReturn(row)}
            checked={selected.some((s) => s.id === row.id)}
            onChange={(_, v) => setSelected(selectRows(selected, [row], v))}
          />
          <div className="st-stack">
            <CustomerName row={row} />
            {highlight &&
              (matches(row) ? (
                <span className="st-match">Corresponde ao filtro</span>
              ) : (
                <span className="st-meta">Fora do filtro</span>
              ))}
            <span className="st-meta">
              {name(row.campaignName)} · {dateText(row.scheduledAt)}
            </span>
            {row.currentScheduledAt && row.currentScheduledAt !== row.scheduledAt && (
              <span>Horário atual · {dateText(row.currentScheduledAt)}</span>
            )}
          </div>
          <div className="st-stack">
            <span>Destino · {name(row.destinationName)}</span>
            <span className="st-meta">Atual · {name(row.currentOperatorName)}</span>
          </div>
          <div className="st-stack">
            <strong>{statuses[row.status]}</strong>
            {row.reason && <span className="st-reason">{row.reason}</span>}
            {row.returnedAt && (
              <span className="st-meta">
                {dateText(row.returnedAt)} · {row.returnedBy || "Devolução automática"}
              </span>
            )}
          </div>
        </div>
      ))}
      <CrmDialog
        open={confirm && !readOnly}
        fullWidth
        maxWidth="sm"
        onClose={() => setConfirm(false)}
        aria-labelledby="st-return"
      >
        <DialogTitle id="st-return">Devolver para {name(transfer.sourceName)}?</DialogTitle>
        <DialogContent>
          <div className="ip-coverage st-stack">
            <p>
              O horário atual de cada agendamento será mantido. A devolução automática desses itens
              será encerrada.
            </p>
            {selected.map((row) => (
              <div className="st-between st-line st-pad" key={row.id}>
                <div className="st-stack">
                  <CustomerName row={row} />
                  {!matches(row) && <span className="st-badge">Fora do filtro</span>}
                  <span>
                    {name(row.campaignName)} · {name(row.destinationName)}
                  </span>
                </div>
                {dateText(row.currentScheduledAt || row.scheduledAt)}
              </div>
            ))}
          </div>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)}>Voltar</Button>
          <Button
            variant="contained"
            disabled={op.blocked || readOnly}
            onClick={() => {
              setConfirm(false);
              void op.write({
                action: "return",
                operationId: crypto.randomUUID(),
                transferId: transfer.id,
                scheduleIds: selected.map((item) => item.id),
              });
            }}
          >
            Confirmar devolução
          </Button>
        </DialogActions>
      </CrmDialog>
    </>
  );
}

function Impact({ rows }: { rows: HistoryRow[] }) {
  const impact = deadlineImpact(rows);
  if (!impact) return null;
  return (
    <div className="st-row st-impact">
      <strong>
        {impact.total} {impact.total === 1 ? "pendência afetada" : "pendências afetadas"}
      </strong>
      <span>{impact.inside} dentro do filtro</span>
      <span className={impact.outside ? "st-badge" : ""}>{impact.outside} fora do filtro</span>
    </div>
  );
}

function AdjustDeadline({
  options,
  rows,
  op,
  back,
}: {
  options: Options;
  rows: HistoryRow[];
  op: Operation;
  back: () => void;
}) {
  const [cancel, setCancel] = useState(false),
    [time, setTime] = useState("");
  const impact = deadlineImpact(rows);
  const returnAt = cancel ? null : toStamp(time);
  const valid = !!impact && (cancel || (!!returnAt && returnAt > options.now));
  return (
    <div className="st-controls">
      <div className="st-pair">
        <TextField
          select
          size="small"
          label="Ação"
          disabled={op.blocked}
          value={cancel ? "cancel" : "change"}
          onChange={(e) => setCancel(e.target.value === "cancel")}
        >
          <MenuItem value="change">Antecipar ou adiar</MenuItem>
          <MenuItem value="cancel">Cancelar devolução automática</MenuItem>
        </TextField>
        {!cancel && (
          <ReturnTime value={time} onChange={setTime} now={options.now} disabled={op.blocked} />
        )}
      </div>
      {!impact && (
        <Alert severity="warning">
          A programação mudou. Volte ao histórico e confira as transferências novamente.
        </Alert>
      )}
      {impact && (
        <>
          <Alert severity={cancel || impact.outside ? "warning" : "info"}>
            <strong>
              {cancel ? "O cancelamento" : "O novo prazo"} vale para{" "}
              {rows.length === 1 ? "o lote inteiro" : "todos os lotes selecionados"}
              {impact.outside ? ", inclusive para as pendências fora do filtro." : "."}
            </strong>{" "}
            {cancel
              ? "Os agendamentos continuarão nos destinos atuais."
              : "Os horários das ligações e as regras de cada transferência serão preservados."}{" "}
            <Impact rows={rows} />
          </Alert>
          {rows.map((transfer) => (
            <div className="st-line st-stack st-pad" key={transfer.id}>
              <Summary row={transfer} />
              <div className="st-between">
                <span>
                  {dateText(transfer.returnAt)} →{" "}
                  {cancel
                    ? "Sem programação"
                    : returnAt
                      ? dateText(returnAt)
                      : "Defina o novo prazo"}
                </span>
                <Impact rows={[transfer]} />
              </div>
              <span className="st-meta">
                {transfer.includeRescheduled ? "Incluir remarcados" : "Só pendentes sem alteração"}{" "}
                · {rules[transfer.rule]}
              </span>
            </div>
          ))}
        </>
      )}
      <div className="st-row">
        <Button disabled={op.blocked} onClick={back}>
          Voltar ao histórico
        </Button>
        <Button
          variant="contained"
          disabled={op.blocked || !valid}
          onClick={() =>
            void op.write({
              action: "adjust",
              operationId: crypto.randomUUID(),
              returnAt,
              transfers: rows.map(({ id, revision, scheduledIds }) => ({
                id,
                revision,
                scheduledIds,
              })),
            })
          }
        >
          {cancel ? "Confirmar cancelamento" : "Confirmar novo prazo"}
        </Button>
      </div>
    </div>
  );
}

export function History({
  api,
  options,
  op,
  source,
  close,
  revision,
}: {
  api: Client;
  options: Options;
  op: Operation;
  source: Person | null;
  close: () => void;
  revision: number;
}) {
  const [operator, setOperator] = useState<Person | null>(source),
    [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [scheduled, setScheduled] = useState(false),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [page, setPage] = useState(1);
  const [selection, setSelection] = useState<HistoryRow[]>([]);
  const [reviewed, setReviewed] = useState<HistoryRow[]>([]);
  const [adjust, setAdjust] = useState(false),
    [detailId, setDetailId] = useState<number | null>(null);
  const scope = useMemo(
    () => ({
      ...(operator && { operatorId: operator.id }),
      ...(scheduled && { scheduled: true }),
      ...(from && { from }),
      ...(to && { to }),
    }),
    [operator, scheduled, from, to],
  );
  const lookup = useMemo(() => ({ context: "history" as const, ...scope }), [scope]);
  const rangeValid = !from || !to || from <= to;
  useLayoutEffect(() => {
    if (!op.completed) return;
    setAdjust(false);
    setDetailId(null);
    setSelection([]);
  }, [op.completed]);
  const list = useRead(
    useCallback(async () => {
      const result = await api.scheduleTransfer({
        action: "history",
        page,
        ...scope,
        ...customerFilter(customers),
      });
      return { ...result, page };
    }, [api, page, scope, customers]),
    rangeValid,
    revision,
    operator?.id ?? "all",
  );
  const details = useRead(
    useCallback(
      () => api.scheduleTransfer({ action: "detail", transferId: detailId! }),
      [api, detailId],
    ),
    detailId !== null,
    revision,
    detailId ?? "closed",
  );
  const rows = list.display?.items ?? [];
  const rowsDisabled = op.blocked || !list.data;
  const scroll = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (list.data && scroll.current) scroll.current.scrollTop = 0;
  }, [list.data]);
  const schedulable = rows.filter(canAdjust);
  const { all, some, overLimit, elsewhere } = pageSelection(selection, schedulable);
  function reset() {
    setSelection([]);
    setPage(1);
  }
  function back() {
    setAdjust(false);
    setDetailId(null);
    reset();
    list.retry();
  }
  return (
    <CrmDialog
      open
      fullWidth
      maxWidth="md"
      stableHeight={720}
      aria-labelledby="st-history"
      onClose={() => {
        if (!op.busy) close();
      }}
    >
      <DialogTitle id="st-history">
        {detailId
          ? "Agendamentos da transferência"
          : adjust
            ? "Alterar programação"
            : "Histórico de transferências"}
      </DialogTitle>
      <DialogContent sx={{ scrollbarGutter: "stable", px: { xs: 1.5, sm: 3 } }}>
        <div className="ip-coverage st-history">
          <OperationNotice op={op} />
          {op.completed?.action === "adjust" &&
            op.completed.result.items.some((result) => result.status === "conflict") && (
              <div className="st-controls" role="status">
                <strong>
                  Confira novamente os lotes que mudaram antes de confirmar outro prazo ou
                  cancelamento.
                </strong>
                {op.completed.result.items.map((result) => {
                  const row = reviewed.find((t) => t.id === result.id);
                  return (
                    row && (
                      <div key={row.id} className="st-between">
                        <Summary row={row} />
                        <span className={result.status === "conflict" ? "st-badge" : "st-match"}>
                          {result.status === "conflict"
                            ? result.reason || "Para revisão"
                            : "Programação atualizada"}
                        </span>
                      </div>
                    )
                  );
                })}
              </div>
            )}
          {detailId ? (
            <>
              <Button
                size="small"
                disabled={op.busy}
                startIcon={<ChevronLeft size={16} />}
                onClick={() => setDetailId(null)}
              >
                Voltar ao histórico
              </Button>
              <StableResults
                className="st-history-details"
                loading={details.loading}
                refreshing={details.refreshing}
                label="Carregando agendamentos da transferência"
              >
                <RequestState query={details} />
                {details.display && (
                  <ManualReturn
                    key={details.display.transfer.id}
                    detail={details.display}
                    readOnly={!details.data}
                    op={op}
                    scope={scope}
                    customers={customers}
                  />
                )}
              </StableResults>
            </>
          ) : adjust ? (
            list.data && <AdjustDeadline options={options} rows={selection} op={op} back={back} />
          ) : (
            <>
              <div className="st-filters">
                <Lookup
                  options={options.sources}
                  label="Origem ou destino"
                  value={operator}
                  onChange={(v) => {
                    setOperator(v);
                    reset();
                  }}
                  disabled={op.blocked}
                />
                <Range
                  from={from}
                  to={to}
                  onChange={(a, b) => {
                    setFrom(a);
                    setTo(b);
                    reset();
                  }}
                  disabled={op.blocked}
                />
                <CustomerFilter
                  api={api}
                  scope={lookup}
                  context={[
                    "Histórico de transferências",
                    operator?.name,
                    scheduled && "Só programadas",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  disabled={op.blocked || !rangeValid}
                  value={customers}
                  onChange={(next) => {
                    setCustomers(next);
                    reset();
                  }}
                />
                <FormControlLabel
                  label="Só programadas"
                  control={
                    <Switch
                      size="small"
                      disabled={op.blocked}
                      checked={scheduled}
                      onChange={(_, v) => {
                        setScheduled(v);
                        reset();
                      }}
                    />
                  }
                />
                <Button
                  variant="outlined"
                  disabled={op.blocked || !rangeValid || list.loading}
                  onClick={() => {
                    reset();
                    list.retry();
                  }}
                >
                  Consultar
                </Button>
              </div>
              <StableResults
                className="st-history-results"
                loading={list.loading}
                refreshing={list.refreshing}
                label="Atualizando histórico de transferências"
              >
                <RequestState query={list} />
                {list.display && (
                  <>
                    <div className="st-between st-pad">
                      <FormControlLabel
                        label="Marcar programadas desta página"
                        control={
                          <Checkbox
                            size="small"
                            disabled={rowsDisabled || !schedulable.length || overLimit}
                            checked={all}
                            indeterminate={some}
                            onChange={(_, v) => setSelection(selectRows(selection, schedulable, v))}
                          />
                        }
                      />
                      {!!elsewhere && (
                        <span className="st-meta">{elsewhere} fora da página atual</span>
                      )}
                      <Button
                        startIcon={<CalendarClock size={16} />}
                        disabled={rowsDisabled || !selection.length}
                        variant="contained"
                        onClick={() => {
                          op.clear();
                          setReviewed(selection);
                          setAdjust(true);
                        }}
                      >
                        Alterar programação ({selection.length})
                      </Button>
                    </div>
                    {overLimit && (
                      <Alert severity="info">
                        Escolha até {MAX_SELECTED} transferências por vez.
                      </Alert>
                    )}
                    <div className="st-history-scroll" ref={scroll}>
                      {!rows.length && (
                        <div className="st-empty">Nenhuma transferência encontrada.</div>
                      )}
                      {rows.map((row) => {
                        const checked = selection.some((t) => t.id === row.id);
                        return (
                          <div
                            key={row.id}
                            className={"st-line st-manual" + (checked ? " st-active" : "")}
                          >
                            <Checkbox
                              size="small"
                              inputProps={{
                                "aria-label":
                                  "Alterar programação de " +
                                  name(row.sourceName) +
                                  " em " +
                                  dateText(row.at),
                              }}
                              disabled={
                                rowsDisabled ||
                                (!checked && (!canAdjust(row) || selection.length >= MAX_SELECTED))
                              }
                              checked={checked}
                              onChange={(_, v) => setSelection(selectRows(selection, [row], v))}
                            />
                            <Summary row={row} />
                            <div className="st-stack">
                              <strong>
                                {row.pending} de {row.total} pendentes
                              </strong>
                              <span className="st-meta">
                                {!row.pending
                                  ? "Encerrada"
                                  : canAdjust(row)
                                    ? "Devolução em " + dateText(row.returnAt)
                                    : row.returnAt
                                      ? "Revisão manual"
                                      : "Devolução manual"}
                              </span>
                            </div>
                            <Button
                              size="small"
                              disabled={rowsDisabled}
                              onClick={() => setDetailId(row.id)}
                            >
                              Ver agendamentos
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                    <div className="st-history-pager">
                      <Pager
                        page={list.display.page}
                        size={25}
                        total={list.display.total}
                        onChange={setPage}
                        disabled={rowsDisabled}
                      />
                    </div>
                  </>
                )}
              </StableResults>
              <LegacyHistory
                key={operator?.id ?? "all"}
                api={api}
                operatorId={operator?.id}
                disabled={op.blocked}
              />
            </>
          )}
        </div>
      </DialogContent>
      <DialogActions>
        <Button disabled={op.busy} onClick={close}>
          Fechar histórico
        </Button>
      </DialogActions>
    </CrmDialog>
  );
}
