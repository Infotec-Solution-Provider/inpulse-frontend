import { useCallback } from "react";
import type Client from "@/lib/sdk-local/crm-administration.client";
import type { CustomerScope } from "@/lib/sdk-local/schedule-transfers";
import {
  AdvancedCustomerPicker,
  type CustomerFilters,
  type CustomerOption,
} from "../advanced-customer-picker";

const groups = ["identity", "contact", "location", "registration", "commercial"] as const;

export function CustomerFilter({
  api,
  scope,
  value,
  onChange,
  disabled,
  context,
}: {
  api: Client;
  scope: CustomerScope;
  value: CustomerOption[];
  onChange: (next: CustomerOption[]) => void;
  disabled: boolean;
  context: string;
}) {
  const load = useCallback(
    (filters: CustomerFilters, page: number) =>
      api.scheduleTransfer({ action: "customers", ...scope, filters, page }),
    [api, scope],
  );
  return (
    <AdvancedCustomerPicker
      loadCatalog={api.customerFilterOptions}
      key={scope.context === "list" ? scope.sourceId : (scope.operatorId ?? "all")}
      value={value}
      onChange={onChange}
      load={load}
      multiple
      maxSelections={1000}
      groups={groups}
      context={context}
      disabled={disabled}
    />
  );
}
