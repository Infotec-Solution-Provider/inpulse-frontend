"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createTheme, ThemeProvider as MuiThemeProvider } from "@mui/material/styles";
import darkTheme from "@/lib/themes/dark";
import lightTheme from "@/lib/themes/light";
import { DEFAULT_UI_FONT, getUiFontFamily, readUiFont } from "@/lib/ui-system/appearance-typography";
import { readCustomPalette } from "@/lib/ui-system/custom-palette";
import { CUSTOM_WALLPAPER_KEY, readCustomWallpaper } from "@/lib/ui-system/custom-wallpaper";
import { getMuiPalette } from "@/lib/ui-system/theme";
import {
  CONVERSATION_WALLPAPER_KEY,
  CUSTOM_PALETTE_KEY,
  DENSITY_KEY,
  LEGACY_CHRISTMAS_WALLPAPER_KEY,
  readConversationWallpaper,
  readDensity,
  readTextColor,
  readThemePreference,
  readThemeProfile,
  readVisualStyle,
  resolveTheme,
  THEME_PREFERENCE_KEY,
  THEME_PROFILE_KEY,
  UI_FONT_KEY,
  UI_TEXT_COLOR_KEY,
  VISUAL_STYLE_KEY,
  type AppearancePreferences,
  type ResolvedTheme,
  type ThemePreference,
} from "@/lib/ui-system/theme-preference";
import { DEFAULT_UI_THEME_PROFILE, getCustomPaletteDefaults, getUiPalette, type UiThemeProfile } from "@/lib/ui-system/tokens";

interface ThemeContextValue extends AppearancePreferences {
  theme: ResolvedTheme;
  systemDark: boolean;
  toggleTheme: () => void;
  setPreference: (preference: ThemePreference) => void;
  setProfile: (profile: UiThemeProfile) => void;
  applyAppearance: (next: AppearancePreferences) => boolean;
}

const initialAppearance: AppearancePreferences = {
  preference: "system",
  profile: DEFAULT_UI_THEME_PROFILE,
  style: "current",
  density: "comfortable",
  wallpaper: "none",
  customPalette: getCustomPaletteDefaults("light"),
  customWallpaper: null,
  font: DEFAULT_UI_FONT,
  textColor: null,
};

const ThemeContext = createContext<ThemeContextValue>({
  ...initialAppearance,
  theme: "dark",
  systemDark: true,
  toggleTheme: () => {},
  setPreference: () => {},
  setProfile: () => {},
  applyAppearance: () => true,
});

export function useThemeContext() {
  return useContext(ThemeContext);
}

function profileForPreference(preference: ThemePreference, profile: UiThemeProfile): UiThemeProfile {
  if (preference === "custom") return "custom";
  return profile === "custom" ? DEFAULT_UI_THEME_PROFILE : profile;
}

function readAppearance(systemDark: boolean): AppearancePreferences {
  try {
    const storedProfile = readThemeProfile(localStorage.getItem(THEME_PROFILE_KEY));
    const legacyTheme = localStorage.getItem("themeMode");
    const storedPreference = readThemePreference(localStorage.getItem(THEME_PREFERENCE_KEY), legacyTheme);
    const base = resolveTheme(storedPreference, systemDark, legacyTheme === "dark" ? "dark" : "light");
    const preference = storedProfile === "custom" ? "custom" : storedPreference;
    const profile = profileForPreference(preference, storedProfile);
    const customPalette = readCustomPalette(localStorage.getItem(CUSTOM_PALETTE_KEY), base);
    const customWallpaper = readCustomWallpaper(localStorage.getItem(CUSTOM_WALLPAPER_KEY));
    const wallpaper = readConversationWallpaper(
      localStorage.getItem(CONVERSATION_WALLPAPER_KEY),
      profile,
      localStorage.getItem(LEGACY_CHRISTMAS_WALLPAPER_KEY),
    );
    return {
      preference,
      profile,
      style: readVisualStyle(localStorage.getItem(VISUAL_STYLE_KEY)),
      density: readDensity(localStorage.getItem(DENSITY_KEY)),
      wallpaper: wallpaper === "custom" && !customWallpaper ? "none" : wallpaper,
      customPalette,
      customWallpaper,
      font: readUiFont(localStorage.getItem(UI_FONT_KEY)),
      textColor: readTextColor(localStorage.getItem(UI_TEXT_COLOR_KEY)),
    };
  } catch {
    return initialAppearance;
  }
}

const keys = [
  THEME_PREFERENCE_KEY,
  "themeMode",
  THEME_PROFILE_KEY,
  VISUAL_STYLE_KEY,
  DENSITY_KEY,
  CONVERSATION_WALLPAPER_KEY,
  CUSTOM_PALETTE_KEY,
  CUSTOM_WALLPAPER_KEY,
  UI_FONT_KEY,
  UI_TEXT_COLOR_KEY,
];

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Preferences still apply in this tab when storage is unavailable.
  }
}

