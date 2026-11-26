import { describe, expect, it } from "vitest";
import { createPilotTheme } from "./theme";
import { getUiPalette, UI_THEME_PROFILES, uiCssVariables, type UiThemeProfile } from "./tokens";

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
  it("uses the same palette in CSS and Material UI", () => {
    const variables = uiCssVariables(mode, profile);
    const theme = createPilotTheme(mode, undefined, profile);
    expect(variables["--ip-surface-muted"]).toBe(colors.surfaceMuted);
    expect(variables["--ip-on-accent"]).toBe(colors.onAccent);
    expect(variables["--ip-accent"]).toBe(theme.palette.primary.main);
    expect(variables["--ip-surface"]).toBe(theme.palette.background.paper);
  });
});
