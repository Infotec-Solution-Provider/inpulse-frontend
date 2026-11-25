"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Button, CircularProgress, TextField, Typography } from "@mui/material";
import parameterSettingsService from "@/lib/services/parameter-settings.service";

const displayDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "UTC" });
const formatDate = (date: string) => displayDate.format(new Date(`${date}T00:00:00Z`));

export function WhatsappClosedDates() {
  const [dates, setDates] = useState<string[] | null>(null);
  const [calendarEnabled, setCalendarEnabled] = useState(false);
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void parameterSettingsService.getClosedDates(controller.signal)
      .then(({ data, enabled }) => {
        if (controller.signal.aborted) return;
        setDates(data);
        setCalendarEnabled(enabled);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Não foi possível carregar os dias de fechamento.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry]);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dates || !date || saving) return;
    setSaving(true);
    setError("");
    try {
      await parameterSettingsService.addClosedDate(date);
      setDates([...new Set([...dates, date])].sort());
      setDate("");
    } catch {
      setError("Não foi possível adicionar a data. Confira o dia informado e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(value: string) {
    if (!dates || saving) return;
    setSaving(true);
    setError("");
    try {
      await parameterSettingsService.removeClosedDate(value);
      setDates(dates.filter((item) => item !== value));
    } catch {
      setError("Não foi possível remover a data. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby="whatsapp-closed-dates"
      className="space-y-3 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] p-4 sm:p-5"
    >
      <Typography component="h2" id="whatsapp-closed-dates" fontWeight={600}>
        Dias de fechamento
      </Typography>
      <Typography variant="body2" color="text.secondary">
        A contagem por dias úteis exclui sábados, domingos e as datas de fechamento cadastradas.
      </Typography>
      {error && (
        <Alert
          severity="error"
          action={!dates && (
            <Button color="inherit" onClick={() => setRetry((value) => value + 1)}>
              Tentar novamente
            </Button>
          )}
        >
          {error}
        </Alert>
      )}
      {loading && <CircularProgress size={18} aria-label="Carregando dias de fechamento" />}
      {dates && !calendarEnabled && (
        <Alert severity="info">A contagem por dias úteis ainda está desativada neste ambiente.</Alert>
      )}
      {dates && (
        <>
          <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => void add(event)}>
            <TextField
              label="Data de fechamento"
              type="date"
              size="small"
              value={date}
              required
              disabled={saving}
              slotProps={{ inputLabel: { shrink: true } }}
              onChange={(event) => setDate(event.target.value)}
            />
            <Button type="submit" variant="outlined" disabled={saving || !date}>
              Adicionar data
            </Button>
          </form>
          {dates.length === 0 ? (
            <Typography variant="body2" color="text.secondary">Nenhuma data cadastrada.</Typography>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {dates.map((value) => (
                <li key={value} className="flex items-center gap-2 rounded-md border border-[var(--ip-border)] px-2">
                  <time dateTime={value}>{formatDate(value)}</time>
                  <Button
                    size="small"
                    disabled={saving}
                    aria-label={`Remover ${formatDate(value)}`}
                    onClick={() => void remove(value)}
                  >
                    Remover
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
