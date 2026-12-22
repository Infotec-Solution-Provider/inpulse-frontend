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
  Menu,
  MenuItem,
  Switch,
  Typography,
} from "@mui/material";
import {
  ArrowRight,
  Building2,
  LockKeyhole,
  PanelsTopLeft,
  RotateCcw,
  Settings,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { START_CHAT_MODELS, type StartChatCardModel } from "./start-chat-card.types";
import StartChatCardPreview from "./start-chat-card-preview";
import styles from "./start-chat-card-settings.module.css";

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
type Target = "company" | "personal" | number;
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
  const [target, setTarget] = useState<Target | null>(null);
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
        <div className={styles.personalPicker}>
          <span>Meu modelo</span>
          <button
            className={styles.personal}
            type="button"
            aria-label="Meu modelo"
            aria-haspopup="dialog"
            disabled={disabled || saving || readOnly}
            onClick={() => setTarget("personal")}
          >
            <UiIcon name="cards" scale="metadata" />
            {snapshot.preference
              ? START_CHAT_MODELS[snapshot.preference]
              : "Padrão · " + START_CHAT_MODELS[snapshot.defaultModel]}
          </button>
        </div>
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
        <OperationalIconButton
          label="Configurar modelos de card"
          aria-haspopup="dialog"
          onClick={() => setTarget("company")}
          disabled={disabled || saving}
          sx={iconSx}
        >
          <UiIcon icon={Settings} />
        </OperationalIconButton>
      )}
      {target !== null && !readOnly && (
        <CardPolicyDialog
          snapshot={snapshot}
          settings={settings}
          target={target}
          onTarget={setTarget}
          onClose={() => setTarget(null)}
        />
      )}
    </Box>
  );
}

interface DialogProps {
  snapshot: Snapshot;
  settings: Settings;
  target: Target;
  onTarget: (target: Target) => void;
  onClose: () => void;
}

