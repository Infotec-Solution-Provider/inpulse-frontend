"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alert, Button, CircularProgress, TextField, Typography } from "@mui/material";
import chatClosureDatesService, { type NamedHolidayDate } from "@/lib/services/chat-closure-dates.service";
import { useAuthContext } from "@/app/auth-context";
import { getCustomerSegmentsError } from "@/lib/customer-segments-error";
import Link from "next/link";
import { CrmHolidays } from "./crm-holidays";

const displayDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "UTC" });
const formatDate = (date: string) => displayDate.format(new Date(`${date}T00:00:00Z`));

interface HolidayCalendar {
  source: "crm" | "whatsapp";
  dates: NamedHolidayDate[];
  enabled: boolean;
  supportsNames: boolean;
}

export function WhatsappClosedDates({ standalone = false }: { standalone?: boolean }) {
  const { instance, token } = useAuthContext();
  const [calendar, setCalendar] = useState<HolidayCalendar | null>(null);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const nameField = useRef<HTMLInputElement>(null);
  const editingName = editing && calendar?.supportsNames;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setCalendar(null);
    if (!token) {
      setLoading(false);
      setError("Recarregue sua sessão para consultar o calendário.");
      return;
    }
    void chatClosureDatesService.getClosedDates(controller.signal, { instance, token })
      .then(({ data, enabled, calendarSource, namedDates }) => {
        if (controller.signal.aborted) return;
        const names = new Map(namedDates?.map(({ date, name }) => [date, name]));
        setCalendar({
          source: calendarSource ?? "whatsapp",
          dates: data.map((date) => ({ date, name: names.get(date) ?? null })),
          enabled,
          supportsNames: namedDates !== undefined,
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Não foi possível carregar os feriados.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [instance, token, retry]);

  function resetForm() {
    setDate("");
    setName("");
    setEditing(false);
  }

  function edit(holiday: NamedHolidayDate) {
    setDate(holiday.date);
    setName(holiday.name ?? "");
    setEditing(true);
    setError("");
    nameField.current?.focus();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !calendar || !date || saving) return;
    const nextName = calendar.supportsNames
      ? name.trim() || (editingName ? null : undefined)
      : undefined;
    setSaving(true);
    setError("");
    try {
      await chatClosureDatesService.addClosedDate(date, { instance, token }, nextName);
      resetForm();
      setRetry((value) => value + 1);
    } catch (failure) {
      handleWriteFailure(
        failure,
        editingName
          ? "Não foi possível salvar o nome do feriado. Tente novamente."
          : "Não foi possível adicionar o feriado. Confira a data e tente novamente.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function remove(value: string) {
    if (!token || !calendar || saving) return;
    setSaving(true);
    setError("");
    try {
      await chatClosureDatesService.removeClosedDate(value, { instance, token });
      if (editing && date === value) resetForm();
      setCalendar((current) => current && {
        ...current,
        dates: current.dates.filter((holiday) => holiday.date !== value),
      });
    } catch (failure) {
      handleWriteFailure(failure, "Não foi possível remover o feriado. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  function handleWriteFailure(failure: unknown, fallback: string) {
    const { code } = getCustomerSegmentsError(failure);
    if (code === "G02_CALENDAR_MOVED") setRetry((value) => value + 1);
    else if (code === "G02_CALENDAR_MIGRATING") setError("O calendário está sendo atualizado. Tente novamente em instantes.");
    else if (code === "G02_LEGACY_CALENDAR_NAMES_UNAVAILABLE")
      setError("O cadastro de nomes de feriados está temporariamente indisponível. Tente novamente mais tarde.");
    else setError(fallback);
  }

  if (calendar?.source === "crm" && token) {
    if (standalone) return <CrmHolidays instance={instance} token={token} />;
    return (
      <section aria-label="Feriados do WhatsApp" className="space-y-3 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] p-4 sm:p-5">
        <Typography component="h2" fontWeight={600}>Feriados</Typography>
        <Typography variant="body2" color="text.secondary">
          A finalização automática por dias úteis usa os feriados cadastrados para a empresa.
        </Typography>
        <Button component={Link} href={`/${encodeURIComponent(instance)}/holidays`}>
          Gerenciar feriados
        </Button>
      </section>
    );
  }

  return (
    <section
      aria-label="Feriados do WhatsApp"
      className="space-y-3 rounded-lg border border-[var(--ip-border)] bg-[var(--ip-surface)] p-4 sm:p-5"
    >
      {!standalone && <Typography component="h2" fontWeight={600}>Feriados</Typography>}
      <Typography variant="body2" color="text.secondary">
        A contagem por dias úteis exclui sábados, domingos e os feriados cadastrados.
      </Typography>
      {error && (
        <Alert
          severity="error"
          action={!calendar && (
            <Button color="inherit" onClick={() => setRetry((value) => value + 1)}>
              Tentar novamente
            </Button>
          )}
        >
          {error}
        </Alert>
      )}
      {loading && <CircularProgress size={18} aria-label="Carregando feriados" />}
      {calendar && !calendar.enabled && (
        <Alert severity="info">A contagem por dias úteis ainda está desativada neste ambiente.</Alert>
      )}
      {calendar && (
        <>
          <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => void save(event)}>
            <TextField
              label="Data do feriado"
              type="date"
              size="small"
              value={date}
              required
              disabled={saving || editingName}
              slotProps={{ inputLabel: { shrink: true } }}
              onChange={(event) => setDate(event.target.value)}
            />
            {calendar.supportsNames && (
              <TextField
                label="Nome do feriado (opcional)"
                inputRef={nameField}
                size="small"
                value={name}
                disabled={saving}
                slotProps={{ htmlInput: { maxLength: 60 } }}
                onChange={(event) => setName(event.target.value)}
              />
            )}
            <Button type="submit" variant="outlined" disabled={saving || !date}>
              {editingName ? "Salvar nome" : "Adicionar feriado"}
            </Button>
            {editingName && (
              <Button
                type="button"
                disabled={saving}
                onClick={() => {
                  resetForm();
                  setError("");
                }}
              >
                Cancelar
              </Button>
            )}
          </form>
          {calendar.dates.length === 0 ? (
            <Typography variant="body2" color="text.secondary">Nenhum feriado cadastrado.</Typography>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {calendar.dates.map((holiday) => (
                <li key={holiday.date} className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--ip-border)] px-2">
                  <time dateTime={holiday.date}>{formatDate(holiday.date)}</time>
                  {holiday.name && <span>{holiday.name}</span>}
                  {calendar.supportsNames && (
                    <Button
                      size="small"
                      disabled={saving}
                      aria-label={`Editar nome do feriado de ${formatDate(holiday.date)}`}
                      onClick={() => edit(holiday)}
                    >
                      Editar nome
                    </Button>
                  )}
                  <Button
                    size="small"
                    disabled={saving}
                    aria-label={`Remover feriado de ${formatDate(holiday.date)}`}
                    onClick={() => void remove(holiday.date)}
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
