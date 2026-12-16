import { describe, expect, it } from "vitest";
import { parseGoalValue } from "./commercial-goal-values";

describe("valores de metas", () => {
  it.each([
    ["1234.56", 1234.56],
    ["1.234,56", 1234.56],
    ["1234,56", 1234.56],
    ["1.234", 1234],
    ["0", 0],
    ["0,00", 0],
    [" ", null],
    ["1.23,45", undefined],
    ["1234,567", undefined],
    ["1e3", undefined],
    ["-1,20", undefined],
  ])("interpreta %s sem mudar a escala", (value, expected) => {
    expect(parseGoalValue(value)).toBe(expected);
  });

  it("valida quantidade inteira separadamente de valores monetários", () => {
    expect(parseGoalValue("0", true)).toBe(0);
    expect(parseGoalValue("12", true)).toBe(12);
    expect(parseGoalValue("", true)).toBe(null);
    expect(parseGoalValue("12.05", true)).toBeUndefined();
    expect(parseGoalValue("2147483648", true)).toBeUndefined();
  });
});
