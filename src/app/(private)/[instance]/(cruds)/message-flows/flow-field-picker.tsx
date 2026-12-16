import { Autocomplete, Button, TextField, createFilterOptions } from "@mui/material";
import { useState } from "react";
import { Field } from "./field";
import { fieldTypeLabel, type FieldOption } from "./flow-fields";

const filter = createFilterOptions<FieldOption>({
  stringify: ({ label, path }) => label + " " + path,
});

export function FlowFieldPicker({
  label,
  value,
  options,
  onChange,
  allowManual = true,
  manualValue,
  onManualChange,
  descriptionId,
}: {
  label: string;
  value: string;
  options: FieldOption[];
  onChange: (path: string) => void;
  allowManual?: boolean;
  manualValue?: string;
  onManualChange?: (value: string) => void;
  descriptionId?: string;
}) {
  const [mode, setMode] = useState<"auto" | "manual" | "catalog">("auto");
  const selected = options.find((option) => option.path === value);
  const manual =
    allowManual &&
    (mode === "manual" || (mode === "auto" && (!options.length || (!!value && !selected))));
  return (
    <div className="fs-field-picker">
      {manual ? (
        <Field label={label}>
          <input
            value={manualValue ?? value}
            spellCheck={false}
            aria-describedby={descriptionId}
            onChange={(event) => {
              setMode("manual");
              (onManualChange ?? onChange)(event.target.value);
            }}
          />
        </Field>
      ) : (
        <Autocomplete
          fullWidth
          size="small"
          value={selected ?? null}
          options={options}
          groupBy={(option) => option.group}
          getOptionLabel={(option) => option.path}
          isOptionEqualToValue={(option, selectedOption) => option.path === selectedOption.path}
          filterOptions={filter}
          noOptionsText="Nenhum campo encontrado"
          onChange={(_, option) => onChange(option?.path ?? "")}
          renderInput={(params) => {
            const help = selected
              ? selected.label +
                " · " +
                fieldTypeLabel(selected.type) +
                (selected.optional ? " · Pode estar ausente" : "")
              : value
                ? "Campo atual: " + value
                : undefined;
            const description = [help && params.id + "-helper-text", descriptionId]
              .filter(Boolean)
              .join(" ");
            return (
              <TextField
                {...params}
                label={label}
                placeholder="Busque pelo nome ou caminho"
                helperText={help}
                inputProps={{ ...params.inputProps, "aria-describedby": description || undefined }}
              />
            );
          }}
          renderOption={(props, option) => {
            const { key, ...attributes } = props;
            return (
              <li key={key} {...attributes}>
                <span className="fs-field-option">
                  <strong>{option.label}</strong>
                  <small>
                    {option.path} · {fieldTypeLabel(option.type)}
                    {option.optional ? " · Pode estar ausente" : ""}
                  </small>
                </span>
              </li>
            );
          }}
        />
      )}
      {allowManual && (
        <Button size="small" onClick={() => setMode(manual ? "catalog" : "manual")}>
          {manual ? "Escolher campo no catálogo" : "Digitar caminho do campo"}
        </Button>
      )}
    </div>
  );
}
