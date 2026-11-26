"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ThemeProvider as MuiThemeProvider } from "@mui/material/styles";
import darkTheme from "@/lib/themes/dark";
import lightTheme from "@/lib/themes/light";
import {
  DENSITY_KEY,
  readDensity,
  readThemePreference,
  readThemeProfile,
  readVisualStyle,
  resolveTheme,
  THEME_PREFERENCE_KEY,
  THEME_PROFILE_KEY,
  VISUAL_STYLE_KEY,
  type AppearancePreferences,
  type ResolvedTheme,
  type ThemePreference,
} from "@/lib/ui-system/theme-preference";
import { DEFAULT_UI_THEME_PROFILE, type UiThemeProfile } from "@/lib/ui-system/tokens";

interface ThemeContextValue extends AppearancePreferences {
  theme: ResolvedTheme;
  systemDark: boolean;
  toggleTheme: () => void;
  setPreference: (preference: ThemePreference) => void;
  setProfile: (profile: UiThemeProfile) => void;
  applyAppearance: (next: AppearancePreferences) => void;
}

const initialAppearance: AppearancePreferences = {
  preference: "system",
  profile: DEFAULT_UI_THEME_PROFILE,
  style: "current",
  density: "comfortable",
};

const ThemeContext = createContext<ThemeContextValue>({
  ...initialAppearance,
  theme: "dark",
  systemDark: true,
  toggleTheme: () => {},
  setPreference: () => {},
  setProfile: () => {},
  applyAppearance: () => {},
});

export function useThemeContext() {
  return useContext(ThemeContext);
}

function readAppearance(): AppearancePreferences {
  try {
    return {
      preference: readThemePreference(
        localStorage.getItem(THEME_PREFERENCE_KEY),
        localStorage.getItem("themeMode"),
      ),
      profile: readThemeProfile(localStorage.getItem(THEME_PROFILE_KEY)),
      style: readVisualStyle(localStorage.getItem(VISUAL_STYLE_KEY)),
      density: readDensity(localStorage.getItem(DENSITY_KEY)),
    };
  } catch {
    return initialAppearance;
  }
}

const keys = [THEME_PREFERENCE_KEY, "themeMode", THEME_PROFILE_KEY, VISUAL_STYLE_KEY, DENSITY_KEY];

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Preferences still apply in this tab when storage is unavailable.
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [appearance, setAppearance] = useState(initialAppearance);
  const [systemDark, setSystemDark] = useState(true);
  const [ready, setReady] = useState(false);
  const themeMode = resolveTheme(appearance.preference, systemDark);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncSystem = () => setSystemDark(media.matches);
    syncSystem();
    const stored = readAppearance();
    setAppearance(stored);
    save(THEME_PREFERENCE_KEY, stored.preference);
    setReady(true);
    media.addEventListener("change", syncSystem);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || keys.includes(event.key)) setAppearance(readAppearance());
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
    setAppearance((previous) => ({ ...previous, preference }));
    save(THEME_PREFERENCE_KEY, preference);
  }, []);
  const setProfile = useCallback((profile: UiThemeProfile) => {
    setAppearance((previous) => ({ ...previous, profile }));
    save(THEME_PROFILE_KEY, profile);
  }, []);
  const applyAppearance = useCallback((next: AppearancePreferences) => {
    setAppearance(next);
    save(THEME_PREFERENCE_KEY, next.preference);
    save(THEME_PROFILE_KEY, next.profile);
    save(VISUAL_STYLE_KEY, next.style);
    save(DENSITY_KEY, next.density);
  }, []);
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
      <MuiThemeProvider theme={themeMode === "dark" ? darkTheme : lightTheme}>
        {children}
      </MuiThemeProvider>
    </ThemeContext.Provider>
  );
}
