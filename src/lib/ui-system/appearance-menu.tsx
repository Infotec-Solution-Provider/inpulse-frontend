"use client";

import { useThemeContext } from "@/app/theme-context";
import { Button, Dialog, DialogActions, DialogTitle, IconButton, Tooltip } from "@mui/material";
import { Check, Monitor, Moon, SlidersHorizontal, Sun, TreePine, Upload } from "lucide-react";
import { useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AppearancePreview } from "./appearance-preview";
import { SELECTABLE_UI_FONTS, UI_FONTS, type UiFont } from "./appearance-typography";
import { CustomPaletteEditor, PaletteColorInput } from "./custom-palette-editor";
import { prepareCustomWallpaper } from "./custom-wallpaper";
import { UiIcon } from "./icons";
import {
  CONVERSATION_WALLPAPERS,
  customWallpaperCss,
  resolveTheme,
  type AppearancePreferences,
  type ConversationWallpaper,
} from "./theme-preference";
import { DEFAULT_UI_THEME_PROFILE, getUiPalette, UI_THEME_PROFILES, type UiThemeProfile } from "./tokens";
import "./appearance-menu.css";

const modes = {
  light: { label: "Claro", icon: Sun },
  dark: { label: "Escuro", icon: Moon },
  system: { label: "Sistema", icon: Monitor },
  custom: { label: "Personalizado", icon: SlidersHorizontal },
} as const;

const styles = {
  current: "Atual",
  soft: "Suave",
  classic: "Clássico",
  minimal: "Minimalista",
} as const;

const densities = {
  dense: "Muito compacta",
  compact: "Compacta",
  comfortable: "Confortável",
  spacious: "Espaçosa",
} as const;

interface ChoicesProps<T extends string> {
  label: string;
  layout: "mode" | "palette" | "style" | "density" | "wallpaper";
  values: readonly T[];
  selected: T;
  onChange: (choice: T) => void;
  renderChoice: (choice: T) => ReactNode;
  sectionId?: string;
  disabledValue?: T;
}

