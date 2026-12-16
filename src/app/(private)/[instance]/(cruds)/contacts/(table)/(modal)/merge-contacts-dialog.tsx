"use client";

import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  TextField,
} from "@mui/material";
import { z } from "zod";
import { useWhatsappContext } from "../../../../whatsapp-context";

const contactSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  phone: z.string().nullable(),
  customerId: z.number().int().nullable(),
  isDeleted: z.boolean(),
});

const previewSchema = z.object({
  source: contactSchema,
  target: contactSchema,
  counts: z.object({
    chats: z.number().int().nonnegative(),
    messages: z.number().int().nonnegative(),
    activeChats: z.number().int().nonnegative(),
  }),
  blockers: z.array(z.string()),
  fingerprint: z.string().min(1),
});

const resultSchema = z.object({
  id: z.string().min(1),
  sourceId: z.number().int().positive(),
  targetId: z.number().int().positive(),
  chats: z.number().int().nonnegative(),
  messages: z.number().int().nonnegative(),
  mirrorStatus: z.enum(["PENDING", "SYNCED", "NOT_REQUIRED"]),
});

type Preview = z.infer<typeof previewSchema>;
type MergeResult = z.infer<typeof resultSchema>;
type Pending = "preview" | "apply";

interface MergeContactsDialogProps {
  instance: string;
  token: string;
  onClose: () => void;
  onMerged: () => void;
}

const path = "/api/whatsapp/contacts/merge";
const minReasonLength = 10;
const maxReasonLength = 500;

function requestConfig(instance: string, token: string, signal: AbortSignal) {
  return {
    signal,
    skipAuthInjection: true,
    skipAuthRefresh: true,
    headers: { Authorization: `Bearer ${token}`, "x-crm-instance": instance },
  } as const;
}

export function useContactMergeAvailability(scope: string, instance: string, token: string | null, eligible: boolean) {
  const { wppApi } = useWhatsappContext();
  const [readyScope, setReadyScope] = useState<string | null>(null);

  useEffect(() => {
    if (!token || !eligible) return;
    const controller = new AbortController();
    void wppApi.current.ax.get<{ data: { enabled: boolean } }>(
      `${path}/availability`, requestConfig(instance, token, controller.signal),
    ).then(({ data }) => {
      if (!controller.signal.aborted) setReadyScope(data?.data?.enabled === true ? scope : null);
    }).catch(() => { if (!controller.signal.aborted) setReadyScope(null); });
    return () => controller.abort();
  }, [eligible, instance, scope, token, wppApi]);

  return eligible && Boolean(token) && readyScope === scope;
}

function parseId(value: string) {
  const id = Number(value);
  return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(id) && id <= 2147483647 ? id : null;
}

function responseStatus(error: unknown) {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  return (cause as { response?: { status?: number } } | undefined)?.response?.status;
}

function ContactSummary({ title, contact }: { title: string; contact: Preview["source"] }) {
  return (
    <div className="min-w-0 rounded-md border border-[var(--ip-border-subtle)] p-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 break-words">{contact.name}</p>
      <p className="break-words text-sm text-[var(--ip-muted)]">
        Código {contact.id} · {contact.phone || "Sem telefone"} · {contact.isDeleted ? "Desativado" : "Ativo"}
      </p>
      <p className="text-sm text-[var(--ip-muted)]">
        {contact.customerId && contact.customerId > 0 ? `Cliente CRM ${contact.customerId}` : "Sem cliente vinculado"}
      </p>
    </div>
  );
}

