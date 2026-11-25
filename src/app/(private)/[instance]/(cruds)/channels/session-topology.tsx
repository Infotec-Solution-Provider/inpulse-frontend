"use client";

import { Alert, Button, Chip, CircularProgress, MenuItem, TextField } from "@mui/material";
import { type AxiosInstance, isAxiosError } from "axios";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "react-toastify";

export type SessionLibrary = "BAILEYS" | "ZAPO" | "WHATSMEOW";

interface TopologySession {
  sessionId: string;
  library: SessionLibrary | "SIMULATOR";
  enabled: boolean;
  monitorRole: "PRIMARY" | "SHADOW";
  connectionState?: string | null;
  available: boolean;
  enrollmentPending?: boolean;
  canPromote?: boolean;
  canDisable?: boolean;
  lastError?: string | null;
}

interface SessionTopology {
  group: { groupId: string; expectedPhone: string; inboundDeliveryEnabled: boolean } | null;
  primarySessionId: string | null;
  sessions: TopologySession[];
  availableLibraries: SessionLibrary[];
}

type SessionAction = "promote" | "disable" | "restart" | "reset-qr";

const confirmationLabels: Record<SessionAction, string> = {
  promote: "Tornar principal a sessão",
  disable: "Desativar a sessão de apoio",
  restart: "Reiniciar a sessão",
  "reset-qr": "Desvincular o aparelho atual para gerar outro QR da sessão",
};

const libraryLabels: Record<TopologySession["library"], string> = {
  BAILEYS: "Baileys", ZAPO: "Zapo", WHATSMEOW: "whatsmeow", SIMULATOR: "Simulador",
};

function stateLabel(session: TopologySession): string {
  if (!session.enabled) return "Desativada";
  if (session.enrollmentPending) return "Aguardando autenticação";
  if (session.connectionState === "CONNECTED" && session.available) return "Conectada";
  if (session.connectionState === "QR_PENDING") return "Aguardando QR";
  if (session.connectionState === "LOGGED_OUT") return "Sessão encerrada";
  if (session.connectionState === "RECONNECTING") return "Reconectando";
  if (session.connectionState === "CONNECTING" || session.connectionState === "STARTING") return "Conectando";
  if (session.connectionState === "ERROR") return "Erro";
  return "Indisponível";
}

function operationError(error: unknown, fallback: string): string {
  if (!isAxiosError<{ message?: string }>(error)) return fallback;
  if (error.response?.status === 403) return "Você não tem permissão para gerir as sessões deste canal.";
  if (error.response?.status === 400 || error.response?.status === 409) return error.response.data?.message || fallback;
  if (error.response?.status === 503) return "A gestão de sessões está temporariamente indisponível neste canal.";
  return fallback;
}

