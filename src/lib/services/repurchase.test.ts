import { describe, expect, it, vi } from "vitest";
import { RepurchaseService, type RepurchaseSummary } from "./repurchase.service";
import { TelephonyMonitorService } from "./telephony-monitor.service";
import CrmCampaignGenerationClient from "@/lib/sdk-local/crm-campaign-generation.client";
import { repurchaseNotices } from "@/lib/hooks/use-repurchase-notifications";
import { parseRepurchaseError } from "@/lib/components/repurchase-dialog";
import { batchReason } from "@/app/(private)/[instance]/monitor/telephony/schedule-batch";

vi.mock("@/lib/auth-session", () => ({ authSession: { install: vi.fn() } }));
vi.mock("react-toastify", () => ({ toast: { warning: vi.fn() } }));

describe("agenda fora do período de recompra", () => {
  it.each(["BLOQUEAR", "SOLICITAR", "CONFIRMAR"])("interpreta %s nos erros diretos e encapsulados", action => {
    const message = `[RECOMPRA_${action}] Fora do prazo.`;
    const expected = { action, message: "Fora do prazo." };
    expect(parseRepurchaseError(message)).toEqual(expected);
    expect(parseRepurchaseError(new Error("Falha", { cause: { response: { data: { message } } } }))).toEqual(expected);
  });

  it("não solicita confirmação para erros comuns nem outros códigos", () => {
    expect(parseRepurchaseError(new Error("Sem permissão."))).toBeNull();
    expect(parseRepurchaseError("[RECOMPRA_OUTRO] Tente novamente.")).toBeNull();
    expect(parseRepurchaseError("Resposta inválida [RECOMPRA_CONFIRMAR]")).toBeNull();
    expect(batchReason("REPURCHASE_BLOCKED")).toContain("recompra");
  });

  it("distingue avisos novos das pendências já vistas mesmo após outra pessoa decidir", () => {
    const summary: RepurchaseSummary = {
      enabled: true, pendingCount: 3, canManage: true, latestPendingId: 24, latestDecision: null,
    };
    const first = repurchaseNotices(summary, { pendingId: 0, decision: "" });
    expect(first.notifySupervisor).toBe(true);
    expect(repurchaseNotices(summary, first.seen).notifySupervisor).toBe(false);
    expect(repurchaseNotices({ ...summary, latestPendingId: 22 }, first.seen).notifySupervisor).toBe(false);
    expect(repurchaseNotices({ ...summary, latestPendingId: 25 }, first.seen).notifySupervisor).toBe(true);
    expect(repurchaseNotices({ ...summary, pendingCount: 0 }, { pendingId: 0, decision: "" }).notifySupervisor).toBe(false);
    const own: RepurchaseSummary = {
      ...summary, canManage: false, latestPendingId: 26,
      latestDecision: { status: "APPROVED", customerName: "Exemplo", id: 3, decidedAt: "2026-12-21T10:00:00" },
    };
    const result = repurchaseNotices(own, first.seen);
    expect(result).toMatchObject({ notifySupervisor: false, notifyRequester: true });
    expect(repurchaseNotices(own, result.seen).notifyRequester).toBe(false);
  });

  it("envia empresa, paginação, regra e decisão sem repassar identidade ou motivo vazio", async () => {
    const api = new RepurchaseService("https://example.invalid");
    const signal = new AbortController().signal;
    const requests: unknown[] = [];
    api.ax.defaults.adapter = async config => {
      expect(config.headers.get("x-crm-instance")).toBe("empresa");
      if (config.method === "get") expect(config.signal).toBe(signal);
      const payload = config.data ? JSON.parse(config.data) : config.params;
      requests.push([config.method, config.url, payload]);
      return { config, status: 200, headers: {}, statusText: "OK",
        data: { data: { mode: payload?.mode, id: 15, status: payload?.decision } } };
    };
    await api.list("empresa", "PENDING", 1, signal);
    await api.summary("empresa", signal);
    await api.setMode("empresa", "REQUEST");
    await api.decide("empresa", 15, "APPROVED", "   ");
    await api.decide("empresa", 15, "REJECTED", "  Rever data  ");
    expect(requests).toEqual([
      ["get", "/api/customers/repurchase", { status: "PENDING", page: 1, limit: 30 }],
      ["get", "/api/customers/repurchase/summary", undefined],
      ["put", "/api/customers/repurchase/settings", { mode: "REQUEST" }],
      ["post", "/api/customers/repurchase/15/decision", { decision: "APPROVED" }],
      ["post", "/api/customers/repurchase/15/decision", { decision: "REJECTED", reason: "Rever data" }],
    ]);
    await expect(api.decide("empresa", 16, "APPROVED", "")).rejects.toThrow("conferir a decisão");
  });

  it("preserva os dados do agendamento, da prévia do lote e da campanha quando o supervisor confirma", async () => {
    const monitor = new TelephonyMonitorService("https://example.invalid");
    const campaign = new CrmCampaignGenerationClient("https://example.invalid", "test", "empresa");
    const signal = new AbortController().signal;
    const repurchase = { confirmed: true } as const;
    const scheduledAt = "2027-01-15T09:30:00";
    const single = { operatorId: 3, campaignId: 8, scheduledAt, repurchase };
    const batch = {
      operationId: "operation-a", version: "v1", customerIds: [10],
      scheduledAt, destination: { kind: "current" as const }, repurchase,
    };
    const generation = {
      operatorId: 3, scheduledAt: scheduledAt.replace("T", " "), expectedCount: 1, repurchase,
      expected: { eligibleCount: 1, alreadyLinkedCount: 0, GERADO_LISTA: null, SQL_CAMPANHA: null },
    };
    const requests: unknown[] = [];
    monitor.ax.defaults.adapter = campaign.ax.defaults.adapter = async config => {
      expect(config.headers.get("x-crm-instance")).toBe("empresa");
      requests.push(JSON.parse(config.data));
      return { config, status: 200, headers: {}, statusText: "OK", data: { data: {
        scheduleId: 1, status: "applied", items: [{ scheduleId: 1, customerId: 10 }],
        operationId: "operation-a", insertedCount: 1, GERADO_LISTA: "SIM", hasMore: false,
      } } };
    };
    await monitor.createSchedule("empresa", 10, single, signal);
    await monitor.confirmScheduleBatch("empresa", batch, signal);
    await campaign.generate(8, generation);
    expect(requests).toEqual([single, batch, generation]);
  });
});
