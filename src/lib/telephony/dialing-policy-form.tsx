"use client";

import { Alert, Button, FormControlLabel, Switch, TextField } from "@mui/material";
import { useEffect, useState } from "react";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import usersService, { type DialingPolicy } from "../services/users.service";
import { SettingsPanel } from "../ui-system/settings-sections";
import { useCrmLeaveGuard } from "../ui-system/leave-guard";

export default function DialingPolicyForm({ token }: { token: string | null }) {
  const [policy, setPolicy] = useState<DialingPolicy | null>(null);
  const [saved, setSaved] = useState<DialingPolicy | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(policy) !== JSON.stringify(saved);
  useCrmLeaveGuard(dirty);

  useEffect(() => {
    if (!token) return;
    let disposed = false;
    void usersService.getDialingPolicy(token).then(value => {
      if (!disposed) { setPolicy(value); setSaved(value); }
    }).catch(() => {
      if (!disposed) setError("Não foi possível consultar o perfil de discagem.");
    });
    return () => { disposed = true; };
  }, [!!token]);

  async function save() {
    if (!policy || !token || saving) return;
    setSaving(true);
    setError(null);
    try {
      const { available: _available, ...changes } = policy;
      const value = await usersService.saveDialingPolicy(token, changes);
      setPolicy(value);
      setSaved(value);
    } catch (failure) {
      setError(sanitizeErrorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  return <SettingsPanel title="Discagem e conexão automática">
    {error && <Alert severity="error">{error}</Alert>}
    {policy && !policy.available && <Alert severity="info">A configuração de discagem ainda precisa ser instalada no CRM.</Alert>}
    {policy?.available && <fieldset disabled={saving} className="grid gap-2">
      <FormControlLabel label="Aplicar regras de discagem do Delphi" control={<Switch checked={policy.delphiDialing}
        onChange={event => setPolicy({ ...policy, delphiDialing: event.target.checked })} />} />
      {policy.delphiDialing && <>
        <TextField label="Prefixo para linha externa" value={policy.outsidePrefix} size="small"
          onChange={event => setPolicy({ ...policy, outsidePrefix: event.target.value })} />
        <FormControlLabel label="Aplicar nono dígito conforme o CRM" control={<Switch checked={policy.ninthDigit}
          onChange={event => setPolicy({ ...policy, ninthDigit: event.target.checked })} />} />
      </>}
      <FormControlLabel label="Conectar ao entrar" control={<Switch checked={policy.autoConnect}
        onChange={event => setPolicy({ ...policy, autoConnect: event.target.checked })} />} />
      <FormControlLabel label="Discar próximo agendamento automaticamente" control={<Switch checked={policy.autoNext}
        onChange={event => setPolicy({ ...policy, autoNext: event.target.checked })} />} />
      <Button className="justify-self-end" variant="contained" disabled={!dirty || saving}
        onClick={() => void save()}>Salvar discagem</Button>
    </fieldset>}
  </SettingsPanel>;
}
