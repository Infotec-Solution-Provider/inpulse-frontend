import { beforeEach, expect, it, vi } from "vitest";
import chatClosureDatesService from "./chat-closure-dates.service";

const { put } = vi.hoisted(() => ({ put: vi.fn() }));
vi.mock("@/lib/sdk-local/api-client", () => ({
  default: class {
    ax = { put };
  },
}));

beforeEach(() => vi.clearAllMocks());

it("sends valid JSON when adding a WhatsApp holiday", async () => {
  await chatClosureDatesService.addClosedDate("2026-12-25", { instance: "infotec", token: "test-token" });
  expect(put).toHaveBeenCalledExactlyOnceWith(
    "/api/whatsapp/parameter-settings/closed-dates/2026-12-25",
    {},
    expect.objectContaining({
      headers: { Authorization: "Bearer test-token", "x-crm-instance": "infotec" },
    }),
  );
});

it.each(["Natal", null])("sends an explicit WhatsApp holiday name update (%s)", async (name) => {
  await chatClosureDatesService.addClosedDate(
    "2026-12-25",
    { instance: "infotec", token: "test-token" },
    name,
  );
  expect(put).toHaveBeenCalledExactlyOnceWith(
    "/api/whatsapp/parameter-settings/closed-dates/2026-12-25",
    { name },
    expect.objectContaining({
      headers: { Authorization: "Bearer test-token", "x-crm-instance": "infotec" },
    }),
  );
});
