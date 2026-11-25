/** in.pulse UI foundations. Semantic roles are shared by CSS and the MUI adapter. */
export const uiPalette = {
  light: {
    bg: "#f6f6f8",
    surface: "#ffffff",
    surfaceMuted: "#f0f0f3",
    surfaceRaised: "#ffffff",
    pressed: "#e6e6ed",
    borderSubtle: "#e8e8ed",
    border: "#d9d9e1",
    text: "#202027",
    muted: "#62626f",
    accent: "#6d28d9",
    accentSoft: "#f0e9fc",
    onAccent: "#ffffff",
    danger: "#b91c1c",
    dangerSoft: "#fef2f2",
    warning: "#92400e",
    warningSoft: "#fffbeb",
    success: "#047857",
    successSoft: "#ecfdf5",
    focus: "#7c3aed",
  },
  dark: {
    bg: "#101114",
    surface: "#191a1f",
    surfaceMuted: "#22232a",
    surfaceRaised: "#22232a",
    pressed: "#2c2d35",
    borderSubtle: "#2c2d35",
    border: "#393a45",
    text: "#f4f4f6",
    muted: "#b0b0bf",
    accent: "#c4b5fd",
    accentSoft: "#302044",
    onAccent: "#24103d",
    danger: "#fca5a5",
    dangerSoft: "#3e2025",
    warning: "#fcd34d",
    warningSoft: "#3c3020",
    success: "#6ee7b7",
    successSoft: "#15352e",
    focus: "#c4b5fd",
  },
} as const;

export type UiMode = keyof typeof uiPalette;
type UiColors = { [Role in keyof (typeof uiPalette)["light"]]: string };

export const DEFAULT_UI_THEME_PROFILE = "current";

export const UI_THEME_PROFILES = {
  current: { label: "New" },
  classic: { label: "Classic" },
  old: { label: "Legacy" },
  atlantic: { label: "Atlantic" },
  pinky: { label: "Pinky" },
  graphite: { label: "Graphite" },
  forest: { label: "Forest" },
  amber: { label: "Amber" },
} as const;

export type UiThemeProfile = keyof typeof UI_THEME_PROFILES;

const profileColors: Record<
  Exclude<UiThemeProfile, typeof DEFAULT_UI_THEME_PROFILE>,
  Record<UiMode, Partial<UiColors>>