export default function MergeContactsDialog({ instance, token, onClose, onMerged }: MergeContactsDialogProps) {
  const { wppApi } = useWhatsappContext();
  const request = useRef<AbortController | null>(null);
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MergeResult | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  const sourceId = parseId(source);
  const targetId = parseId(target);
  const sameContact = sourceId !== null && sourceId === targetId;
  const close = () => { if (pending !== "apply") onClose(); };

  function clearPreview() {
    setPreview(null);
    setConfirmed(false);
    setError(null);
  }

  async function run(operation: Pending, send: (config: ReturnType<typeof requestConfig>) => Promise<void>) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(operation);
    setError(null);
    try {
      await send(requestConfig(instance, token, controller.signal));
    } catch (failure) {
      if (controller.signal.aborted) return;
      const status = responseStatus(failure);
      if (operation === "apply") {
        clearPreview();
        setError(status === 409
          ? "Os dados mudaram. Gere uma nova prévia e confira os vínculos."
          : "A aplicação não confirmou a mescla. Gere uma nova prévia para conferir o estado dos contatos.");
      } else {
        setError(status === 404
          ? "Confira os códigos e a disponibilidade da mescla para esta empresa."
          : "Não foi possível consultar os contatos. Confira os códigos e tente novamente.");
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPending(null);
    }
  }

  function generatePreview() {
    if (!sourceId || !targetId || sameContact || request.current) return;
    clearPreview();
    void run("preview", async (config) => {
      const response = await wppApi.current.ax.post(`${path}/preview`, { sourceId, targetId }, config);
      const data = previewSchema.parse(response.data.data);
      if (data.source.id !== sourceId || data.target.id !== targetId) throw new Error("Unexpected contacts");
      if (!config.signal.aborted) setPreview(data);
    });
  }

  function mergeContacts() {
    const explanation = reason.trim();
    if (!preview || preview.blockers.length || !confirmed || explanation.length < minReasonLength) return;
    void run("apply", async (config) => {
      const { source, target, fingerprint } = preview;
      const response = await wppApi.current.ax.post(path, {
        sourceId: source.id, targetId: target.id, fingerprint, reason: explanation, confirmed: true,
      }, config);
      const data = resultSchema.parse(response.data.data);
      if (data.sourceId !== source.id || data.targetId !== target.id) throw new Error("Unexpected merger");
      if (!config.signal.aborted) {
        setResult(data);
        onMerged();
      }
    });
  }

  return (
    <Dialog open onClose={close} fullWidth maxWidth="sm" aria-labelledby="merge-contacts-title">
      <DialogTitle id="merge-contacts-title">Mesclar contatos</DialogTitle>
      <DialogContent dividers className="space-y-4">
        {result ? (
          <Alert severity={result.mirrorStatus === "PENDING" ? "info" : "success"}>
            <p className="font-medium">Contatos mesclados no cadastro {result.targetId}.</p>
            <p>{result.chats} atendimentos e {result.messages} mensagens transferidos.</p>
            <p>Protocolo {result.id}</p>
            {result.mirrorStatus === "PENDING" && <p>A atualização do histórico na Monitoria está pendente.</p>}
          </Alert>
        ) : (
          <>
            <p className="text-sm text-[var(--ip-muted)]">
              Informe o código do cadastro duplicado e o código do cadastro que receberá o histórico.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField label="Código do duplicado" size="small" value={source} disabled={pending !== null}
                slotProps={{ htmlInput: { inputMode: "numeric" } }}
                onChange={(event) => { setSource(event.target.value); clearPreview(); }} />
              <TextField label="Código do cadastro a manter" size="small" value={target} disabled={pending !== null}
                error={sameContact} helperText={sameContact ? "Escolha dois contatos diferentes." : undefined}
                slotProps={{ htmlInput: { inputMode: "numeric" } }}
                onChange={(event) => { setTarget(event.target.value); clearPreview(); }} />
            </div>

            {preview && (
              <section aria-label="Prévia da mescla" className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <ContactSummary title="Cadastro duplicado" contact={preview.source} />
                  <ContactSummary title="Cadastro a manter" contact={preview.target} />
                </div>
                <Alert severity={preview.blockers.length ? "warning" : "info"}>
                  A mescla transfere {preview.counts.chats} atendimentos e {preview.counts.messages} mensagens
                  para o cadastro {preview.target.id}. O duplicado tem {preview.counts.activeChats} atendimentos em aberto.
                </Alert>
                {preview.blockers.length ? (
                  <Alert severity="warning">
                    <p className="font-medium">Resolva os impedimentos para continuar.</p>
                    <ul className="mt-1 list-disc pl-5">
                      {preview.blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}
                    </ul>
                  </Alert>
                ) : (
                  <>
                    <TextField
                      label="Como você confirmou a identidade?"
                      helperText="Registre em pelo menos 10 caracteres como você conferiu a identidade. Use a referência da evidência."
                      fullWidth multiline minRows={2} value={reason} disabled={pending === "apply"}
                      slotProps={{ htmlInput: { maxLength: maxReasonLength } }}
                      onChange={(event) => setReason(event.target.value)}
                    />
                    <FormControlLabel
                      control={<Checkbox checked={confirmed} disabled={pending === "apply"}
                        onChange={(event) => setConfirmed(event.target.checked)} />}
                      label="Confirmei que os dois cadastros pertencem ao mesmo contato."
                    />
                  </>
                )}
              </section>
            )}
            {error && <Alert severity="error">{error}</Alert>}
          </>
        )}
      </DialogContent>
      <DialogActions>
        {result ? <Button variant="contained" onClick={onClose}>Concluir</Button> : (
          <>
            <Button onClick={close} disabled={pending === "apply"}>Cancelar</Button>
            <Button onClick={generatePreview} variant={preview ? "outlined" : "contained"}
              disabled={!sourceId || !targetId || sameContact || pending !== null}>
              {pending === "preview" ? <><CircularProgress size={16} sx={{ mr: 1 }} />Consultando…</> : "Gerar prévia"}
            </Button>
            {preview && (
              <Button onClick={mergeContacts} variant="contained"
                disabled={pending !== null || preview.blockers.length > 0 || !confirmed || reason.trim().length < minReasonLength}>
                {pending === "apply" ? <><CircularProgress size={16} sx={{ mr: 1 }} />Mesclando…</> : "Confirmar mescla"}
              </Button>
            )}
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
