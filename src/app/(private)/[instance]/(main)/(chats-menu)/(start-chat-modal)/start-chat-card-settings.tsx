"use client";

import { useAuthContext } from "@/app/auth-context";
import ApiClient from "@/lib/sdk-local/api-client";
import { crmMutationConfig } from "@/lib/sdk-local/crm-request-context";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon } from "@/lib/ui-system/icons";
import {
  Box,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";
import { LockKeyhole, Settings } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { START_CHAT_MODELS, type StartChatCardModel } from "./start-chat-card.types";

type Policy = { model: StartChatCardModel | null; allowPersonal: boolean | null };
type Management = {
  instance: Policy;
  sectors: Array<Policy & { id: number; name: string }>;
};
interface Snapshot {
  model: StartChatCardModel;
  defaultModel: StartChatCardModel;
  allowPersonal: boolean;
  preference: StartChatCardModel | null;
  management?: Management;
}
type Change =
  | { scope: "USER"; value: StartChatCardModel | null; previous: StartChatCardModel | null }
  | { scope: "INSTANCE" | "SECTOR"; sectorId?: number; previous: Policy; value: Policy };

const client = new ApiClient(process.env.NEXT_PUBLIC_WHATSAPP_URL || "http://localhost:8005");
const path = "/api/whatsapp/parameter-settings/start-chat-cards";
const modelOptions = Object.entries(START_CHAT_MODELS).map(([key, label]) => (
  <MenuItem value={key} key={key}>
    {label}
  </MenuItem>
));
const iconSx = {
  "&&&&": {
    width: 32,
    height: 32,
    minWidth: 32,
    minHeight: 32,
    padding: "6px",
    "@media (pointer: coarse)": { width: 44, height: 44, minWidth: 44, minHeight: 44 },
  },
};

export function useStartChatCardSettings() {
  const { instance, token, user, impersonating } = useAuthContext();
  const scope = JSON.stringify([instance, user?.CODIGO, user?.SETOR, impersonating]);
  const [result, setResult] = useState<{ scope: string; snapshot: Snapshot | null }>();
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const current = useRef<AbortController | null>(null);
  const writing = useRef(false);
  const snapshot = result?.scope === scope ? result.snapshot : undefined;
  const ready = Boolean(token && user?.CODIGO && instance);

  useEffect(() => {
    if (!ready || !token) return;
    const controller = new AbortController();
    const { signal } = controller;
    current.current = controller;
    writing.current = false;
    setSaving(false);
    void client.ax
      .get<{ data: Snapshot }>(path, {
        ...crmMutationConfig({ instance, token }),
        timeout: 10_000,
        signal,
      })
      .then(({ data }) => {
        if (!signal.aborted) setResult({ scope, snapshot: data.data });
      })
      .catch(() => {
        if (!signal.aborted) setResult({ scope, snapshot: null });
      });
    return () => controller.abort();
  }, [scope, instance, ready, token, attempt]);

  const reload = () => {
    setResult(undefined);
    setAttempt((n) => n + 1);
  };

  const save = async (change: Change) => {
    const signal = current.current?.signal;
    if (!snapshot || impersonating || !token || !signal || signal.aborted || writing.current)
      return false;
    writing.current = true;
    setSaving(true);
    try {
      const { data } = await client.ax.patch<{ data: Snapshot }>(path, change, {
        ...crmMutationConfig({ instance, token }),
        signal,
      });
      if (signal.aborted) return false;
      setResult({ scope, snapshot: data.data });
      return true;
    } catch (error) {
      if (!signal.aborted) {
        toast.error(error instanceof Error ? error.message : "Não foi possível salvar o modelo.");
        // The policy or preference may have changed since the dialog opened.
        reload();
      }
      return false;
    } finally {
      if (!signal.aborted) {
        writing.current = false;
        setSaving(false);
      }
    }
  };

  return {
    model: snapshot?.model ?? "team",
    loading: ready && snapshot === undefined,
    saving,
    snapshot,
    readOnly: impersonating,
    reload,
    save,
  };
}

type Settings = ReturnType<typeof useStartChatCardSettings>;

export function StartChatCardSettings({
  settings,
  disabled,
}: {
  settings: Settings;
  disabled?: boolean;
}) {
  const { snapshot, saving, loading, readOnly } = settings;
  const [open, setOpen] = useState(false);
  if (loading || snapshot === undefined) return null;
  if (!snapshot)
    return (
      <OperationalIconButton
        label="Recarregar modelos de card"
        onClick={settings.reload}
        disabled={disabled}
        sx={iconSx}
      >
        <UiIcon name="refresh" />
      </OperationalIconButton>
    );

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0, maxWidth: "100%" }}>
      {snapshot.allowPersonal ? (
        <TextField
          select
          label="Meu modelo"
          size="small"
          disabled={disabled || saving || readOnly}
          value={snapshot.preference ?? "default"}
          onChange={(event) =>
            void settings.save({
              scope: "USER",
              previous: snapshot.preference,
              value:
                event.target.value === "default"
                  ? null
                  : (event.target.value as StartChatCardModel),
            })
          }
          sx={{ minWidth: 0, width: 218, "& .MuiSelect-select": { fontSize: 13 } }}
        >
          <MenuItem value="default">Padrão · {START_CHAT_MODELS[snapshot.defaultModel]}</MenuItem>
          {modelOptions}
        </TextField>
      ) : (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: "flex", alignItems: "center", gap: 0.5 }}
        >
          <UiIcon icon={LockKeyhole} scale="metadata" />
          Padrão · {START_CHAT_MODELS[snapshot.defaultModel]}
        </Typography>
      )}
      {snapshot.management && !readOnly && (
        <>
          <OperationalIconButton
            label="Configurar modelos de card"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            disabled={disabled || saving}
            sx={iconSx}
          >
            <UiIcon icon={Settings} />
          </OperationalIconButton>
          {open && (
            <CardPolicyDialog
              management={snapshot.management}
              settings={settings}
              onClose={() => setOpen(false)}
            />
          )}
        </>
      )}
    </Box>
  );
}

