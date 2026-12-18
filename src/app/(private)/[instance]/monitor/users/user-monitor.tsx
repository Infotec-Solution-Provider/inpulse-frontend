"use client";
import { SearchHighlight, foldSearchText } from "@/lib/components/search-highlight";

import { useEffect, useMemo, useRef, useState } from "react";
import { Phone, MessageCircle, ContactRound, RefreshCw, X } from "lucide-react";
import type { Activity, Period, Source } from "@/lib/services/user-monitor.service";
import { describeActivity, displayTime, monitorPeriod, periodLabels, phoneLabels, sessionLabels, sourceNames, sources, type Days } from "./monitor-model";
import { useMonitorActivity, useMonitorOverview, type OverviewRow } from "./use-user-monitor";
import AuthorizedConversation from "./authorized-conversation";
import "./user-monitor.css";

const sourcesWithIcons = { whatsapp: MessageCircle, phone: Phone, crm: ContactRound };
const outcomes = { answered: "Atendida", unanswered: "Sem resposta", ongoing: "Em andamento", unknown: "Resultado indisponível" };
const formatCount = (value: number | null | undefined) => value == null ? "—" : value.toLocaleString("pt-BR");
const normalized = (value: string) => foldSearchText(value.trim());
function searchRank(name: string, query: string) {
  const term = normalized(query);
  if (!term) return 0;
  const value = normalized(name);
  return value === term ? 0 : value.startsWith(term) ? 1 : 2;
}

function sum(rows: OverviewRow[], get: (row: OverviewRow) => number | null | undefined) {
  const values = rows.map(get).filter((value): value is number => value != null);
  return values.length ? values.reduce((total, value) => total + value, 0) : null;
}
function waitTime(seconds: number | null | undefined) {
  if (seconds == null || seconds <= 0) return "—";
  return seconds < 60 ? "<1 min" : Math.floor(seconds / 60).toLocaleString("pt-BR") + " min";
}

function SnapshotCards({ rows, historical }: { rows: OverviewRow[]; historical: boolean }) {
  const telephonyStatuses = rows.filter(({ customers }) => customers && customers.telephony.status !== "unknown");
  const items: { source: Source; value: number | null; name: string; detail: string }[] = [
    historical ?
      { source: "whatsapp", value: sum(rows, (row) => row.whatsapp?.sentMessages), name: "mensagens enviadas", detail: `${formatCount(sum(rows, (row) => row.whatsapp?.finishedChats))} atendimentos finalizados` } :
      { source: "whatsapp", value: sum(rows, (row) => row.whatsapp?.openChats), name: "conversas abertas", detail: `${formatCount(sum(rows, (row) => row.whatsapp?.waitingChats))} em espera` },
    historical ?
      { source: "phone", value: sum(rows, (row) => row.customers?.telephony.outbound), name: "ligações feitas", detail: `${formatCount(sum(rows, (row) => row.customers?.telephony.outboundUnanswered))} sem resposta` } :
      { source: "phone", value: telephonyStatuses.length ? telephonyStatuses.filter(({ customers }) => customers?.telephony.status === "in_call").length : null, name: "em ligação", detail: `${formatCount(sum(rows, (row) => row.customers?.telephony.outbound))} ligações feitas hoje` },
    { source: "crm", value: sum(rows, (row) => row.customers?.crm.actions), name: historical ? "ações no período" : "ações hoje",
      detail: historical ? "" : `${formatCount(sum(rows, (row) => row.customers?.crm.overdueReturns))} agendamentos vencidos` },
  ];
  return <section className="um-summary" aria-label="Resumo da equipe">{items.map(({ source, name, value, detail }) => {
    const Icon = sourcesWithIcons[source];
    return <article className="um-card" data-source={source} key={source}>
      <h2><Icon size={15} aria-hidden="true" /> {sourceNames[source]}</h2>
      <div><strong>{formatCount(value)}</strong> {name}</div>{detail && <small>{detail}</small>}
    </article>;
  })}</section>;
}

