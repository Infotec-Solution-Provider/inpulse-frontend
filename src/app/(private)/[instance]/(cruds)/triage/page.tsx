"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, LinearProgress } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { CrmPage } from "@/lib/ui-system";
import { triageApi, type Detail, type TriageContext } from "@/lib/services/triage.service";
import { Editor } from "./editor";
import s from "./triage.module.css";

export default function TriagePage() {
  const { token, instance, user } = useAuthContext(),
    { loaded, parameters } = useWhatsappContext();
  if (!loaded) return <LinearProgress aria-label="Carregando permissões" />;
  if (!token || !user || !isFeatureEnabled(parameters, FEATURE_FLAGS.triage))
    return <Alert severity="info">Bots de atendimento indisponíveis nesta empresa.</Alert>;
  return (
    <CrmPage
      title="Bots de atendimento"
      description="Configure a conversa do bot de cada número de WhatsApp. Os acionamentos são definidos em Fluxos de mensagens."
    >
      <Channels key={`${instance}:${user.CODIGO}`} token={token} />
    </CrmPage>
  );
}
function Channels({ token }: { token: string }) {
  const api = useMemo(() => triageApi(token), [token]);
  const [ctx, setCtx] = useState<TriageContext | null>(null),
    [id, setId] = useState<number | null>(null),
    [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState(""),
    [load, setLoad] = useState(0),
    [switching, setSwitching] = useState(false);
  const pending = useRef<(() => Promise<Detail>) | null>(null);
  const bindFlush = useCallback((f: (() => Promise<Detail>) | null) => {
    pending.current = f;
  }, []);
  useEffect(() => {
    let alive = true;
    setError("");
    api
      .context()
      .then((c) => {
        if (alive) {
          setCtx(c);
          setId((old) =>
            c.channels.some((x) => x.id === old) ? old : (c.channels[0]?.id ?? null),
          );
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [api, load]);
  useEffect(() => {
    let alive = true;
    setDetail(null);
    if (id !== null)
      api
        .detail(id)
        .then((d) => {
          if (alive) setDetail(d);
        })
        .catch((e) => {
          if (alive) setError(e.message);
        });
    return () => {
      alive = false;
    };
  }, [api, id, load]);
  async function switchChannel(next: number) {
    setSwitching(true);
    try {
      if (pending.current) await pending.current();
      setError("");
      setId(next);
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
          {error} <button onClick={() => setLoad((n) => n + 1)}>Recarregar</button>
        </div>
      )}
      {ctx && ctx.channels.length > 0 && (
        <div className={s.top}>
          <label>
            Canal de WhatsApp
            <select
              disabled={switching}
              value={id ?? ""}
              onFocus={() => {
                void api
                  .context()
                  .then(setCtx)
                  .catch(() => {});
              }}
              onChange={(e) => void switchChannel(Number(e.target.value))}
            >
              {ctx.channels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.phone ? ` · ${c.phone}` : ""} ·{" "}
                  {c.activeVersionNumber
                    ? `v${c.activeVersionNumber} ${c.paused ? "pausada" : "ativa"}`
                    : "Sem bot ativo"}
                  {c.hasDraft ? " · Rascunho" : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {ctx && !ctx.channels.length ? (
        <p>Nenhum canal disponível. O administrador pode delegar acesso a este usuário.</p>
      ) : detail && ctx && detail.channelId === id ? (
        <Editor key={id} api={api} initial={detail} isAdmin={ctx.isAdmin} bindFlush={bindFlush} />
      ) : (
        !error && <LinearProgress aria-label="Carregando canais e rascunho" />
      )}
    </div>
  );
}
