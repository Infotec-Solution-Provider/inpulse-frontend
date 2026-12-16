"use client";

import { Alert, Button, MenuItem, TextField } from "@mui/material";
import { useState } from "react";
import parameterSettingsService from "@/lib/services/parameter-settings.service";

export const TRANSFER_REASON_KEY = "whatsapp_transfer_reason";
export const transferReasonOptions = [
  { value: "disabled", label: "Desativado" },
  { value: "optional", label: "Opcional" },
  { value: "required", label: "Obrigatório" },
] as const;

export function TransferReasonField({ mode, value, onChange, disabled }: {
  mode?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  if (mode !== "optional" && mode !== "required") return null;
  return (
    <TextField fullWidth multiline minRows={2} size="small" label="Motivo da transferência"
      required={mode === "required"} value={value} disabled={disabled}
      slotProps={{ htmlInput: { maxLength: 255 } }}
      onChange={(event) => onChange(event.target.value)} />
  );
}

export function TransferReasonSettings({ mode, onSaved }: { mode?: string; onSaved: () => Promise<void> }) {
  const [value, setValue] = useState(mode ?? "disabled");
  const [loading, setLoading] = useState(false);
  const [previous, setPrevious] = useState<string | null>();
  const [error, setError] = useState(false);

  const open = async () => {
    setLoading(true);
    setError(false);
    try {
      const setting = await parameterSettingsService.getTransferReason();
      setPrevious(setting.value);
      setValue(setting.value ?? "disabled");
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const save = async () => {
    if (previous === undefined) return;
    setLoading(true);
    setError(false);
    try {
      const setting = await parameterSettingsService.saveTransferReason(value, previous);
      setPrevious(setting.value);
      await onSaved();
    } catch {
      setError(true);
      setPrevious(undefined);
    } finally {
      setLoading(false);
    }
  };

  return (
    <details onToggle={(event) => { if (event.currentTarget.open && !loading) void open(); }}>
      <summary className="cursor-pointer text-sm">Configurar motivo da transferência</summary>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {error && <Alert severity="error">Não foi possível confirmar a configuração. Reabra esta seção.</Alert>}
        <TextField select label="Motivo das transferências da empresa" size="small" fullWidth value={value}
          disabled={loading || previous === undefined} onChange={(event) => setValue(event.target.value)}>
          {transferReasonOptions.map((option) => (
            <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
          ))}
        </TextField>
        <Button type="button" onClick={() => void save()} disabled={loading || previous === undefined || value === (previous ?? "disabled")}>
          Salvar configuração
        </Button>
      </div>
    </details>
  );
}
