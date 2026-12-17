"use client";

import { MenuItem, TextField } from "@mui/material";

import { matchLabels, searchColumnLabels, type ConversationSearchColumn, type SearchMatch } from "../search-fields";

export function MonitorSearchColumn<T extends ConversationSearchColumn>({
  columns,
  value,
  onChange,
}: {
  columns: readonly T[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <TextField
      select
      size="small"
      label="Buscar em"
      value={value}
      onChange={(event) => {
        const column = columns.find((item) => item === event.target.value);
        if (column) onChange(column);
      }}
      sx={{ width: { xs: 126, sm: 154 }, flexShrink: 0 }}
    >
      {columns.map((column) => (
        <MenuItem key={column} value={column}>{searchColumnLabels[column]}</MenuItem>
      ))}
    </TextField>
  );
}

export function MonitorSearchMatches({ matches }: { matches?: SearchMatch[] }) {
  if (!matches?.length) return null;
  const label = matches.map((field) => matchLabels[field]).filter(Boolean).join(" · ");
  return label ? (
    <p className="ip-muted mt-1 break-words text-xs">
      <span className="font-medium">Encontrado por</span> {label}
    </p>
  ) : null;
}
