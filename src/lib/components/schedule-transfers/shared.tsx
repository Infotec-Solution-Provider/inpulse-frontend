import { Alert, Autocomplete, Button, IconButton, TextField, Tooltip } from "@mui/material";
import { ChevronLeft, ChevronRight, Clock3 } from "lucide-react";
import { useState } from "react";
import type { Person } from "@/lib/sdk-local/schedule-transfers";
import { useStableResults } from "@/lib/ui-system/stable-results";
import { dateText, failure, operatorLabel } from "./model";

export function CoverageNotice() {
  return (
    <Alert severity="info" role="note">
      Use esta transferência temporária somente em caso de férias, recesso ou afastamento por
      atestado médico.
    </Alert>
  );
}

export function useRead<T>(
  request: () => Promise<T>,
  enabled = true,
  refresh = 0,
  scopeKey: string | number = 0,
) {
  const query = useStableResults(request, { enabled, scopeKey, revision: refresh });
  return {
    ...query,
    error: query.failed ? failure(query.error).message : undefined,
  };
}

export function RequestState({ query }: { query: { error?: string; retry: () => void } }) {
  if (query.error)
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" onClick={query.retry}>
            Tentar novamente
          </Button>
        }
      >
        {query.error}
      </Alert>
    );
  return null;
}

export function Lookup({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: Person | null;
  options: Person[];
  onChange: (item: Person | null) => void;
  disabled?: boolean;
}) {
  // A troca pode ser recusada pelo supervisor. Nesse caso a pessoa exibida continua a mesma.
  const [query, setQuery] = useState<string | null>(null);
  return (
    <Autocomplete
      size="small"
      value={value}
      inputValue={query ?? (value ? operatorLabel(value) : "")}
      onInputChange={(_, text, reason) => setQuery(reason === "input" ? text : null)}
      disabled={disabled}
      options={options}
      getOptionLabel={operatorLabel}
      getOptionKey={(o) => o.id}
      noOptionsText="Nenhum resultado"
      closeText="Fechar"
      clearText="Limpar"
      openText="Abrir"
      isOptionEqualToValue={(a, b) => a.id === b.id}
      onChange={(_, v) => {
        setQuery(null);
        onChange(v);
      }}
      renderInput={(params) => <TextField {...params} label={label} />}
    />
  );
}

export function Range({
  from,
  to,
  onChange,
  disabled,
}: {
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  disabled?: boolean;
}) {
  const invalid = !!from && !!to && from > to;
  return (
    <>
      <TextField
        type="date"
        size="small"
        label="De"
        value={from}
        disabled={disabled}
        InputLabelProps={{ shrink: true }}
        inputProps={{ max: to || "9999-12-31" }}
        onChange={(e) => onChange(e.target.value, to)}
      />
      <TextField
        type="date"
        size="small"
        label="Até"
        value={to}
        disabled={disabled}
        InputLabelProps={{ shrink: true }}
        inputProps={{ min: from || undefined, max: "9999-12-31" }}
        error={invalid}
        helperText={invalid ? "Confira o período" : undefined}
        onChange={(e) => onChange(from, e.target.value)}
      />
    </>
  );
}

export function ReturnTime({
  value,
  now,
  onChange,
  disabled,
}: {
  value: string;
  now: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const min = now.slice(0, 16).replace(" ", "T");
  const invalid = !!value && value <= min;
  return (
    <TextField
      size="small"
      required
      fullWidth
      type="datetime-local"
      value={value}
      label="Devolver a partir de"
      InputLabelProps={{ shrink: true }}
      inputProps={{ min, max: "9999-12-31T23:59" }}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      error={invalid}
      helperText={invalid ? "Informe uma data e hora futuras." : "Horário do CRM"}
    />
  );
}

export function Pager({
  page,
  total,
  size,
  onChange,
  disabled,
}: {
  page: number;
  total: number;
  size: number;
  onChange: (next: number) => void;
  disabled?: boolean;
}) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages === 1 && page === 1) return null;
  return (
    <div className="st-row">
      <IconButton
        size="small"
        aria-label="Página anterior"
        disabled={disabled || page < 2}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft size={18} />
      </IconButton>
      <span className="st-meta">
        Página {page} de {pages}
      </span>
      <IconButton
        size="small"
        aria-label="Próxima página"
        disabled={disabled || page >= pages}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight size={18} />
      </IconButton>
    </div>
  );
}

export function When({ row }: { row: { scheduledAt: string; late: boolean } }) {
  return (
    <div className="st-stack">
      <span>{dateText(row.scheduledAt)}</span>
      {row.late && (
        <span className="st-late">
          <Clock3 size={14} aria-hidden />
          Em atraso
        </span>
      )}
    </div>
  );
}
export function Toggle({
  open,
  label,
  controls,
  onClick,
}: {
  open: boolean;
  label: string;
  controls: string;
  onClick: () => void;
}) {
  return (
    <Tooltip title={open ? "Recolher detalhes" : "Exibir detalhes"}>
      <IconButton
        size="small"
        aria-label={label}
        aria-expanded={open}
        aria-controls={controls}
        onClick={onClick}
      >
        <ChevronRight size={18} style={{ transform: open ? "rotate(90deg)" : "none" }} />
      </IconButton>
    </Tooltip>
  );
}