function Roster({ rows, choose, selected, search }: { search: string; rows: OverviewRow[]; choose: (id: number) => void; selected: number | null }) {
  if (!rows.length) return <p className="um-empty">Nenhum funcionário corresponde aos filtros.</p>;
  return <div className="um-table-shell"><table className="um-table" aria-label="Equipe agora">
    <colgroup><col className="um-who" /></colgroup><colgroup><col className="um-login" /></colgroup>
    <colgroup><col className="um-open" /><col className="um-wait" /><col className="um-oldest" /></colgroup>
    <colgroup><col className="um-phone" /><col className="um-calls" /></colgroup><colgroup><col className="um-crm" /></colgroup>
    <thead><tr><th rowSpan={2} scope="col">Funcionário</th><th rowSpan={2} scope="col">Sessão no app</th>
      <th colSpan={3} scope="colgroup" data-source="whatsapp">WhatsApp</th><th colSpan={2} scope="colgroup" data-source="phone">Telefonia</th>
      <th rowSpan={2} scope="col">Última ação de CRM</th></tr>
      <tr><th scope="col">Abertas</th><th scope="col">Em espera</th><th scope="col">Maior espera</th><th scope="col">Situação</th>
        <th scope="col" title="Cada ligação de saída conta uma vez, inclusive as tentativas sem resposta.">Feitas hoje</th></tr>
    </thead><tbody>{rows.map((row) => {
      const session = row.presence?.status ?? "unavailable";
      const phone = row.customers?.telephony;
      const crm = row.customers?.crm;
      return <tr key={row.id} data-selected={selected === row.id}>
        <td><button className="um-person" type="button" onClick={() => choose(row.id)} aria-expanded={selected === row.id}>
          <span className="um-avatar" aria-hidden="true">{row.name.split(/\s+/).slice(0, 2).map((word) => word[0]).join("")}</span>
          <span><strong><SearchHighlight text={row.name} query={search} /></strong><small>{row.sectorName || "Setor não informado"}</small></span>
        </button></td>
        <td data-label="Sessão no app"><span className="um-tag" data-status={session}>{sessionLabels[session]}</span></td>
        <td data-label="Abertas" className="um-num">{formatCount(row.whatsapp?.openChats)}</td>
        <td data-label="Em espera" className="um-num">{formatCount(row.whatsapp?.waitingChats)}</td>
        <td data-label="Maior espera" className="um-num" data-long-wait={(row.whatsapp?.longestWaitSeconds ?? 0) >= 1800}>{waitTime(row.whatsapp?.longestWaitSeconds)}</td>
        <td data-label="Telefonia"><span className="um-tag" data-status={phone?.status ?? "unavailable"}>{phone ? phoneLabels[phone.status] : "Indisponível"}</span></td>
        <td data-label="Feitas hoje" className="um-num">{formatCount(phone?.outbound)}</td>
        <td data-label="Última ação de CRM">{crm?.lastActivityAt ? <>
          {crm.lastActivityKind && <strong className="um-crm-action">{describeActivity({ kind: crm.lastActivityKind })}</strong>}
          <time dateTime={crm.lastActivityAt}>{displayTime(crm.lastActivityAt)}</time>
        </> : <small>{crm?.actions === 0 ? "Sem registro hoje" : "—"}</small>}</td>
      </tr>;
    })}</tbody>
  </table></div>;
}

