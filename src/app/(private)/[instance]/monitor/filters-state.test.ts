import { describe, expect, it } from "vitest";
import {
  createInitialFilters,
  monitorStorageKey,
  restoreMonitorPreferences,
  serializeMonitorPreferences,
} from "./filters-state";

describe("monitor preferences", () => {
  it("isolates users and tenants, including identifiers with delimiters", () => {
    const keys = [
      monitorStorageKey("a", 1),
      monitorStorageKey("b", 1),
      monitorStorageKey("a", 2),
      monitorStorageKey("a:1", 2),
      monitorStorageKey("a%3A1", 2),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("restores applied preferences but never persists customer/message search content", () => {
    const filters = {
      ...createInitialFilters(),
      searchText: "sensitive customer",
      user: 17,
      sectorId: 8,
      unassignedOnly: true,
      criticalWaitOnly: true,
      lastMessageChannelId: 21,
      showBots: true,
    };
    const encoded = serializeMonitorPreferences({
      filters,
      pageSize: 50,
      autoRefresh: false,
      viewMode: "compact",
    });
    expect(encoded).not.toContain("sensitive customer");
    expect(restoreMonitorPreferences(encoded)).toMatchObject({
      filters: {
        searchText: "",
        user: 17,
        sectorId: 8,
        unassignedOnly: true,
        criticalWaitOnly: true,
        lastMessageChannelId: 21,
        showBots: true,
      },
      pageSize: 50,
      autoRefresh: false,
      viewMode: "compact",
    });
    expect(
      restoreMonitorPreferences(JSON.stringify({ filters: { searchText: "old unsafe value" } }))
        .filters.searchText,
    ).toBe("");
  });

  it("validates corrupt or older saved state and provides fresh nested defaults", () => {
    const state = restoreMonitorPreferences(
      JSON.stringify({
        filters: {
          categories: { showCustomerChats: "false", showSchedules: false },
          user: -1,
          sectorId: "8",
          criticalWaitOnly: "true",
          lastMessageChannelId: "21",
          sortBy: "unknown",
          startedAt: { from: "not-a-date" },
          operationalStatus: "unknown",
        },
        pageSize: 10000,
        autoRefresh: "false",
        viewMode: "unknown",
      }),
    );
    expect(state).toMatchObject({
      pageSize: 100,
      autoRefresh: true,
      viewMode: "compact",
      filters: {
        categories: { showCustomerChats: true, showSchedules: false },
        user: "all",
        sectorId: null,
        unassignedOnly: false,
        criticalWaitOnly: false,
        sortBy: "urgency",
        startedAt: { from: null, to: null },
        operationalStatus: "all",
      },
    });
    state.filters.categories.showCustomerChats = false;
    expect(restoreMonitorPreferences("invalid").filters.categories.showCustomerChats).toBe(true);
  });

  it("starts with the compact operational list and preserves an explicit card preference", () => {
    expect(restoreMonitorPreferences(null).viewMode).toBe("compact");
    expect(restoreMonitorPreferences(JSON.stringify({ viewMode: "cards" })).viewMode).toBe("cards");
  });

  it.each([
    [0, null],
    [1, 1],
    [2_147_483_647, 2_147_483_647],
    [2_147_483_648, null],
  ])("restores sector IDs within the API range (%s)", (sectorId, expected) => {
    const saved = JSON.stringify({ filters: { sectorId } });
    expect(restoreMonitorPreferences(saved).filters.sectorId).toBe(expected);
  });

  it("clears the retired SLA filter without discarding other saved preferences", () => {
    expect(
      restoreMonitorPreferences(
        JSON.stringify({
          filters: { operationalStatus: "overdue", user: 17, lastMessageChannelId: 21 },
          viewMode: "cards",
        }),
      ),
    ).toMatchObject({
      filters: { operationalStatus: "all", user: 17, lastMessageChannelId: 21 },
      viewMode: "cards",
    });
  });
});
