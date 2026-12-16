import { describe, expect, it, vi } from "vitest";
import { UserRole } from "@/lib/sdk-local";
import { featureRoute } from "@/lib/module-feature-access";
import { availableReports, REPORT_CATALOG, searchReports } from "./catalog";

describe("report discovery and authorization", () => {
  it("matches each catalog feature flag to the direct route gate", () => {
    for (const report of REPORT_CATALOG) {
      expect(featureRoute(report.href)?.flags ?? []).toEqual(
        report.feature ? [report.feature] : [],
      );
    }
  });
  it("has unique stable IDs and destinations, without promoting hidden tools or demo data", () => {
    for (const field of ["id", "href"] as const)
      expect(new Set(REPORT_CATALOG.map((report) => report[field])).size).toBe(
        REPORT_CATALOG.length,
      );
    expect(REPORT_CATALOG.some((report) => /salesFunnel|report-generator/.test(report.href))).toBe(
      false,
    );
  });
  it("only shows G30 to the supported tenants in homolog", () => {
    vi.stubEnv("NEXT_PUBLIC_HOMOLOG_LEGACY_FEATURE_ACCESS", "true");
    try {
      for (const instance of ["homolog", "suprimaxxi", "infotec"])
        expect(availableReports({}, UserRole.ACTIVE, instance).map(report => report.id)).toEqual(["call-order"]);
      expect(availableReports({}, UserRole.ADMIN, "odim").map(report => report.id)).not.toContain("call-order");
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("only shows the monthly ruler for explicitly enabled companies and administrators", () => {
    vi.stubEnv("NEXT_PUBLIC_HOMOLOG_LEGACY_FEATURE_ACCESS", "true");
    vi.stubEnv("NEXT_PUBLIC_MONTHLY_RULER_ENABLED_INSTANCES", "");
    try {
      const parameters = { feature_reports_advanced_enabled: "true" };
      expect(availableReports(parameters, UserRole.ADMIN, "suprimaxxi").map((report) => report.id)).not.toContain("monthly-ruler");
      vi.stubEnv("NEXT_PUBLIC_MONTHLY_RULER_ENABLED_INSTANCES", "suprimaxxi, infotec");
      for (const instance of ["suprimaxxi", "infotec"]) {
        expect(availableReports(parameters, UserRole.ADMIN, instance).map((report) => report.id)).toContain("monthly-ruler");
        expect(availableReports(parameters, UserRole.ACTIVE, instance).map((report) => report.id)).not.toContain("monthly-ruler");
        expect(availableReports({}, UserRole.ADMIN, instance).map((report) => report.id)).not.toContain("monthly-ruler");
      }
      expect(availableReports(parameters, UserRole.ADMIN, "odim").map((report) => report.id)).not.toContain("monthly-ruler");
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("shows active users to administrators in all tenants", () => {
    for (const instance of ["nunes", "infotec", "odim", "exatron"]) {
      expect(availableReports({}, UserRole.ADMIN, instance).map(report => report.id)).toContain("active-users");
      expect(availableReports({}, UserRole.ACTIVE, instance).map(report => report.id)).not.toContain("active-users");
    }
  });
  it("only lists Delphi login history to administrators when enabled", () => {
    for (const instance of ["infotec", "suprimaxxi", "odim", "tenant-a"]) {
      expect(availableReports({}, UserRole.ADMIN, instance).map(({ id }) => id))
        .not.toContain("operator-logins");
      expect(availableReports({}, UserRole.ADMIN, instance, true).map(({ id }) => id))
        .toContain("operator-logins");
      expect(availableReports({}, UserRole.ACTIVE, instance, true).map(({ id }) => id))
        .not.toContain("operator-logins");
    }
  });
  it("preserves role, tenant and effective feature gates, including the old sales-only WhatsApp shortcut", () => {
    const disabled = availableReports({}, UserRole.ADMIN, "odim");
    expect(disabled.map((report) => report.id)).not.toContain("sales");
    expect(disabled.map((report) => report.id)).not.toContain("generated");
    expect(disabled.map((report) => report.id)).not.toContain("mailing-analysis");
    expect(disabled.map((report) => report.id)).not.toContain("satisfaction");
    expect(availableReports({}, UserRole.ADMIN, "exatron").map((report) => report.id)).toContain(
      "satisfaction",
    );
    const enabled = {
      feature_sales_reports_enabled: "true",
      feature_reports_advanced_enabled: "true",
      feature_chat_export_enabled: "true",
      feature_reports_dashboards_enabled: "true",
    };
    expect(availableReports(enabled, UserRole.ACTIVE, "exatron").map(report => report.id)).toEqual(["call-order"]);
    expect(availableReports(enabled, UserRole.EXTERNAL, "exatron")).toEqual([]);
    expect(availableReports(enabled, null, "exatron")).toEqual([]);
    expect(
      availableReports({ feature_sales_reports_enabled: "true" }, UserRole.ADMIN, "homolog").map(
        (report) => report.id,
      ),
    ).not.toContain("operator-performance");
    expect(availableReports(enabled, UserRole.ADMIN, "homolog").map((report) => report.id)).toEqual(
      expect.arrayContaining([
        "sales",
        "operator-performance",
        "chats",
        "generated",
        "dashboards",
        "mailing-analysis",
        "portfolio-journey",
      ]),
    );
  });
  it("searches accents, aliases, categories and multiple terms only within the visible set", () => {
    const visible = availableReports(
      { feature_reports_advanced_enabled: "true", feature_sales_reports_enabled: "true" },
      UserRole.ADMIN,
      "exatron",
    );
    expect(searchReports(visible, "SATISFACAO").map((report) => report.id)).toEqual([
      "satisfaction",
    ]);
    expect(searchReports(visible, "dashboard financeiro").map((report) => report.id)).toEqual([
      "sales",
    ]);
    expect(
      searchReports(visible, "mensagens operador", "attendance").map((report) => report.id),
    ).toEqual(["active-users", "messages-per-user"]);
    expect(searchReports(visible, "operador", "quality")).toEqual([]);
  });
});
