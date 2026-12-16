import { describe, expect, it } from "vitest";
import { getUiFontFamily, readUiFont } from "./appearance-typography";
import {
  readConversationWallpaper,
  readDensity,
  readThemePreference,
  readThemeProfile,
  readTextColor,
  readVisualStyle,
  resolveTheme,
} from "./theme-preference";

it("defaults old or invalid style and density independently", () => {
  for (const value of [null, "unknown", "constructor"]) {
    expect(readVisualStyle(value)).toBe("current");
    expect(readDensity(value)).toBe("comfortable");
  }
  for (const value of ["current", "soft", "classic", "minimal"])
    expect(readVisualStyle(value)).toBe(value);
  expect(readDensity("compact")).toBe("compact");
  expect(readDensity("dense")).toBe("dense");
  expect(readDensity("comfortable")).toBe("comfortable");
  expect(readDensity("spacious")).toBe("spacious");
});

describe("theme preference compatibility", () => {
  it("migrates an existing explicit light or dark choice", () => {
    expect(readThemePreference(null, "light")).toBe("light");
    expect(readThemePreference(null, "dark")).toBe("dark");
  });
  it("defaults new or invalid preferences to system", () => {
    expect(readThemePreference(null, null)).toBe("system");
    expect(readThemePreference("invalid", "invalid")).toBe("system");
  });
  it("keeps an explicit system selection instead of replacing it with the last resolved legacy mode", () => {
    expect(readThemePreference("system", "dark")).toBe("system");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("system", true)).toBe("dark");
  });
  it("ignores OS changes while the user has an explicit preference", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
  it("resolves the custom preference with the palette's fixed mode", () => {
    expect(readThemePreference("custom", "light")).toBe("custom");
    expect(resolveTheme("custom", true, "light")).toBe("light");
    expect(resolveTheme("custom", false, "dark")).toBe("dark");
  });
});

describe("typography preferences", () => {
  it("keeps the consuming theme's font by default and reads a saved legacy selection", () => {
    expect(getUiFontFamily(readUiFont(null), "Inter")).toBe("Inter");
    expect(getUiFontFamily(readUiFont("constructor"), "Roboto")).toBe("Roboto");
    expect(getUiFontFamily(readUiFont("georgia"), "Inter")).toContain("Georgia");
  });

  it.each([
    ["plus-jakarta-sans", "Plus Jakarta Sans"],
    ["dm-sans", "DM Sans"],
    ["geist", "Geist"],
    ["source-sans-3", "Source Sans 3"],
    ["atkinson-hyperlegible-next", "Atkinson Hyperlegible Next"],
  ])("restores the saved key %s with the matching family", (key, family) => {
    const font = readUiFont(key);
    expect(font).toBe(key);
    expect(getUiFontFamily(font, "Inter").split(",")[0].replaceAll('"', "")).toBe(family);
  });

  it("normalizes selected hex colors and treats invalid values as the default", () => {
    expect(readTextColor(" #3A4B5C ")).toBe("#3a4b5c");
    expect(readTextColor("3a4b5c")).toBe("#3a4b5c");
    for (const value of [null, "", "#asd123", "black", "transparent"]) {
      expect(readTextColor(value)).toBeNull();
    }
  });
});

describe("theme palette preference", () => {
  it("only accepts a known palette and falls back to the current palette", () => {
    expect(readThemeProfile("old")).toBe("old");
    expect(readThemeProfile("classic")).toBe("classic");
    expect(readThemeProfile("atlantic")).toBe("atlantic");
    expect(readThemeProfile("pinky")).toBe("pinky");
    expect(readThemeProfile("graphite")).toBe("graphite");
    expect(readThemeProfile("forest")).toBe("forest");
    expect(readThemeProfile("amber")).toBe("amber");
    expect(readThemeProfile("babyBlue")).toBe("babyBlue");
    expect(readThemeProfile("lavender")).toBe("lavender");
    expect(readThemeProfile("peach")).toBe("peach");
    expect(readThemeProfile("mint")).toBe("mint");
    expect(readThemeProfile("christmas")).toBe("christmas");
    expect(readThemeProfile("christmasRed")).toBe("christmasRed");
    expect(readThemeProfile("custom")).toBe("custom");
    for (const value of ["sakura", "aizome", "matcha", "torii", "momiji", "celadon"]) {
      expect(readThemeProfile(value)).toBe(value);
    }
    expect(readThemeProfile(null)).toBe("current");
    expect(readThemeProfile("unknown")).toBe("current");
    expect(readThemeProfile("constructor")).toBe("current");
  });
});

describe("conversation wallpaper preference", () => {
  it("keeps a valid explicit wallpaper across palettes even with an older Christmas selection", () => {
    for (const value of [
      "none", "lights", "snow", "plaid", "mountains", "paper", "grid", "waves",
      "sakura", "fuji", "floral", "lavender",
      "winter", "rocks", "meadow", "autumn",
    ]) {
      expect(readConversationWallpaper(value, "current", "plaid")).toBe(value);
      expect(readConversationWallpaper(value, "christmas", "plaid")).toBe(value);
      expect(readConversationWallpaper(value, "christmasRed", "plaid")).toBe(value);
    }
  });

  it("migrates the previous background only when the Christmas palette was active", () => {
    for (const legacy of ["none", "lights", "snow", "plaid"]) {
      expect(readConversationWallpaper(null, "christmas", legacy)).toBe(legacy);
      expect(readConversationWallpaper(null, "current", legacy)).toBe("none");
      expect(readConversationWallpaper(null, "christmasRed", legacy)).toBe("none");
    }
  });

  it("uses the palette's previous default with missing or invalid stored values", () => {
    for (const value of [null, "unknown", "constructor"]) {
      expect(readConversationWallpaper(value, "christmas", value)).toBe("lights");
      expect(readConversationWallpaper(value, "current", value)).toBe("none");
      expect(readConversationWallpaper(value, "christmasRed", value)).toBe("none");
    }
  });
});
