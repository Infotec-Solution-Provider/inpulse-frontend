import { describe, expect, it } from "vitest";
import { normalizeSearchText } from "@/lib/utils/normalize-search-text";
import { CHANGELOG_ENTRIES, isPublished, type ChangelogEntry } from "./changelog-data";

describe("catálogo de Novidades", () => {
  it("usa datas válidas em ordem decrescente", () => {
    const dates = CHANGELOG_ENTRIES.map((entry) => entry.date).filter((date) => date !== null);
    for (const date of dates) {
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Date(date).toISOString().slice(0, 10)).toBe(date);
    }
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it("identifica cada entrega com um título único, uma descrição e uma categoria", () => {
    const titles = new Set<string>();
    for (const entry of CHANGELOG_ENTRIES) {
      const title = normalizeSearchText(entry.title).trim();
      expect(title).not.toBe("");
      expect(titles.has(title), entry.title).toBe(false);
      titles.add(title);
      expect(entry.description.trim(), entry.title).not.toBe("");
      expect(["novidade", "melhoria", "correcao"]).toContain(entry.category);
    }
  });
});

it("reserva as notas sem data e separa a homologação da produção", () => {
  const entry: ChangelogEntry = {
    date: null,
    title: "Nota em revisão",
    description: "Descrição em revisão",
    homologOnly: true,
    category: "melhoria",
  };
  expect(isPublished(entry, true)).toBe(false);
  expect(isPublished(entry, false)).toBe(false);
  const published = { ...entry, date: "2026-12-16" };
  expect(isPublished(published, true)).toBe(true);
  expect(isPublished(published, false)).toBe(false);
  expect(isPublished({ ...published, homologOnly: false }, false)).toBe(true);
});
