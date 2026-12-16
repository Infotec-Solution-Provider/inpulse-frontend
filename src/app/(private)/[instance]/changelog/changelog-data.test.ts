import { expect, it } from "vitest";
import { isPublished, type ChangelogEntry } from "./changelog-data";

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
  const published = { ...entry, date: "16/12/2026" };
  expect(isPublished(published, true)).toBe(true);
  expect(isPublished(published, false)).toBe(false);
  expect(isPublished({ ...published, homologOnly: false }, false)).toBe(true);
});
