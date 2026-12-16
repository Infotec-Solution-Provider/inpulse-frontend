"use client";

import { Button, Checkbox, FormControlLabel, MenuItem, TextField } from "@mui/material";
import { ChevronDown, ChevronUp, Columns3 } from "lucide-react";
import { useState } from "react";
import { OperationalIconButton, OperationalPanel, UiIcon } from "@/lib/ui-system";
import type { Sort } from "./model";

interface Props {
  columns: string[];
  columnLabels: Record<string, string>;
  sort?: Sort;
  sortFields?: string[];
  onApply: (columns: string[], sort?: Sort) => void;
}

export default function ViewColumns({ columns: currentColumns, columnLabels, sort: currentSort, sortFields, onApply }: Props) {
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [columns, setColumns] = useState(currentColumns);
  const [sort, setSort] = useState(currentSort);
  const title = sortFields ? "Colunas e ordenação" : "Colunas";
  const orderedChoices = [...columns, ...Object.keys(columnLabels).filter((column) => !columns.includes(column))];

  function moveColumn(column: string, step: number) {
    setColumns((old) => {
      const from = old.indexOf(column);
      const to = from + step;
      if (from < 0 || to < 0 || to >= old.length) return old;
      const next = [...old];
      next.splice(from, 1);
      next.splice(to, 0, column);
      return next;
    });
  }

  return (
    <>
      <OperationalIconButton
        label={title}
        onClick={() => {
          setColumns(currentColumns);
          setSort(currentSort);
          setLayoutOpen(true);
        }}
      >
        <UiIcon icon={Columns3} scale="toolbar" style={{ color: "var(--ip-warning)" }} />
      </OperationalIconButton>
      <OperationalPanel
        open={layoutOpen}
        title={title}
        onClose={() => setLayoutOpen(false)}
        footer={<>
          <Button onClick={() => setLayoutOpen(false)}>Cancelar</Button>
          <Button variant="contained" disabled={columns.length === 0} onClick={() => {
            onApply(columns, sort);
            setLayoutOpen(false);
          }}>Aplicar</Button>
        </>}
      >
        {sortFields && <div className="flex flex-wrap gap-3">
          <TextField
            select label="Ordenar por" size="small" value={sort?.field ?? ""}
            sx={{ flex: "1 1 150px" }}
            onChange={(event) => setSort({ field: event.target.value, direction: sort?.direction ?? "asc" })}
          >
            {sortFields.map((field) => <MenuItem key={field} value={field}>{columnLabels[field]}</MenuItem>)}
          </TextField>
          <TextField
            select label="Direção" size="small" value={sort?.direction ?? "asc"}
            sx={{ flex: "1 1 120px" }}
            onChange={(event) => setSort({
              field: sort?.field ?? sortFields[0],
              direction: event.target.value === "desc" ? "desc" : "asc",
            })}
          >
            <MenuItem value="asc">Crescente</MenuItem>
            <MenuItem value="desc">Decrescente</MenuItem>
          </TextField>
        </div>}
        <div className={sortFields ? "mt-4 flex flex-col gap-1" : "flex flex-col gap-1"}>
          {orderedChoices.map((column) => {
            const position = columns.indexOf(column);
            return (
              <div key={column} className="flex items-center justify-between gap-2">
                <FormControlLabel label={columnLabels[column]} control={
                  <Checkbox
                    size="small" checked={position >= 0}
                    disabled={position >= 0 && columns.length === 1}
                    onChange={(event) => setColumns((old) => event.target.checked ? [...old, column] : old.filter((item) => item !== column))}
                  />
                } />
                {position >= 0 && <div className="flex shrink-0">
                  <OperationalIconButton label={`Subir ${columnLabels[column]}`} tooltip="Subir" disabled={position === 0} onClick={() => moveColumn(column, -1)}>
                    <UiIcon icon={ChevronUp} />
                  </OperationalIconButton>
                  <OperationalIconButton label={`Descer ${columnLabels[column]}`} tooltip="Descer" disabled={position === columns.length - 1} onClick={() => moveColumn(column, 1)}>
                    <UiIcon icon={ChevronDown} />
                  </OperationalIconButton>
                </div>}
              </div>
            );
          })}
        </div>
      </OperationalPanel>
    </>
  );
}