> = {
  classic: {
    light: {
      bg: "#f1f5f9",
      surfaceMuted: "#e2e8f0",
      pressed: "#cbd5e1",
      borderSubtle: "#e2e8f0",
      border: "#cbd5e1",
      text: "#0f172a",
      muted: "#475569",
      accent: "#4338ca",
      accentSoft: "#e0e7ff",
      focus: "#4f46e5",
    },
    dark: {
      bg: "#0f172a",
      surface: "#1e293b",
      surfaceMuted: "#273449",
      surfaceRaised: "#263449",
      pressed: "#334155",
      borderSubtle: "#334155",
      border: "#475569",
      text: "#f1f5f9",
      muted: "#cbd5e1",
      accent: "#a5b4fc",
      accentSoft: "#312e55",
      onAccent: "#1e1b4b",
      focus: "#a5b4fc",
    },
  },
  old: {
    light: {
      bg: "#f8f9fa",
      surfaceMuted: "#f0f1f3",
      pressed: "#dee2e6",
      borderSubtle: "#e9ecef",
      border: "#ced4da",
      text: "#15171a",
      muted: "#495057",
      accent: "#b53627",
      accentSoft: "#fce9e5",
      focus: "#b53627",
    },
    dark: {
      bg: "#15171a",
      surface: "#212529",
      surfaceMuted: "#2b2f33",
      surfaceRaised: "#2b2f33",
      pressed: "#383d42",
      borderSubtle: "#383d42",
      border: "#495057",
      text: "#f0f5fa",
      muted: "#adb5bd",
      accent: "#ff9a8b",
      accentSoft: "#482b28",
      onAccent: "#38150f",
      focus: "#ff9a8b",
    },
  },
  atlantic: {
    light: {
      bg: "#eff7f5",
      surfaceMuted: "#e3f0ed",
      pressed: "#cfe5df",
      borderSubtle: "#dbece7",
      border: "#c2dcd5",
      text: "#102c2a",
      muted: "#405d58",
      accent: "#126b61",
      accentSoft: "#d8efe8",
      focus: "#126b61",
    },
    dark: {
      bg: "#0c1b1a",
      surface: "#122725",
      surfaceMuted: "#19332f",
      surfaceRaised: "#19332f",
      pressed: "#24423e",
      borderSubtle: "#24423e",
      border: "#385650",
      text: "#e8f5f2",
      muted: "#abc7c1",
      accent: "#77ddc6",
      accentSoft: "#173e36",
      onAccent: "#0b3027",
      focus: "#77ddc6",
    },
  },
  pinky: {
    light: {
      bg: "#fff5f8",
      surfaceMuted: "#faeaf0",
      pressed: "#f2dce6",
      borderSubtle: "#f3e1e8",
      border: "#e7cdd9",
      text: "#311522",
      muted: "#6d4659",
      accent: "#a61b58",
      accentSoft: "#fbe3ee",
      focus: "#a61b58",
    },
    dark: {
      bg: "#201219",
      surface: "#2b1924",
      surfaceMuted: "#372333",
      surfaceRaised: "#372333",
      pressed: "#462d3e",
      borderSubtle: "#462d3e",
      border: "#64445a",
      text: "#fff1f7",
      muted: "#d5afc1",
      accent: "#ffa9cf",
      accentSoft: "#4c233b",
      onAccent: "#3b1228",
      focus: "#ffa9cf",
    },
  },
  graphite: {
    light: {
      bg: "#f4f4f4",
      surfaceMuted: "#ebebeb",
      pressed: "#dcdcdc",
      borderSubtle: "#e3e3e3",
      border: "#c8c8c8",
      text: "#151515",
      muted: "#454545",
      accent: "#2c2c2c",
      accentSoft: "#e4e4e4",
      focus: "#303030",
    },
    dark: {
      bg: "#121212",
      surface: "#1d1d1d",
      surfaceMuted: "#272727",
      surfaceRaised: "#272727",
      pressed: "#353535",
      borderSubtle: "#353535",
      border: "#555555",
      text: "#fafafa",
      muted: "#d0d0d0",
      accent: "#eeeeee",
      accentSoft: "#323232",
      onAccent: "#191919",
      focus: "#eeeeee",
    },
  },
  forest: {
    light: {
      bg: "#f4f6ed",
      surfaceMuted: "#e9eedf",
      pressed: "#dce5cd",
      borderSubtle: "#e4ead8",
      border: "#cdd8bf",
      text: "#24301b",
      muted: "#4c5a40",
      accent: "#3e5a26",
      accentSoft: "#e1ebd2",
      focus: "#3e5a26",
    },
    dark: {
      bg: "#161c11",
      surface: "#202719",
      surfaceMuted: "#2b3421",
      surfaceRaised: "#2b3421",
      pressed: "#39442c",
      borderSubtle: "#39442c",
      border: "#566044",
      text: "#f2f6e8",
      muted: "#c2cdb1",
      accent: "#bedb8c",
      accentSoft: "#354525",
      onAccent: "#202b12",
      focus: "#bedb8c",
    },
  },
  amber: {
    light: {
      bg: "#fbf5ea",
      surfaceMuted: "#f4e9d8",
      pressed: "#ebdcc4",
      borderSubtle: "#f0e3d1",
      border: "#dfcdb4",
      text: "#342419",
      muted: "#6b5140",
      accent: "#8b451f",
      accentSoft: "#f8e5ce",
      focus: "#8b451f",
    },
    dark: {
      bg: "#211811",
      surface: "#2d2119",
      surfaceMuted: "#382a20",
      surfaceRaised: "#382a20",
      pressed: "#483528",
      borderSubtle: "#483528",
      border: "#694e38",
      text: "#fff4e7",
      muted: "#d8bcaa",
      accent: "#ffc28c",
      accentSoft: "#503422",
      onAccent: "#351c10",
      focus: "#ffc28c",
    },
  },
};

export function getUiPalette(
  mode: UiMode,
  profile: UiThemeProfile = DEFAULT_UI_THEME_PROFILE,
): UiColors {
  return profile === DEFAULT_UI_THEME_PROFILE
    ? uiPalette[mode]
    : { ...uiPalette[mode], ...profileColors[profile][mode] };
}

export const uiShadows = {
  light: {
    menu: "0 8px 28px rgb(20 20 30 / 12%)",
    overlay: "0 20px 64px rgb(20 20 30 / 18%)",
  },
  dark: {
    menu: "0 8px 28px rgb(0 0 0 / 32%)",
    overlay: "0 20px 64px rgb(0 0 0 / 44%)",
  },
} as const;
export const uiFontFamily =
  '"Inter", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
export const uiMetrics = {
  space: [0, 4, 8, 12, 16, 24, 32, 48],
  controlRadius: 8,
  panelRadius: 12,
  controlHeight: 36,
  touchHeight: 44,
  filterPanel: 480,
  detailPanel: 720,
  navigationExpanded: 240,
  navigationCollapsed: 64,
  motionMs: 160,
} as const;

export function uiCssVariables(mode: UiMode, profile?: UiThemeProfile): Record<string, string> {
  return Object.fromEntries(
    Object.entries({
      ...getUiPalette(mode, profile),
      shadowMenu: uiShadows[mode].menu,
      shadowOverlay: uiShadows[mode].overlay,
    }).map(([key, value]) => [
      `--ip-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`,
      value,
    ]),
  );
}

/** Stable chart series in both themes. Product statuses use uiPalette. */
export const reportSeriesColors = {
  light: ["#6d28d9", "#0e7490", "#a16207", "#047857", "#be123c", "#475569"],
  dark: ["#c4b5fd", "#67e8f9", "#fcd34d", "#6ee7b7", "#fda4af", "#cbd5e1"],
} as const;
