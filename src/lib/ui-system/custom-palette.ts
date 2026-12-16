import { getCustomPaletteDefaults, uiPalette, type UiColors, type UiMode } from "./tokens";
import { luminance, mix } from "./palette-colors";

export interface CustomPalette {
  mode: UiMode;
  colors: Record<keyof UiColors, string>;
}

export const CUSTOM_PALETTE_COLOR_GROUPS: readonly {
  label: string;
  fields: readonly { key: keyof UiColors; label: string }[];
}[] = [
  {
    label: "Fundos e superfícies",
    fields: [
      { key: "bg", label: "Cor de fundo do aplicativo" },
      { key: "surface", label: "Superfície principal" },
      { key: "surfaceMuted", label: "Superfície secundária" },
      { key: "surfaceRaised", label: "Superfície de diálogos" },
      { key: "pressed", label: "Superfície ao pressionar" },
    ],
  },
  {
    label: "Bordas e foco",
    fields: [
      { key: "border", label: "Borda principal" },
      { key: "borderSubtle", label: "Borda discreta" },
      { key: "focus", label: "Contorno de foco" },
    ],
  },
  {
    label: "Destaques e mensagens",
    fields: [
      { key: "accent", label: "Cor de destaque" },
      { key: "accentSoft", label: "Fundo de destaque" },
      { key: "onAccent", label: "Texto sobre destaque" },
      { key: "tertiary", label: "Cor terciária" },
      { key: "muted", label: "Cor do texto secundário" },
      { key: "messageSent", label: "Mensagens enviadas" },
    ],
  },
  {
    label: "Estados",
    fields: [
      { key: "danger", label: "Erro" },
      { key: "dangerSoft", label: "Fundo de erro" },
      { key: "warning", label: "Aviso" },
      { key: "warningSoft", label: "Fundo de aviso" },
      { key: "success", label: "Sucesso" },
      { key: "successSoft", label: "Fundo de sucesso" },
    ],
  },
];

const DEFAULT_SURFACE_INTENSITY = 50;
const legacyColors = {
  accent: "#68488d",
  surface: "#786892",
};

export function normalizePaletteHex(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const digits = /^#?([a-f0-9]{6})$/i.exec(value.trim())?.[1];
  return digits === undefined ? undefined : `#${digits.toLowerCase()}`;
}

function readHex(value: unknown): string | undefined {
  return typeof value === "string" && /^#[a-f0-9]{6}$/i.test(value) ? value.toLowerCase() : undefined;
}

function readIntensity(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100
    ? value
    : undefined;
}

interface StoredPalette {
  mode?: unknown;
  colors?: Partial<Record<keyof UiColors, unknown>>;
  accent?: unknown;
  surface?: unknown;
  message?: unknown;
  surfaceIntensity?: unknown;
}

export function readCustomPalette(value: string | null, previousMode: UiMode): CustomPalette {
  if (value === null) return getCustomPaletteDefaults(previousMode);
  try {
    const data = JSON.parse(value) as StoredPalette | null;
    if (data?.colors && typeof data.colors === "object") {
      const mode = data.mode === "dark" || data.mode === "light" ? data.mode : previousMode;
      const palette = getCustomPaletteDefaults(mode);
      for (const key of Object.keys(palette.colors) as (keyof UiColors)[]) {
        palette.colors[key] = readHex(data.colors[key]) ?? palette.colors[key];
      }
      return palette;
    }
    if (data && (Object.hasOwn(data, "accent") || Object.hasOwn(data, "surface"))) {
      return { mode: previousMode, colors: migrateLegacyColors(previousMode, data) };
    }
    return getCustomPaletteDefaults(previousMode);
  } catch {
    return getCustomPaletteDefaults(previousMode);
  }
}

function readableTone(color: string, lighten: boolean, references: string[]): string {
  const edge = lighten ? "#ffffff" : "#000000";
  const levels = references.map(luminance);
  const limitingColor = lighten ? Math.max(...levels) : Math.min(...levels);

  // Keep the requested tone whenever it is readable against all reference colors.
  for (let step = 0; step < 16; step++) {
    const candidate = mix(color, edge, step / 16);
    const level = luminance(candidate);
    const ratio = lighten
      ? (level + 0.05) / (limitingColor + 0.05)
      : (limitingColor + 0.05) / (level + 0.05);
    if (ratio >= 4.5) return candidate;
  }
  return edge;
}

// Preserve the displayed colors of palettes stored by the previous editor.
function migrateLegacyColors(mode: UiMode, palette: StoredPalette | null): Required<UiColors> {
  const base = uiPalette[mode];
  const light = mode === "light";
  const surface = readHex(palette?.surface) ?? legacyColors.surface;
  const chosenAccent = readHex(palette?.accent) ?? legacyColors.accent;
  const message = readHex(palette?.message);
  const intensity = readIntensity(palette?.surfaceIntensity) ?? DEFAULT_SURFACE_INTENSITY;
  const defaultTint = light ? 0.18 : 0.12;
  const maxTint = light ? 0.30 : 0.20;
  const tint = intensity <= DEFAULT_SURFACE_INTENSITY
    ? defaultTint * (intensity / DEFAULT_SURFACE_INTENSITY)
    : defaultTint + (maxTint - defaultTint) * ((intensity - DEFAULT_SURFACE_INTENSITY) / DEFAULT_SURFACE_INTENSITY);
  const surfaces = {
    bg: mix(base.bg, surface, tint),
    surface: mix(base.surface, surface, tint),
    surfaceMuted: mix(base.surfaceMuted, surface, tint),
    surfaceRaised: mix(base.surfaceRaised, surface, tint),
    pressed: mix(base.pressed, surface, tint),
    accentSoft: mix(base.surfaceMuted, chosenAccent, defaultTint),
  };
  const backgrounds = Object.values(surfaces);
  const accent = readableTone(chosenAccent, !light, backgrounds);
  const muted = readableTone(light ? "#494452" : "#d0ccd8", !light, backgrounds);

  return {
    ...base,
    ...surfaces,
    border: mix(base.border, surface, tint),
    borderSubtle: mix(base.borderSubtle, surface, tint),
    muted,
    accent,
    onAccent: light ? "#ffffff" : "#000000",
    focus: accent,
    messageSent: message === undefined
      ? surfaces.accentSoft
      : readableTone(mix(base.surfaceMuted, message, light ? 0.28 : 0.18), light, [base.text, muted, accent]),
  };
}
