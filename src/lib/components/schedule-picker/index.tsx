"use client";

import { Alert, Button, TextField } from "@mui/material";
import { useEffect, useState } from "react";
import { crmToday } from "./window";
import { useAuthContext } from "@/app/auth-context";
import customersService, { ScheduleAvailability } from "@/lib/services/customers.service";

import { availabilityError, holidayBlockedMessage, individualScheduleLimitReached, scheduleHolidayLabel } from "./availability";
export { isHolidayBlocked, scheduleHolidayLabel, validateScheduleAvailability } from "./availability";
const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
export default function SchedulePicker({
  value, onChange, checkLocalTime = false, disabled = false, availabilityRevision = 0,
}: {
  value: string;
  onChange: (value: string) => void;
  checkLocalTime?: boolean; disabled?: boolean;
  availabilityRevision?: number;
}) {
  const { token } = useAuthContext();
  const today = checkLocalTime ? crmToday() : localDate(new Date());
  const [month, setMonth] = useState(() => new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, 1));
  const [day, setDay] = useState(() => value.slice(0,10) || today);
  // A suggested slot may fall on a different day or month.
  useEffect(() => {
    if (!value) return;
    const selected = value.slice(0, 10);
    setDay(selected);
    setMonth(previous => localDate(previous).slice(0, 7) === selected.slice(0, 7)
      ? previous : new Date(Number(selected.slice(0, 4)), Number(selected.slice(5, 7)) - 1, 1));
  }, [value]);
  const [data, setData] = useState<ScheduleAvailability | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const from = localDate(month), to = localDate(new Date(month.getFullYear(), month.getMonth()+1,0));
  useEffect(() => {
    let active = true;
    setData(null); setError("");
    if (token) customersService.setAuth(token);
    customersService.scheduleAvailability(from,to).then(result => { if (active) setData(result); }).catch(() => { if (active) setError("Não foi possível consultar a agenda e os turnos."); });
    return () => { active = false; };
  }, [from, to, token, attempt, availabilityRevision]);
  const days = Array.from({ length: Number(to.slice(-2)) }, (_,i) => `${from.slice(0,8)}${String(i+1).padStart(2,"0")}`);
  const selectedHoliday = data?.holidays?.find((holiday) => holiday.date === day);
  const occupied = data?.appointments.filter(a => a.startsWith(day+"T")) || [];
  const times = Array.from({ length: 96 }, (_,i) => `${String(Math.floor(i/4)).padStart(2,"0")}:${String(i%4*15).padStart(2,"0")}`);
  const chooseDay = (next: string) => { setDay(next); onChange(""); };
  return <section aria-label="Agenda do operador" className="flex flex-col gap-3">
    <div className="flex items-center justify-between">
      <Button disabled={disabled} aria-label="Mês anterior" onClick={() => { setMonth(new Date(month.getFullYear(),month.getMonth()-1,1)); onChange(""); }}>‹</Button>
      <strong>{month.toLocaleDateString("pt-BR",{month:"long",year:"numeric"})}</strong>
      <Button disabled={disabled} aria-label="Próximo mês" onClick={() => { setMonth(new Date(month.getFullYear(),month.getMonth()+1,1)); onChange(""); }}>›</Button>
    </div>
    {error && <Alert severity="error" action={<Button onClick={() => setAttempt(a=>a+1)}>Repetir</Button>}>{error}</Alert>}
    {!data && !error && <p role="status">Consultando agenda…</p>}
    {data && <>
      {!data.periods.length && <Alert severity="warning">Usuário sem expediente válido no cadastro de turnos. Solicite a configuração para agendar.</Alert>}
      <div className="grid grid-cols-7 gap-1">
        {["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"].map(d=><span key={d} className={`text-center text-xs ${d === "Dom" || d === "Sáb" ? "rounded bg-yellow-100 font-semibold text-yellow-900 dark:bg-yellow-900 dark:text-yellow-200" : ""}`}>{d}</span>)}
        {Array.from({length:month.getDay()},(_,i)=><span key={`blank${i}`} />)}
        {days.map(d => {
          const count = data.appointments.filter(a=>a.startsWith(d+"T")).length;
          const weekday = new Date(month.getFullYear(), month.getMonth(), Number(d.slice(-2))).getDay();
          const weekend = weekday === 0 || weekday === 6;
          const full = data.dailyLimit > 0 && count >= data.dailyLimit;
          const individualFull = individualScheduleLimitReached(data, d);
          const holiday = data.holidays?.find((entry) => entry.date === d);
          const selected = day === d;
          const tone = holiday
            ? "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200"
            : weekend
              ? "bg-yellow-100 text-yellow-900 dark:bg-yellow-900 dark:text-yellow-200"
              : selected ? "bg-blue-100 text-slate-900" : "";
          const border = selected ? "border-blue-500 ring-2 ring-blue-500"
            : holiday ? "border-rose-400" : full || individualFull ? "border-amber-500" : weekend ? "border-yellow-400" : "border-slate-300";
          const holidayLabel = holiday && scheduleHolidayLabel(holiday.description);
          return (
            <button
              type="button"
              key={d}
              aria-label={holidayLabel ? d.split("-").reverse().join("/") + ", " + holidayLabel : undefined}
              aria-pressed={selected}
              disabled={disabled || d < today || (!checkLocalTime && !holiday && (!data.periods.length || (full && data.blockDailyLimit)))}
              onClick={() => chooseDay(d)}
              className={`rounded border p-1 text-sm disabled:opacity-40 ${tone} ${border}`}
            >
              {Number(d.slice(-2))}
              <small className="block text-[10px]">
                {holiday ? "Feriado" : individualFull ? "Limite individual" : `${count}${data.dailyLimit > 0 ? `/${data.dailyLimit}` : " ag."}`}
              </small>
            </button>
          );
        })}
      </div>
      {day >= from && day <= to && <>
        {selectedHoliday && (
          <Alert severity="warning">
            <strong>{scheduleHolidayLabel(selectedHoliday.description)}</strong>
            <div>{data.blockHolidays ? holidayBlockedMessage : "A empresa permite agendamentos nesta data."}</div>
          </Alert>
        )}
        {!checkLocalTime && individualScheduleLimitReached(data, day) && (
          <Alert severity="warning">O limite diário individual de agendamentos foi atingido.</Alert>
        )}
        <p className="text-sm">{day.split("-").reverse().join("/")} · Expediente: {data.periods.map(p=>`${p.start}–${p.end}`).join(", ") || "não configurado"}</p>
        <div className="grid max-h-36 grid-cols-4 gap-1 overflow-y-auto">
          {times.filter(t=>data.periods.some(p=>t>=p.start && t<p.end)).map(t=>{
            const at=day+"T"+t, busy=occupied.includes(at);
            return <button key={t} type="button" disabled={disabled || !!availabilityError(data,at,checkLocalTime,!checkLocalTime)} aria-pressed={value===at} onClick={()=>onChange(at)} className={`rounded border p-1 text-xs disabled:opacity-40 ${value===at ? "bg-blue-600 text-white" : busy ? "border-amber-500 bg-amber-100 text-slate-900" : "border-emerald-500"}`}>{t}{busy ? " ocupado" : " livre"}</button>;
          })}
        </div>
        <TextField type="time" label="Horário exato" value={value.startsWith(day)?value.slice(11):""} disabled={disabled || (!checkLocalTime && (individualScheduleLimitReached(data, day) || (Boolean(selectedHoliday) && data.blockHolidays)))} slotProps={{inputLabel:{shrink:true}}} onChange={e=> { const next=day+"T"+e.target.value; onChange(e.target.value && (checkLocalTime || !availabilityError(data,next)) ? next : ""); }} />
        {value && <p role="status" className="text-sm">Selecionado: {value.replace("T"," às ")}</p>}
      </>}
    </>}
  </section>;
}


