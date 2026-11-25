import { useEffect, useRef, useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { toast } from "react-toastify";
import { triageApi } from "@/lib/services/triage.service";

export function useManualBot(
  token: string | null | undefined,
  channelId: number | null,
  chatId: number | undefined,
  context: string,
) {
  const [option, setOption] = useState<{ key: string; name: string; token: string } | null>(null);
  const [selected, select] = useState<string | null>(null);
  const key = channelId + "/" + chatId + "/" + context;
  const requestId = useRef<string | null>(null);
  useEffect(() => {
    setOption(null);
    select(null);
    requestId.current = null;
    if (!token || !chatId || !channelId) return;
    const ctl = new AbortController();
    void triageApi(token, ctl.signal)
      .manualOption(channelId, chatId)
      .then((info) => {
        if (!ctl.signal.aborted && info.available && info.name)
          setOption({ key, name: info.name, token });
      })
      .catch(() => {
        if (!ctl.signal.aborted) setOption(null);
      });
    return () => ctl.abort();
  }, [token, chatId, channelId, key]);
  const current =
    option?.key === key && token === option.token && channelId && chatId ? option : null;
  return {
    available: Boolean(current),
    open: () => {
      if (current) {
        requestId.current ??= crypto.randomUUID();
        select(key);
      }
    },
    dialog: current && selected === key && channelId && chatId && requestId.current && (
      <ManualBotDialog
        key={key}
        token={current.token}
        chatId={chatId}
        channelId={channelId}
        requestId={requestId.current}
        name={current.name}
        onClose={() => select(null)}
        onStarted={() => {
          select(null);
          setOption(null);
          requestId.current = null;
        }}
      />
    ),
  };
}

function ManualBotDialog({
  token,
  chatId,
  channelId,
  requestId,
  name,
  onClose,
  onStarted,
}: {
  token: string;
  chatId: number;
  channelId: number;
  requestId: string;
  name: string;
  onClose: () => void;
  onStarted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function start() {
    if (pending.current) return;
    const ctl = new AbortController();
    pending.current = ctl;
    setBusy(true);
    setError("");
    try {
      const result = await triageApi(token, ctl.signal).startManual(channelId, chatId, requestId);
      if (!ctl.signal.aborted) {
        toast.success(
          result.started ? "Bot iniciado nesta conversa." : "Solicitação de início já processada.",
        );
        onStarted();
      }
    } catch (e) {
      if (!ctl.signal.aborted) {
        const cause = e instanceof Error && e.cause ? e.cause : e;
        const status = (cause as { response?: { status?: number } })?.response?.status;
        setError(
          status === 409
            ? "O bot já está em atendimento ou esta conversa deixou de estar disponível."
            : status === 401 || status === 403
              ? "Seu acesso a este canal mudou."
              : "Falha ao confirmar o início do bot. Você pode repetir a solicitação.",
        );
      }
    } finally {
      if (!ctl.signal.aborted) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <Dialog
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      aria-labelledby="manual-bot-title"
      fullWidth
      maxWidth="xs"
    >
      <DialogTitle id="manual-bot-title">Iniciar bot nesta conversa?</DialogTitle>
      <DialogContent>
        <p>
          O bot <strong>{name}</strong> assumirá este atendimento e poderá enviar mensagens ao
          cliente.
        </p>
        {error && <Alert severity="error">{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={onClose}>
          Cancelar
        </Button>
        <Button variant="contained" disabled={busy} onClick={() => void start()}>
          {busy ? "Iniciando…" : "Iniciar bot"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
