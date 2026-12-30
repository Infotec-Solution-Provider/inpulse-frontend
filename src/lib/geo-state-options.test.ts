import { describe, expect, it, vi } from "vitest";
import instancesService from "@/lib/services/instances.service";
import { createStateLookup } from "./geo-state-options";

vi.mock("@/lib/services/instances.service", () => ({ default: { getStates: vi.fn() } }));

describe("state options for customer and campaign filters", () => {
  it("searches the GEO list by code or unaccented name and submits the original code", async () => {
    const getStates = vi.mocked(instancesService.getStates).mockReset().mockResolvedValue([
      { code: "RS", name: "Rio Grande do Sul" },
      { code: "SP", name: "São Paulo" },
    ]);
    const lookup = createStateLookup();
    expect((await lookup("")).data).toHaveLength(2);
    expect((await lookup(" rs ")).data).toEqual([{ id: "RS", label: "Rio Grande do Sul" }]);
    expect(await lookup("sao paulo")).toEqual({
      data: [{ id: "SP", label: "São Paulo" }],
      page: { current: 1, hasNext: false },
      supported: true,
    });
    expect((await lookup("ZZ")).data).toEqual([]);
    expect(getStates).toHaveBeenCalledTimes(1);
  });

  it("allows another attempt after a failed or empty GEO response", async () => {
    vi.mocked(instancesService.getStates).mockReset()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ code: "PR", name: "Paraná" }]);
    const lookup = createStateLookup();
    await expect(lookup("")).rejects.toThrow("offline");
    await expect(lookup("")).rejects.toThrow("indisponível");
    expect((await lookup("PR")).data).toEqual([{ id: "PR", label: "Paraná" }]);
  });
});
