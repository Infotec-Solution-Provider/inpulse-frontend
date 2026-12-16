"use client";
import { OperationalIconButton as Action } from "@/lib/ui-system";
import { Check, Plus, RotateCw, Trash2, X } from "lucide-react";

import { Alert, DialogActions, DialogContent, DialogTitle, MenuItem, TextField } from "@mui/material";
import { CrmDialog as Dialog } from "@/lib/ui-system/crm-dialog";
import { type AxiosInstance, isAxiosError } from "axios";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "react-toastify";
import SessionContactImport from "./session-contact-import";

export type SessionLibrary = "BAILEYS" | "ZAPO" | "WHATSMEOW";

export interface TopologySession {
  sessionId: string;
  title?: string;
  library: SessionLibrary | "SIMULATOR";
  enabled: boolean;
  monitorRole: "PRIMARY" | "SHADOW";
  connectionState?: string | null;
  available: boolean;
  enrollmentPending?: boolean;
  canPromote?: boolean;
  canDisable?: boolean;
  canEnable?: boolean;
  lastError?: string | null;
}

export interface SessionTopology {
  group: { groupId: string; expectedPhone: string; inboundDeliveryEnabled: boolean } | null;
  primarySessionId: string | null;
  sessions: TopologySession[];
  availableLibraries: SessionLibrary[];
}

export const libraryLabels: Record<TopologySession["library"], string> = {
  BAILEYS: "Baileys", ZAPO: "Zapo", WHATSMEOW: "whatsmeow", SIMULATOR: "Simulador",
};

export function stateLabel(session: TopologySession): string {
  if (!session.enabled) return "Desligada";
  if (session.enrollmentPending) return "Aguardando autenticação";
  if (session.connectionState === "CONNECTED" && session.available) return "Conectada";
  if (session.connectionState === "QR_PENDING") return "Aguardando QR";
  if (session.connectionState === "LOGGED_OUT") return "Sessão encerrada";
  if (session.connectionState === "RECONNECTING") return "Reconectando";
  if (session.connectionState === "CONNECTING" || session.connectionState === "STARTING") return "Conectando";
  if (session.connectionState === "ERROR") return "Erro";
  if (session.connectionState === "DISCONNECTED") return "Desconectada";
  return "Indisponível";
}

function operationError(error: unknown, fallback: string): string {
  if (!isAxiosError<{ message?: string }>(error)) return fallback;
  if (error.response?.status === 403) return "Você não tem permissão para gerir as sessões deste canal.";
  if (error.response?.status === 400 || error.response?.status === 409) return error.response.data?.message || fallback;
  if (error.response?.status === 503) return "A gestão de sessões está temporariamente indisponível neste canal.";
  return fallback;
}

interface SettingsProps {
  api: AxiosInstance;
  clientId: number;
  currentPhone: string | null;
  currentTopology: SessionTopology;
  onChanged: () => void;
}

type Editor = "support" | "setup" | "remove";
const sessionTitle = (session: TopologySession) => session.title || libraryLabels[session.library];
const deliveryLabel = (enabled: boolean) => enabled ? "Principal e apoios" : "Somente a principal";
const settingRow = "flex min-w-0 items-center justify-between gap-2 px-3 py-2";
const settingValue = "block break-words text-xs text-[var(--ip-muted)]";