function createLegacyTheme(
  mode: ResolvedTheme,
  { profile, customPalette, font, textColor }: Pick<AppearancePreferences, "profile" | "customPalette" | "font" | "textColor">,
) {
  const base = mode === "dark" ? darkTheme : lightTheme;
  if (profile !== "custom" && font === DEFAULT_UI_FONT && textColor === null) return base;

  const palette = profile === "custom"
    ? getMuiPalette(mode, getUiPalette(mode, profile, customPalette))
    : { mode, ...(textColor ? { text: { primary: textColor } } : {}) };
  return createTheme({
    palette,
    typography: { fontFamily: getUiFontFamily(font, base.typography.fontFamily ?? "inherit") },
  });
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [appearance, setAppearance] = useState(initialAppearance);
  const [systemDark, setSystemDark] = useState(true);
  const [ready, setReady] = useState(false);
  const { profile, customPalette, font, textColor } = appearance;
  const themeMode = resolveTheme(appearance.preference, systemDark, appearance.customPalette.mode);
  const muiTheme = useMemo(
    () => createLegacyTheme(themeMode, { profile, customPalette, font, textColor }),
    [themeMode, profile, customPalette, font, textColor],
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncSystem = () => setSystemDark(media.matches);
    syncSystem();
    const stored = readAppearance(media.matches);
    setAppearance(stored);
    if (stored.preference === "custom") {
      save(CUSTOM_PALETTE_KEY, JSON.stringify(stored.customPalette));
      save(THEME_PROFILE_KEY, stored.profile);
    }
    save(THEME_PREFERENCE_KEY, stored.preference);
    save(CONVERSATION_WALLPAPER_KEY, stored.wallpaper);
    setReady(true);
    media.addEventListener("change", syncSystem);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || keys.includes(event.key)) setAppearance(readAppearance(media.matches));
    };
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", syncSystem);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    document.documentElement.classList.toggle("dark", themeMode === "dark");
    save("themeMode", themeMode);
  }, [ready, themeMode]);

  const setPreference = useCallback((preference: ThemePreference) => {
    const profile = profileForPreference(preference, appearance.profile);
    setAppearance((previous) => ({ ...previous, preference, profile }));
    if (preference === "custom") save(CUSTOM_PALETTE_KEY, JSON.stringify(customPalette));
    if (profile !== appearance.profile) save(THEME_PROFILE_KEY, profile);
    save(THEME_PREFERENCE_KEY, preference);
  }, [appearance.profile, customPalette]);
  const setProfile = useCallback((profile: UiThemeProfile) => {
    const preference = profile === "custom"
      ? "custom"
      : appearance.preference === "custom" ? themeMode : appearance.preference;
    setAppearance((previous) => ({ ...previous, preference, profile }));
    if (preference === "custom") save(CUSTOM_PALETTE_KEY, JSON.stringify(customPalette));
    save(THEME_PROFILE_KEY, profile);
    if (preference !== appearance.preference) save(THEME_PREFERENCE_KEY, preference);
  }, [appearance.preference, customPalette, themeMode]);
  const applyAppearance = useCallback((next: AppearancePreferences) => {
    if (next.customWallpaper !== appearance.customWallpaper) {
      try {
        if (next.customWallpaper) localStorage.setItem(CUSTOM_WALLPAPER_KEY, next.customWallpaper);
        else localStorage.removeItem(CUSTOM_WALLPAPER_KEY);
      } catch {
        return false;
      }
    }
    const textColor = readTextColor(next.textColor);
    const profile = profileForPreference(next.preference, next.profile);
    setAppearance({ ...next, profile, textColor });
    save(THEME_PREFERENCE_KEY, next.preference);
    save(THEME_PROFILE_KEY, profile);
    save(VISUAL_STYLE_KEY, next.style);
    save(DENSITY_KEY, next.density);
    save(CONVERSATION_WALLPAPER_KEY, next.wallpaper);
    save(CUSTOM_PALETTE_KEY, JSON.stringify(next.customPalette));
    save(UI_FONT_KEY, next.font);
    save(UI_TEXT_COLOR_KEY, textColor ?? "");
    return true;
  }, [appearance.customWallpaper]);
  const toggleTheme = useCallback(() => {
    setPreference(themeMode === "dark" ? "light" : "dark");
  }, [setPreference, themeMode]);
  const value = useMemo(
    () => ({
      ...appearance,
      theme: themeMode,
      systemDark,
      toggleTheme,
      setPreference,
      setProfile,
      applyAppearance,
    }),
    [appearance, themeMode, systemDark, toggleTheme, setPreference, setProfile, applyAppearance],
  );

  return (
    <ThemeContext.Provider value={value}>
      <MuiThemeProvider theme={muiTheme}>
        {children}
      </MuiThemeProvider>
    </ThemeContext.Provider>
  );
}
