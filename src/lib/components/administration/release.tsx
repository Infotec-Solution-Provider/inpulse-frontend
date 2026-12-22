"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSelectionGuard } from "./selection-guard";
import {
  Alert,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Tooltip,
} from "@mui/material";
import { ArrowLeft, ArrowRight, Unlink, X } from "lucide-react";
import type {
  AdminCustomer,
  AdminOption,
  AdminPreview,
  AdminRow,
} from "@/lib/sdk-local/crm-administration.client";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { StableResults, useStableResults } from "@/lib/ui-system/stable-results";
import type { CustomerOption } from "../advanced-customer-picker";
import { dateText, failure, name } from "../schedule-transfers/model";
import {
  AdminCustomerFilter,
  AdminList,
  AdminLookup,
  type DecisionProps,
  useAdminPages,
} from "./shared";
import "./release.css";

const count = (n: number) => n + (n === 1 ? " cliente" : " clientes");
const locationOf = (row: AdminCustomer) => [row.city, row.state].filter(Boolean).join(" / ");
const customerName = (row: AdminCustomer) => name(row.name?.trim() || row.tradeName);
function rowLabel(row: AdminCustomer, rows: AdminCustomer[]) {
  const label = customerName(row);
  if (!rows.some((other) => row.id !== other.id && customerName(other) === label)) return label;
  return [label, locationOf(row), row.erp && "ERP " + row.erp, campaignName(row)]
    .filter(Boolean)
    .join(" · ");
}
const campaignName = (row: AdminCustomer) =>
  row.campaignName?.trim() || (row.campaignId ? "Campanha indisponível" : "Sem campanha");
const ownerName = (row: AdminCustomer) =>
  row.operatorName?.trim() || (row.operatorId ? "Nome indisponível" : "Sem responsável");

function shortcutFilter(row: AdminCustomer): CustomerOption {
  return {
    id: row.id,
    name: row.name,
    tradeName: row.tradeName ?? null,
    city: row.city ?? null,
    state: row.state ?? null,
    erpCode: row.erp ?? null,
    ownerName: row.operatorName ?? null,
    campaignName: row.campaignName ?? null,
    status: row.active ?? null,
    document: null,
    phone: null,
    email: null,
    count: 1,
    historicalNames: [],
    removed: false,
  };
}

function CustomerLine({ row }: { row: AdminCustomer }) {
  const context = [row.tradeName !== row.name && row.tradeName, locationOf(row)]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="release-line">
      <div className="st-stack">
        <strong>{customerName(row)}</strong>
        {context && <span className="st-meta">{context}</span>}
      </div>
      <div className="st-stack">
        <span className="st-meta">Responsável</span>
        {ownerName(row)}
      </div>
      <div className="st-stack">
        <span className="st-meta">Campanha do cadastro</span>
        {campaignName(row)}
      </div>
    </div>
  );
}

function CustomerDetails({ row }: { row: AdminCustomer }) {
  return (
    <dl className="st-details">
      <div>
        <dt>Nome fantasia</dt>
        <dd>{row.tradeName || "Não informado"}</dd>
      </div>
      <div>
        <dt>Cidade e UF</dt>
        <dd>{locationOf(row) || "Não informadas"}</dd>
      </div>
      <div>
        <dt>Código ERP</dt>
        <dd>{row.erp || "Não informado"}</dd>
      </div>
      <div>
        <dt>Cadastro</dt>
        <dd>
          {row.active === "SIM"
            ? "Ativo"
            : row.active === "NAO"
              ? "Inativo"
              : "Situação indisponível"}
        </dd>
      </div>
    </dl>
  );
}

// Não liberar uma confirmação se a prévia omitir ou substituir um cliente.
function matchesSelection(preview: AdminPreview, selected: number[]) {
  const ids = new Set(selected);
  const matches = (values: number[]) =>
    values.length === ids.size &&
    new Set(values).size === ids.size &&
    values.every((id) => ids.has(id));
  return (
    preview.mode === "release" &&
    matches(preview.customerIds ?? []) &&
    matches(preview.snapshot?.customers?.map((row) => Number(row.CODIGO)) ?? []) &&
    Array.isArray(preview.snapshot?.operators) &&
    Array.isArray(preview.snapshot?.schedules) &&
    Array.isArray(preview.snapshot?.loyalties) &&
    Array.isArray(preview.effects?.loyalties) &&
    Array.isArray(preview.effects.schedules) &&
    [...preview.effects.loyalties, ...preview.effects.schedules].every((row) =>
      ids.has(Number(row.CLIENTE)),
    )
  );
}

