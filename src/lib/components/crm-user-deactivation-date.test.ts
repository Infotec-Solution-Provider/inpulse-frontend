import { describe, expect, it } from "vitest";
import { formatDeactivationDate } from "./crm-user-deactivation-date";

describe("Data do comprovante de desativação", () => {
  it.each([
    ["2026-12-30 11:44:00", "30/12/2026 08:44"],
    ["2026-12-30 11:44", "30/12/2026 08:44"],
    ["2026-01-01 02:59:59", "31/12/2025 23:59"],
    ["2026-01-01 03:00:00", "01/01/2026 00:00"],
    ["2026-12-30T11:44:00Z", "30/12/2026 08:44"],
  ])("mostra %s UTC no horário de Brasília", (utc, expected) => {
    expect(formatDeactivationDate(utc)).toBe(expected);
  });

  it("não exibe uma data inválida como se fosse o instante da desativação", () => {
    expect(formatDeactivationDate("")).toBe("Data indisponível");
  });
});