export default function SessionTopologyPanel({
  api, clientId, channelName, currentPhone, onClose, onChanged, onAuthenticate,
}: {
  api: AxiosInstance;
  clientId: number;
  channelName: string;
  currentPhone: string | null;
  onClose: () => void;
  onChanged: () => void;
  onAuthenticate: (groupId: string) => void;
}) {
  const path = `/api/whatsapp/session-monitor/clients/${clientId}/topology`;
  const active = useRef(false);
  const mutation = useRef(false);
  const [topology, setTopology] = useState<SessionTopology | null>(null);
  const [loadKey, setLoadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phone, setPhone] = useState(currentPhone || "");
  const [library, setLibrary] = useState<SessionLibrary | "">("");
  const [confirm, setConfirm] = useState<{ action: SessionAction; session: TopologySession } | null>(null);
  const [deliveryConfirmation, setDeliveryConfirmation] = useState<boolean | null>(null);
  const [qrSession, setQrSession] = useState<TopologySession | null>(null);

  useEffect(() => {
    const request = new AbortController();
    active.current = true;
    setLoading(true);
    setError(null);
    void api.get<SessionTopology>(path, { signal: request.signal }).then(({ data }) => {
      if (!request.signal.aborted) setTopology(data);
    }).catch((error: unknown) => {
      if (!request.signal.aborted) setError(operationError(error, "Falha ao carregar as sessões do canal."));
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => {
      active.current = false;
      request.abort();
    };
  }, [api, path, loadKey]);

  const run = async (request: () => Promise<{ data: SessionTopology }>, success: string) => {
    if (mutation.current) return;
    mutation.current = true;
    setBusy(true);
    setError(null);
    try {
      const { data } = await request();
      if (active.current) {
        setTopology(data);
        setConfirm(null);
        setDeliveryConfirmation(null);
        setLibrary("");
        toast.success(success);
        onChanged();
      }
    } catch (error) {
      if (active.current) {
        setError(operationError(error, "Falha ao atualizar as sessões do canal."));
        setConfirm(null);
        setDeliveryConfirmation(null);
      }
    } finally {
      mutation.current = false;
      if (active.current) setBusy(false);
    }
  };

  const expectedPhone = phone.replace(/\D/g, "");
  const createGroup = (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{8,15}$/.test(expectedPhone)) return;
    if (topology?.primarySessionId) {
      void run(() => api.put<SessionTopology>(`${path}/group`, { expectedPhone }), "Grupo criado.");
    } else if (library === "BAILEYS" || library === "ZAPO") {
      void run(() => api.post<SessionTopology>(`${path}/primary`, { library, expectedPhone }), "Sessão principal criada. Autentique o grupo para conectar.");
    }
  };

  const addShadow = (event: FormEvent) => {
    event.preventDefault();
    if (!library || !topology?.availableLibraries?.includes(library)) return;
    void run(() => api.post<SessionTopology>(`${path}/shadows`, { library }), "Sessão de apoio criada. Autentique o grupo para conectar.");
  };

  const submitConfirmation = () => {
    if (!confirm || !topology) return;
    const sessionPath = `${path}/sessions/${encodeURIComponent(confirm.session.sessionId)}`;
    if (confirm.action === "promote" && topology.primarySessionId && confirm.session.canPromote) {
      void run(() => api.post<SessionTopology>(`${path}/promote`, {
        sessionId: confirm.session.sessionId, expectedPrimarySessionId: topology.primarySessionId,
      }), "Sessão principal atualizada.");
    } else if (confirm.action === "disable") {
      void run(() => api.post<SessionTopology>(`${sessionPath}/disable`), "Sessão de apoio desativada.");
    } else if (confirm.action === "restart" || confirm.action === "reset-qr") {
      const { action, session } = confirm;
      void run(async () => {
        await api.post(`${sessionPath}/${action}`, action === "reset-qr" ? { confirm: true } : undefined);
        if (active.current && action === "reset-qr") setQrSession(session);
        // These runtime operations return acceptance rather than a topology.
        return { data: topology };
      }, action === "restart" ? "Reinício solicitado." : "Novo QR solicitado.");
    }
  };

  const confirmDeliveryMode = () => {
    if (deliveryConfirmation === null || !topology?.primarySessionId) return;
    const enabled = deliveryConfirmation;
    const expectedPrimarySessionId = topology.primarySessionId;
    void run(() => api.put<SessionTopology>(`${path}/delivery`, { enabled, expectedPrimarySessionId }),
      enabled ? "Recebimento pelo shadow habilitado." : "Sessões de apoio em modo de comparação.");
  };

  const requestSessionAction = (session: TopologySession, action: SessionAction) => {
    setDeliveryConfirmation(null);
    setConfirm({ session, action });
  };

  const group = topology?.group;
  return (
    <section aria-labelledby="session-topology-title" className="max-h-[92dvh] w-[min(660px,94vw)] overflow-y-auto rounded-md bg-[var(--ip-surface)] p-5 text-[var(--ip-text)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="session-topology-title" className="text-xl font-semibold">Sessões do canal</h2>
          <p className="text-sm text-[var(--ip-muted)]">{channelName}</p>
        </div>
        <Button onClick={onClose} disabled={busy}>Fechar</Button>
      </div>
      {error && <Alert severity="error" className="mt-3">{error}</Alert>}
      {loading && <div className="my-8 flex justify-center"><CircularProgress size={26} aria-label="Carregando sessões" /></div>}
      {!loading && !topology && <Button className="mt-2" onClick={() => setLoadKey(value => value + 1)}>Tentar novamente</Button>}
      {!loading && topology && (
        <>
          {group && (
            <>
              <div className="my-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">Número vinculado {group.expectedPhone}</p>
                <Button variant="outlined" disabled={busy} onClick={() => onAuthenticate(group.groupId)}>Autenticar grupo</Button>
              </div>
              <fieldset className="rounded-md border border-[var(--ip-border)] px-3 pb-3 text-sm">
                <legend className="px-1 font-semibold">Recebimento do canal</legend>
                <div className="mb-2 flex flex-wrap gap-2">
                  {[false, true].map(enabled => {
                    const selected = enabled === group.inboundDeliveryEnabled;
                    return (
                      <Button
                        key={String(enabled)}
                        size="small"
                        variant={selected ? "contained" : "outlined"}
                        aria-pressed={selected}
                        disabled={busy || !topology.primarySessionId}
                        onClick={() => {
                          if (selected) return;
                          setConfirm(null);
                          setDeliveryConfirmation(enabled);
                        }}
                      >
                        {enabled ? "Entregar também pelo shadow" : "Somente comparar"}
                      </Button>
                    );
                  })}
                </div>
                <p className="text-[var(--ip-muted)]">Na comparação, o shadow observa as mensagens e só o primário as entrega ao CRM. Com a entrega habilitada, o CRM pode receber mensagens novas ou recuperadas por qualquer uma das sessões, sem duplicar a mesma mensagem.</p>
                <p className="mt-1 text-[var(--ip-muted)]">Esta escolha controla o recebimento. O fallback de envio segue a configuração de saída do canal.</p>
                {deliveryConfirmation !== null && (
                  <Alert severity="warning" className="mt-2">
                    {deliveryConfirmation ? "Ativar a entrega de mensagens também pelo shadow?" : "Voltar a entregar mensagens ao CRM apenas pelo primário?"}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button size="small" disabled={busy} onClick={() => setDeliveryConfirmation(null)}>Cancelar</Button>
                      <Button size="small" variant="contained" disabled={busy} onClick={confirmDeliveryMode}>Confirmar modo de recebimento</Button>
                    </div>
                  </Alert>
                )}
              </fieldset>
            </>
          )}
          <ul className="my-4 space-y-2">
            {topology.sessions.map(session => (
              <li key={session.sessionId} className="rounded-md border border-[var(--ip-border)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{libraryLabels[session.library]} · {session.monitorRole === "SHADOW" ? "Apoio" : "Principal"}</p>
                    <p className="break-all text-xs text-[var(--ip-muted)]">{session.sessionId}</p>
                  </div>
                  <Chip label={stateLabel(session)} size="small" variant="outlined" color={session.available && session.connectionState === "CONNECTED" ? "success" : "default"} />
                </div>
                {session.lastError && <p className="mt-2 break-words text-xs text-[var(--ip-muted)]">{session.lastError}</p>}
                {session.enabled && (
                  <div className="flex flex-wrap justify-end gap-1">
                    {session.available && !session.enrollmentPending && (
                      <>
                        <Button size="small" disabled={busy} onClick={() => requestSessionAction(session, "restart")}>Reiniciar</Button>
                        {session.connectionState === "QR_PENDING" && (
                          <Button size="small" disabled={busy} onClick={() => setQrSession(session)}>Ver QR</Button>
                        )}
                        <Button size="small" color="error" disabled={busy} onClick={() => requestSessionAction(session, "reset-qr")}>Gerar novo QR</Button>
                      </>
                    )}
                    {session.canPromote && (
                      <Button size="small" disabled={busy} onClick={() => requestSessionAction(session, "promote")}>Tornar principal</Button>
                    )}
                    {session.monitorRole === "SHADOW" && session.canDisable !== false && (
                      <Button size="small" color="error" disabled={busy} onClick={() => requestSessionAction(session, "disable")}>Desativar apoio</Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {confirm && (
            <Alert severity="warning" className="mb-4" role="alert">
              {confirmationLabels[confirm.action]} {libraryLabels[confirm.session.library]}?
              <div className="mt-2 flex gap-2">
                <Button size="small" disabled={busy} onClick={() => setConfirm(null)}>Cancelar</Button>
                <Button size="small" variant="contained" color={confirm.action === "disable" || confirm.action === "reset-qr" ? "error" : "primary"} disabled={busy} onClick={submitConfirmation}>Confirmar</Button>
              </div>
            </Alert>
          )}
          {!group ? (
            <form onSubmit={createGroup} className="flex flex-wrap items-center gap-2">
              {!topology.primarySessionId && (
                <TextField select size="small" value={library} onChange={event => setLibrary(event.target.value as SessionLibrary)} label="Biblioteca da sessão principal" className="min-w-52" disabled={busy}>
                  {topology.availableLibraries?.filter(option => option !== "WHATSMEOW").map(option => <MenuItem key={option} value={option}>{libraryLabels[option]}</MenuItem>)}
                </TextField>
              )}
              <TextField value={phone} onChange={event => setPhone(event.target.value)} label="Número do grupo" type="tel" size="small" disabled={busy} />
              <Button type="submit" variant="contained" disabled={busy || !/^\d{8,15}$/.test(expectedPhone) || (!topology.primarySessionId && !library)}>
                {topology.primarySessionId ? "Criar grupo" : "Criar sessão principal"}
              </Button>
            </form>
          ) : Boolean(topology.availableLibraries?.length) && (
            <form onSubmit={addShadow} className="flex flex-wrap items-center gap-2">
              <TextField select size="small" value={library} onChange={event => setLibrary(event.target.value as SessionLibrary)} label="Biblioteca" className="min-w-40" disabled={busy}>
                {topology.availableLibraries.map(option => <MenuItem key={option} value={option}>{libraryLabels[option]}</MenuItem>)}
              </TextField>
              <Button type="submit" variant="contained" disabled={busy || !library}>Adicionar sessão de apoio</Button>
            </form>
          )}
          {qrSession && <TopologyQr key={qrSession.sessionId} api={api} path={`${path}/sessions/${encodeURIComponent(qrSession.sessionId)}/qr`} library={libraryLabels[qrSession.library]} onClose={() => { setQrSession(null); setLoadKey(value => value + 1); }} />}
          <div className="mt-3 flex justify-end">
            <Button size="small" disabled={busy} onClick={() => setLoadKey(value => value + 1)}>Atualizar sessões</Button>
          </div>
        </>
      )}
    </section>
  );
}

function TopologyQr({ api, path, library, onClose }: { api: AxiosInstance; path: string; library: string; onClose: () => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const { data } = await api.get<{ qr: string; expiresAt: string }>(path, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setQr(Date.parse(data.expiresAt) > Date.now() ? data.qr : null);
          setError(null);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setQr(null);
          if (!isAxiosError(error) || error.response?.status !== 404) setError(operationError(error, "Falha ao consultar o QR da sessão."));
        }
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(() => void poll(), 2_000);
      }
    };
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [api, path]);
  return (
    <div className="mt-4 grid justify-items-center gap-3 rounded border border-[var(--ip-border)] p-4" aria-live="polite">
      <p className="text-sm font-semibold">QR da sessão {library}</p>
      {qr ? <QRCodeSVG className="h-auto w-full max-w-56" value={qr} aria-label="Código QR para conectar a sessão" />
        : <p className="text-sm text-[var(--ip-muted)]">{error || "Aguardando um QR válido. Se já escaneou, feche e atualize as sessões."}</p>}
      <Button size="small" onClick={onClose}>Fechar QR</Button>
    </div>
  );
}
