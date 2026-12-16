"use client";

import { useState, type FormEvent } from "react";
import { Box, Button, MenuItem, Paper, Stack, TextField } from "@mui/material";
import { Search } from "lucide-react";
import type { CentralRecordingFilters } from "@/lib/telephony/central-recordings-api";
import { defaultRecordingFilters } from "@/lib/telephony/central-recordings-format";

const choices = [
  { name: "direction", label: "Direção", values: [["incoming", "Recebida"], ["outgoing", "Realizada"]] },
  { name: "source", label: "Origem", values: [["web", "CRM web"], ["delphi", "Acervo Delphi"]] },
  ...(["contact", "success", "sale"] as const).map((name, index) => ({
    name,
    label: ["Contato", "Sucesso", "Venda"][index],
    values: [["true", "Sim"], ["false", "Não"]],
  })),
] satisfies { name: keyof CentralRecordingFilters; label: string; values: string[][] }[];

export function RecordingFilters({ filters, onApply }: {
  filters: CentralRecordingFilters;
  onApply: (filters: CentralRecordingFilters) => void;
}) {
  const [draft, setDraft] = useState(filters);
  function change(name: keyof CentralRecordingFilters, value: string) {
    setDraft((current) => ({ ...current, [name]: value }));
  }
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onApply(draft);
  }
  function reset() {
    const defaults = defaultRecordingFilters();
    setDraft(defaults);
    onApply(defaults);
  }
  return (
    <Paper component="form" variant="outlined" onSubmit={apply} sx={{ p: { xs: 1.5, sm: 2 } }} aria-label="Filtros de gravações">
      <Box sx={{
        display: "grid",
        gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(3, minmax(0, 1fr))", xl: "repeat(5, minmax(0, 1fr))" },
        gap: 1.5,
      }}>
        <TextField label="Início" type="date" required size="small" value={draft.from}
          onChange={(event) => change("from", event.target.value)}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: draft.to } }} />
        <TextField label="Fim" type="date" required size="small" value={draft.to}
          onChange={(event) => change("to", event.target.value)}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: draft.from } }} />
        <TextField label="Cliente" placeholder="Nome ou código" size="small" value={draft.customer}
          onChange={(event) => change("customer", event.target.value)}
          slotProps={{ htmlInput: { maxLength: 100 } }}
          sx={{ gridColumn: { xs: "span 2", sm: "auto" } }} />
        <TextField label="Operador" placeholder="Nome ou código" size="small" value={draft.operator}
          onChange={(event) => change("operator", event.target.value)}
          slotProps={{ htmlInput: { maxLength: 100 } }} />
        <TextField label="Resultado" placeholder="Nome ou código" size="small" value={draft.result}
          onChange={(event) => change("result", event.target.value)}
          slotProps={{ htmlInput: { maxLength: 100 } }} />
        {choices.map(({ name, label, values }) => (
          <TextField key={name} select size="small" label={label} id={`recording-filter-${name}`}
            value={draft[name]} onChange={(event) => change(name, event.target.value)}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}>
            <MenuItem value="">Todos</MenuItem>
            {values.map(([value, title]) => <MenuItem key={value} value={value}>{title}</MenuItem>)}
          </TextField>
        ))}
      </Box>
      <Stack direction="row" justifyContent="flex-end" spacing={1} sx={{ mt: 1.5 }}>
        <Button onClick={reset}>Limpar filtros</Button>
        <Button type="submit" variant="contained" startIcon={<Search size={16} />}>Consultar</Button>
      </Stack>
    </Paper>
  );
}
