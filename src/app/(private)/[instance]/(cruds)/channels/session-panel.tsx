"use client";

import { useContext, useEffect, useRef, useState } from "react";
import {
  Alert,
  CircularProgress,
  DialogActions,
  DialogContent,
  DialogTitle,
  Tab,
  Tabs,
  useMediaQuery,
} from "@mui/material";
import {
  Activity,
  Check,
  ChevronDown,
  CircleAlert,
  CircleHelp,
  Eye,
  FunnelX,
  Power,
  PowerOff,
  QrCode,
  RadioTower,
  RotateCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import { AuthContext } from "@/app/auth-context";
import { WhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { UserRole } from "@/lib/sdk-local";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { CrmPage, OperationalIconButton as Action } from "@/lib/ui-system";
import { CrmDialog as Dialog } from "@/lib/ui-system/crm-dialog";
import { isAxiosError, type AxiosInstance } from "axios";
import ChannelSettings, { libraryLabels, stateLabel, TopologyQr } from "./session-topology";
import OfficialChannels from "./official-channels";
import AuthBatchWizard from "./auth-batch-wizard";
import SessionHealthDetail from "./session-health-detail";
import ChannelSectors, { ChannelSectorFilter, useChannelSectorFilter } from "./channel-sectors";
import {
  channelHealth,
  healthLabels,
  members,
  memberHealth,
  roleLabel,
  type Channel,
  type ChannelMember,
} from "./channel-sessions";
import { clientsPath, useChannelDetails, useChannelMonitor } from "./use-channel-monitor";
import "./channels.css";

const filters = [
  { id: "all", title: "Total de canais", icon: RadioTower },
  { id: "attention", title: "Precisam de atenção", icon: CircleAlert },
  { id: "stable", title: "Estáveis", icon: ShieldCheck },
  { id: "no-data", title: "Sem dados", icon: CircleHelp },
] as const;
type Operation = "restart" | "reset-qr" | "disable" | "enable" | "group" | "enable-and-pair";
const confirmations: Record<Operation, [string, string]> = {
  restart: ["Reiniciar sessão?", "A sessão será reconectada com a autenticação atual."],
  "reset-qr": [
    "Gerar novo QR?",
    "O aparelho atual será desvinculado. Será preciso ler um novo QR para parear a sessão.",
  ],
  disable: [
    "Desligar apoio?",
    "Este apoio deixará de operar. A sessão principal continuará ativa.",
  ],
  enable: [
    "Ligar apoio?",
    "O apoio será reativado. Se for solicitado, use o QR da própria sessão.",
  ],
  group: [
    "Parear sessão por QR?",
    "O código será gerado para esta sessão. Se ela já estiver conectada, o aparelho atual será desvinculado.",
  ],
  "enable-and-pair": [
    "Ligar apoio e gerar QR?",
    "O apoio será ligado para abrir o pareamento. Se houver um aparelho vinculado, ele será desvinculado.",
  ],
};
type Modal =
  | { kind: "group"; channel: Channel }
  | { kind: "qr"; title: string; path: string; clientId: number; sessionId?: string }
  | { kind: "confirm"; action: Operation; channel: Channel; label: string; path: string };
const normalized = (value: string) =>
  value
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
function matches(channel: Channel, query: string) {
  const name = normalized(query);
  if (!name || normalized(channel.name).includes(name)) return true;
  const digits = query.replace(/\D/g, "");
  return Boolean(
    digits && /^[\d\s().+-]+$/.test(name) && channel.phone?.replace(/\D/g, "").includes(digits),
  );
}

export default function ChannelSessionPanel() {
  const { token, user, instance } = useContext(AuthContext);
  const { wppApi, parameters } = useContext(WhatsappContext);
  const [authorized, setAuthorized] = useState<string | null>(null);
  useEffect(() => {
    if (token) wppApi.current.setAuth(token);
    setAuthorized(token || null);
  }, [token, wppApi]);
  if (!token || authorized !== token)
    return <CircularProgress size={28} aria-label="Carregando canais" />;
  const manage =
    user?.NIVEL === UserRole.ADMIN &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.whatsappSessionMonitoring);
  return (
    <ChannelSwitch
      metaToken={manage && isFeatureEnabled(parameters, FEATURE_FLAGS.metaManagement) ? token : null}
      key={JSON.stringify([instance, user?.CODIGO, user?.SETOR, token])}
      api={wppApi.current.ax}
      manage={manage}
    />
  );
}

function ChannelSwitch({ api, manage, metaToken }: { api: AxiosInstance; manage: boolean; metaToken: string | null }) {
  const [official, setOfficial] = useState(false);
  const tabs = metaToken && (
    <Tabs value={official ? 1 : 0} onChange={(_, value) => setOfficial(value === 1)} aria-label="Tipo de canal">
      <Tab label="Sessões por QR" />
      <Tab label="Oficiais da Meta" />
    </Tabs>
  );
  if (official && metaToken)
    return <OfficialChannels api={api} token={metaToken}>{tabs}</OfficialChannels>;
  return <ChannelList api={api} manage={manage}>{tabs}</ChannelList>;
}

function ChannelList({ api, manage, children }: { api: AxiosInstance; manage: boolean; children: React.ReactNode }) {
  const monitor = useChannelMonitor(api);
  const sectors = useChannelSectorFilter(manage);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [selection, setSelection] = useState<{
    id: number;
    sessionId?: string;
    closed?: boolean;
  }>();
  const [modal, setModal] = useState<Modal | null>(null);
  const [sheet, setSheet] = useState<{ clientId: number; sessionId?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const compact = useMediaQuery("(max-width: 960px)");
  const inScope = monitor.channels.filter((channel) => !manage || sectors.includes(channel.id));
  const rows = inScope.map((channel) => ({
    channel,
    summary: channelHealth(members(channel), Array.isArray(channel.sessions)),
  }));
  const visible = rows.filter(
    ({ channel, summary }) =>
      matches(channel, query) && (filter === "all" || summary.group === filter),
  );
  const current =
    visible.find((row) => row.channel.id === selection?.id)?.channel ?? visible[0]?.channel;
  const expandedId =
    current && !(selection?.id === current.id && selection.closed) ? current.id : undefined;
  const detail = useChannelDetails(api, expandedId, manage, monitor.revision);
  const currentChannel = current && { ...current, ...detail?.channel };
  const currentMembers = currentChannel ? members(currentChannel, detail?.topology) : [];
  const selected =
    currentMembers.find(
      (m) => m.library !== "SIMULATOR" && selection?.id === current?.id && m.sessionId === selection.sessionId,
    ) ??
    currentMembers.find((m) => m.library !== "SIMULATOR" && m.monitorRole === "PRIMARY") ??
    currentMembers.find((m) => m.library !== "SIMULATOR");
  const groupId =
    detail?.topology?.group?.groupId ||
    selected?.health?.monitorGroupId ||
    currentChannel?.monitorGroupId;
  const closeModal = () => {
    if (!inFlight.current) setModal(null);
  };
  const refresh = () => {
    void monitor.refresh();
    if (manage) sectors.refresh();
  };
  const openHealth = (channel: Channel, member?: ChannelMember) => {
    setSelection({ id: channel.id, sessionId: member?.sessionId });
    if (compact) setSheet({ clientId: channel.id, sessionId: member?.sessionId });
  };
  const toggle = (channel: Channel) => {
    setSelection({
      id: channel.id,
      closed: expandedId === channel.id,
      sessionId: selection?.id === channel.id ? selection.sessionId : undefined,
    });
  };
  const ask = (action: Operation, channel: Channel, label: string, path: string) => {
    setModal({
      kind: "confirm",
      action,
      channel: { ...channel, monitorGroupId: groupId },
      label,
      path,
    });
  };
  const execute = async () => {
    if (modal?.kind !== "confirm" || inFlight.current) return;
    if (modal.action === "group") {
      setModal({ kind: "group", channel: modal.channel });
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      await api.post(
        modal.path + "/" + (modal.action === "enable-and-pair" ? "enable" : modal.action),
        modal.action === "reset-qr" ? { confirm: true } : undefined,
      );
      if (modal.action === "reset-qr")
        setModal({ kind: "qr", title: modal.label, path: modal.path + "/qr", clientId: modal.channel.id, sessionId: modal.channel.sessionId ?? undefined });
      else if (modal.action === "enable-and-pair") setModal({ kind: "group", channel: modal.channel });
      else setModal(null);
      toast.success(
        {
          restart: "Reinício solicitado.",
          disable: "Apoio desligado.",
          enable: "Apoio ligado.",
          "enable-and-pair": "Apoio ligado. Preparando o pareamento.",
          "reset-qr": "Novo QR solicitado.",
        }[modal.action],
      );
      await monitor.refresh();
    } catch (error) {
      toast.error(
        isAxiosError(error) && typeof error.response?.data?.message === "string"
          ? error.response.data.message
          : "Falha ao executar a operação na sessão.",
      );
      await monitor.refresh();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const healthPanel = (mobile: boolean) =>
    currentChannel && !(currentMembers.length && !selected) && (
      <SessionHealthDetail
        key={currentChannel.id + "/" + (selected?.sessionId ?? "")}
        channel={currentChannel}
        member={selected}
        loading={!detail}
        error={detail?.error ?? null}
        now={Date.now()}
        onClose={mobile ? () => setSheet(null) : undefined}
      />
    );
  const closeSheet = () => setSheet(null);
  const sheetOpen =
    compact &&
    sheet != null &&
    sheet.clientId === expandedId &&
    (sheet.sessionId ?? "") === (selected?.sessionId ?? "");

  return (
    <CrmPage
      title="Canais WhatsApp"
      description="Acompanhe a saúde da sessão principal e dos apoios de cada canal."
      breadcrumbs={[{ label: "Canais WhatsApp" }]}
      actions={
        <Action label="Atualizar canais" tone="info" disabled={monitor.loading} onClick={refresh}>
          <RotateCw />
        </Action>
      }
    >
      {children}
      {monitor.error && <Alert severity="warning">{monitor.error}</Alert>}
      {monitor.loading ? (
        <div className="wa-loading">
          <CircularProgress size={30} aria-label="Carregando canais" />
        </div>
      ) : (
        <>
          <div className="wa-summary" aria-label="Filtrar canais por saúde">
            {filters.map(({ id, title, icon: Icon }) => (
              <button
                key={id}
                type="button"
                data-filter={id}
                aria-pressed={id === filter}
                onClick={() => setFilter(id)}
              >
                <span>{title}</span>
                <strong>
                  {id === "all" ? rows.length : rows.filter((r) => r.summary.group === id).length}
                </strong>
                <Icon size={22} />
              </button>
            ))}
          </div>
          <div className="wa-workspace">
            <section className="wa-list" aria-label="Lista de canais">
              <header className="wa-list-head">
                <h2>Lista de canais</h2>
                <div>
                  {manage && <ChannelSectorFilter filter={sectors} />}
                  <label className="wa-search">
                    <Search size={16} />
                    <input
                      type="search"
                      aria-label="Buscar por nome ou telefone"
                      placeholder="Nome ou telefone"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                </div>
              </header>
              {manage && sectors.error && <Alert severity="warning">{sectors.error}</Alert>}
              {visible.map(({ channel, summary }) => {
                const expanded = expandedId === channel.id;
                const sessions = expanded ? currentMembers : members(channel);
                const aggregate =
                  expanded && detail?.topology ? channelHealth(sessions, true) : summary;
                const names = manage ? sectors.sectorNames(channel.id) : null;
                const channelPath = clientsPath + "/" + channel.id;
                return (
                  <article key={channel.id} className="wa-channel" data-expanded={expanded}>
                    <div className="wa-channel-head">
                      <button
                        className="wa-channel-toggle"
                        type="button"
                        onClick={() => toggle(channel)}
                        aria-expanded={expanded}
                        aria-controls={"wa-sessions-" + channel.id}
                      >
                        <RadioTower size={21} className="wa-channel-glyph" />
                        <span className="wa-channel-name">
                          <strong>{channel.name}</strong>
                          {(Array.isArray(channel.sessions) || (expanded && detail?.topology)) && (
                            <small>
                              {sessions.length} {sessions.length === 1 ? "sessão" : "sessões"}
                            </small>
                          )}
                          <span>{channel.phone || "Sem telefone"}</span>
                          {names && (
                            <span className="wa-sector-names" title={names.join(", ")}>
                              Setores · {names.join(", ") || "Nenhum setor"}
                            </span>
                          )}
                        </span>
                        <span className="wa-badge" data-health={aggregate.state}>
                          {aggregate.label}
                        </span>
                        <ChevronDown size={16} className="wa-chevron" />
                      </button>
                      {manage && (
                        <ChannelSectors
                          clientId={channel.id}
                          channelName={channel.name}
                          onSaved={refresh}
                        />
                      )}
                    </div>
                    {expanded && (
                      <section
                        className="wa-sessions"
                        id={"wa-sessions-" + channel.id}
                        aria-label="Sessões do canal"
                      >
                        <header>
                          <h3>Sessões do canal</h3>
                          {!sessions.length && (
                            <Action
                              label="Ver dados do canal"
                              tone="info"
                              onClick={() => openHealth(channel)}
                            >
                              <Activity />
                            </Action>
                          )}
                        </header>
                        {sessions.map((member) => {
                          const title = member.title || libraryLabels[member.library] || member.library;
                          const label = title + " · " + roleLabel(member);
                          const path =
                            channelPath +
                            "/topology/sessions/" +
                            encodeURIComponent(member.sessionId);
                          const main = member.monitorRole === "PRIMARY";
                          const busyChannel = busy || !!channel.snapshot?.currentOperationId;
                          const topologyKnown = !!detail?.topology;
                          const canOperate =
                            member.enabled && member.available && !member.enrollmentPending;
                          const simulator = member.library === "SIMULATOR";
                          const health = memberHealth(member);
                          const powerAllowed =
                            !main &&
                            topologyKnown &&
                            (member.enabled
                              ? member.canDisable !== false
                              : member.canEnable === true);
                          const pairWithGroup =
                            !main || (!!groupId && (member.enrollmentPending || !member.available));
                          const qrBlocked = pairWithGroup
                            ? !groupId || (!member.enabled && !powerAllowed)
                            : !canOperate;
                          const qrAction = pairWithGroup
                            ? member.enabled ? "group" : "enable-and-pair"
                            : "reset-qr";
                          const qrLabel = pairWithGroup
                            ? main ? "Autenticar principal por QR" : "Autenticar apoio por QR"
                            : "Gerar novo QR";
                          const actionPath =
                            !topologyKnown && main && channel.sessionId === member.sessionId
                              ? channelPath
                              : path;
                          return (
                            <article
                              key={member.sessionId}
                              className="wa-member"
                              data-selected={member.sessionId === selected?.sessionId}
                              aria-label={label}
                            >
                              <div className="wa-member-identity">
                                {!simulator && <Action
                                  label={"Ver saúde da sessão " + label}
                                  tone="info"
                                  aria-pressed={member.sessionId === selected?.sessionId}
                                  onClick={() => openHealth(channel, member)}
                                >
                                  <Activity />
                                </Action>}
                                <div>
                                  <div className="wa-member-title">
                                    <strong>{title}</strong>
                                    {!simulator && <span className="wa-badge" data-health={health.state}>
                                      {healthLabels[health.state]}
                                    </span>}
                                  </div>
                                  <p>
                                    {roleLabel(member)} · {stateLabel(member)}
                                  </p>
                                </div>
                              </div>
                              {manage && (
                                <div
                                  className="wa-actions"
                                  role="group"
                                  aria-label={"Ações de " + label}
                                >
                                  {member.enabled &&
                                    !simulator &&
                                    member.connectionState === "QR_PENDING" && (
                                      <Action
                                        label={"Ver QR disponível · " + label}
                                        tone="transfer"
                                        disabled={busyChannel}
                                        onClick={() =>
                                          setModal({
                                            kind: "qr",
                                            title: label,
                                            path: actionPath + "/qr",
                                            clientId: channel.id,
                                            sessionId: member.sessionId,
                                          })
                                        }
                                      >
                                        <Eye />
                                      </Action>
                                    )}
                                  <Action
                                    label={qrLabel + " · " + label}
                                    tone={pairWithGroup ? "edit" : "danger"}
                                    disabled={busy || (main && busyChannel) || simulator || qrBlocked}
                                    tooltip={
                                      simulator
                                        ? "Esta biblioteca dispensa pareamento por QR."
                                        : qrBlocked && pairWithGroup
                                          ? "O host não disponibilizou pareamento para esta sessão."
                                          : undefined
                                    }
                                    onClick={() =>
                                      ask(qrAction, { ...channel, sessionId: member.sessionId }, label, actionPath)
                                    }
                                  >
                                    <QrCode />
                                  </Action>
                                  <Action
                                    label={"Reiniciar sessão · " + label}
                                    tone="info"
                                    disabled={busyChannel || !canOperate}
                                    onClick={() => ask("restart", channel, label, actionPath)}
                                  >
                                    <RotateCw />
                                  </Action>
                                  <Action
                                    label={
                                      (member.enabled ? "Desligar sessão" : "Ligar sessão") +
                                      " · " +
                                      label
                                    }
                                    tone={member.enabled ? "danger" : "success"}
                                    disabled={busyChannel || !powerAllowed}
                                    tooltip={
                                      main
                                        ? "O desligamento está disponível apenas para apoios."
                                        : !powerAllowed
                                          ? "O host não disponibilizou esta operação para o apoio."
                                          : undefined
                                    }
                                    onClick={() =>
                                      ask(
                                        member.enabled ? "disable" : "enable",
                                        channel,
                                        label,
                                        path,
                                      )
                                    }
                                  >
                                    {member.enabled ? <PowerOff /> : <Power />}
                                  </Action>
                                </div>
                              )}
                            </article>
                          );
                        })}
                        {!sessions.length && (
                          <div className="wa-empty-sessions">
                            <p>
                              {!detail
                                ? "Consultando sessões…"
                                : detail.topology?.sessions.length === 0
                                  ? "Nenhuma sessão cadastrada."
                                  : "Informações das sessões indisponíveis."}
                            </p>
                            {manage && !!channel.snapshot && !detail?.topology && (
                              <div className="wa-actions">
                                <Action
                                  label="Reiniciar sessão principal"
                                  tone="info"
                                  disabled={busy || !!channel.snapshot.currentOperationId}
                                  onClick={() =>
                                    ask(
                                      "restart",
                                      channel,
                                      channel.name + " · Principal",
                                      channelPath,
                                    )
                                  }
                                >
                                  <RotateCw />
                                </Action>
                                <Action
                                  label="Gerar novo QR da principal"
                                  tone="danger"
                                  disabled={busy || !!channel.snapshot.currentOperationId}
                                  onClick={() =>
                                    ask(
                                      "reset-qr",
                                      channel,
                                      channel.name + " · Principal",
                                      channelPath,
                                    )
                                  }
                                >
                                  <QrCode />
                                </Action>
                              </div>
                            )}
                          </div>
                        )}
                        {manage && detail?.topology && (
                          <ChannelSettings
                            api={api}
                            clientId={channel.id}
                            currentPhone={channel.phone}
                            currentTopology={detail.topology}
                            onChanged={() => void monitor.refresh()}
                          />
                        )}
                      </section>
                    )}
                  </article>
                );
              })}
              {!visible.length && (
                <p className="wa-empty">
                  {monitor.channels.length
                    ? "Nenhum canal corresponde aos filtros."
                    : "Nenhum canal remoto está disponível."}
                </p>
              )}
              <footer>
                <span>
                  {visible.length} {visible.length === 1 ? "canal" : "canais"}
                </span>
                {(query || filter !== "all" || sectors.selected !== "all") && (
                  <Action
                    label="Limpar filtros"
                    tone="edit"
                    onClick={() => {
                      setQuery("");
                      setFilter("all");
                      sectors.setSelected("all");
                    }}
                  >
                    <FunnelX />
                  </Action>
                )}
              </footer>
            </section>
            {!compact && (
              <aside className="wa-aside">
                {expandedId ? (
                  healthPanel(false)
                ) : (
                  <p className="wa-empty">Selecione um canal para ver os detalhes.</p>
                )}
              </aside>
            )}
          </div>
        </>
      )}
      <Dialog open={sheetOpen} onClose={closeSheet} fullScreen aria-label="Saúde da sessão">
        {sheetOpen && healthPanel(true)}
      </Dialog>
      <Dialog
        open={!!modal}
        onClose={closeModal}
        maxWidth="sm"
        aria-label={
          modal?.kind === "confirm"
            ? confirmations[modal.action][0]
            : modal?.kind === "group"
              ? "Autenticar grupo"
              : modal?.kind === "qr"
                ? "QR da sessão"
                : undefined
        }
      >
        {modal?.kind === "confirm" && (
          <>
            <DialogTitle>{confirmations[modal.action][0]}</DialogTitle>
            <DialogContent>
              <strong>{modal.label}</strong>
              <p>{confirmations[modal.action][1]}</p>
            </DialogContent>
            <DialogActions>
              <Action label="Cancelar" tone="info" disabled={busy} onClick={closeModal}>
                <X />
              </Action>
              <Action
                label="Confirmar"
                tone={
                  modal.action === "disable" || modal.action === "reset-qr" ? "danger" : "success"
                }
                disabled={busy}
                onClick={() => void execute()}
              >
                <Check />
              </Action>
            </DialogActions>
          </>
        )}
        {modal?.kind === "group" && (
          <AuthBatchWizard
            key={modal.channel.id}
            api={api}
            channel={modal.channel}
            onClose={() => {
              closeModal();
              void monitor.refresh();
            }}
          />
        )}
        {modal?.kind === "qr" && (
          <DialogContent>
            <TopologyQr
              api={api}
              path={modal.path}
              library={modal.title}
              connectionState={currentChannel?.id === modal.clientId
                ? (modal.sessionId ? currentMembers.find(member => member.sessionId === modal.sessionId)?.connectionState : currentChannel.snapshot?.state)
                : undefined}
              onClose={() => {
                closeModal();
                void monitor.refresh();
              }}
            />
          </DialogContent>
        )}
      </Dialog>
    </CrmPage>
  );
}
