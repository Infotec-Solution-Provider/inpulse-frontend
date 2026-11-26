import { describe, expect, it } from "vitest";
import {
  readDensity,
  readThemePreference,
  readThemeProfile,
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
    expect(readThemeProfile(null)).toBe("current");
    expect(readThemeProfile("unknown")).toBe("current");
    expect(readThemeProfile("constructor")).toBe("current");
  });
});
