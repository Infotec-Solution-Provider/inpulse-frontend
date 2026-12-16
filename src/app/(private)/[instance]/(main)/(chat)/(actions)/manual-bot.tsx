import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "@mui/material";
import { toast } from "react-toastify";
import { triageApi, type ManualChoice } from "@/lib/services/triage.service";

export function useManualBot(
  token: string | null | undefined,
  channelId: number | null,
  chatId: number | undefined,
  context: string,
) {
  const [option, setOption] = useState<{ key: string; bots: ManualChoice[]; token: string } | null>(
    null,
  );
  const [selected, select] = useState<string | null>(null);
  const key = channelId + "/" + chatId + "/" + context;
  const requests = useRef(new Map<number, string>());
  useEffect(() => {
    setOption(null);
    select(null);
    requests.current.clear();
    if (!token || !chatId || !channelId) return;
    const ctl = new AbortController();
    void triageApi(token, ctl.signal)
      .manualOption(channelId, chatId)
      .then((info) => {
        if (!ctl.signal.aborted && info.available && info.bots?.length)
          setOption({ key, bots: info.bots, token });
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
        select(key);
      }
    },
    dialog: current && selected === key && channelId && chatId && (
      <ManualBotDialog
        key={key}
        token={current.token}
        chatId={chatId}
        channelId={channelId}
        requestFor={(id) => {
          const request = requests.current.get(id) ?? crypto.randomUUID();
          requests.current.set(id, request);
          return request;
        }}
        bots={current.bots}
        onClose={() => select(null)}
        onStarted={() => {
          select(null);
          setOption(null);
          requests.current.clear();
        }}
      />
    ),
  };
}

function ManualBotDialog({
  token,
  chatId,
  channelId,
  requestFor,
  bots,
  onClose,
  onStarted,
}: {
  token: string;
  chatId: number;
  channelId: number;
  requestFor: (id: number) => string;
  bots: ManualChoice[];
  onClose: () => void;
  onStarted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [botId, selectBot] = useState(bots.length === 1 ? bots[0].botId : 0);
  const bot = bots.find((b) => b.botId === botId);
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function start() {
    if (pending.current || !bot) return;
    const ctl = new AbortController();
    pending.current = ctl;
    setBusy(true);
    setError("");
    try {
      const result = await triageApi(token, ctl.signal).startManual(
        channelId,
        chatId,
        bot.botId,
        requestFor(bot.botId),
      );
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
        {bots.length > 1 && (
          <TextField
            select
            fullWidth
            label="Bot para iniciar"
            slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
            value={botId || ""}
            disabled={busy}
            onChange={(e) => {
              selectBot(Number(e.target.value));
              setError("");
            }}
          >
            <option value="">Selecione um bot</option>
            {bots.map((b) => (
              <option key={b.botId} value={b.botId}>
                {b.name} · v{b.version}
              </option>
            ))}
          </TextField>
        )}
        {bot && (
          <p>
            O bot <strong>{bot.name}</strong> assumirá este atendimento e poderá enviar mensagens ao
            cliente.
          </p>
        )}
        {error && <Alert severity="error">{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={onClose}>
          Cancelar
        </Button>
        <Button variant="contained" disabled={busy || !bot} onClick={() => void start()}>
          {busy ? "Iniciando…" : "Iniciar bot"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
