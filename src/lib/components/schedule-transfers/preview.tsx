import { useCallback, useMemo, useState } from "react";
import {
  Alert,
  Autocomplete,
  Button,
  Checkbox,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  MenuItem,
  TextField,
  Tooltip,
} from "@mui/material";
import { ArrowLeft, X } from "lucide-react";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { ResultSkeleton, StableResults } from "@/lib/ui-system/stable-results";
import type { CustomerOption } from "../advanced-customer-picker";
import type Client from "@/lib/sdk-local/crm-administration.client";
import type {
  Appointment,
  Options,
  Person,
  Selection,
  Write,
} from "@/lib/sdk-local/schedule-transfers";
import {
  assignmentName,
  customerBreakdown,
  dateText,
  isReady,
  label,
  name,
  operatorLabel,
  publicName,
  rules,
  toStamp,
} from "./model";
import { CoverageNotice, RequestState, ReturnTime, useRead, When } from "./shared";

export function Distribution({
  customers,
  api,
  options,
  source,
  selected,
  remove,
  back,
  blocked,
  submit,
  revision,
  conflicts,
}: {
  api: Client;
  customers: CustomerOption[];
  options: Options;
  source: Person;
  selected: Appointment[];
  remove: (id: number) => void;
  back: () => void;
  blocked: boolean;
  submit: (command: Write) => void;
  revision: number;
  conflicts: Map<number, string>;
}) {
  const [strategy, setStrategy] = useState<Selection["strategy"]>("balance");
  const [operators, setOperators] = useState<Person[]>([]);
  const [overrides, setOverrides] = useState<Record<number, number>>({});
  const [automatic, setAutomatic] = useState(false),
    [time, setTime] = useState(""),
    [include, setInclude] = useState<boolean | null>(null);
  const [confirm, setConfirm] = useState(false);
  const queue = strategy === "public";
  const { outside } = customerBreakdown(selected, customers);
  const filteredIds = new Set(customers.map(({ id }) => id));
  const available = useMemo(
    () => options.operators.filter((p) => p.id !== source.id),
    [options.operators, source.id],
  );
  const validReturn = !automatic || (include !== null && toStamp(time) > options.now);
  const request = useMemo<Selection>(
    () => ({
      sourceId: source.id,
      operatorIds: queue ? [] : operators.map((p) => p.id),
      strategy,
      items: selected.map(({ id, customerId }) => ({
        id,
        expectedCustomerId: customerId,
        ...(!queue && overrides[id] !== undefined ? { destinationId: overrides[id] } : {}),
      })),
      returnAt: automatic ? toStamp(time) : null,
      includeRescheduled: automatic && include === true,
    }),
    [source.id, queue, operators, strategy, selected, overrides, time, automatic, include],
  );
  const preview = useRead(
    useCallback(() => api.scheduleTransfer({ action: "preview", ...request }), [api, request]),
    validReturn && (queue || !!operators.length) && !!selected.length && !blocked,
    revision,
    source.id,
  );
  const { data: result, display } = preview;
  const byId = new Map(display?.items.map((item) => [item.id, item]));
  const eligible = display?.items.filter(isReady) ?? [];
  const ready =
    !!result?.version &&
    eligible.length > 0 &&
    result.items.length === selected.length &&
    selected.every((row) => {
      const item = byId.get(row.id);
      return item && (item.customerId === row.customerId || !!item.reason);
    });
  const queued = eligible.filter((item) => item.destinationId === 0).length;
  const summary = request.returnAt
    ? dateText(request.returnAt) +
      " · " +
      (include ? "Incluir remarcados" : "Só pendentes sem alteração")
    : "Devolução manual pelo histórico";
  const button =
    "Transferir " +
    eligible.length +
    " " +
    (eligible.length === 1 ? "agendamento" : "agendamentos");
  function changeDestination(id: number, value: string) {
    const next = { ...overrides };
    if (value === "auto") delete next[id];
    else next[id] = Number(value);
    setOverrides(next);
  }
  function apply() {
    if (!ready || !result || blocked) return;
    setConfirm(false);
    submit({
      action: "confirm",
      ...request,
      operationId: result.operationId,
      version: result.version,
    });
  }
  return (
    <>
      <div className="st-between st-pad">
        <div className="st-stack">
          <strong>Distribuição de agendamentos</strong>
          <span className="st-meta">
            {name(source.name)} · {selected.length} na seleção
          </span>
        </div>
        <Button disabled={blocked} size="small" onClick={back} startIcon={<ArrowLeft size={16} />}>
          Voltar à lista
        </Button>
      </div>
      <div className="st-controls">
        <div className="st-pair">
          <TextField
            label="Distribuição"
            size="small"
            select
            disabled={blocked}
            value={strategy}
            onChange={(event) => {
              setStrategy(event.target.value as Selection["strategy"]);
            }}
            helperText={
              queue
                ? "Os itens ficam na fila da campanha."
                : strategy === "balance"
                  ? "Considera as pendências de cada operador."
                  : "Divide apenas os agendamentos selecionados."
            }
          >
            <MenuItem value="balance">Equilibrar o dia</MenuItem>
            <MenuItem value="equal">Dividir o lote</MenuItem>
            <MenuItem value="public">{publicName}</MenuItem>
          </TextField>
          {!queue && (
            <Autocomplete
              multiple
              disableCloseOnSelect
              size="small"
              value={operators}
              options={available}
              disabled={blocked}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              getOptionKey={(p) => p.id}
              getOptionLabel={operatorLabel}
              noOptionsText="Nenhum operador disponível"
              closeText="Fechar"
              clearText="Limpar"
              openText="Abrir"
              getOptionDisabled={(p) =>
                operators.length >= 100 && !operators.some((o) => o.id === p.id)
              }
              onChange={(_, people) => {
                setOperators(people);
                setOverrides(
                  Object.fromEntries(
                    Object.entries(overrides).filter(
                      ([, dest]) => dest === 0 || people.some((p) => p.id === dest),
                    ),
                  ),
                );
              }}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Operadores substitutos"
                  helperText="Selecione um ou mais operadores."
                />
              )}
            />
          )}
        </div>
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={automatic}
              disabled={blocked || !options.automaticEnabled}
              onChange={(_, v) => setAutomatic(v)}
            />
          }
          label="Devolver automaticamente"
        />
        {!options.automaticEnabled && (
          <span className="st-meta">
            Devolução automática indisponível nesta empresa. Use o histórico para devolver as
            pendências.
          </span>
        )}
        {automatic && (
          <div className="st-pair">
            <ReturnTime value={time} onChange={setTime} now={options.now} disabled={blocked} />
            <TextField
              size="small"
              select
              label="Quais pendências devolver?"
              value={include === null ? "" : String(include)}
              required
              disabled={blocked}
              onChange={(event) => setInclude(event.target.value === "true")}
            >
              <MenuItem value="false">Só pendentes sem alteração</MenuItem>
              <MenuItem value="true">Incluir também os remarcados</MenuItem>
            </TextField>
          </div>
        )}
      </div>
      <StableResults
        className={`st-preview${preview.initialLoading && !queue ? "st-preview-loading" : ""}`}
        label="Calculando distribuição"
        loading={preview.loading}
        refreshing={preview.refreshing}
        placeholder={<ResultSkeleton rows={1} />}
      >
        <RequestState query={preview} />
        {!!display && (
          <>
            <div className="st-between st-pad">
              <strong aria-live="polite">
                {eligible.length} {eligible.length === 1 ? "disponível" : "disponíveis"} · {queued}{" "}
                para a Agenda Pública
              </strong>
              {display.items.length > eligible.length && (
                <span className="st-badge">
                  {display.items.length - eligible.length} para revisão
                </span>
              )}
            </div>
            {display.loads.length > 0 && (
              <div className="st-loads">
                {display.loads.map((load) => (
                  <div key={load.day + "-" + load.operatorId} className="st-load">
                    <span className="st-meta">{dateText(load.day)}</span>
                    <strong>{name(load.operatorName)}</strong>
                    <span>
                      {load.before} + {load.added} = <b>{load.before + load.added}</b> no dia
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </StableResults>
      <section aria-label="Seleção para transferência">
        {outside > 0 && (
          <Alert severity="warning">
            {outside === 1
              ? "1 agendamento é de outro cliente"
              : outside + " agendamentos são de outros clientes"}{" "}
            e {outside === 1 ? "continua" : "continuam"} na seleção. Confira os itens destacados
            antes de transferir.
          </Alert>
        )}
        {selected.map((row) => {
          const item = byId.get(row.id);
          const changedCustomer = item && item.customerId !== row.customerId;
          const reason =
            item?.reason ||
            (changedCustomer
              ? "O cliente do agendamento mudou. Retire o item da seleção e marque-o novamente."
              : !item
                ? conflicts.get(row.id)
                : null);
          return (
            <div key={row.id} className="st-distribution st-line" aria-busy={preview.refreshing}>
              <div className="st-stack">
                <strong>
                  {name(
                    changedCustomer ? row.customerName : (item?.customerName ?? row.customerName),
                  )}
                </strong>
                {!!filteredIds.size && !filteredIds.has(row.customerId) && (
                  <span className="st-badge">Fora do filtro de clientes</span>
                )}
                <span className="st-meta">{name(item?.campaignName ?? row.campaignName)}</span>
              </div>
              <When row={item ?? row} />
              {queue ? (
                <span>{publicName}</span>
              ) : (
                <TextField
                  size="small"
                  select
                  label={"Destino de " + name(row.customerName)}
                  value={overrides[row.id] ?? "auto"}
                  disabled={blocked || !operators.length}
                  onChange={(event) => changeDestination(row.id, event.target.value)}
                >
                  <MenuItem value="auto">
                    {item && overrides[row.id] === undefined ? (
                      <span aria-busy={preview.refreshing}>
                        {item.destinationId === null
                          ? "Sem destino"
                          : "Sugestão · " + assignmentName(item)}
                      </span>
                    ) : (
                      "Usar sugestão"
                    )}
                  </MenuItem>
                  {operators.map((p) => (
                    <MenuItem value={p.id} key={p.id}>
                      {operatorLabel(p)}
                    </MenuItem>
                  ))}
                  <MenuItem value={0}>{publicName}</MenuItem>
                </TextField>
              )}
              <Tooltip title="Retirar da seleção">
                <span>
                  <IconButton
                    disabled={blocked}
                    size="small"
                    aria-label={"Retirar " + label(row)}
                    onClick={() => {
                      changeDestination(row.id, "auto");
                      remove(row.id);
                    }}
                  >
                    <X size={16} />
                  </IconButton>
                </span>
              </Tooltip>
              {reason && <span className="st-reason">{reason}</span>}
            </div>
          );
        })}
      </section>
      <div className="st-between st-foot">
        <div className="st-stack">
          <span aria-busy={preview.refreshing}>
            Ao encerrar · {rules[(display?.settings ?? options.settings).rule]}
          </span>
          {validReturn && <span className="st-meta">{summary}</span>}
        </div>
        <Button variant="contained" disabled={!ready || blocked} onClick={() => setConfirm(true)}>
          Confirmar transferência
        </Button>
      </div>
      <CrmDialog
        open={confirm && ready}
        onClose={() => setConfirm(false)}
        fullWidth
        maxWidth="sm"
        aria-labelledby="st-review"
      >
        <DialogTitle id="st-review">Conferir transferência de {name(source.name)}</DialogTitle>
        <DialogContent>
          <div className="ip-coverage st-controls">
            <CoverageNotice />
            {operators
              .filter((p) => !queue && eligible.some((item) => item.destinationId === p.id))
              .map((p) => (
                <div className="st-between" key={p.id}>
                  <strong>{operatorLabel(p)}</strong>
                  <span>{eligible.filter((item) => item.destinationId === p.id).length}</span>
                </div>
              ))}
            {!!queued && (
              <div className="st-between">
                <strong>{publicName}</strong>
                <span>{queued}</span>
              </div>
            )}
            <div>{summary}</div>
            <div>Ao encerrar · {rules[(result?.settings ?? options.settings).rule]}</div>
            <div>Os horários e a carteira dos clientes permanecem iguais na transferência.</div>
            {selected.length > eligible.length && (
              <Alert severity="warning">
                {selected.length - eligible.length} para revisão. Esses agendamentos continuam na
                origem e na seleção.
              </Alert>
            )}
          </div>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)}>Voltar à prévia</Button>
          <Button disabled={!ready || blocked} variant="contained" onClick={apply}>
            {button}
          </Button>
        </DialogActions>
      </CrmDialog>
    </>
  );
}
