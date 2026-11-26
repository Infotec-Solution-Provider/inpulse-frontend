import {
  DEFAULT_UI_THEME_PROFILE,
  UI_THEME_PROFILES,
  type UiDensity,
  type UiThemeProfile,
  type UiVisualStyle,
} from "./tokens";

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";
export const THEME_PREFERENCE_KEY = "themePreference";
export const THEME_PROFILE_KEY = "inpulse.ui-theme-profile";
export const VISUAL_STYLE_KEY = "inpulse.ui-visual-style";
export const DENSITY_KEY = "inpulse.ui-density";

export interface AppearancePreferences {
  preference: ThemePreference;
  profile: UiThemeProfile;
  style: UiVisualStyle;
  density: UiDensity;
}

export function readVisualStyle(value: string | null): UiVisualStyle {
  return value === "soft" || value === "classic" || value === "minimal" ? value : "current";
}

export function readDensity(value: string | null): UiDensity {
  return value === "compact" ? "compact" : "comfortable";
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
  if (preference === "light" || preference === "dark" || preference === "system") return preference;
  return legacyTheme === "light" || legacyTheme === "dark" ? legacyTheme : "system";
}

export function resolveTheme(preference: ThemePreference, systemDark: boolean): ResolvedTheme {
  return preference === "system" ? (systemDark ? "dark" : "light") : preference;
}
