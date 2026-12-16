"use client";

import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";

type Option = { id: number; name: string };
type Props = {
  instance: string;
  token: string;
  actorId: number;
  customerId: number;
  campaignId?: number | null;
  onClose: () => void;
  onSaved: () => void;
};
type Command = {
  operationId: string;
  campaignId: number;
  resultId: number;
  phone: string;
  observation: string;
};

export default function ManualAttendanceDialog({
  instance,
  token,
  actorId,
  customerId,
  campaignId,
  onClose,
  onSaved,
}: Props) {
  const [campaigns, setCampaigns] = useState<Option[]>([]);
  const [results, setResults] = useState<Option[]>([]);
  const [campaign, setCampaign] = useState(campaignId ?? 0);
  const [result, setResult] = useState(0);
  const [phone, setPhone] = useState("");
  const [observation, setObservation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Command | null>(null);
  const [checked, setChecked] = useState(false);
  const active = useRef(true);
  const storageKey = `crm-manual-attendance:${instance}:${actorId}:${customerId}`;
  const base = `${process.env["NEXT_PUBLIC_CUSTOMERS_URL"] || "http://localhost:8002"}/api/customers/${customerId}/manual-attendance`;
  const headers = {
    Authorization: `Bearer ${token}`,
    "x-crm-instance": instance,
    "Content-Type": "application/json",
  };

  useEffect(() => {
    active.current = true;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setPending(JSON.parse(saved) as Command);
    } catch {
      setMessage("Não foi possível recuperar a operação anterior.");
    }
    fetch(base, { headers })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<{ data: { campaigns: Option[]; results: Option[] } }>;
      })
      .then((payload) => {
        if (active.current) {
          setCampaigns(payload.data.campaigns);
          setResults(payload.data.results);
        }
      })
      .catch(() => {
        if (active.current) setMessage("Não foi possível carregar as opções do atendimento.");
      });
    return () => {
      active.current = false;
    };
    // The parent remounts this dialog when the captured session changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, storageKey, token]);

  const save = async () => {
    if (busy || (!pending && (!campaign || !result || !phone.trim() || !observation.trim())))
      return;
    const command = pending ?? {
      operationId: crypto.randomUUID(),
      campaignId: campaign,
      resultId: result,
      phone: phone.trim(),
      observation: observation.trim(),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(command));
    } catch {
      setMessage("Não foi possível guardar a confirmação da operação neste navegador.");
      return;
    }
    setPending(command);
    setChecked(false);
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(base, {
        method: "POST",
        headers,
        body: JSON.stringify(command),
      });
      const payload = await response.json();
      if (!response.ok) {
        if (payload.outcome === "NOT_COMMITTED") {
          localStorage.removeItem(storageKey);
          setPending(null);
        }
        throw new Error(payload.message || "Não foi possível confirmar o atendimento.");
      }
      localStorage.removeItem(storageKey);
      if (active.current) {
        onSaved();
        onClose();
      }
    } catch (error) {
      if (active.current)
        setMessage(
          error instanceof Error ? error.message : "Não foi possível confirmar o atendimento.",
        );
    } finally {
      if (active.current) setBusy(false);
    }
  };
  const check = async () => {
    if (!pending || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`${base}/${pending.operationId}`, { headers });
      if (!response.ok) throw new Error("Não foi possível consultar a confirmação.");
      const payload = await response.json();
      if (payload.data.status === "applied") {
        localStorage.removeItem(storageKey);
        if (active.current) {
          onSaved();
          onClose();
        }
      } else if (active.current) {
        setChecked(true);
        setMessage(
          "Registro ainda não confirmado. Você pode consultar novamente ou reenviar esta mesma operação.",
        );
      }
    } catch (error) {
      if (active.current)
        setMessage(
          error instanceof Error ? error.message : "Não foi possível consultar a confirmação.",
        );
    } finally {
      if (active.current) setBusy(false);
    }
  };
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Registrar atendimento</DialogTitle>
      <DialogContent sx={{ display: "grid", gap: 2, pt: "12px !important" }}>
        {message && <Alert severity="warning">{message}</Alert>}
        {pending && (
          <Alert severity="info">
            Há um registro aguardando confirmação. Consulte a operação antes de continuar.
          </Alert>
        )}
        <TextField
          select
          label="Campanha"
          value={campaign || ""}
          onChange={(event) => setCampaign(Number(event.target.value))}
          disabled={busy || !!pending}
        >
          {campaigns.map((item) => (
            <MenuItem key={item.id} value={item.id}>
              {item.name}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Resultado"
          value={result || ""}
          onChange={(event) => setResult(Number(event.target.value))}
          disabled={busy || !!pending}
          helperText={
            !results.length ? "Nenhum resultado habilitado para atendimento avulso." : undefined
          }
        >
          {results.map((item) => (
            <MenuItem key={item.id} value={item.id}>
              {item.name}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          label="Telefone"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          disabled={busy || !!pending}
          inputProps={{ maxLength: 12 }}
        />
        <TextField
          label="Observação"
          value={observation}
          onChange={(event) => setObservation(event.target.value)}
          disabled={busy || !!pending}
          multiline
          minRows={3}
          inputProps={{ maxLength: 10000 }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          Fechar
        </Button>
        {pending ? (
          <>
            <Button onClick={check} disabled={busy}>
              Consultar confirmação
            </Button>
            <Button onClick={save} disabled={busy || !checked} variant="contained">
              Reenviar
            </Button>
          </>
        ) : (
          <Button
            onClick={save}
            disabled={busy || !campaign || !result || !phone.trim() || !observation.trim()}
            variant="contained"
          >
            Salvar
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