function ReleaseImpact({ preview }: { preview: AdminPreview }) {
  const customers = new Map(
    preview.snapshot!.customers.map((row) => [Number(row.CODIGO), String(row.RAZAO ?? "").trim()]),
  );
  const operators = new Map(
    preview.snapshot!.operators.map((row) => [Number(row.CODIGO), String(row.NOME ?? "").trim()]),
  );
  const campaigns = new Map(preview.campaigns?.map((row) => [row.id, row.name]));
  const loyalties = preview.effects.loyalties ?? [];
  const schedules = Array.isArray(preview.effects.schedules) ? preview.effects.schedules : [];
  const operator = (value: AdminRow[string]) => name(operators.get(Number(value)));
  return (
    <>
      {preview.blockedReason && <Alert severity="warning">{preview.blockedReason}</Alert>}
      {!preview.blockedReason && (!preview.executionAvailable || !preview.version) && (
        <Alert severity="warning">A confirmação da desfidelização está indisponível.</Alert>
      )}
      <section className="release-impact">
        <h3>Contadores de fidelização a zerar ({loyalties.length})</h3>
        {loyalties.length ? (
          <div className="release-scroll">
            <table aria-label="Contadores de fidelização a zerar">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Operador de criação</th>
                  <th>Contador</th>
                </tr>
              </thead>
              <tbody>
                {loyalties.map((row) => (
                  <tr key={String(row.CODIGO)}>
                    <td>{name(customers.get(Number(row.CLIENTE)))}</td>
                    <td>{operator(row.OPERADOR_CRIACAO)}</td>
                    <td>
                      {row.QTDE_FIDELIZAR ?? "Sem saldo informado"} → <strong>0</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <span className="st-meta">Nenhum contador será alterado.</span>
        )}
        <h3>Agendamentos para a Agenda Pública ({schedules.length})</h3>
        {schedules.length ? (
          <div className="release-scroll">
            <table aria-label="Agendas pendentes a mover para a agenda pública">
              <thead>
                <tr>
                  <th>Cliente e campanha</th>
                  <th>Operador atual</th>
                  <th>Data e hora</th>
                </tr>
              </thead>
              <tbody>
                {schedules.map((row) => (
                  <tr key={String(row.CODIGO)}>
                    <td>
                      <div className="st-stack">
                        {name(customers.get(Number(row.CLIENTE)))}
                        <span className="st-meta">
                          {campaigns.get(Number(row.CAMPANHA)) ||
                            (Number(row.CAMPANHA) ? "Campanha indisponível" : "Sem campanha")}
                        </span>
                      </div>
                    </td>
                    <td>{operator(row.OPERADOR)}</td>
                    <td>
                      {typeof row.DT_AGENDAMENTO === "string" && row.DT_AGENDAMENTO >= "1000-01-01"
                        ? dateText(row.DT_AGENDAMENTO)
                        : "Data indisponível"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <span className="st-meta">Nenhum agendamento será transferido.</span>
        )}
      </section>
    </>
  );
}

function Review({
  api,
  disabled,
  onSubmit,
  selected,
  outside,
  remove,
  back,
}: DecisionProps & {
  selected: AdminCustomer[];
  outside: Set<number>;
  remove: (id: number) => void;
  back: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const ids = useMemo(() => selected.map((row) => row.id), [selected]);
  const query = useStableResults(
    useCallback(async () => {
      const preview = await api.preview("release", { customerIds: ids });
      return matchesSelection(preview, ids) ? preview : null;
    }, [api, ids]),
    { scopeKey: "release", enabled: !disabled && !!ids.length },
  );
  const result = query.data;
  const ready =
    !disabled && !!result?.version && result.executionAvailable && !result.blockedReason;
  const scheduled = new Set(result?.snapshot?.schedules.map((row) => Number(row.CLIENTE)));
  const loyal = new Set(result?.snapshot?.loyalties.map((row) => Number(row.CLIENTE)));
  const error =
    result === null
      ? "A prévia recebida não corresponde à seleção. Revise os clientes antes de continuar."
      : query.failed
        ? failure(query.error).message
        : "";
  return (
    <>
      <div className="st-between st-pad">
        <h2>Revisar desfidelização · {count(selected.length)}</h2>
        <Button size="small" disabled={disabled} startIcon={<ArrowLeft size={16} />} onClick={back}>
          Voltar à lista
        </Button>
      </div>
      {outside.size > 0 && (
        <Alert severity="warning">
          {count(outside.size)} fora do filtro de clientes. A confirmação inclui toda a seleção.
        </Alert>
      )}
      <div className="release-selected" aria-label="Clientes em revisão" role="list">
        {selected.map((row) => (
          <div className="st-between st-pad st-line" key={row.id} role="listitem">
            <div className="st-row">
              <strong>{customerName(row)}</strong>
              <span className="st-meta">{locationOf(row)}</span>
              {outside.has(row.id) && <span className="st-badge">Fora do filtro de clientes</span>}
              {result && !scheduled.has(row.id) && (
                <span className="st-badge">Sem agenda pendente</span>
              )}
              {result && !loyal.has(row.id) && (
                <span className="st-badge">Sem registro de fidelização</span>
              )}
            </div>
            <Tooltip title="Retirar da seleção">
              <IconButton
                size="small"
                aria-label={"Retirar " + rowLabel(row, selected)}
                disabled={disabled}
                onClick={() => remove(row.id)}
              >
                <X size={16} />
              </IconButton>
            </Tooltip>
          </div>
        ))}
      </div>
      <StableResults
        className="release-preview"
        loading={query.loading}
        refreshing={query.refreshing}
        label="Calculando efeitos da desfidelização"
      >
        {error ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" onClick={query.retry}>
                Tentar novamente
              </Button>
            }
          >
            {error}
          </Alert>
        ) : (
          query.display && <ReleaseImpact preview={query.display} />
        )}
      </StableResults>
      <div className="st-between st-foot">
        <div className="st-stack">
          <span>
            Apenas o contador da fidelização mais recente de cada cliente pode ser zerado.
          </span>
          <span className="st-meta">
            Cadastro, histórico concluído e indicação de fidelização das agendas permanecem iguais.
          </span>
        </div>
        <Button disabled={!ready} variant="contained" onClick={() => setConfirm(true)}>
          Desfidelizar
        </Button>
      </div>
      <CrmDialog
        fullWidth
        maxWidth="sm"
        aria-labelledby="release-confirm-title"
        open={confirm && ready}
        onClose={() => setConfirm(false)}
      >
        <DialogTitle id="release-confirm-title">Desfidelizar {count(selected.length)}?</DialogTitle>
        <DialogContent>
          As agendas pendentes listadas vão para a agenda pública e os contadores de fidelização da
          prévia serão zerados.
          {outside.size > 0 && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              A seleção inclui {count(outside.size)} fora do filtro.
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(false)}>Voltar à prévia</Button>
          <Button
            variant="contained"
            disabled={!ready}
            onClick={() => {
              if (!ready || !result.version) return;
              setConfirm(false);
              onSubmit({ mode: "release", ids, version: result.version });
            }}
          >
            Confirmar desfidelização
          </Button>
        </DialogActions>
      </CrmDialog>
    </>
  );
}

export default function Release(props: DecisionProps) {
  const { api, disabled, initialCustomerId, onDirty } = props;
  const [operator, setOperator] = useState<AdminOption | null>(null);
  const [campaign, setCampaign] = useState<AdminOption | null>(null);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [shortcut, setShortcut] = useState(initialCustomerId);
  const [selected, setSelected] = useState<AdminCustomer[]>([]);
  const [reviewing, setReviewing] = useState(false);
  const scope = useMemo(
    () => ({
      mode: "release" as const,
      ...(operator && { operatorId: operator.id }),
      ...(campaign && { campaignId: campaign.id }),
    }),
    [operator, campaign],
  );
  const load = useCallback(
    async (after: number) => {
      const result = await api.customers({
        ...(operator && { operatorId: operator.id }),
        ...(campaign && { campaignId: campaign.id }),
        ...(shortcut
          ? { customerId: shortcut }
          : customers.length
            ? { customerIds: customers.map((row) => row.id).join(",") }
            : {}),
        ...(after && { after }),
      });
      if (!shortcut) return result;
      const exact = result.items.find((row) => row.id === shortcut);
      return { items: exact ? [exact] : [], nextAfter: null };
    },
    [api, operator, campaign, customers, shortcut],
  );
  const { query, started, consult, page, hasNext, onPage } = useAdminPages<AdminCustomer>(
    load,
    operator?.id ?? "all",
  );
  const [opening, setOpening] = useState(!!initialCustomerId);
  useEffect(() => {
    if (!opening || !shortcut) return;
    if (!started) consult();
    else if (query.data) {
      setSelected(query.data.items);
      setOpening(false);
    }
  }, [opening, shortcut, started, consult, query.data]);
  useEffect(() => onDirty(!!selected.length), [onDirty, selected.length]);
  const rows = query.display?.items ?? [];
  const direct = shortcut && rows[0];
  const filter = direct ? [shortcutFilter(direct)] : customers;
  const included = new Set(filter.map((row) => row.id));
  const outside = new Set(
    selected.filter((row) => included.size && !included.has(row.id)).map((row) => row.id),
  );
  const guard = useSelectionGuard(!!selected.length, disabled);
  function changeScope(change: () => void) {
    guard.request(
      "Alterar o operador ou a campanha vai limpar as marcações e o filtro de clientes.",
      () => {
        setSelected([]);
        setCustomers([]);
        setShortcut(undefined);
        setOpening(false);
        change();
      },
    );
  }
  return (
    <div className="ip-coverage st-frame">
      {guard.dialog}
      {reviewing ? (
        <Review
          {...props}
          selected={selected}
          outside={outside}
          back={() => setReviewing(false)}
          remove={(id) => {
            setSelected(selected.filter((row) => row.id !== id));
            if (selected.length === 1) setReviewing(false);
          }}
        />
      ) : (
        <>
          <div className="st-pad st-stack">
            <div className="st-row">
              <Unlink size={19} aria-hidden />
              <h2>Desfidelização</h2>
            </div>
            <span className="st-meta">
              Selecione os clientes para revisar os contadores de fidelização e os agendamentos que
              voltarão à Agenda Pública.
            </span>
          </div>
          <div className="st-filters release-filters">
            <AdminLookup
              api={api}
              kind="operators"
              label="Operador (opcional)"
              disabled={disabled}
              value={operator}
              onChange={(next) => {
                if (next?.id !== operator?.id) changeScope(() => setOperator(next));
              }}
            />
            <AdminLookup
              api={api}
              kind="campaigns"
              label="Campanha (opcional)"
              disabled={disabled}
              value={campaign}
              onChange={(next) => {
                if (next?.id !== campaign?.id) changeScope(() => setCampaign(next));
              }}
            />
            <AdminCustomerFilter
              api={api}
              scope={scope}
              value={filter}
              disabled={disabled}
              onChange={(next) => {
                setOpening(false);
                setShortcut(undefined);
                setCustomers(next);
                if (!started) consult();
              }}
            />
            <Button variant="contained" disabled={disabled || query.loading} onClick={consult}>
              Consultar
            </Button>
          </div>
          {started ? (
            <AdminList
              query={query}
              rows={rows}
              selected={selected}
              onSelect={setSelected}
              disabled={disabled}
              page={page}
              hasNext={hasNext}
              onPage={onPage}
              label="Clientes para desfidelização"
              rowLabel={(row) => rowLabel(row, rows)}
              renderRow={(row) => <CustomerLine row={row} />}
              details={(row) => <CustomerDetails row={row} />}
              errorText={query.failed ? failure(query.error).message : undefined}
              notice={
                shortcut && query.data && !direct ? (
                  <Alert
                    severity="warning"
                    action={
                      <Button
                        color="inherit"
                        onClick={() => {
                          setSelected([]);
                          setShortcut(undefined);
                        }}
                      >
                        Mostrar todos
                      </Button>
                    }
                  >
                    O cliente solicitado não está disponível nesta consulta.
                  </Alert>
                ) : outside.size > 0 ? (
                  <div className="st-pad">
                    <span className="st-badge">
                      {count(outside.size)} fora do filtro de clientes
                    </span>
                  </div>
                ) : direct && selected.length === 1 ? (
                  <div className="st-pad st-meta">
                    {customerName(direct)} selecionado para desfidelização.
                  </div>
                ) : undefined
              }
            >
              <Button
                endIcon={<ArrowRight size={16} />}
                variant="contained"
                disabled={disabled || !query.data || !selected.length || (!!shortcut && !direct)}
                onClick={() => setReviewing(true)}
              >
                Revisar {count(selected.length)}
              </Button>
            </AdminList>
          ) : (
            <div className="st-empty">
              Use os filtros ou clique em Consultar para listar os clientes.
            </div>
          )}
        </>
      )}
    </div>
  );
}
