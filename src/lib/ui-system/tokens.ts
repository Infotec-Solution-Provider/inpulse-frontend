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
  current: { label: "in.pulse Atual" },
  classic: { label: "in.pulse Clássico" },
  old: { label: "in.pulse Legado" },
  atlantic: { label: "Atlântico" },
  pinky: { label: "Rosa Antigo" },
  graphite: { label: "Grafite" },
  forest: { label: "Verde Floresta" },
  amber: { label: "Âmbar" },
  babyBlue: { label: "Azul Bebê" },
  lavender: { label: "Lavanda" },
  peach: { label: "Pêssego" },
  mint: { label: "Menta" },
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
  babyBlue: {
    light: {
      bg: "#e8f0f5",
      surface: "#f4f8fa",
      surfaceMuted: "#e3edf4",
      surfaceRaised: "#f7fafb",
      pressed: "#d8e7f1",
      borderSubtle: "#dce8f0",
      border: "#c5d8e5",
      text: "#263846",
      muted: "#4d6273",
      accent: "#3c6481",
      accentSoft: "#dcecf5",
      focus: "#3c6481",
    },
    dark: {
      bg: "#1c2730",
      surface: "#253440",
      surfaceMuted: "#2b3a47",
      surfaceRaised: "#30414e",
      pressed: "#364959",
      borderSubtle: "#364959",
      border: "#4a6172",
      text: "#dee9f0",
      muted: "#b0c4d2",
      accent: "#9fbed4",
      accentSoft: "#344b5b",
      onAccent: "#243642",
      focus: "#9fbed4",
    },
  },
  lavender: {
    light: {
      bg: "#efedf5",
      surface: "#f7f5fa",
      surfaceMuted: "#eae7f3",
      surfaceRaised: "#faf8fc",
      pressed: "#e2ddef",
      borderSubtle: "#e6e1f0",
      border: "#d7cee8",
      text: "#332d44",
      muted: "#625973",
      accent: "#605484",
      accentSoft: "#e9e2f4",
      focus: "#605484",
    },
    dark: {
      bg: "#242231",
      surface: "#2f2c3e",
      surfaceMuted: "#373347",
      surfaceRaised: "#3a364d",
      pressed: "#454058",
      borderSubtle: "#454058",
      border: "#5a5271",
      text: "#e5e0ee",
      muted: "#bfb6ce",
      accent: "#bdb1d6",
      accentSoft: "#443b58",
      onAccent: "#30283e",
      focus: "#bdb1d6",
    },
  },
  peach: {
    light: {
      bg: "#f3ebe6",
      surface: "#faf5f1",
      surfaceMuted: "#f0e5de",
      surfaceRaised: "#fcf8f4",
      pressed: "#eadbd1",
      borderSubtle: "#eee1d8",
      border: "#e0cfc3",
      text: "#3e302a",
      muted: "#6e554b",
      accent: "#8a5142",
      accentSoft: "#f1e0d6",
      focus: "#8a5142",
    },
    dark: {
      bg: "#2a221f",
      surface: "#352a26",
      surfaceMuted: "#3b302a",
      surfaceRaised: "#3f322c",
      pressed: "#493b34",
      borderSubtle: "#493b34",
      border: "#644e43",
      text: "#ebdfd8",
      muted: "#c9b5a9",
      accent: "#daa996",
      accentSoft: "#4b3830",
      onAccent: "#382923",
      focus: "#daa996",
    },
  },
  mint: {
    light: {
      bg: "#e9f2eb",
      surface: "#f4f8f4",
      surfaceMuted: "#e3eee6",
      surfaceRaised: "#f7faf7",
      pressed: "#d8e8dc",
      borderSubtle: "#dce9df",
      border: "#cadcd0",
      text: "#2a382f",
      muted: "#4e6255",
      accent: "#426850",
      accentSoft: "#deeee1",
      focus: "#426850",
    },
    dark: {
      bg: "#1e2823",
      surface: "#28342d",
      surfaceMuted: "#2f3d35",
      surfaceRaised: "#324037",
      pressed: "#3a4a40",
      borderSubtle: "#3a4a40",
      border: "#4f6556",
      text: "#dfe9e0",
      muted: "#b4c6b9",
      accent: "#a2c5ad",
      accentSoft: "#354a3d",
      onAccent: "#273a2e",
      focus: "#a2c5ad",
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

export type UiVisualStyle = "current" | "soft" | "classic" | "minimal";
export type UiDensity = "comfortable" | "compact";

const styleMetrics = {
  current: {
    controlRadius: uiMetrics.controlRadius,
    panelRadius: uiMetrics.panelRadius,
    bubbleRadius: 12,
    bubbleTailRadius: 4,
  },
  soft: { controlRadius: 12, panelRadius: 18, bubbleRadius: 18, bubbleTailRadius: 6 },
  classic: { controlRadius: 3, panelRadius: 4, bubbleRadius: 5, bubbleTailRadius: 1 },
  minimal: { controlRadius: 6, panelRadius: 8, bubbleRadius: 9, bubbleTailRadius: 2 },
} as const;

const densityMetrics = {
  comfortable: {
    navRowHeight: 36,
    navPaddingY: 6,
    queuePaddingY: 16,
    messageGap: 12,
    bubblePaddingY: 10,
    mobileBubblePaddingY: 8,
  },
  compact: {
    navRowHeight: 32,
    navPaddingY: 3,
    queuePaddingY: 8,
    messageGap: 6,
    bubblePaddingY: 6,
    mobileBubblePaddingY: 5,
  },
} as const;

export function getUiAppearance(mode: UiMode, style: UiVisualStyle, density: UiDensity) {
  const classic = style === "classic";
  const minimal = style === "minimal";
  const soft = style === "soft";
  const panelShadow =
    mode === "light" ? "0 3px 12px rgb(30 25 40 / 7%)" : "0 3px 12px rgb(0 0 0 / 18%)";
  return {
    ...styleMetrics[style],
    ...densityMetrics[density],
    rowDivider: minimal ? "transparent" : classic ? "var(--ip-border)" : "var(--ip-border-subtle)",
    headerDivider: classic ? "var(--ip-border)" : "var(--ip-border-subtle)",
    headerBg: classic ? "var(--ip-surface-muted)" : "var(--ip-surface)",
    panelBorder: minimal ? "transparent" : soft ? "var(--ip-border-subtle)" : "var(--ip-border)",
    panelShadow: soft ? panelShadow : "none",
    shadowMenu: minimal ? "none" : soft ? panelShadow : uiShadows[mode].menu,
    shadowOverlay: minimal ? "none" : soft ? panelShadow : uiShadows[mode].overlay,
  };
}

export function uiCssVariables(
  mode: UiMode,
  profile?: UiThemeProfile,
  style: UiVisualStyle = "current",
  density: UiDensity = "comfortable",
): Record<string, string> {
  return Object.fromEntries(
    Object.entries({
      ...getUiPalette(mode, profile),
      ...getUiAppearance(mode, style, density),
    }).map(([key, value]) => [
      `--ip-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`,
      typeof value === "number" ? `${value}px` : value,
    ]),
  );
}

/** Stable chart series in both themes. Product statuses use uiPalette. */
export const reportSeriesColors = {
  light: ["#6d28d9", "#0e7490", "#a16207", "#047857", "#be123c", "#475569"],
  dark: ["#c4b5fd", "#67e8f9", "#fcd34d", "#6ee7b7", "#fda4af", "#cbd5e1"],
} as const;