function Choices<T extends string>({
  label,
  layout,
  values,
  selected,
  onChange,
  renderChoice,
  sectionId,
  disabledValue,
}: ChoicesProps<T>) {
  const id = useId();
  return (
    <fieldset
      className="ip-appearance-group"
      role="radiogroup"
      aria-labelledby={id}
      id={sectionId}
      tabIndex={sectionId ? -1 : undefined}
    >
      <legend id={id}>{label}</legend>
      <div className={`ip-appearance-options ip-appearance-options--${layout}`}>
        {values.map((value) => (
          <label key={value} className="ip-appearance-option">
            <input
              type="radio"
              name={id}
              value={value}
              checked={selected === value}
              disabled={disabledValue === value}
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
const wallpapers = Object.keys(CONVERSATION_WALLPAPERS) as ConversationWallpaper[];

export function AppearanceMenu() {
  const {
    preference,
    profile,
    style,
    density,
    wallpaper,
    customPalette,
    customWallpaper,
    font,
    textColor,
    applyAppearance,
    systemDark,
  } = useThemeContext();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<AppearancePreferences>({
    preference,
    profile,
    style,
    density,
    wallpaper,
    customPalette,
    customWallpaper,
    font,
    textColor,
  });
  const [loadingImage, setLoadingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [validPaletteHex, setValidPaletteHex] = useState(true);
  const [validTextHex, setValidTextHex] = useState(true);
  const [editorSession, setEditorSession] = useState(0);
  const [textColorSession, setTextColorSession] = useState(0);
  const uploadVersion = useRef(0);
  const id = useId();
  const mode = resolveTheme(draft.preference, systemDark, draft.customPalette.mode);
  const customMode = draft.preference === "custom";
  const previousFont = "legacy" in UI_FONTS[draft.font] ? draft.font : font;
  const draftTextColor = getUiPalette(mode, draft.profile, draft.customPalette, draft.textColor).text;
  const seasonal = profile === "christmas" || profile === "christmasRed";
  const previewDescription = [
    modes[customMode ? "custom" : mode].label,
    UI_THEME_PROFILES[draft.profile].label,
    styles[draft.style],
    densities[draft.density],
    CONVERSATION_WALLPAPERS[draft.wallpaper],
  ];
  const close = () => {
    uploadVersion.current += 1;
    setLoadingImage(false);
    setImageError(null);
    setOpen(false);
  };

  function change<K extends keyof AppearancePreferences>(key: K, value: AppearancePreferences[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }

  function resetTextInput() {
    setValidTextHex(true);
    setTextColorSession((previous) => previous + 1);
  }

  function changeMode(value: AppearancePreferences["preference"]) {
    if (customMode !== (value === "custom")) {
      setValidPaletteHex(true);
      resetTextInput();
    }
    setDraft((previous) => ({
      ...previous,
      preference: value,
      profile: value === "custom" ? "custom" : previous.profile === "custom" ? DEFAULT_UI_THEME_PROFILE : previous.profile,
    }));
  }

  function changePalette(value: UiThemeProfile) {
    if (customMode !== (value === "custom")) {
      setValidPaletteHex(true);
      resetTextInput();
    }
    setDraft((previous) => ({
      ...previous,
      profile: value,
      preference: value === "custom" ? "custom" : customMode ? mode : previous.preference,
    }));
  }

  function showSection(section: "palette" | "typography" | "wallpaper" | "density") {
    const group = document.getElementById(`${id}-${section}`);
    group?.focus({ preventScroll: true });
    group?.scrollIntoView({ block: "start" });
  }

  async function selectImage(file: File) {
    const version = ++uploadVersion.current;
    setLoadingImage(true);
    setImageError(null);
    try {
      const image = await prepareCustomWallpaper(file);
      if (version === uploadVersion.current) {
        setDraft((previous) => ({ ...previous, customWallpaper: image, wallpaper: "custom" }));
      }
    } catch (error) {
      if (version === uploadVersion.current) {
        setImageError(error instanceof Error ? error.message : "Não foi possível abrir a imagem.");
      }
    } finally {
      if (version === uploadVersion.current) setLoadingImage(false);
    }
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
            setValidPaletteHex(true);
            resetTextInput();
            setEditorSession((previous) => previous + 1);
            setDraft({
              preference,
              profile,
              style,
              density,
              wallpaper,
              customPalette,
              customWallpaper,
              font,
              textColor,
            });
            setOpen(true);
          }}
        >
          <UiIcon
            icon={seasonal ? TreePine : modes[preference].icon}
            scale="toolbar"
            style={
              seasonal
                ? { color: profile === "christmasRed" ? "var(--ip-success)" : "var(--ip-accent)" }
                : undefined
            }
          />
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
          <div className="ip-appearance-controls">
            <nav aria-label="Seções de Aparência" className="ip-appearance-shortcuts">
              <Button onClick={() => showSection("palette")}>Paleta</Button>
              <Button onClick={() => showSection("typography")}>Tipografia</Button>
              <Button onClick={() => showSection("wallpaper")}>Fundo</Button>
              <Button onClick={() => showSection("density")}>Densidade</Button>
            </nav>
            <div className="ip-appearance-settings">
              <Choices
                label="Modo"
                layout="mode"
                values={modeChoices}
                selected={draft.preference}
                onChange={changeMode}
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
                sectionId={`${id}-palette`}
                values={palettes}
                selected={draft.profile}
                onChange={changePalette}
                renderChoice={(value) => {
                  const colors = getUiPalette(mode, value, draft.customPalette);
                  return (
                    <>
                      <span className="ip-appearance-swatch" aria-hidden="true">
                        <span style={{ background: colors.accent }} />
                        <span
                          style={{
                            background:
                              value === "christmasRed" ? colors.success : colors.accentSoft,
                          }}
                        />
                        <span style={{ background: colors.tertiary }} />
                      </span>
                      {UI_THEME_PROFILES[value].label}
                    </>
                  );
                }}
              />
              {draft.profile === "custom" && (
                <CustomPaletteEditor
                  key={editorSession}
                  value={draft.customPalette}
                  onChange={(palette) => change("customPalette", palette)}
                  onBaseChange={(palette) => {
                    change("customPalette", palette);
                    resetTextInput();
                  }}
                  onValidityChange={setValidPaletteHex}
                />
              )}
              <fieldset className="ip-appearance-group" id={`${id}-typography`} tabIndex={-1}>
                <legend>Tipografia</legend>
                <div className="ip-appearance-typography">
                  <label className="ip-appearance-font">
                    Fonte do texto
                    <select value={draft.font} onChange={(event) => change("font", event.currentTarget.value as UiFont)}>
                      {SELECTABLE_UI_FONTS.map((font) => (
                        <option value={font} key={font}>{UI_FONTS[font].label}</option>
                      ))}
                      {"legacy" in UI_FONTS[previousFont] && (
                        <optgroup label="Preferência anterior">
                          <option value={previousFont}>{UI_FONTS[previousFont].label}</option>
                        </optgroup>
                      )}
                    </select>
                  </label>
                  <PaletteColorInput
                    key={textColorSession}
                    label="Cor do texto"
                    hexLabel="HEX do texto"
                    value={draftTextColor}
                    onChange={(color) => {
                      if (customMode) {
                        change("customPalette", {
                          ...draft.customPalette,
                          colors: { ...draft.customPalette.colors, text: color },
                        });
                      } else {
                        change("textColor", color);
                      }
                    }}
                    onValidityChange={setValidTextHex}
                  />
                  {!customMode && (draft.textColor !== null || !validTextHex) && (
                    <Button
                      onClick={() => {
                        change("textColor", null);
                        resetTextInput();
                      }}
                    >
                      Restaurar cor do texto
                    </Button>
                  )}
                </div>
              </fieldset>
              <div className="ip-appearance-wallpaper-settings">
                <Choices
                  label="Fundo da conversa"
                  layout="wallpaper"
                  sectionId={`${id}-wallpaper`}
                  values={wallpapers}
                  selected={draft.wallpaper}
                  disabledValue={draft.customWallpaper ? undefined : "custom"}
                  onChange={(value) => change("wallpaper", value)}
                  renderChoice={(value) => (
                    <>
                      <span
                        className="ip-appearance-wallpaper-swatch"
                        aria-hidden="true"
                        data-ui-wallpaper={value}
                        data-ui-theme={mode}
                        style={customWallpaperCss(value, draft.customWallpaper) as CSSProperties}
                      />
                      {CONVERSATION_WALLPAPERS[value]}
                    </>
                  )}
                />
                <div className="ip-appearance-image-controls" aria-busy={loadingImage}>
                  <label className="ip-appearance-upload">
                    <UiIcon icon={Upload} scale="metadata" />
                    Imagem de fundo
                    <input
                      type="file"
                      aria-label="Imagem de fundo"
                      aria-describedby={`${id}-image-help`}
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (file) void selectImage(file);
                      }}
                    />
                  </label>
                  {draft.customWallpaper && (
                    <Button
                      disabled={loadingImage}
                      onClick={() => {
                        setImageError(null);
                        setDraft((previous) => ({
                          ...previous,
                          customWallpaper: null,
                          wallpaper: previous.wallpaper === "custom" ? "none" : previous.wallpaper,
                        }));
                      }}
                    >
                      Remover imagem
                    </Button>
                  )}
                  <span id={`${id}-image-help`} className="ip-appearance-image-help">
                    JPG, PNG ou WebP, até 10 MB. Salva neste navegador.
                  </span>
                  {loadingImage && <span role="status">Preparando imagem…</span>}
                </div>
                {imageError && (
                  <p role="alert" className="ip-appearance-error">
                    {imageError}
                  </p>
                )}
              </div>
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
                sectionId={`${id}-density`}
                values={densityChoices}
                selected={draft.density}
                onChange={(value) => change("density", value)}
                renderChoice={(value) => densities[value]}
              />
            </div>
          </div>
          <AppearancePreview
            {...draft}
            mode={mode}
            description={previewDescription.join(", ")}
          />
        </div>
        <DialogActions className="ip-appearance-actions">
          <Button variant="text" onClick={close}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            disabled={loadingImage || !validPaletteHex || !validTextHex}
            onClick={() => {
              if (applyAppearance(draft)) close();
              else {
                setImageError("O navegador não conseguiu salvar a imagem. Tente um arquivo menor.");
                showSection("wallpaper");
              }
            }}
          >
            Aplicar
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
