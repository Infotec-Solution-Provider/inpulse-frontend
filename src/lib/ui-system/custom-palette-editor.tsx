import { useId, useRef, useState } from "react";
import { CUSTOM_PALETTE_COLOR_GROUPS, normalizePaletteHex, type CustomPalette } from "./custom-palette";
import { getCustomPaletteDefaults, UI_THEME_PROFILES, type UiMode, type UiThemeProfile } from "./tokens";

type BaseProfile = Exclude<UiThemeProfile, "custom">;
type ColorRole = keyof CustomPalette["colors"];

const baseProfiles = (Object.keys(UI_THEME_PROFILES) as UiThemeProfile[]).filter(
  (profile): profile is BaseProfile => profile !== "custom",
);
const baseModes = [
  { mode: "light", label: "Claras" },
  { mode: "dark", label: "Escuras" },
] as const satisfies { mode: UiMode; label: string }[];
const baseGroups = baseModes.map(({ mode, label }) => ({
  label,
  options: baseProfiles.map((profile) => ({
    value: `${mode}:${profile}`,
    label: UI_THEME_PROFILES[profile].label,
    mode,
    profile,
  })),
}));
const baseOptions = baseGroups.flatMap(({ options }) => options);

interface PaletteColorInputProps {
  label: string;
  hexLabel?: string;
  value: string;
  onChange: (color: string) => void;
  onValidityChange: (valid: boolean) => void;
}

export function PaletteColorInput({
  label,
  hexLabel = `HEX · ${label}`,
  value,
  onChange,
  onValidityChange,
}: PaletteColorInputProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [blurred, setBlurred] = useState(false);
  const hasError = blurred && draft !== null && !normalizePaletteHex(draft);

  return (
    <div className="ip-custom-palette-field">
      <label htmlFor={id}>{label}</label>
      <div className="ip-custom-palette-inputs">
        <input
          id={id}
          className="ip-custom-palette-swatch"
          type="color"
          value={value}
          onChange={(event) => {
            setDraft(null);
            onValidityChange(true);
            onChange(event.currentTarget.value);
          }}
        />
        <input
          className="ip-custom-palette-hex"
          type="text"
          aria-label={hexLabel}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? `${id}-error` : undefined}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={draft ?? value.toUpperCase()}
          onChange={(event) => {
            const next = event.currentTarget.value;
            const color = normalizePaletteHex(next);
            setDraft(next);
            onValidityChange(color !== undefined);
            if (color) onChange(color);
          }}
          onFocus={() => setBlurred(false)}
          onBlur={() => {
            if (normalizePaletteHex(draft)) setDraft(null);
            setBlurred(true);
          }}
        />
      </div>
      {hasError && (
        <span className="ip-custom-palette-error" id={`${id}-error`} role="alert">
          Use seis dígitos em hexadecimal, como #68488D.
        </span>
      )}
    </div>
  );
}

interface CustomPaletteEditorProps {
  value: CustomPalette;
  onChange: (palette: CustomPalette) => void;
  onBaseChange: (palette: CustomPalette) => void;
  onValidityChange: (valid: boolean) => void;
}

export function CustomPaletteEditor({
  value, onChange, onBaseChange, onValidityChange,
}: CustomPaletteEditorProps) {
  const invalidFields = useRef(new Set<ColorRole>());
  const [fieldsVersion, setFieldsVersion] = useState(0);

  function updateValidity(key: ColorRole, valid: boolean) {
    if (valid) invalidFields.current.delete(key);
    else invalidFields.current.add(key);
    onValidityChange(invalidFields.current.size === 0);
  }

  function replaceColors(palette: CustomPalette) {
    invalidFields.current.clear();
    setFieldsVersion((previous) => previous + 1);
    onValidityChange(true);
    onBaseChange(palette);
  }

  return (
    <fieldset className="ip-custom-palette-editor" aria-label="Cores da paleta personalizada">
      <div className="ip-custom-palette-toolbar">
        <label className="ip-custom-palette-base">
          <span>Usar paleta como base</span>
          <select
            value=""
            onChange={(event) => {
              const selected = event.currentTarget.value;
              const base = baseOptions.find((option) => option.value === selected);
              if (base) replaceColors(getCustomPaletteDefaults(base.mode, base.profile));
            }}
          >
            <option value="" disabled>Escolher paleta</option>
            {baseGroups.map(({ label, options }) => (
              <optgroup key={label} label={label}>
                {options.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => replaceColors(getCustomPaletteDefaults(value.mode))}>
          Restaurar cores padrão
        </button>
      </div>
      <div key={fieldsVersion} className="ip-custom-palette-groups">
        {CUSTOM_PALETTE_COLOR_GROUPS.map(({ label, fields }) => (
          <fieldset className="ip-custom-palette-group" key={label}>
            <legend>{label}</legend>
            <div className="ip-custom-palette-fields">
              {fields.map(({ key, label }) => (
                <PaletteColorInput
                  key={key}
                  label={label}
                  value={value.colors[key]}
                  onChange={(color) => onChange({ ...value, colors: { ...value.colors, [key]: color } })}
                  onValidityChange={(valid) => updateValidity(key, valid)}
                />
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </fieldset>
  );
}
