"use client";

import { useThemeContext } from "@/app/theme-context";
import { Button, Dialog, DialogActions, DialogTitle, IconButton, Tooltip } from "@mui/material";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { AppearancePreview } from "./appearance-preview";
import { UiIcon } from "./icons";
import { resolveTheme, type AppearancePreferences } from "./theme-preference";
import { getUiPalette, UI_THEME_PROFILES, type UiThemeProfile } from "./tokens";
import "./appearance-menu.css";

const modes = {
  light: { label: "Claro", icon: Sun },
  dark: { label: "Escuro", icon: Moon },
  system: { label: "Sistema", icon: Monitor },
} as const;

const styles = {
  current: "Atual",
  soft: "Suave",
  classic: "Clássico",
  minimal: "Minimalista",
} as const;

const densities = { comfortable: "Confortável", compact: "Compacta" } as const;

interface ChoicesProps<T extends string> {
  label: string;
  layout: "mode" | "palette" | "style" | "density";
  values: T[];
  selected: T;
  onChange: (choice: T) => void;
  renderChoice: (choice: T) => ReactNode;
}

function Choices<T extends string>({
  label,
  layout,
  values,
  selected,
  onChange,
  renderChoice,
}: ChoicesProps<T>) {
  const id = useId();
  return (
    <fieldset className="ip-appearance-group" role="radiogroup" aria-labelledby={id}>
      <legend id={id}>{label}</legend>
      <div className={`ip-appearance-options ip-appearance-options--${layout}`}>
        {values.map((value) => (
          <label key={value} className="ip-appearance-option">
            <input
              type="radio"
              name={id}
              value={value}
              checked={selected === value}
              autoFocus={layout === "mode" && selected === value}
              onChange={() => onChange(value)}
            />
            <span className="ip-appearance-choice">
              {renderChoice(value)}
              <Check className="ip-appearance-check" size={14} aria-hidden="true" />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const modeChoices = Object.keys(modes) as (keyof typeof modes)[];
const styleChoices = Object.keys(styles) as (keyof typeof styles)[];
const densityChoices = Object.keys(densities) as (keyof typeof densities)[];
const palettes = Object.keys(UI_THEME_PROFILES) as UiThemeProfile[];

export function AppearanceMenu() {
  const { preference, profile, style, density, applyAppearance, systemDark } = useThemeContext();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<AppearancePreferences>({
    preference,
    profile,
    style,
    density,
  });
  const id = useId();
  const mode = resolveTheme(draft.preference, systemDark);
  const close = () => setOpen(false);

  function change<K extends keyof AppearancePreferences>(key: K, value: AppearancePreferences[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }

  return (
    <>
      <Tooltip title={`Aparência · ${UI_THEME_PROFILES[profile].label}`}>
        <IconButton
          aria-label="Preferência de tema"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => {
            setDraft({ preference, profile, style, density });
            setOpen(true);
          }}
        >
          <UiIcon icon={modes[preference].icon} scale="toolbar" />
        </IconButton>
      </Tooltip>
      <Dialog
        open={open}
        onClose={close}
        maxWidth={false}
        aria-labelledby={`${id}-title`}
        slotProps={{ paper: { id, className: "ip-appearance-dialog" } }}
      >
        <div className="ip-appearance-heading">
          <DialogTitle id={`${id}-title`}>Aparência</DialogTitle>
          <IconButton aria-label="Fechar" onClick={close}>
            <UiIcon name="close" />
          </IconButton>
        </div>
        <div className="ip-appearance-body">
          <div className="ip-appearance-settings">
            <Choices
              label="Modo"
              layout="mode"
              values={modeChoices}
              selected={draft.preference}
              onChange={(value) => change("preference", value)}
              renderChoice={(value) => (
                <>
                  <UiIcon icon={modes[value].icon} scale="metadata" />
                  {modes[value].label}
                </>
              )}
            />
            <Choices
              label="Paleta"
              layout="palette"
              values={palettes}
              selected={draft.profile}
              onChange={(value) => change("profile", value)}
              renderChoice={(value) => {
                const colors = getUiPalette(mode, value);
                return (
                  <>
                    <span
                      className="ip-appearance-swatch"
                      aria-hidden="true"
                      style={{ background: colors.accent }}
                    >
                      <span style={{ background: colors.accentSoft }} />
                    </span>
                    {UI_THEME_PROFILES[value].label}
                  </>
                );
              }}
            />
            <Choices
              label="Estilo"
              layout="style"
              values={styleChoices}
              selected={draft.style}
              onChange={(value) => change("style", value)}
              renderChoice={(value) => styles[value]}
            />
            <Choices
              label="Densidade"
              layout="density"
              values={densityChoices}
              selected={draft.density}
              onChange={(value) => change("density", value)}
              renderChoice={(value) => densities[value]}
            />
          </div>
          <AppearancePreview
            mode={mode}
            profile={draft.profile}
            style={draft.style}
            density={draft.density}
            description={`${modes[mode].label}, ${UI_THEME_PROFILES[draft.profile].label}, ${styles[draft.style]}, ${densities[draft.density]}`}
          />
        </div>
        <DialogActions className="ip-appearance-actions">
          <Button variant="text" onClick={close}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            onClick={() => {
              applyAppearance(draft);
              close();
            }}
          >
            Aplicar
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
