"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSelectionGuard } from "./administration/selection-guard";
import axios from "axios";
import {
  Alert,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  Tooltip,
} from "@mui/material";
import { ArrowLeft, ArrowRight, CalendarSearch, X } from "lucide-react";
import type Client from "@/lib/sdk-local/crm-administration.client";
import type {
  NoActionConfirmation,
  NoActionCustomer,
  NoActionFilters,
  NoActionReceipt,
} from "@/lib/sdk-local/crm-administration.client";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { StableResults, useStableResults } from "@/lib/ui-system/stable-results";
import type { CustomerOption } from "./advanced-customer-picker";
import { AdminCustomerFilter, AdminList, useAdminPages } from "./administration/shared";
import { dateText, name } from "./schedule-transfers/model";
import "./administration/no-action.css";

const defaultReason = "Cliente sem ação no último atendimento concluído.";
const blockers = {
  IN_PROGRESS:
    "Há atendimentos em andamento. Retire os clientes sinalizados para revisar os demais.",
  SCHEMA: "A empresa ainda precisa preparar as tabelas transacionais da inativação.",
  TRIGGERS: "A inativação aguarda revisão dos efeitos dos gatilhos desta empresa.",
};

const count = (n: number) => n + (n === 1 ? " cliente" : " clientes");
const crmDate = (value: string | null) =>
  value && !value.startsWith("0000-") ? dateText(value) : "Data indisponível";
const campaign = (item: NoActionCustomer) =>
  item.campaignName?.trim() || (item.campaignId ? "Campanha indisponível" : "Sem campanha");

function savedConfirmation(storageKey: string): NoActionConfirmation | null {
  const saved = sessionStorage.getItem(storageKey);
  if (saved === null) return null;
  const request = JSON.parse(saved) as NoActionConfirmation;
  if (
    typeof request?.operationId !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
      request.operationId,
    ) ||
    typeof request.version !== "string" ||
    !/^[a-f0-9]{64}$/.test(request.version) ||
    typeof request.reason !== "string" ||
    !request.reason.trim() ||
    !Array.isArray(request.customerIds) ||
    !request.customerIds.length ||
    request.customerIds.length > 100 ||
    new Set(request.customerIds).size !== request.customerIds.length ||
    request.customerIds.some((id) => !Number.isInteger(id) || id < 1)
  )
    throw new Error("Confirmação salva inválida");
  return request;
}

function errorResponse(error: unknown) {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  return axios.isAxiosError(cause) ? cause.response : undefined;
}

function messageFor(error: unknown) {
  const message = errorResponse(error)?.data?.message;
  return typeof message === "string"
    ? message
    : "A solicitação não foi concluída. Tente novamente.";
}

function CustomerLine({ item }: { item: NoActionCustomer }) {
  return (
    <div className="na-line">
      <div className="st-stack">
        <strong>{name(item.name)}</strong>
        {item.erp && <span className="st-meta">ERP {item.erp}</span>}
      </div>
      <div className="st-stack">
        <span>{name(item.resultName)}</span>
        <span className="st-meta">{name(item.operatorName)}</span>
      </div>
      <div className="st-stack">
        <span className="st-meta">Agendamento</span>
        <span>{crmDate(item.scheduledAt)}</span>
      </div>
    </div>
  );
}

function CustomerDetails({ item }: { item: NoActionCustomer }) {
  return (
    <dl className="st-details">
      <div>
        <dt>Campanha do cadastro</dt>
        <dd>{campaign(item)}</dd>
      </div>
      <div>
        <dt>Data do resultado</dt>
        <dd>{crmDate(item.resultAt)}</dd>
      </div>
      <div>
        <dt>Operador do atendimento</dt>
        <dd>{name(item.operatorName)}</dd>
      </div>
      <div>
        <dt>Situação do cadastro</dt>
        <dd>Ativo</dd>
      </div>
    </dl>
  );
}