function ActivityFeed({ instance, period, operator, source, names, onSelect, onAccessDenied, refresh }: {
  instance: string;
  period: Period;
  operator: number | null;
  source: Source | "";
  names: Map<number, string>;
  onSelect?: (operator: number) => void;
  onAccessDenied: () => void;
  refresh: number;
}) {
  const feed = useMonitorActivity(instance, period, operator, source, true, refresh);
  const [selected, setSelected] = useState<Activity | null>(null);
  useEffect(() => { if (feed.denied) onAccessDenied(); }, [feed.denied, onAccessDenied]);
  const visible = feed.items.filter((item) => names.has(item.userId));
  if (feed.denied) return <p role="alert" className="um-empty">Seu acesso à atividade foi alterado.</p>;
  return <>
    {!!feed.failed.length && <p role="status" className="um-notice">Consulta indisponível em {feed.failed.map((item) => sourceNames[item]).join(", ")}.</p>}
    {!!feed.unavailable.length && <p role="status" className="um-notice">Histórico indisponível em {feed.unavailable.map((item) => sourceNames[item]).join(", ")}.</p>}
    {!!feed.partial.length && <p className="um-notice">Cobertura parcial em {feed.partial.map((item) => sourceNames[item]).join(", ")}.</p>}
    {!feed.loading && !visible.length && <p className="um-empty">{feed.more ? "Há outros registros para consultar." : "Nenhuma atividade registrada no recorte disponível."}</p>}
    {visible.length > 0 && <ul className="um-timeline">{visible.map((event) => {
      const Icon = sourcesWithIcons[event.source];
      return <li key={event.source + ":" + event.id}>
        <time dateTime={event.occurredAt}>{displayTime(event.occurredAt, true)}</time>
        <span className="um-event-icon" data-source={event.source}><Icon size={15} aria-hidden="true" /></span>
        <span><button type="button" className="um-action" onClick={() => setSelected(event)}>{describeActivity(event)}</button>
          <small>{sourceNames[event.source]}{event.outcome ? " · " + outcomes[event.outcome] : ""}</small></span>
        {onSelect && <button type="button" className="um-action um-operator" onClick={() => onSelect(event.userId)}>{names.get(event.userId)}</button>}
      </li>;
    })}</ul>}
    {feed.loading && <p className="um-empty" role="status">Carregando atividades…</p>}
    {feed.more && <button className="um-button" type="button" disabled={feed.loading} onClick={feed.loadMore}>{feed.failed.length ? "Consultar novamente" : "Mostrar mais ações"}</button>}
    {selected && names.has(selected.userId) && <section className="um-event-detail" aria-label="Detalhe da ação">
      <header><strong>{describeActivity(selected)}</strong><button type="button" className="um-icon-button" aria-label="Fechar ação" onClick={() => setSelected(null)}><X size={17} /></button></header>
      <p>{names.get(selected.userId)} · {sourceNames[selected.source]} · {displayTime(selected.occurredAt, true)}</p>
      {selected.chatId != null && <><p>Atendimento #{selected.chatId}</p><AuthorizedConversation key={selected.chatId} instance={instance} chatId={selected.chatId} onAccessDenied={onAccessDenied} /></>}
      {selected.outcome && <p>{outcomes[selected.outcome]}</p>}
    </section>}
  </>;
}

export default function UserMonitor({ instance }: { instance: string }) {
  const [historical, setHistorical] = useState(false);
  const [days, setDays] = useState<Days>(1);
  const [now, setNow] = useState(() => new Date());
  const [refresh, setRefresh] = useState(0);
  const [accessDenied, setAccessDenied] = useState(false);
  const onAccessDenied = useRef(() => setAccessDenied(true)).current;
  const [search, setSearch] = useState("");
  const [sector, setSector] = useState("");
  const [situation, setSituation] = useState("");
  const [source, setSource] = useState<Source | "">("");
  const [detailSource, setDetailSource] = useState<Source | "">("");
  const [selected, setSelected] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const detail = useRef<HTMLDivElement>(null);
  const focusPending = useRef(false);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const civilDate = monitorPeriod(1, now).from;
  const today = useMemo(() => monitorPeriod(1, new Date(civilDate)), [civilDate]);
  const period = useMemo(() => historical ? monitorPeriod(days, new Date(civilDate)) : today, [historical, days, civilDate, today]);
  const overview = useMonitorOverview(instance, period, today, historical, refresh);
  const allRows = overview.snapshot?.rows ?? [];
  const sectors = [...new Map(allRows.filter((row) => row.sectorId != null).map((row) => [row.sectorId, row.sectorName ?? `Setor ${row.sectorId}`])).entries()];
  const rows = allRows
    .filter((row) => !sector || String(row.sectorId) === sector)
    .filter((row) => normalized(row.name).includes(normalized(search)))
    .filter((row) => {
      if (historical) return true;
      switch (situation) {
        case "waiting": return (row.whatsapp?.waitingChats ?? 0) > 0;
        case "closed-waiting": return row.presence?.status === "closed" && (row.whatsapp?.waitingChats ?? 0) > 0;
        case "overdue": return (row.customers?.crm.overdueReturns ?? 0) > 0;
        case "calls": return row.customers?.telephony.status === "in_call";
        case "paused": return row.customers?.telephony.status === "paused";
        default: return !situation || row.presence?.status === situation;
      }
    }).sort((a,b) => searchRank(a.name, search) - searchRank(b.name, search) || (b.whatsapp?.longestWaitSeconds ?? 0) - (a.whatsapp?.longestWaitSeconds ?? 0) || a.name.localeCompare(b.name, "pt-BR"));
  const activeRow = rows.find((row) => row.id === selected);
  const names = new Map(rows.map((row) => [row.id, row.name]));
  const pageCount = Math.ceil(rows.length / 25);
  const currentPage = Math.min(page, Math.max(1, pageCount));
  const visibleRows = rows.slice((currentPage - 1) * 25, currentPage * 25);
  const signature = JSON.stringify([overview.snapshot?.scopeKey, period.from, period.to, refresh]);
  const choose = (id: number) => { focusPending.current = true; setSelected(id); setDetailSource(source); };
  useEffect(() => {
    if (activeRow && focusPending.current) {
      focusPending.current = false;
      detail.current?.focus({ preventScroll: true });
      detail.current?.scrollIntoView({ block: "nearest" });
    }
  }, [activeRow]);
  return <main className="um-page ip-page">
    <header className="um-pagehead">
      <h1>Monitoria de usuários</h1>
      <div><small>{!accessDenied && overview.snapshot && `Consulta às ${displayTime(overview.snapshot.observedAt)}`}</small>
        <button className="um-button" type="button" onClick={() => { setAccessDenied(false); setNow(new Date()); setRefresh((value) => value + 1); }}><RefreshCw size={15} /> Atualizar</button></div>
    </header>
    <nav className="um-tabs" aria-label="Visão da monitoria">
      <button type="button" aria-pressed={!historical} onClick={() => setHistorical(false)}>Agora</button>
      <button type="button" aria-pressed={historical} onClick={() => setHistorical(true)}>Atividade no período</button>
    </nav>
    {overview.problem === "access" || accessDenied ? <p role="alert" className="um-notice">Seu acesso à Monitoria de usuários foi alterado.</p> :
      overview.problem === "network" ? <p role="alert" className="um-notice">Não foi possível consultar a equipe. Use Atualizar para tentar novamente.</p> :
      !overview.snapshot ? <p role="status" className="um-empty">Consultando a equipe…</p> : <>
        <SnapshotCards rows={rows} historical={historical} />
        {!!overview.snapshot.unavailable.length && <p className="um-notice" role="status">Dados indisponíveis em {overview.snapshot.unavailable.join(", ")}.</p>}
        {!!overview.snapshot.partial.length && <p className="um-notice">Cobertura parcial em {overview.snapshot.partial.join(", ")}.</p>}
        <div className="um-filters" aria-label="Filtros">
          <input type="search" aria-label="Buscar funcionário" placeholder="Buscar funcionário" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          <select aria-label="Setor" value={sector} onChange={(event) => { setSector(event.target.value); setPage(1); }}><option value="">Todos os setores</option>{sectors.map(([id, name]) => <option key={id} value={id ?? ""}>{name}</option>)}</select>
          {historical ? <>
            <select aria-label="Período" value={days} onChange={(event) => setDays(Number(event.target.value) as Days)}>
              <option value={1}>Hoje</option><option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option>
            </select>
            <select aria-label="Origem da atividade" value={source} onChange={(event) => setSource(event.target.value as Source | "")}>
              <option value="">Todas as origens</option>{sources.map((item) => <option key={item} value={item}>{sourceNames[item]}</option>)}
            </select>
          </> : <select aria-label="Situação atual" value={situation} onChange={(event) => { setSituation(event.target.value); setPage(1); }}>
            <option value="">Todas as situações</option><option value="waiting">Com clientes aguardando</option>
            <option value="closed-waiting">Em espera e sessão encerrada</option><option value="overdue">Com agendamentos vencidos</option>
            <option value="calls">Em ligação</option><option value="paused">Em pausa telefônica</option>
            <option value="connected">Sessão conectada</option><option value="closed">Sessão encerrada</option><option value="unknown">Sessão sem sinal</option>
          </select>}
        </div>
        <div className={historical && activeRow ? "um-board um-split" : "um-board"}>
          <section className="um-panel"><header><h2>{historical ? "Atividade da equipe" : "Equipe agora"}</h2><small>{rows.length.toLocaleString("pt-BR")} {rows.length === 1 ? "pessoa" : "pessoas"}</small></header>
            {historical ? (rows.length ? <div className="um-panel-body"><ActivityFeed key={signature + source + JSON.stringify([...names.keys()])} instance={instance} period={period} operator={rows.length === 1 ? rows[0].id : null} source={source} names={names} onSelect={choose} onAccessDenied={onAccessDenied} refresh={refresh} /></div> : <p className="um-empty">Nenhum funcionário corresponde aos filtros.</p>) :
              <><Roster search={search} rows={visibleRows} choose={choose} selected={selected} />
                {pageCount > 1 && <nav className="um-pager" aria-label="Páginas da equipe">
                  <button type="button" className="um-button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Anterior</button>
                  <small>Página {currentPage} de {pageCount}</small>
                  <button type="button" className="um-button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Próxima</button>
                </nav>}
              </>}
          </section>
          {activeRow && <div ref={detail} tabIndex={-1} className="um-panel" aria-label="Detalhe do funcionário">
            <header><h2>{activeRow.name}</h2><button type="button" className="um-icon-button" aria-label="Fechar detalhe" onClick={() => setSelected(null)}><X size={17} /></button></header>
            <div className="um-panel-body">
              <dl className="um-details">
                {!historical && <>
                  <div><dt>Sessão no app</dt><dd>{sessionLabels[activeRow.presence?.status ?? "unavailable"]}</dd></div>
                  <div><dt>Login</dt><dd>{displayTime(activeRow.presence?.loginAt, true)}</dd></div>
                  <div><dt>Último sinal</dt><dd>{displayTime(activeRow.presence?.lastSeenAt, true)}</dd></div>
                  {activeRow.presence?.logoutAt && <div><dt>Saída</dt><dd>{displayTime(activeRow.presence.logoutAt, true)}</dd></div>}
                  {activeRow.customers?.telephony && <div><dt>Telefonia</dt><dd>{phoneLabels[activeRow.customers.telephony.status]}
                    {activeRow.customers.telephony.since && " desde " + displayTime(activeRow.customers.telephony.since, true)}</dd></div>}
                </>}
                <div><dt>Ligações feitas</dt><dd>{formatCount(activeRow.customers?.telephony.outbound)}</dd></div>
                <div><dt>Saídas sem resposta</dt><dd>{formatCount(activeRow.customers?.telephony.outboundUnanswered)}</dd></div>
                <div><dt>Ligações recebidas</dt><dd>{formatCount(activeRow.customers?.telephony.inbound)}</dd></div>
                {!historical && <div><dt>Agendamentos vencidos</dt><dd>{formatCount(activeRow.customers?.crm.overdueReturns)}</dd></div>}
              </dl>
              <div className="um-detail-title"><h3>Linha do tempo</h3><small>{periodLabels[historical ? days : 1]}</small>
                <select aria-label="Origem da linha do tempo" value={detailSource} onChange={(event) => setDetailSource(event.target.value as Source | "")}>
                  <option value="">Todas as origens</option>{sources.map((item) => <option key={item} value={item}>{sourceNames[item]}</option>)}
                </select>
              </div>
              <ActivityFeed key={signature + activeRow.id + detailSource} instance={instance} period={period} operator={activeRow.id} source={detailSource} names={names} onAccessDenied={onAccessDenied} refresh={refresh} />
            </div>
          </div>}
        </div>
      </>}
  </main>;
}
