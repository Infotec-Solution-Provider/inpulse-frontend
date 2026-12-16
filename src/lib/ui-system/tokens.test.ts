import { describe, expect, it } from "vitest";
import { CUSTOM_PALETTE_COLOR_GROUPS, normalizePaletteHex, readCustomPalette } from "./custom-palette";
import { createPilotTheme } from "./theme";
import { getCustomPaletteDefaults, getUiAppearance, getUiPalette, UI_THEME_PROFILES, uiCssVariables, type UiThemeProfile } from "./tokens";

function luminance(hex: string) {
  const channels = hex
    .slice(1)
    .match(/../g)!
    .map((channel) => parseInt(channel, 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrast(first: string, second: string) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

const profiles = Object.keys(UI_THEME_PROFILES) as UiThemeProfile[];
const variants = profiles.flatMap((profile) =>
  (["light", "dark"] as const).map((mode) => ({ profile, mode })),
);

describe.each(variants)("$profile $mode operational palette", ({ profile, mode }) => {
  const colors = getUiPalette(mode, profile);
  const surfaces = [
    colors.bg,
    colors.surface,
    colors.surfaceMuted,
    colors.surfaceRaised,
    colors.pressed,
    colors.accentSoft,
  ];

  it("keeps primary and secondary text readable on all operational surfaces", () => {
    for (const foreground of [colors.text, colors.muted]) {
      for (const background of surfaces) {
        expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it("keeps action labels and semantic state labels at AA contrast", () => {
    expect(contrast(colors.onAccent, colors.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.accent, colors.surface)).toBeGreaterThanOrEqual(4.5);
    for (const role of ["accent", "danger", "warning", "success"] as const) {
      expect(contrast(colors[role], colors[`${role}Soft`])).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("keeps keyboard focus visible across operational surfaces", () => {
    for (const background of surfaces) {
      expect(contrast(colors.focus, background)).toBeGreaterThanOrEqual(3);
    }
  });
  it("adds a distinct tertiary tint with readable notice text", () => {
    const variables = uiCssVariables(mode, profile);
    const background = variables["--ip-tertiary-soft"];
    const ink = variables["--ip-on-tertiary-soft"];

    expect(variables["--ip-tertiary"]).toBe(colors.tertiary);
    expect(colors.tertiary).toMatch(/^#[a-f0-9]{6}$/);
    expect(colors.tertiary).not.toBe(colors.accent);
    expect(contrast(ink, background)).toBeGreaterThanOrEqual(4.5);
    expect(background).not.toBe(colors.surface);
    expect(background).not.toBe(colors.messageSent ?? colors.accentSoft);
  });
  it("uses the same palette in CSS and Material UI", () => {
    const variables = uiCssVariables(mode, profile);
    const theme = createPilotTheme(mode, undefined, profile);
    expect(variables["--ip-surface-muted"]).toBe(colors.surfaceMuted);
    expect(variables["--ip-on-accent"]).toBe(colors.onAccent);
    expect(variables["--ip-accent"]).toBe(theme.palette.primary.main);
    expect(variables["--ip-surface"]).toBe(theme.palette.background.paper);
  });
});

describe("custom colors", () => {
  it("restores a saved exact palette and falls back for malformed colors", () => {
    const defaults = readCustomPalette(null, "dark");
    for (const value of ["malformed", "null", "[]", "1"]) {
      expect(readCustomPalette(value, "dark")).toEqual(defaults);
    }
    const saved = getCustomPaletteDefaults("dark", "aizome");
    saved.colors = { ...saved.colors, bg: "#12120a", text: "#ffffed" };
    expect(readCustomPalette(JSON.stringify(saved), "light")).toEqual(saved);

    const partial = readCustomPalette('{"mode":"dark","colors":{"bg":"#12120A","text":"url(remote)"}}', "light");
    expect(partial.mode).toBe("dark");
    expect(partial.colors.bg).toBe("#12120a");
    expect(partial.colors.text).toMatch(/^#[a-f0-9]{6}$/);
  });

  it("gives older custom palettes a tertiary color without changing saved roles", () => {
    const saved = getCustomPaletteDefaults("dark", "aizome");
    Reflect.deleteProperty(saved.colors, "tertiary");

    const defaults = getCustomPaletteDefaults("dark");
    const expected = { ...saved.colors, tertiary: defaults.colors.tertiary };
    expect(readCustomPalette(JSON.stringify(saved), "light").colors).toEqual(expected);
    expect(getUiPalette("light", "custom", saved)).toEqual(expected);
  });

  it("preserves a custom tertiary color and adjusts notice text if both configured tones are unreadable", () => {
    const palette = getCustomPaletteDefaults("light");
    palette.colors.surface = "#777777";
    palette.colors.tertiary = "#777777";
    palette.colors.text = "#888888";
    const variables = uiCssVariables("light", "custom", "current", "comfortable", palette);

    expect(variables["--ip-tertiary"]).toBe("#777777");
    expect(variables["--ip-text"]).toBe("#888888");
    expect(variables["--ip-on-tertiary-soft"]).toBe("#000000");
    expect(contrast(variables["--ip-on-tertiary-soft"], variables["--ip-tertiary-soft"]))
      .toBeGreaterThanOrEqual(4.5);
  });

  it("normalizes editor hex values without accepting CSS or shorthand", () => {
    expect(normalizePaletteHex("#Aa00bB")).toBe("#aa00bb");
    expect(normalizePaletteHex(" 14fc8A ")).toBe("#14fc8a");
    for (const value of [null, 123456, "#abc", "#abcdef00", "red", "url(#abcdef)"]) {
      expect(normalizePaletteHex(value)).toBeUndefined();
    }
  });

  it.each([
    { mode: "light" as const, surface: "#e1dde6", messageSent: "#efd7e2" },
    { mode: "dark" as const, surface: "#2d2c36", messageSent: "#3b3038" },
  ])("migrates previous palette colors in $mode", ({ mode, surface, messageSent }) => {
    const legacy = { accent: "#68488d", surface: "#786892" };
    const migrated = readCustomPalette(JSON.stringify(legacy), mode);
    expect(migrated.mode).toBe(mode);
    expect(migrated.colors.surface).toBe(surface);
    expect(migrated.colors.messageSent).toBe(migrated.colors.accentSoft);

    const withMessage = readCustomPalette(
      JSON.stringify({ ...legacy, message: "#f2a0ba", surfaceIntensity: 0 }),
      mode,
    );
    expect(withMessage.colors.surface).toBe(getUiPalette(mode).surface);
    expect(withMessage.colors.messageSent).toBe(messageSent);
    expect(readCustomPalette(JSON.stringify(withMessage), mode === "light" ? "dark" : "light"))
      .toEqual(withMessage);
  });

  it("keeps each editable role exact in CSS and shares the colors with Material UI", () => {
    const custom = getCustomPaletteDefaults("light", "aizome");
    const roles = [...CUSTOM_PALETTE_COLOR_GROUPS.flatMap((group) => group.fields.map(({ key }) => key)), "text"] as const;
    expect([...roles].sort()).toEqual(Object.keys(custom.colors).sort());

    for (const [index, key] of roles.entries()) {
      custom.colors[key] = `#${(index + 1).toString(16).padStart(6, "0")}`;
    }
    // Low-contrast colors are intentional here. Each role must retain the entered value.
    expect(getUiPalette("light", "custom", custom)).toEqual(custom.colors);
    expect(getUiPalette("dark", "custom", custom)).toEqual(custom.colors);
    const variables = uiCssVariables("light", "custom", "current", "comfortable", custom);
    const theme = createPilotTheme("light", undefined, "custom", "current", "comfortable", custom);
    for (const key of roles) {
      const property = `--ip-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
      expect(variables[property]).toBe(custom.colors[key]);
    }
    expect(theme.palette.primary.main).toBe(variables["--ip-accent"]);
    expect(theme.palette.background.paper).toBe(variables["--ip-surface"]);
    expect(theme.palette.text.primary).toBe(variables["--ip-text"]);
  });
});

it("applies a selected font and text color to CSS and Material UI", () => {
  const typography = { font: "plus-jakarta-sans" as const, textColor: "#49824d" };
  const custom = getCustomPaletteDefaults("light");
  const variables = uiCssVariables("light", "current", "current", "comfortable", custom, typography);
  const theme = createPilotTheme("light", undefined, "current", "current", "comfortable", custom, typography);
  expect(variables["--ip-text"]).toBe(typography.textColor);
  expect(theme.palette.text.primary).toBe(typography.textColor);
  expect(theme.typography.fontFamily).toMatch(/^"?Plus Jakarta Sans"?(?:,|$)/);
  expect(variables["--ip-font-family"]).toBe(theme.typography.fontFamily);
  expect(getUiPalette("light", "custom", custom, typography.textColor).text).toBe(custom.colors.text);
});

it("gives all four densities progressively more space", () => {
  const densities = ["dense", "compact", "comfortable", "spacious"] as const;
  const settings = densities.map((density) => getUiAppearance("light", "current", density));
  for (const key of ["navRowHeight", "queuePaddingY", "messageGap", "bubblePaddingY", "mobileBubblePaddingY"] as const) {
    const values = settings.map((setting) => setting[key]);
    expect(values).toEqual([...new Set(values)].sort((first, second) => first - second));
  }
});
