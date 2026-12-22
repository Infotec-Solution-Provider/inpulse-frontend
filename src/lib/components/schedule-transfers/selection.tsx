import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSelectionGuard } from "../administration/selection-guard";
import { Alert, Button, Checkbox, FormControlLabel, Switch } from "@mui/material";
import { ArrowRight, CalendarDays } from "lucide-react";
import type Client from "@/lib/sdk-local/crm-administration.client";
import { StableResults } from "@/lib/ui-system/stable-results";
import type { Appointment, Options, Person } from "@/lib/sdk-local/schedule-transfers";
import {
  MAX_SELECTED,
  customerBreakdown,
  customerFilter,
  label,
  name,
  owner,
  pageSelection,
  selectRows,
} from "./model";
import type { CustomerOption } from "../advanced-customer-picker";
import { CustomerFilter } from "./customer-filter";
import { Lookup, Pager, Range, RequestState, Toggle, useRead, When } from "./shared";

export function ScheduleSelection({
  api,
  options,
  source,
  setSource,
  customers,
  setCustomers,
  selected,
  onSelect,
  onReview,
  disabled,
  refresh,
}: {
  api: Client;
  options: Options;
  source: Person | null;
  setSource: (s: Person | null) => void;
  customers: CustomerOption[];
  setCustomers: (next: CustomerOption[]) => void;
  selected: Appointment[];
  onSelect: (selected: Appointment[]) => void;
  onReview: () => void;
  disabled: boolean;
  refresh: number;
}) {
  const [campaign, setCampaign] = useState<Person | null>(null),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const [page, setPage] = useState(1),
    [lateOnly, setLate] = useState(false),
    [open, setOpen] = useState<number[]>([]);
  const rangeValid = lateOnly || !from || !to || from <= to;
  const scope = useMemo(
    () =>
      source && {
        sourceId: source.id,
        ...(campaign && { campaignId: campaign.id }),
        ...(lateOnly ? { lateOnly: true } : { ...(from && { from }), ...(to && { to }) }),
      },
    [source, campaign, from, to, lateOnly],
  );
  const lookup = useMemo(() => scope && { context: "list" as const, ...scope }, [scope]);
  const { inside, outside } = customerBreakdown(selected, customers);
  const list = useRead(
    useCallback(async () => {
      const result = await api.scheduleTransfer({
        action: "list",
        ...scope!,
        ...customerFilter(customers),
        page,
      });
      return { ...result, page };
    }, [api, scope, page, customers]),
    !!source && rangeValid,
    refresh,
    source?.id ?? "none",
  );
  const results = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (list.data) {
      results.current?.scrollTo(0, 0);
      setOpen([]);
    }
  }, [list.data]);
  const rows = list.display?.items ?? [];
  const locked = disabled || !list.data;
  const { all, some, elsewhere, overLimit } = pageSelection(selected, rows);
  const ids = rows.map((item) => item.id);
  const allOpen = ids.every((id) => open.includes(id));
  function reset(next = 1) {
    setPage(next);
  }
  function changeLate(value: boolean) {
    setLate(value);
    reset();
  }
  const guard = useSelectionGuard(!!selected.length, disabled);
  function chooseSource(value: Person | null) {
    if (value?.id === source?.id) return;
    guard.request("Mudar o operador afastado vai limpar os agendamentos marcados.", () => {
      setSource(value);
      reset();
    });
  }
  return (
    <>
      {guard.dialog}
      <div className={"st-filters" + (lookup ? " st-with-customer" : "")}>
        <Lookup
          label="Operador afastado"
          options={options.sources}
          value={source}
          onChange={chooseSource}
          disabled={disabled || !options.sources.length}
        />
        <Range
          from={from}
          to={to}
          onChange={(a, b) => {
            setFrom(a);
            setTo(b);
            reset();
          }}
          disabled={disabled || lateOnly}
        />
        <Lookup
          label="Campanha"
          options={options.campaigns}
          value={campaign}
          onChange={(v) => {
            setCampaign(v);
            reset();
          }}
          disabled={disabled}
        />
        {lookup && source && (
          <CustomerFilter
            api={api}
            scope={lookup}
            value={customers}
            context={`Agendamentos pendentes de ${name(source.name)} · Filtros da tela aplicados`}
            onChange={(next) => {
              setCustomers(next);
              reset();
            }}
            disabled={disabled || !rangeValid}
          />
        )}
      </div>
      {!source ? (
        <div className="st-empty">
          <CalendarDays size={26} aria-hidden />
          {options.sources.length
            ? "Selecione o operador afastado para consultar os agendamentos pendentes."
            : "Nenhum operador disponível para consulta neste setor."}
        </div>
      ) : (
        <>
          <div className="st-between st-pad st-toolbar">
            <div className="st-row" aria-live="polite" aria-busy={list.loading}>
              {list.display && (
                <strong>
                  {list.display.total} {list.display.total === 1 ? "agendamento" : "agendamentos"}
                </strong>
              )}
              {rows.some((r) => r.late) && (
                <span className="st-badge">
                  {rows.filter((r) => r.late).length} em atraso nesta página
                </span>
              )}
            </div>
            <div className="st-row">
              <FormControlLabel
                sx={{ m: 0 }}
                label="Só em atraso"
                control={
                  <Switch
                    size="small"
                    disabled={disabled}
                    checked={lateOnly}
                    onChange={(_, v) => changeLate(v)}
                  />
                }
              />
              <Button
                size="small"
                disabled={locked || !rows.length}
                onClick={() => setOpen(allOpen ? [] : ids)}
              >
                {rows.length && allOpen ? "Recolher detalhes" : "Exibir detalhes"}
              </Button>
            </div>
          </div>
          <StableResults
            loading={list.loading}
            refreshing={list.refreshing}
            label="Consultando agendamentos"
            className="st-pending"
          >
            <div className="st-pending-scroll" ref={results}>
              {!!list.display?.earlierLate && (
                <Alert
                  severity="warning"
                  action={
                    <Button disabled={locked} color="inherit" onClick={() => changeLate(true)}>
                      Ver atrasados
                    </Button>
                  }
                >
                  {list.display.earlierLate} em atraso antes do período consultado.
                </Alert>
              )}
              <RequestState query={list} />
              {!rangeValid && (
                <div className="st-empty">Confira o período para consultar os agendamentos.</div>
              )}
              {list.display && !rows.length && (
                <div className="st-empty">Nenhum agendamento pendente nesta página.</div>
              )}
              {!!rows.length && (
                <section aria-label="Agendamentos pendentes">
                  <div className="st-grid st-head">
                    <Checkbox
                      size="small"
                      inputProps={{ "aria-label": "Selecionar agendamentos da página" }}
                      disabled={locked || overLimit}
                      checked={all}
                      indeterminate={some}
                      onChange={(_, v) => onSelect(selectRows(selected, rows, v))}
                    />
                    <span>Data e hora</span>
                    <span>Cliente</span>
                    <span>Campanha</span>
                  </div>
                  {rows.map((row) => {
                    const active = selected.some((s) => s.id === row.id),
                      expanded = open.includes(row.id);
                    const detailId = "schedule-detail-" + row.id;
                    return (
                      <div key={row.id} className={"st-line" + (active ? " st-active" : "")}>
                        <div className="st-grid">
                          <Checkbox
                            size="small"
                            checked={active}
                            disabled={locked || (!active && selected.length >= MAX_SELECTED)}
                            inputProps={{ "aria-label": "Selecionar " + label(row) }}
                            onChange={(_, v) => onSelect(selectRows(selected, [row], v))}
                          />
                          <When row={row} />
                          <div className="st-stack">
                            <strong>{name(row.customerName)}</strong>
                            {row.ownerId !== source.id && (
                              <span className="st-meta">
                                {row.ownerId ? "Carteira de " + owner(row) : owner(row)}
                              </span>
                            )}
                          </div>
                          <span>{row.campaignId ? name(row.campaignName) : "Sem campanha"}</span>
                          <Toggle
                            controls={detailId}
                            label={"Detalhes de " + label(row)}
                            open={expanded}
                            onClick={() =>
                              setOpen(
                                expanded ? open.filter((id) => id !== row.id) : [...open, row.id],
                              )
                            }
                          />
                        </div>
                        <dl className="st-details" id={detailId} hidden={!expanded}>
                          <div>
                            <dt>Razão social</dt>
                            <dd>{name(row.customerName)}</dd>
                          </div>
                          {row.tradeName && row.tradeName !== row.customerName && (
                            <div>
                              <dt>Nome fantasia</dt>
                              <dd>{row.tradeName}</dd>
                            </div>
                          )}
                          <div>
                            <dt>Cidade e UF</dt>
                            <dd>
                              {[row.city, row.state].filter(Boolean).join(", ") || "Não informado"}
                            </dd>
                          </div>
                          <div>
                            <dt>Telefone do cadastro</dt>
                            <dd>{row.phone || "Não informado"}</dd>
                          </div>
                          <div>
                            <dt>Operador da agenda</dt>
                            <dd>{name(source.name)}</dd>
                          </div>
                          <div>
                            <dt>Responsável pelo cadastro</dt>
                            <dd>{owner(row)}</dd>
                          </div>
                        </dl>
                      </div>
                    );
                  })}
                </section>
              )}
              {overLimit && (
                <Alert severity="info">
                  Selecione até {MAX_SELECTED} agendamentos por vez. Para incluir toda esta página,
                  remova outros itens da seleção.
                </Alert>
              )}
            </div>
          </StableResults>
          <div className="st-between st-foot">
            <div className="st-row">
              <strong aria-live="polite">
                {selected.length} de {MAX_SELECTED} selecionados
              </strong>
              {!!selected.length && (
                <Button size="small" onClick={() => onSelect([])} disabled={disabled}>
                  Limpar seleção
                </Button>
              )}
              {!!customers.length && !!selected.length && (
                <span aria-live="polite">
                  {inside}{" "}
                  {customers.length === 1 ? "de " + customers[0].name : "dos clientes filtrados"} ·{" "}
                  {outside} de outros clientes
                </span>
              )}
              {!customers.length && !!elsewhere && !!list.display && (
                <span className="st-meta">{elsewhere} fora da página atual</span>
              )}
            </div>
            <Pager
              page={list.display?.page ?? 1}
              total={list.display?.total ?? 0}
              size={50}
              onChange={reset}
              disabled={locked}
            />
            <Button
              variant="contained"
              endIcon={<ArrowRight size={16} />}
              onClick={onReview}
              disabled={locked || !selected.length}
            >
              Revisar seleção
            </Button>
          </div>
        </>
      )}
    </>
  );
}
