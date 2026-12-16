"use client";

import { Alert, Button, FormControlLabel, Switch, TextField } from "@mui/material";
import Link from "next/link";
import { useEffect, useState } from "react";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import usersService, { type DialingParameters, type DialingPolicy } from "../services/users.service";
import { SettingsPanel } from "../ui-system/settings-sections";
import { useCrmLeaveGuard } from "../ui-system/leave-guard";

function toDraft(parameters: DialingParameters) {
  return {
    localDdd: parameters.localDdd ?? "",
    carrier: parameters.carrier ?? "",
    intervalSeconds: String(parameters.intervalSeconds ?? ""),
  };
}

function DialingParametersForm({ token }: { token: string }) {
  const [draft, setDraft] = useState<ReturnType<typeof toDraft> | null>(null);
  const [saved, setSaved] = useState<DialingParameters | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const dirty = saved !== null && JSON.stringify(draft) !== JSON.stringify(toDraft(saved));
  const interval = Number(draft?.intervalSeconds);
  const valid = draft && /^[1-9][0-9]$/.test(draft.localDdd) && /^[0-9]{0,3}$/.test(draft.carrier)
    && /^[0-9]+$/.test(draft.intervalSeconds) && interval <= 86400;
  useCrmLeaveGuard(dirty, saving);

  useEffect(() => {
    let disposed = false;
    void usersService.getDialingParameters(token).then(value => {
      if (disposed) return;
      setDraft(toDraft(value));
      setSaved(value);
    }).catch(failure => {
      if (!disposed) setError(sanitizeErrorMessage(failure) || "Não foi possível carregar os parâmetros de discagem.");
    });
    return () => { disposed = true; };
  }, [token]);

  async function save() {
    if (!draft || !saved || !valid || saving) return;
    setSaving(true);
    setError(null);
    setConfirmed(false);
    try {
      const result = await usersService.saveDialingParameters(token, { ...draft, intervalSeconds: interval }, saved);
      setDraft(toDraft(result));
      setSaved(result);
      setConfirmed(true);
    } catch (failure) {
      setError(sanitizeErrorMessage(failure) || "Não foi possível confirmar a gravação dos parâmetros de discagem.");
    } finally {
      setSaving(false);
    }
  }

  return <SettingsPanel title="Parâmetros de discagem">
    {error && <Alert severity="error">{error}</Alert>}
    {confirmed && !dirty && <Alert severity="success">Parâmetros de discagem salvos.</Alert>}
    {draft && <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-3">
      <TextField label="DDD local" value={draft.localDdd} size="small" helperText="Dois dígitos"
        error={draft.localDdd !== "" && !/^[1-9][0-9]$/.test(draft.localDdd)}
        slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 2 } }}
        onChange={event => setDraft({ ...draft, localDdd: event.target.value })} />
      <TextField label="Código da operadora" value={draft.carrier} size="small" helperText="Opcional. Até três dígitos"
        error={!/^[0-9]{0,3}$/.test(draft.carrier)}
        slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 3 } }}
        onChange={event => setDraft({ ...draft, carrier: event.target.value })} />
      <TextField label="Intervalo entre chamadas (segundos)" value={draft.intervalSeconds} size="small"
        helperText="Espera antes da próxima chamada automática"
        error={draft.intervalSeconds !== "" && (!/^[0-9]+$/.test(draft.intervalSeconds) || interval > 86400)}
        slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 5 } }}
        onChange={event => setDraft({ ...draft, intervalSeconds: event.target.value })} />
      <Button className="justify-self-end sm:col-span-3" variant="contained" disabled={(!dirty && saved?.carrier !== null) || !valid || saving}
        onClick={() => void save()}>Salvar parâmetros</Button>
    </fieldset>}
  </SettingsPanel>;
}

export default function DialingPolicyForm({ token, rulesHref }: { token: string | null; rulesHref?: string }) {
  const [policy, setPolicy] = useState<DialingPolicy | null>(null);
  const [saved, setSaved] = useState<DialingPolicy | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify(policy) !== JSON.stringify(saved);
  useCrmLeaveGuard(dirty, saving);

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

  return <>
  {policy?.available && token && <DialingParametersForm token={token} />}
  <SettingsPanel title="Discagem e conexão automática">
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
      {rulesHref && <Link className="justify-self-start text-sm underline" href={rulesHref}>
        Gerenciar regras de novo dígito
      </Link>}
      <FormControlLabel label="Conectar ao entrar" control={<Switch checked={policy.autoConnect}
        onChange={event => setPolicy({ ...policy, autoConnect: event.target.checked })} />} />
      <FormControlLabel label="Discar próximo agendamento automaticamente" control={<Switch checked={policy.autoNext}
        onChange={event => setPolicy({ ...policy, autoNext: event.target.checked })} />} />
      <Button className="justify-self-end" variant="contained" disabled={!dirty || saving}
        onClick={() => void save()}>Salvar discagem</Button>
    </fieldset>}
  </SettingsPanel>
  </>;
}