function Review({
  api,
  selected,
  filters,
  outside,
  back,
  remove,
  submit,
  locked,
}: {
  api: Client;
  selected: NoActionCustomer[];
  filters: NoActionFilters;
  outside: Set<number>;
  back: () => void;
  remove: (id: number) => void;
  submit: (request: NoActionConfirmation) => void;
  locked: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState(defaultReason);
  const ids = useMemo(() => selected.map((item) => item.id), [selected]);
  // O filtro do seletor restringe a lista. A prévia deve conferir todas as marcações.
  const query = useStableResults(
    useCallback(() => api.noActionPreview(filters, ids), [api, filters, ids]),
    { scopeKey: "no-action" },
  );
  const result = query.data;
  const reasonText = reason.trim().normalize("NFC");
  const unsupportedCharacters = /[^\u0020-\u007e\u00a0-\u00ff]/.test(reasonText);
  const matches =
    !!result &&
    result.items.length === ids.length &&
    new Set(result.items.map((item) => item.id)).size === ids.length &&
    result.items.every((item) => ids.includes(item.id));
  const canConfirm =
    matches &&
    !result.blocker &&
    !!result.version &&
    !result.items.some((item) => item.inProgress) &&
    !!reasonText &&
    !unsupportedCharacters &&
    !locked;
  const outsideNotice = outside.size > 0 && (
    <Alert severity="warning">
      A seleção inclui {count(outside.size)} fora do filtro de clientes.
    </Alert>
  );

  return (
    <>
      <div className="st-between st-pad">
        <div className="st-stack">
          <h2>Revisar inativação</h2>
          <span className="st-meta">{count(ids.length)} na seleção</span>
        </div>
        <Button onClick={back} size="small" disabled={locked} startIcon={<ArrowLeft size={16} />}>
          Voltar à lista
        </Button>
      </div>
      {outsideNotice}
      <StableResults
        className="na-preview"
        loading={query.loading}
        refreshing={query.refreshing}
        label="Conferindo a inativação"
      >
        {(query.failed || (result && !matches)) && (
          <Alert
            severity="error"
            action={
              <Button color="inherit" disabled={locked} onClick={query.retry}>
                Tentar novamente
              </Button>
            }
          >
            {query.failed
              ? messageFor(query.error)
              : "A prévia não corresponde à seleção. Consulte novamente."}
          </Alert>
        )}
        {query.display?.blocker && (
          <Alert severity="warning">{blockers[query.display.blocker]}</Alert>
        )}
        <div className="na-scroll">
          <table aria-label="Impacto da inativação">
            <thead>
              <tr>
                <th>Cliente e campanha do cadastro</th>
                <th>Último atendimento</th>
                <th>Agendas e situação</th>
                <th aria-label="Retirar da seleção" />
              </tr>
            </thead>
            <tbody>
              {selected.map((original) => {
                const item = query.display?.items.find((row) => row.id === original.id);
                const customer = item ?? original;
                return (
                  <tr key={original.id}>
                    <td>
                      <div className="st-stack">
                        <strong>{name(customer.name)}</strong>
                        <span className="st-meta">{campaign(customer)}</span>
                        {outside.has(original.id) && (
                          <span className="st-badge">Fora do filtro de clientes</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="st-stack">
                        <span>{name(customer.resultName)}</span>
                        <span className="st-meta">
                          {name(customer.operatorName)} · {crmDate(customer.resultAt)}
                        </span>
                      </div>
                    </td>
                    <td>
                      {item ? (
                        <div className="st-stack">
                          <span>
                            {item.pendingCount}{" "}
                            {item.pendingCount === 1 ? "agenda pendente" : "agendas pendentes"}
                          </span>
                          {item.inProgress ? (
                            <span className="st-badge">Em atendimento</span>
                          ) : (
                            <span className="st-meta">Sem atendimento em curso</span>
                          )}
                        </div>
                      ) : (
                        "Aguardando revisão"
                      )}
                    </td>
                    <td>
                      <Tooltip title="Retirar da seleção">
                        <span>
                          <IconButton
                            size="small"
                            disabled={locked || query.loading}
                            aria-label={"Retirar " + name(customer.name)}
                            onClick={() => remove(customer.id)}
                          >
                            <X size={16} />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </StableResults>
      <div className="st-controls">
        <span>
          Os clientes sairão da fila de telefonia. Agendas, campanhas e histórico permanecerão no
          cadastro. As agendas e os disparos do WhatsApp seguem regras próprias.
        </span>
        <TextField
          label="Motivo da inativação"
          required
          value={reason}
          size="small"
          fullWidth
          error={unsupportedCharacters}
          helperText={
            unsupportedCharacters
              ? "Remova os caracteres especiais não aceitos no motivo."
              : undefined
          }
          onChange={(event) => setReason(event.target.value)}
          disabled={locked}
          slotProps={{ htmlInput: { maxLength: 500 } }}
        />
      </div>
      <div className="st-between st-foot">
        <strong>{count(ids.length)} na seleção</strong>
        <Button
          color="error"
          variant="contained"
          disabled={!canConfirm}
          onClick={() => setConfirm(true)}
        >
          Inativar selecionados
        </Button>
      </div>
      <CrmDialog
        open={confirm && canConfirm}
        onClose={() => setConfirm(false)}
        maxWidth="sm"
        fullWidth
        aria-labelledby="na-confirm"
      >
        <DialogTitle id="na-confirm">Inativar {count(ids.length)}?</DialogTitle>
        <DialogContent sx={{ overflowWrap: "anywhere" }}>
          <p>Os cadastros selecionados passarão para inativos.</p>
          <p>
            <strong>Motivo</strong> · {reasonText}
          </p>
          {outsideNotice}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)}>Voltar à prévia</Button>
          <Button
            color="error"
            variant="contained"
            disabled={!canConfirm}
            onClick={() => {
              if (!canConfirm || !result.version) return;
              setConfirm(false);
              submit({
                operationId: crypto.randomUUID(),
                version: result.version,
                customerIds: ids,
                reason: reasonText,
              });
            }}
          >
            Confirmar inativação
          </Button>
        </DialogActions>
      </CrmDialog>
    </>
  );
}

type Props = {
  api: Client;
  storageKey: string;
  onLock?: (locked: boolean) => void;
  onDirty?: (dirty: boolean) => void;
};

export default function NoActionCustomers({ api, storageKey, onLock, onDirty }: Props) {
  const [draft, setDraft] = useState({ erp: "", from: "", to: "" });
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [selected, setSelected] = useState<NoActionCustomer[]>([]);
  const [review, setReview] = useState(false);
  const [pending, setPending] = useState<NoActionConfirmation | null>(null);
  const [receipt, setReceipt] = useState<Extract<NoActionReceipt, { status: "applied" }> | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [storageFailed, setStorageFailed] = useState(false);
  const [error, setError] = useState("");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const running = useRef(false);
  const active = useRef(false);
  const locked = busy || Boolean(pending);
  const invalid = !!draft.from && !!draft.to && draft.from > draft.to;
  const filters = useMemo<NoActionFilters>(
    () => ({
      ...(draft.erp.trim() && { erp: draft.erp.trim() }),
      ...(draft.from && { from: draft.from }),
      ...(draft.to && { to: draft.to }),
    }),
    [draft],
  );
  const scope = useMemo(() => ({ mode: "no-action" as const, ...filters }), [filters]);
  const load = useCallback(
    (after: number) =>
      api.noActionSearch(
        {
          ...filters,
          ...(customers.length && { customerIds: customers.map((item) => item.id) }),
        },
        after,
      ),
    [api, filters, customers],
  );
  const { query, page, hasNext, onPage, consult, started, reset } = useAdminPages<NoActionCustomer>(
    load,
    "no-action",
  );
  const filtered = new Set(customers.map((c) => c.id));
  const outside = new Set(
    selected.filter((item) => filtered.size && !filtered.has(item.id)).map((item) => item.id),
  );
  useCrmLeaveGuard(selected.length > 0, busy, Boolean(pending));
  useLayoutEffect(() => {
    onLock?.(locked);
    return () => onLock?.(false);
  }, [locked, onLock]);
  useEffect(() => onDirty?.(!!selected.length), [onDirty, selected.length]);

  useLayoutEffect(() => {
    active.current = true;
    try {
      setPending(savedConfirmation(storageKey));
      setStorageFailed(false);
    } catch {
      setPending(null);
      setStorageFailed(true);
    }
    return () => {
      active.current = false;
    };
  }, [storageKey]);

  async function run(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (error) {
      if (active.current) setError(messageFor(error));
    } finally {
      running.current = false;
      if (active.current) setBusy(false);
    }
  }

  const guard = useSelectionGuard(!!selected.length, locked);
  function update(field: keyof typeof draft, value: string) {
    if (draft[field] === value) return;
    guard.request(
      "Alterar o período ou o código ERP vai limpar as marcações e o filtro de clientes.",
      () => {
        const next = { ...draft, [field]: value };
        setDraft(next);
        setSelected([]);
        setCustomers([]);
        setError("");
        if (next.from && next.to && next.from > next.to) reset();
      },
    );
  }

  function clearPending() {
    sessionStorage.removeItem(storageKey);
    setPending(null);
    setUnconfirmed(false);
  }

  function complete(result: NoActionReceipt, request: NoActionConfirmation) {
    if (result.operationId !== request.operationId) throw new Error();
    if (result.status !== "applied") {
      setUnconfirmed(true);
      setError(
        "O comprovante ainda não foi localizado. Consulte novamente antes de repetir a mesma confirmação.",
      );
      return;
    }
    if (
      result.customerIds.length !== request.customerIds.length ||
      !request.customerIds.every((id) => result.customerIds.includes(id))
    )
      throw new Error();
    clearPending();
    reset();
    setSelected([]);
    setReview(false);
    setReceipt(result);
  }

  async function apply(request: NoActionConfirmation, retry = false) {
    setRepeat(false);
    await run(async () => {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(request));
      } catch {
        setError(
          "Não foi possível guardar a confirmação. Habilite o armazenamento desta aba antes de inativar.",
        );
        return;
      }
      setPending(request);
      setUnconfirmed(false);
      try {
        const result = await api.noActionConfirm(request);
        if (active.current) complete(result, request);
      } catch (error) {
        if (!active.current) return;
        const response = errorResponse(error);
        const rejected =
          response?.data?.outcome === "NOT_COMMITTED" ||
          (response &&
            response.status >= 400 &&
            response.status < 500 &&
            response.data?.outcome !== "UNKNOWN");
        if (rejected && !retry) {
          clearPending();
          setReview(false);
          consult();
        }
        throw error;
      }
    });
  }

  if (pending)
    return (
      <div className="ip-coverage st-frame">
        <div className="st-pad st-stack">
          <h2>Inativação em conferência</h2>
          <span className="st-meta">{count(pending.customerIds.length)} na operação</span>
        </div>
        {error && <Alert severity="error">{error}</Alert>}
        <div className="st-controls">
          <span>Confira o comprovante para saber se a inativação foi concluída.</span>
          <div className="st-row">
            <Button
              variant="outlined"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const result = await api.noActionReceipt(pending.operationId);
                  if (active.current) complete(result, pending);
                })
              }
            >
              Consultar comprovante
            </Button>
            {unconfirmed && (
              <Button disabled={busy} onClick={() => setRepeat(true)}>
                Repetir mesma confirmação
              </Button>
            )}
          </div>
        </div>
        <CrmDialog
          open={repeat}
          onClose={() => setRepeat(false)}
          maxWidth="sm"
          fullWidth
          aria-labelledby="na-repeat"
        >
          <DialogTitle id="na-repeat">
            Repetir a confirmação de {count(pending.customerIds.length)}?
          </DialogTitle>
          <DialogContent sx={{ overflowWrap: "anywhere" }}>
            <p>
              A mesma seleção e o mesmo motivo serão reenviados para conferir ou concluir a
              inativação.
            </p>
            <strong>Motivo</strong> · {pending.reason}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setRepeat(false)}>Cancelar</Button>
            <Button
              color="error"
              variant="contained"
              disabled={busy}
              onClick={() => void apply(pending, true)}
            >
              Confirmar repetição
            </Button>
          </DialogActions>
        </CrmDialog>
      </div>
    );

  const rows = query.display?.items ?? [];
  return (
    <div className="ip-coverage st-frame">
      {guard.dialog}
      {error && <Alert severity="error">{error}</Alert>}
      {storageFailed && (
        <Alert severity="error">
          Não foi possível ler a última confirmação nesta aba. Verifique o armazenamento do
          navegador e confira a operação anterior antes de iniciar outra inativação.
        </Alert>
      )}
      {receipt && (
        <Alert severity="success" onClose={() => setReceipt(null)}>
          {receipt.customerIds.length === 1
            ? "1 cliente inativado."
            : receipt.customerIds.length + " clientes inativados."}{" "}
          As agendas e o histórico foram preservados.
        </Alert>
      )}
      {review ? (
        <Review
          api={api}
          filters={filters}
          outside={outside}
          selected={selected}
          locked={locked}
          back={() => setReview(false)}
          remove={(id) => {
            setSelected(selected.filter((row) => row.id !== id));
            if (selected.length === 1) setReview(false);
          }}
          submit={(request) => void apply(request)}
        />
      ) : (
        <>
          <div className="st-pad st-stack">
            <div className="st-row">
              <CalendarSearch size={19} aria-hidden />
              <h2>Clientes sem ação</h2>
            </div>
            <span className="st-meta">
              Clientes ativos cujo último atendimento concluído teve um resultado sem ação
              associada. O período considera a data do agendamento desse atendimento.
            </span>
          </div>
          <form
            className="st-filters na-filters"
            onSubmit={(event) => {
              event.preventDefault();
              if (!locked && !invalid && !query.loading) {
                setReceipt(null);
                consult();
              }
            }}
          >
            <AdminCustomerFilter
              api={api}
              scope={scope}
              value={customers}
              disabled={locked || invalid}
              onChange={(next) => {
                setCustomers(next);
                setError("");
                setReceipt(null);
                if (!started) consult();
              }}
            />
            <TextField
              size="small"
              label="Código ERP"
              value={draft.erp}
              onChange={(e) => update("erp", e.target.value)}
              disabled={locked}
              slotProps={{ htmlInput: { maxLength: 100 } }}
            />
            {(["from", "to"] as const).map((field) => (
              <TextField
                key={field}
                size="small"
                type="date"
                label={field === "from" ? "Agendamento de" : "Agendamento até"}
                value={draft[field]}
                onChange={(e) => update(field, e.target.value)}
                disabled={locked}
                error={field === "to" && invalid}
                helperText={field === "to" && invalid ? "Confira o período" : undefined}
                slotProps={{
                  inputLabel: { shrink: true },
                  htmlInput: {
                    min: (field === "to" && draft.from) || "1000-01-01",
                    max: (field === "from" && draft.to) || "9999-12-31",
                  },
                }}
              />
            ))}
            <Button variant="contained" type="submit" disabled={locked || invalid || query.loading}>
              Consultar
            </Button>
          </form>
          {started ? (
            <AdminList
              query={query}
              rows={rows}
              selected={selected}
              onSelect={setSelected}
              disabled={locked}
              page={page}
              hasNext={hasNext}
              onPage={onPage}
              label="Clientes sem ação"
              selectLabel="Selecionar clientes desta página"
              rowLabel={(row) =>
                rows.some((other) => other.id !== row.id && other.name === row.name)
                  ? [name(row.name), row.erp && "ERP " + row.erp, crmDate(row.scheduledAt)]
                      .filter(Boolean)
                      .join(" · ")
                  : name(row.name)
              }
              renderRow={(row) => <CustomerLine item={row} />}
              details={(row) => <CustomerDetails item={row} />}
              notice={
                outside.size > 0 ? (
                  <span className="st-badge">{count(outside.size)} fora do filtro de clientes</span>
                ) : null
              }
              errorText={query.failed ? messageFor(query.error) : undefined}
            >
              <Button
                variant="contained"
                endIcon={<ArrowRight size={16} />}
                disabled={storageFailed || locked || !selected.length || !query.data}
                onClick={() => setReview(true)}
              >
                Revisar seleção
              </Button>
            </AdminList>
          ) : (
            <div className="st-empty">
              Consulte os clientes e marque os cadastros para revisar a inativação.
            </div>
          )}
        </>
      )}
    </div>
  );
}