function CardPolicyDialog({ snapshot, settings, target, onTarget, onClose }: DialogProps) {
  const [draft, setDraft] = useState<Policy | null>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { management } = snapshot;
  const { saving } = settings;
  const personal = target === "personal";
  const sector = management?.sectors.find((s) => s.id === target);
  const stored = target === "company" ? management?.instance : sector;
  const previous: Policy = personal
    ? { model: snapshot.preference, allowPersonal: null }
    : { model: stored?.model ?? null, allowPersonal: stored?.allowPersonal ?? null };
  const policy = draft ?? previous;
  const dirty = policy.model !== previous.model || policy.allowPersonal !== previous.allowPersonal;
  const inheritedModel = personal
    ? snapshot.defaultModel
    : sector
      ? (management?.instance.model ?? "team")
      : "team";
  const inheritedPermission = sector ? (management?.instance.allowPersonal ?? false) : false;
  const permission = policy.allowPersonal ?? inheritedPermission;
  const current = previous.model ?? inheritedModel;
  const preview = policy.model ?? inheritedModel;
  const inheritLabel = personal ? "Usar padrão" : sector ? "Herdar da empresa" : "Padrão inicial";
  const permissionOnly = dirty && previous.model === policy.model;
  const choiceLabel = (value: boolean | null) =>
    (value ?? inheritedPermission) ? "Escolha liberada" : "Escolha bloqueada";
  const canSave = (personal ? snapshot.allowPersonal : !!stored) && dirty && !saving;

  const switchTarget = (next: Target) => {
    if (saving || dirty) return;
    setAnchor(null);
    setDraft(null);
    onTarget(next);
  };

  const submit = async () => {
    if (!canSave) return;
    const saved = await settings.save(
      personal
        ? { scope: "USER", previous: previous.model, value: policy.model }
        : {
            ...(typeof target === "number"
              ? { scope: "SECTOR" as const, sectorId: target }
              : { scope: "INSTANCE" as const }),
            previous,
            value: policy,
          },
    );
    if (saved) {
      toast.success(personal ? "Preferência de card salva." : "Configuração dos cards salva.");
    }
    onClose();
  };

  return (
    <Dialog
      open
      fullWidth
      maxWidth="md"
      aria-labelledby="start-chat-policy-title"
      slotProps={{ paper: { className: styles.dialog } }}
      onClose={(_, reason) => {
        if (!saving && reason !== "backdropClick") onClose();
      }}
    >
      <div className={styles.heading}>
        <DialogTitle id="start-chat-policy-title" className={styles.title}>
          <UiIcon icon={PanelsTopLeft} scale="toolbar" />
          Modelos de card
        </DialogTitle>
        {management && (
          <span className={styles.scopes} role="group" aria-label="Aplicar a">
            <button
              type="button"
              aria-pressed={target === "company"}
              disabled={dirty || saving}
              onClick={() => switchTarget("company")}
            >
              <UiIcon icon={Building2} scale="metadata" />
              Empresa
            </button>
            {management.sectors.length > 0 && (
              <button
                type="button"
                aria-pressed={!!sector}
                aria-label="Escolher setor"
                aria-haspopup="menu"
                aria-expanded={Boolean(anchor)}
                disabled={dirty || saving}
                onClick={(e) => setAnchor(e.currentTarget)}
              >
                <UiIcon icon={Users} scale="metadata" />
                <span>{sector ? "Setor · " + sector.name : "Setor"}</span>
                <UiIcon name="chevronDown" scale="metadata" />
              </button>
            )}
            {snapshot.allowPersonal && (
              <button
                type="button"
                aria-pressed={personal}
                disabled={dirty || saving}
                onClick={() => switchTarget("personal")}
              >
                <UiIcon name="operator" scale="metadata" />
                Meu modelo
              </button>
            )}
          </span>
        )}
      </div>
      {management && (
        <Menu
          anchorEl={anchor}
          open={Boolean(anchor)}
          onClose={() => setAnchor(null)}
          slotProps={{ list: { "aria-label": "Setores" } }}
        >
          {management.sectors.map((s) => (
            <MenuItem
              key={s.id}
              selected={s.id === target}
              onClick={() => switchTarget(s.id)}
              sx={{ whiteSpace: "normal", overflowWrap: "anywhere" }}
            >
              {s.name}
            </MenuItem>
          ))}
        </Menu>
      )}
      <DialogContent className={styles.content}>
        <StartChatCardPreview
          model={preview}
          current={current}
          disabled={saving}
          onSelect={(model) => setDraft({ ...policy, model })}
        />
        <div className={styles.options}>
          <button
            type="button"
            className={styles.inherit}
            aria-pressed={policy.model === null}
            disabled={saving}
            onClick={() => setDraft({ ...policy, model: null })}
          >
            {policy.model === null ? (
              <UiIcon name="finish" scale="metadata" />
            ) : (
              <UiIcon icon={RotateCcw} scale="metadata" />
            )}
            {inheritLabel}
          </button>
          {personal ? (
            <span>Padrão · {START_CHAT_MODELS[inheritedModel]}</span>
          ) : (
            <div className={styles.permission}>
              <label>
                <Switch
                  size="small"
                  checked={permission}
                  disabled={saving}
                  onChange={(_, checked) => setDraft({ ...policy, allowPersonal: checked })}
                />
                Permitir escolha individual
              </label>
              {policy.allowPersonal === null ? (
                sector && <span>Herdada da empresa</span>
              ) : (
                <OperationalIconButton
                  label={sector ? "Herdar permissão da empresa" : "Restaurar permissão inicial"}
                  disabled={saving}
                  onClick={() => setDraft({ ...policy, allowPersonal: null })}
                  sx={iconSx}
                >
                  <UiIcon icon={RotateCcw} scale="metadata" />
                </OperationalIconButton>
              )}
            </div>
          )}
        </div>
        {!personal && !permission && (
          <p className={styles.hint}>
            Ao liberar novamente, cada operador recupera a escolha anterior.
          </p>
        )}
      </DialogContent>
      <DialogActions className={styles.footer}>
        <div className={styles.summary} aria-live="polite">
          <span>
            Em uso
            <strong>
              {permissionOnly ? choiceLabel(previous.allowPersonal) : START_CHAT_MODELS[current]}
            </strong>
          </span>
          {dirty && (
            <>
              <UiIcon icon={ArrowRight} scale="metadata" />
              <span>
                Prévia
                <strong>
                  {permissionOnly ? choiceLabel(policy.allowPersonal) : START_CHAT_MODELS[preview]}
                </strong>
              </span>
            </>
          )}
        </div>
        <OperationalIconButton label="Cancelar" onClick={onClose} disabled={saving} sx={iconSx}>
          <UiIcon name="close" />
        </OperationalIconButton>
        <OperationalIconButton
          label="Salvar configuração dos cards"
          tone="success"
          disabled={!canSave}
          onClick={() => void submit()}
          sx={iconSx}
        >
          {saving ? <CircularProgress size={16} /> : <UiIcon name="finish" />}
        </OperationalIconButton>
      </DialogActions>
    </Dialog>
  );
}
