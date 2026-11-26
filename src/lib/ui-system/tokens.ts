/** in.pulse UI foundations. Semantic roles are shared by CSS and the MUI adapter. */
export const uiPalette = {
  light: {
    bg: "#eeedf1",
    surface: "#f8f7f9",
    surfaceMuted: "#eeedf1",
    surfaceRaised: "#faf9fb",
    pressed: "#e4e2e9",
    borderSubtle: "#e5e3e9",
    border: "#d7d4df",
    text: "#292731",
    muted: "#615d6c",
    accent: "#68488d",
    accentSoft: "#ebe5f2",
    onAccent: "#faf8fc",
    danger: "#b91c1c",
    dangerSoft: "#fef2f2",
    warning: "#92400e",
    warningSoft: "#fffbeb",
    success: "#047857",
    successSoft: "#ecfdf5",
    focus: "#68488d",
  },
  dark: {
    bg: "#191a1f",
    surface: "#232429",
    surfaceMuted: "#2a2b32",
    surfaceRaised: "#2c2d34",
    pressed: "#34353e",
    borderSubtle: "#34353e",
    border: "#44454f",
    text: "#dedde3",
    muted: "#b2afbd",
    accent: "#b4a0cf",
    accentSoft: "#373042",
    onAccent: "#241c31",
    danger: "#e9a4a8",
    dangerSoft: "#402c30",
    warning: "#e1c180",
    warningSoft: "#3e3427",
    success: "#97cdb1",
    successSoft: "#283b34",
    focus: "#b4a0cf",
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
      bg: "#eceff3",
      surfaceMuted: "#e7ebf1",
      pressed: "#dce2ec",
      borderSubtle: "#e0e5ed",
      border: "#cdd5e2",
      text: "#253044",
      muted: "#475569",
      accent: "#4d558f",
      accentSoft: "#e5e8f3",
      focus: "#4d558f",
    },
    dark: {
      bg: "#1c212c",
      surface: "#252c39",
      surfaceMuted: "#2d3544",
      surfaceRaised: "#2f3747",
      pressed: "#374051",
      borderSubtle: "#374051",
      border: "#4b5769",
      text: "#dee3ec",
      muted: "#b3bfd0",
      accent: "#a5afd5",
      accentSoft: "#353b55",
      onAccent: "#21263c",
      focus: "#a5afd5",
    },
  },
  old: {
    light: {
      bg: "#eef0f1",
      surfaceMuted: "#e9ebed",
      pressed: "#dfe3e6",
      borderSubtle: "#e4e7e9",
      border: "#ced4da",
      text: "#282b2e",
      muted: "#495057",
      accent: "#9d4f46",
      accentSoft: "#f0e4e1",
      focus: "#9d4f46",
    },
    dark: {
      bg: "#1b1e21",
      surface: "#25292d",
      surfaceMuted: "#2d3136",
      surfaceRaised: "#303439",
      pressed: "#383d42",
      borderSubtle: "#383d42",
      border: "#495057",
      text: "#dfe3e7",
      muted: "#b6bdc4",
      accent: "#dfa298",
      accentSoft: "#43312e",
      onAccent: "#362321",
      focus: "#dfa298",
    },
  },
  atlantic: {
    light: {
      bg: "#eaf1ef",
      surfaceMuted: "#e4eeea",
      pressed: "#d8e6e1",
      borderSubtle: "#dce9e4",
      border: "#c9d9d4",
      text: "#263632",
      muted: "#405d58",
      accent: "#38675d",
      accentSoft: "#dfede7",
      focus: "#38675d",
    },
    dark: {
      bg: "#192523",
      surface: "#222f2d",
      surfaceMuted: "#293936",
      surfaceRaised: "#2c3b38",
      pressed: "#344541",
      borderSubtle: "#344541",
      border: "#465e58",
      text: "#dbe7e3",
      muted: "#aec3bd",
      accent: "#94c2b7",
      accentSoft: "#2b413c",
      onAccent: "#20332e",
      focus: "#94c2b7",
    },
  },
  pinky: {
    light: {
      bg: "#f2ebef",
      surfaceMuted: "#efe5eb",
      pressed: "#e9dce4",
      borderSubtle: "#ecdee6",
      border: "#dfcfd9",
      text: "#382c33",
      muted: "#6d5261",
      accent: "#8e4969",
      accentSoft: "#f0e2e9",
      focus: "#8e4969",
    },
    dark: {
      bg: "#251f23",
      surface: "#30282e",
      surfaceMuted: "#382f36",
      surfaceRaised: "#3a3138",
      pressed: "#423740",
      borderSubtle: "#423740",
      border: "#5d4a58",
      text: "#e7dce3",
      muted: "#c1aeb9",
      accent: "#cfa2b8",
      accentSoft: "#45333f",
      onAccent: "#32232c",
      focus: "#cfa2b8",
    },
  },
  graphite: {
    light: {
      bg: "#ededed",
      surface: "#f7f7f7",
      surfaceMuted: "#e9e9e9",
      surfaceRaised: "#f9f9f9",
      pressed: "#dfdfdf",
      borderSubtle: "#e3e3e3",
      border: "#c8c8c8",
      text: "#292929",
      muted: "#454545",
      accent: "#4b4b4b",
      accentSoft: "#e4e4e4",
      focus: "#4b4b4b",
    },
    dark: {
      bg: "#1d1d1d",
      surface: "#272727",
      surfaceMuted: "#2e2e2e",
      surfaceRaised: "#303030",
      pressed: "#393939",
      borderSubtle: "#393939",
      border: "#505050",
      text: "#e1e1e1",
      muted: "#b9b9b9",
      accent: "#bababa",
      accentSoft: "#383838",
      onAccent: "#252525",
      focus: "#bababa",
    },
  },
  forest: {
    light: {
      bg: "#eef0e8",
      surfaceMuted: "#e8ecdf",
      pressed: "#dfe5d3",
      borderSubtle: "#e4ead8",
      border: "#cdd8bf",
      text: "#30382a",
      muted: "#4c5a40",
      accent: "#4c6336",
      accentSoft: "#e5ebda",
      focus: "#4c6336",
    },
    dark: {
      bg: "#21271d",
      surface: "#293126",
      surfaceMuted: "#323a2c",
      surfaceRaised: "#343d2e",
      pressed: "#3c4535",
      borderSubtle: "#3c4535",
      border: "#525e46",
      text: "#e0e5d8",
      muted: "#b7c0aa",
      accent: "#adbd90",
      accentSoft: "#3b4531",
      onAccent: "#293220",
      focus: "#adbd90",
    },
  },
  amber: {
    light: {
      bg: "#f2eee6",
      surfaceMuted: "#eee8dc",
      pressed: "#e8ddcd",
      borderSubtle: "#eae1d4",
      border: "#dbcebd",
      text: "#3c3027",
      muted: "#6b5140",
      accent: "#885633",
      accentSoft: "#f0e5d6",
      focus: "#885633",
    },
    dark: {
      bg: "#26211c",
      surface: "#302923",
      surfaceMuted: "#393129",
      surfaceRaised: "#3c332b",
      pressed: "#453a30",
      borderSubtle: "#453a30",
      border: "#5e4b3e",
      text: "#e7ded3",
      muted: "#c4b5a6",
      accent: "#d5ad87",
      accentSoft: "#47382b",
      onAccent: "#33271e",
      focus: "#d5ad87",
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
