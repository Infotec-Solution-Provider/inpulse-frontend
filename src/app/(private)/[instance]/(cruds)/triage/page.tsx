"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, LinearProgress } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { CrmPage } from "@/lib/ui-system";
import {
  triageApi,
  type Detail,
  type ChannelBots,
  type TriageApi,
  type TriageContext,
} from "@/lib/services/triage.service";
import { Editor } from "./editor";
import { Operators } from "./operators";
import { ActivityPanel } from "./activity";
import s from "./triage.module.css";

type Flush = () => Promise<Detail>;
export default function TriagePage() {
  const { token, instance, user } = useAuthContext(),
    { loaded, parameters } = useWhatsappContext();
  if (!loaded) return <LinearProgress aria-label="Carregando permissões" />;
  if (!token || !user || !isFeatureEnabled(parameters, FEATURE_FLAGS.triage))
    return <Alert severity="info">Bots de atendimento indisponíveis nesta empresa.</Alert>;
  return (
    <CrmPage
      title="Bots de atendimento"
      description="Crie e publique bots para cada número de WhatsApp. Em Fluxos de mensagens, escolha qual bot iniciar em cada situação."
    >
      <Channels key={instance + ":" + user.CODIGO} token={token} />
    </CrmPage>
  );
}
function Channels({ token }: { token: string }) {
  const api = useMemo(() => triageApi(token), [token]);
  const [ctx, setCtx] = useState<TriageContext | null>(null);
  const [channel, setChannel] = useState<number | null>(null);
  const [error, setError] = useState(""),
    [reload, retry] = useState(0);
  const [switching, setSwitching] = useState(false),
    [locked, setLocked] = useState(false);
  const pending = useRef<Flush | null>(null);
  const bindFlush = useCallback((fn: Flush | null) => {
    pending.current = fn;
  }, []);
  useEffect(() => {
    let active = true;
    setError("");
    api
      .context()
      .then((value) => {
        if (active) {
          setCtx(value);
          setChannel((current) =>
            value.channels.some((c) => c.id === current)
              ? current
              : (value.channels[0]?.id ?? null),
          );
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [api, reload]);
  async function switchChannel(next: number) {
    if (locked || switching || next === channel) return;
    setSwitching(true);
    try {
      await pending.current?.();
      setChannel(next);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSwitching(false);
    }
  }
  return (
    <div className={s.workspace}>
      {error && (
        <div role="alert" className={s.error}>
          {error} {!ctx && <button onClick={() => retry((n) => n + 1)}>Recarregar</button>}
        </div>
      )}
      {!ctx && !error && <LinearProgress aria-label="Carregando canais" />}
      {ctx &&
        (ctx.channels.length ? (
          <>
            <div className={s.top}>
              <label>
                Canal de WhatsApp
                <select
                  value={channel ?? ""}
                  disabled={locked || switching}
                  onChange={(e) => void switchChannel(Number(e.target.value))}
                >
                  {ctx.channels.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.phone ? " · " + c.phone : ""}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {channel && (
              <fieldset disabled={switching} className={s.libraryBody}>
                <BotLibrary
                  key={channel}
                  api={api}
                  channel={channel}
                  isAdmin={ctx.isAdmin}
                  bindFlush={bindFlush}
                  lockChannel={setLocked}
                />
              </fieldset>
            )}
          </>
        ) : (
          <p>Nenhum canal disponível. O administrador pode delegar acesso a este usuário.</p>
        ))}
    </div>
  );
}
function BotLibrary({
  api,
  channel,
  isAdmin,
  bindFlush,
  lockChannel,
}: {
  api: TriageApi;
  channel: number;
  isAdmin: boolean;
  bindFlush: (fn: Flush | null) => void;
  lockChannel: (locked: boolean) => void;
}) {
  const [catalog, setCatalog] = useState<ChannelBots | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [reload, retry] = useState(0),
    [error, setError] = useState("");
  const [creating, create] = useState(false),
    [name, setName] = useState("");
  const [busy, setBusy] = useState(false),
    [editorBusy, lockEditor] = useState(false);
  const [panel, setPanel] = useState<"activity" | "access" | null>(null);
  const mounted = useRef(false),
    inFlight = useRef(false),
    flush = useRef<Flush | null>(null);
  const bind = useCallback(
    (fn: Flush | null) => {
      flush.current = fn;
      bindFlush(fn);
    },
    [bindFlush],
  );
  const remember = useCallback(
    (d: Detail) => {
      if (d.channelId !== channel) return;
      setCatalog((current) => {
        if (!current) return current;
        const item = {
          id: d.botId,
          name: d.name,
          activeVersionId: d.activeVersionId,
          paused: d.paused,
          revision: d.revision,
        };
        const exists = current.bots.some((b) => b.id === d.botId);
        return {
          ...current,
          bots: exists
            ? current.bots.map((b) => (b.id === d.botId ? item : b))
            : [...current.bots, item],
        };
      });
    },
    [channel],
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    lockChannel(busy || editorBusy || creating);
    return () => lockChannel(false);
  }, [lockChannel, busy, editorBusy, creating]);
  useEffect(() => {
    let active = true;
    setError("");
    api
      .bots(channel)
      .then(async (library) => {
        if (!active) return;
        setCatalog(library);
        const first = library.bots.find((b) => b.id === library.defaultBotId) ?? library.bots[0];
        if (first) {
          const selected = await api.detail(channel, first.id);
          if (active && selected.botId === first.id && selected.channelId === channel)
            setDetail(selected);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [api, channel, reload]);
  async function changeBot(action: () => Promise<Detail>) {
    if (inFlight.current || editorBusy) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await flush.current?.();
      const next = await action();
      if (!mounted.current || next.channelId !== channel) return;
      remember(next);
      setDetail(next);
      create(false);
      setName("");
    } catch (e) {
      if (mounted.current) setError((e as Error).message);
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <div className={s.workspace}>
      <section className={s.fields} aria-label="Biblioteca de bots">
        <div className={s.sectionTitle}>
          <h2>Biblioteca do canal</h2>
          <div className={s.actions}>
            <button
              aria-expanded={panel === "activity"}
              onClick={() => setPanel(panel === "activity" ? null : "activity")}
            >
              Atividade do canal
            </button>
            {isAdmin && (
              <button
                aria-expanded={panel === "access"}
                onClick={() => setPanel(panel === "access" ? null : "access")}
              >
                Acessos do canal
              </button>
            )}
          </div>
        </div>
        {panel === "activity" && <ActivityPanel api={api} id={channel} />}
        {isAdmin && panel === "access" && <Operators api={api} id={channel} />}
        {catalog && (
          <div className={s.top}>
            {catalog.bots.length ? (
              <label>
                Bot do canal
                <select
                  value={detail?.botId ?? ""}
                  disabled={busy || editorBusy || creating || (!detail && !error)}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    void changeBot(() => api.detail(channel, id));
                  }}
                >
                  {!detail && <option value="">Carregando bot…</option>}
                  {catalog.bots.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ·{" "}
                      {b.activeVersionId == null ? "Rascunho" : b.paused ? "Pausado" : "Publicado"}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p>Crie o primeiro bot deste canal.</p>
            )}
            {!creating && (
              <button
                className={s.primary}
                disabled={busy || editorBusy || (!detail && !error && !!catalog.bots.length)}
                onClick={() => {
                  create(true);
                  setName("");
                  setError("");
                }}
              >
                Criar bot
              </button>
            )}
          </div>
        )}
        {creating && (
          <form
            className={s.top}
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) void changeBot(() => api.createBot(channel, name.trim()));
            }}
          >
            <label>
              Nome do novo bot
              <input
                autoFocus
                maxLength={120}
                required
                disabled={busy}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div className={s.actions}>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  create(false);
                  setName("");
                }}
              >
                Cancelar
              </button>
              <button type="submit" className={s.primary} disabled={!name.trim() || busy}>
                Criar rascunho
              </button>
            </div>
          </form>
        )}
      </section>
      {error && (
        <div className={s.error} role="alert">
          {error}{" "}
          {!detail && !creating && <button onClick={() => retry((n) => n + 1)}>Recarregar</button>}
        </div>
      )}
      {(!catalog || (!detail && !!catalog.bots.length) || busy) && !error && (
        <LinearProgress aria-label="Carregando biblioteca e rascunho" />
      )}
      {detail && (
        <fieldset className={s.libraryBody} disabled={busy || creating}>
          <Editor
            key={detail.botId}
            api={api}
            initial={detail}
            onLock={lockEditor}
            onChange={remember}
            bindFlush={bind}
          />
        </fieldset>
      )}
    </div>
  );
}
