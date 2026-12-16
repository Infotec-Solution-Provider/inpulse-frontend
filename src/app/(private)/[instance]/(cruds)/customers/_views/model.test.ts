import { afterEach, describe, expect, it, vi } from "vitest";
import { canCustomizeRegisteredCustomers } from "./model";

afterEach(() => vi.unstubAllEnvs());

describe("access to registered customer views", () => {
  it("adds the Infotec administrator only to the homolog build", () => {
    vi.stubEnv("NEXT_PUBLIC_HOMOLOG_LEGACY_FEATURE_ACCESS", "false");
    expect(canCustomizeRegisteredCustomers("infotec", "ADMIN")).toBe(false);
    expect(canCustomizeRegisteredCustomers("suprimaxxi", "ADMIN")).toBe(true);

    vi.stubEnv("NEXT_PUBLIC_HOMOLOG_LEGACY_FEATURE_ACCESS", "true");
    expect(canCustomizeRegisteredCustomers(" Infotec ", "ADMIN")).toBe(true);
    expect(canCustomizeRegisteredCustomers("infotec", "OPERADOR")).toBe(false);
    expect(canCustomizeRegisteredCustomers("suprimaxxi", "OPERADOR")).toBe(false);
    expect(canCustomizeRegisteredCustomers("odim", "ADMIN")).toBe(false);
  });
});
