import {
  DEFAULT_UI_THEME_PROFILE,
  UI_THEME_PROFILES,
  type UiDensity,
  type UiThemeProfile,
  type UiVisualStyle,
} from "./tokens";
import { normalizePaletteHex, type CustomPalette } from "./custom-palette";
import type { AppearanceTypography } from "./appearance-typography";

export type ThemePreference = "light" | "dark" | "system" | "custom";
export type ResolvedTheme = "light" | "dark";
export const THEME_PREFERENCE_KEY = "themePreference";
export const THEME_PROFILE_KEY = "inpulse.ui-theme-profile";
export const VISUAL_STYLE_KEY = "inpulse.ui-visual-style";
export const DENSITY_KEY = "inpulse.ui-density";
export const LEGACY_CHRISTMAS_WALLPAPER_KEY = "inpulse.ui-christmas-wallpaper";
export const CONVERSATION_WALLPAPER_KEY = "inpulse.ui-conversation-wallpaper";
export const CUSTOM_PALETTE_KEY = "inpulse.ui-custom-palette";
export const UI_FONT_KEY = "inpulse.ui-font";
export const UI_TEXT_COLOR_KEY = "inpulse.ui-text-color";

export const CONVERSATION_WALLPAPERS = {
  none: "Sem textura",
  custom: "Minha imagem",
  mountains: "Montanhas",
  sakura: "Sakura",
  fuji: "Monte Fuji",
  floral: "Jardim floral",
  lavender: "Lavanda",
  winter: "Paisagem nevada",
  rocks: "Rochedos",
  meadow: "Campo verde",
  autumn: "Outono",
  paper: "Papel",
  grid: "Grade",
  waves: "Ondas",
  snow: "Neve",
  plaid: "Xadrez",
  lights: "Luzes de Natal",
} as const;

export type ConversationWallpaper = keyof typeof CONVERSATION_WALLPAPERS;

export interface AppearancePreferences extends AppearanceTypography {
  preference: ThemePreference;
  profile: UiThemeProfile;
  style: UiVisualStyle;
  density: UiDensity;
  wallpaper: ConversationWallpaper;
  customPalette: CustomPalette;
  customWallpaper: string | null;
}

export function customWallpaperCss(wallpaper: ConversationWallpaper, image: string | null) {
  return wallpaper === "custom" && image ? { "--ip-custom-wallpaper": `url("${image}")` } : {};
}

export function readTextColor(value: string | null): string | null {
  return normalizePaletteHex(value) ?? null;
}

export function readConversationWallpaper(
  value: string | null,
  profile: UiThemeProfile,
  legacyWallpaper: string | null,
): ConversationWallpaper {
  if (value !== null && Object.hasOwn(CONVERSATION_WALLPAPERS, value)) {
    return value as ConversationWallpaper;
  }
  if (profile !== "christmas") return "none";
  if (legacyWallpaper === "none" || legacyWallpaper === "snow" || legacyWallpaper === "plaid") {
    return legacyWallpaper;
  }
  return "lights";
}

export function readVisualStyle(value: string | null): UiVisualStyle {
  return value === "soft" || value === "classic" || value === "minimal" ? value : "current";
}

export function readDensity(value: string | null): UiDensity {
  return value === "compact" || value === "dense" || value === "spacious" ? value : "comfortable";
}

export function readThemeProfile(value: string | null): UiThemeProfile {
  return value !== null && Object.hasOwn(UI_THEME_PROFILES, value)
    ? (value as UiThemeProfile)
    : DEFAULT_UI_THEME_PROFILE;
}

/** A stored legacy choice wins over the new system default. */
export function readThemePreference(
  preference: string | null,
  legacyTheme: string | null,
): ThemePreference {
  if (preference === "light" || preference === "dark" || preference === "system" || preference === "custom") {
    return preference;
  }
  return legacyTheme === "light" || legacyTheme === "dark" ? legacyTheme : "system";
}

export function resolveTheme(
  preference: ThemePreference,
  systemDark: boolean,
  customMode: ResolvedTheme = "light",
): ResolvedTheme {
  if (preference === "system") return systemDark ? "dark" : "light";
  return preference === "custom" ? customMode : preference;
}
