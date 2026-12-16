import { beforeEach, describe, expect, it, vi } from "vitest";
import { downloadReportFile } from "@/lib/reports/filters";
import { read } from "xlsx";
import { downloadRecordingWorkbook, recordingDateTime } from "./central-recordings-format";
import { getCentralRecordingExport, getCentralRecordingPage, type CentralRecording, type CentralRecordingFilters } from "./central-recordings-api";

vi.mock("@/lib/reports/filters", () => ({ downloadReportFile: vi.fn() }));

const filters: CentralRecordingFilters = {
  from: "2026-11-01", to: "2026-11-30", operator: " Maria de Lurdes ", customer: " Ficha & Filho ",
  direction: "", source: "delphi", result: "304", contact: "false", success: "", sale: "",
};

describe("Central de gravações telefônicas", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("uses the same applied filters for the page and Excel, including an explicit negative", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      Response.json({ items: [], nextCursor: null, archiveUnavailable: false }));
    const session = { instance: "infotec", token: "jwt" };
    const signal = new AbortController().signal;
    await getCentralRecordingPage(session, filters, "cursor/+?=", signal);
    await getCentralRecordingExport(session, filters, signal);
    const [list, excel] = fetcher.mock.calls.map(([url]) => new URL(String(url)));
    expect(list.searchParams.get("cursor")).toBe("cursor/+?=");
    list.searchParams.delete("cursor");
    expect(excel.search).toBe(list.search);
    expect(excel.searchParams.get("customer")).toBe("Ficha & Filho");
    expect(excel.searchParams.get("operator")).toBe("Maria de Lurdes");
    expect(excel.searchParams.get("result")).toBe("304");
    expect(excel.searchParams.get("contact")).toBe("false");
    expect(excel.searchParams.has("success")).toBe(false);
    expect(fetcher.mock.calls[1][1]?.headers).toEqual({ Authorization: "Bearer jwt", "x-crm-instance": "infotec" });
  });

  it("exports Sao Paulo time and leaves formulas and leading zeros as literal cells", async () => {
    const item: CentralRecording = {
      id: "id1", source: "web", direction: "incoming", recordedAt: "2026-12-01T01:05:00Z",
      operatorId: 20, operatorName: "=2+3", customerId: 9, customerName: "+Nome",
      resultId: null, resultName: null, contact: false, success: null, sale: true, historyId: 12,
      number: "001234", format: "mp3",
    };
    await downloadRecordingWorkbook([
      item, { ...item, id: "archive-1", source: "delphi", dateSource: "file-mtime" },
    ], filters, new AbortController().signal);
    const [name, blob] = vi.mocked(downloadReportFile).mock.calls[0];
    expect(name).toBe("gravacoes-2026-11-01-a-2026-11-30.xlsx");
    const sheet = read(await blob.arrayBuffer(), { type: "array" }).Sheets["Gravações"];
    expect(sheet.A2.v).toContain("30/11/2026");
    expect(sheet.A2.v).toBe(recordingDateTime(item.recordedAt));
    expect(sheet.B2.v).toBe("Horário da ligação");
    expect(sheet.B3.v).toBe("Data do arquivo");
    expect(sheet.F2).toMatchObject({ t: "s", v: "=2+3" });
    expect(sheet.F2).not.toHaveProperty("f");
    expect(sheet.H2.v).toBe("+Nome");
    expect(sheet.I2.v).toBe("001234");
    expect(sheet.L2.v).toBe("Não");
    expect(sheet.O2.v).toBe("12");
  });
});