export default function ChannelSettings({ api, clientId, currentPhone, currentTopology, onChanged }: SettingsProps) {
  const path = `/api/whatsapp/session-monitor/clients/${clientId}/topology`;
  const active = useRef(false);
  const mutation = useRef(false);
  const [update, setUpdate] = useState<{ before: SessionTopology; after: SessionTopology }>();
  const topology = update?.before === currentTopology ? update.after : currentTopology;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phone, setPhone] = useState(currentPhone || "");
  const [library, setLibrary] = useState<SessionLibrary | "">("");
  const [title, setTitle] = useState("");
  const [removal, setRemoval] = useState<TopologySession | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);

  const edit = (next: Editor | null) => {
    setEditor(next);
    setLibrary("");
    setPhone(currentPhone || "");
    setTitle("");
    setRemoval(null);
    setError(null);
  };

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const run = async (request: () => Promise<{ data: SessionTopology }>, success: string) => {
    if (mutation.current) return;
    mutation.current = true;
    setBusy(true);
    setError(null);
    try {
      const { data } = await request();
      if (active.current) {
        setUpdate({ before: currentTopology, after: data });
        setEditor(null);
        toast.success(success);
      }
      onChanged();
    } catch (error) {
      if (active.current) {
        setError(operationError(error, "Falha ao atualizar as sessões do canal."));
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
      void run(() => api.post<SessionTopology>(`${path}/primary`, { library, expectedPhone }), "Sessão principal criada. Use o QR da sessão para conectar.");
    }
  };

  const addShadow = (event: FormEvent) => {
    event.preventDefault();
    if (!library || !title.trim() || !topology.availableLibraries?.includes(library)) return;
    void run(() => api.post<SessionTopology>(`${path}/shadows`, { library, title: title.trim() }), "Sessão de apoio criada. Use o QR da sessão para conectar.");
  };

  const promote = (sessionId: string) => {
    if (!topology.primarySessionId || !eligible.some(session => session.sessionId === sessionId)) return;
    void run(() => api.post<SessionTopology>(`${path}/promote`, {
      sessionId, expectedPrimarySessionId: topology.primarySessionId,
    }), "Sessão principal atualizada.");
  };

  const changeDelivery = (enabled: boolean) => {
    if (!topology.primarySessionId || !topology.group ||
        enabled === Boolean(topology.group.inboundDeliveryEnabled)) return;
    const expectedPrimarySessionId = topology.primarySessionId;
    void run(() => api.put<SessionTopology>(`${path}/delivery`, { enabled, expectedPrimarySessionId }),
      enabled ? "Os apoios também entregam mensagens ao CRM." : "Somente a principal entrega mensagens ao CRM.");
  };

  const group = topology?.group;
  const primary = topology?.sessions.find(session => session.sessionId === topology.primarySessionId);
  const supports = topology?.sessions.filter(session => session.monitorRole === "SHADOW") ?? [];
  const eligible = supports.filter(session => session.enabled && session.canPromote);
  const availableLibraries = topology.availableLibraries ?? [];
  const supportLibraries = availableLibraries.filter(option => option !== primary?.library &&
    !supports.some(session => session.enabled && session.library === option));
  const primaryLibraries = availableLibraries.filter(option => option !== "WHATSMEOW");
  const cancel = <Action label="Cancelar" tone="info" disabled={busy} onClick={() => edit(null)}><X /></Action>;
  const remove = () => {
    if (!removal) return;
    void run(() => api.post<SessionTopology>(`${path}/sessions/${encodeURIComponent(removal.sessionId)}/remove`, { confirm: true }), "Sessão de apoio removida.");
  };

  return (
    <section aria-label="Configurações do canal" className="mt-3 min-w-0 border-t border-[var(--ip-border)] pt-3">
      <h3 className="mb-2 text-sm font-semibold">Configurações do canal</h3>
      {error && <Alert severity="error" className="mb-2">{error}</Alert>}
      <div className="divide-y divide-[var(--ip-border)] rounded-md border border-[var(--ip-border)]">
        <div className="grid grid-cols-2 gap-2 p-3">
          <TextField select fullWidth size="small" label="Sessão principal" value={primary?.sessionId ?? ""}
            disabled={busy || !eligible.length} onChange={event => promote(event.target.value)}>
            {primary ? <MenuItem value={primary.sessionId}>{sessionTitle(primary)}</MenuItem> :
              <MenuItem value="">Sem sessão</MenuItem>}
            {eligible.map(session => <MenuItem key={session.sessionId} value={session.sessionId}>{sessionTitle(session)}</MenuItem>)}
          </TextField>
          <TextField select fullWidth size="small" label="Recebimento no CRM" value={String(Boolean(group?.inboundDeliveryEnabled))}
            disabled={busy || !group || !primary} onChange={event => changeDelivery(event.target.value === "true")}>
            <MenuItem value="false">{deliveryLabel(false)}</MenuItem>
            <MenuItem value="true">{deliveryLabel(true)}</MenuItem>
          </TextField>
        </div>
        {group ? (
          <div className={settingRow}>
            <div className="min-w-0">
              <strong className="text-sm">Sessões de apoio</strong>
              {supports.length === 0 && <span className={settingValue}>Sem apoio cadastrado</span>}
              <ul className="mt-1 flex flex-wrap gap-1">
                {supports.map(session => (
                  <li key={session.sessionId} className="inline-flex max-w-full items-center gap-1 rounded-md bg-[var(--ip-surface-muted)] ps-2 text-sm">
                    <span className="break-all">{sessionTitle(session)}</span>
                    <Action label={"Remover apoio " + sessionTitle(session)} tone="danger" disabled={busy} onClick={() => {
                      edit("remove");
                      setRemoval(session);
                    }}><Trash2 /></Action>
                  </li>
                ))}
              </ul>
            </div>
            <Action label="Novo apoio" tone="success" disabled={busy || !supportLibraries.length}
              tooltip={supportLibraries.length ? undefined : "Nenhuma biblioteca adicional disponível no host."}
              onClick={() => edit("support")}><Plus /></Action>
          </div>
        ) : (
          <div>
            <div className={settingRow}>
              <div>
                <strong className="text-sm">Número vinculado</strong>
                <span className={settingValue}>Grupo pendente de cadastro</span>
              </div>
              {(topology.primarySessionId || primaryLibraries.length > 0) && <Action label={topology.primarySessionId ? "Vincular número" : "Configurar sessão principal"} tone="edit" disabled={busy} aria-expanded={editor === "setup"} onClick={() => edit(editor === "setup" ? null : "setup")}><Plus /></Action>}
            </div>
            {editor === "setup" && (
              <form onSubmit={createGroup} className="mx-3 mb-3 flex flex-wrap items-center gap-2">
                {!topology.primarySessionId && (
                  <TextField select size="small" value={library} onChange={event => setLibrary(event.target.value as SessionLibrary)} label="Biblioteca da sessão principal" fullWidth disabled={busy}>
                    {primaryLibraries.map(option => <MenuItem key={option} value={option}>{libraryLabels[option]}</MenuItem>)}
                  </TextField>
                )}
                <TextField value={phone} onChange={event => setPhone(event.target.value)} label="Número do grupo" type="tel" size="small" className="min-w-0 flex-1" disabled={busy} />
                {cancel}
                <Action label={topology.primarySessionId ? "Criar grupo" : "Criar sessão principal"} tone="success" type="submit" disabled={busy || !/^\d{8,15}$/.test(expectedPhone) || (!topology.primarySessionId && !library)}><Check /></Action>
              </form>
            )}
          </div>
        )}
        <SessionContactImport key={topology.primarySessionId ?? "no-primary"} api={api} path={path + "/contact-import"} disabled={busy} />
      </div>
      <Dialog open={editor === "support" || editor === "remove"} maxWidth="xs"
        aria-label={editor === "remove" ? "Remover apoio" : "Nova sessão de apoio"}
        onClose={() => { if (!busy) edit(null); }}>
        {editor === "support" && (
          <form onSubmit={addShadow}>
            <DialogTitle>Nova sessão de apoio</DialogTitle>
            <DialogContent className="grid gap-3">
              {error && <Alert severity="error">{error}</Alert>}
              <TextField autoFocus value={title} onChange={event => setTitle(event.target.value)} label="Título da sessão" fullWidth required disabled={busy}
                slotProps={{ htmlInput: { maxLength: 80 } }} />
              <TextField select value={library} onChange={event => setLibrary(event.target.value as SessionLibrary)} label="Biblioteca do apoio" fullWidth required disabled={busy}>
                {supportLibraries.map(option => <MenuItem key={option} value={option}>{libraryLabels[option]}</MenuItem>)}
              </TextField>
            </DialogContent>
            <DialogActions>
              {cancel}
              <Action label="Adicionar sessão de apoio" tone="success" type="submit" disabled={busy || !title.trim() || !library}><Check /></Action>
            </DialogActions>
          </form>
        )}
        {editor === "remove" && removal && (
          <>
            <DialogTitle>Remover apoio</DialogTitle>
            <DialogContent>
              {error && <Alert severity="error">{error}</Alert>}
              <p>A sessão <strong>{sessionTitle(removal)}</strong> será desligada e removida deste canal.</p>
            </DialogContent>
            <DialogActions>
              {cancel}
              <Action label="Confirmar remoção" tone="danger" disabled={busy} onClick={remove}><Trash2 /></Action>
            </DialogActions>
          </>
        )}
      </Dialog>
    </section>
  );
}

export function TopologyQr({ api, path, library, connectionState, onClose }: { api: AxiosInstance; path: string; library: string; connectionState?: string | null; onClose: () => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sawPairing = useRef(false);
  useEffect(() => {
    if (connectionState === "QR_PENDING") sawPairing.current = true;
    if (sawPairing.current && connectionState === "CONNECTED") {
      sawPairing.current = false;
      toast.success(`${library} conectada.`);
      onClose();
    }
  }, [connectionState, library, onClose]);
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
      <Action label="Fechar QR" tone="info" onClick={onClose}><X/></Action>
    </div>
  );
}