function CardPolicyDialog({
  management,
  settings,
  onClose,
}: {
  management: Management;
  settings: Settings;
  onClose: () => void;
}) {
  const [sectorId, setSectorId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Policy | null>(null);
  const { instance, sectors } = management;
  const stored = sectorId === null ? instance : sectors.find((sector) => sector.id === sectorId);
  const previous = { model: stored?.model ?? null, allowPersonal: stored?.allowPersonal ?? null };
  const policy = draft ?? previous;
  const dirty = policy.model !== previous.model || policy.allowPersonal !== previous.allowPersonal;
  const inherited = sectorId === null ? "Padrão inicial" : "Herdar da empresa";
  const inheritedModel = (sectorId !== null && instance.model) || "team";
  const inheritedPermission = sectorId !== null && instance.allowPersonal;
  const { saving } = settings;

  const submit = async () => {
    if (!stored || !dirty || saving) return;
    const ok = await settings.save({
      ...(sectorId === null
        ? { scope: "INSTANCE" as const }
        : { scope: "SECTOR" as const, sectorId }),
      previous,
      value: policy,
    });
    if (ok) {
      toast.success("Configuração dos cards salva.");
      onClose();
    }
  };

  return (
    <Dialog
      open
      fullWidth
      maxWidth="xs"
      aria-labelledby="start-chat-policy-title"
      onClose={(_, reason) => {
        if (!saving && reason !== "backdropClick") onClose();
      }}
    >
      <DialogTitle id="start-chat-policy-title">Modelos de card</DialogTitle>
      <DialogContent>
        <Box sx={{ display: "grid", gap: 2, pt: 1 }}>
          <TextField
            select
            label="Aplicar a"
            size="small"
            value={sectorId ?? "company"}
            disabled={saving || dirty}
            helperText={
              dirty
                ? "Salve ou cancele antes de mudar o destino."
                : "Cada setor herda o que a empresa definir, salvo exceções."
            }
            onChange={(event) => {
              setSectorId(event.target.value === "company" ? null : Number(event.target.value));
              setDraft(null);
            }}
          >
            <MenuItem value="company">Toda a empresa</MenuItem>
            {sectors.map((sector) => (
              <MenuItem key={sector.id} value={sector.id}>
                Setor · {sector.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Modelo padrão"
            size="small"
            value={policy.model ?? "default"}
            disabled={saving}
            onChange={(event) =>
              setDraft({
                ...policy,
                model:
                  event.target.value === "default"
                    ? null
                    : (event.target.value as StartChatCardModel),
              })
            }
          >
            <MenuItem value="default">
              {inherited} · {START_CHAT_MODELS[inheritedModel]}
            </MenuItem>
            {modelOptions}
          </TextField>
          <TextField
            select
            label="Preferência individual"
            size="small"
            value={String(policy.allowPersonal)}
            disabled={saving}
            helperText="O bloqueio guarda a escolha de cada operador. Ao liberar novamente, o modelo escolhido volta a valer."
            onChange={(event) =>
              setDraft({
                ...policy,
                allowPersonal: event.target.value === "null" ? null : event.target.value === "true",
              })
            }
          >
            <MenuItem value="null">
              {inherited} · {inheritedPermission ? "Permitir" : "Bloquear"}
            </MenuItem>
            <MenuItem value="true">Permitir</MenuItem>
            <MenuItem value="false">Bloquear</MenuItem>
          </TextField>
        </Box>
      </DialogContent>
      <DialogActions>
        <OperationalIconButton label="Cancelar" onClick={onClose} disabled={saving} sx={iconSx}>
          <UiIcon name="close" />
        </OperationalIconButton>
        <OperationalIconButton
          label="Salvar configuração dos cards"
          tone="success"
          disabled={saving || !dirty || !stored}
          onClick={() => void submit()}
          sx={iconSx}
        >
          {saving ? <CircularProgress size={16} /> : <UiIcon name="finish" />}
        </OperationalIconButton>
      </DialogActions>
    </Dialog>
  );
}
