import { describe, expect, it } from "vitest";
import { normalizeSearchText } from "@/lib/utils/normalize-search-text";
import { CHANGELOG_ENTRIES } from "./changelog-data";

describe("catálogo de Novidades", () => {
  it("usa datas válidas em ordem decrescente", () => {
    const dates = CHANGELOG_ENTRIES.map((entry) => entry.date);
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
