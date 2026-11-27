import { Customer, CustomerListRow, RequestFilters, UpdateCustomerDTO } from "@/lib/sdk-local";
import type { CustomerColumn } from "../_views/model";
import { CustomerBusinessQueryFilters } from "@/lib/types/customer-business-filters";

export type CustomerListFilters = RequestFilters<Customer> & CustomerBusinessQueryFilters & {
  sortDirection?: "asc" | "desc";
};
export type CustomerListFilterKey = keyof Customer | keyof CustomerBusinessQueryFilters;

// State Type
export interface CustomersContextState {
  scope?: string;
  customers: CustomerListRow[];
  columns?: CustomerColumn[];
  totalRows: number;
  filters: CustomerListFilters;
  isLoading: boolean;
  loadError?: boolean;
}

// Action Types
type ChanngeLoadingAction = { type: "change-loading"; isLoading: boolean };
type ChangePageAction = { type: "change-page"; page: number };
type ChangePerPageAction = { type: "change-per-page"; perPage: number };
type ChangeTotalRowsAction = { type: "change-total-rows"; totalRows: number };
type ChangeFilterAction = { type: "change-filter"; key: CustomerListFilterKey; value: string };
type RemoveFilterAction = { type: "remove-filter"; key: CustomerListFilterKey };
type ClearFiltersAction = { type: "clear-filters" };
type LoadCustomersAction = { type: "load-customers"; customers: CustomerListRow[] };
type UpdateCustomerAction = { type: "update-customer"; id: number; data: UpdateCustomerDTO };
type AddCustomerAction = { type: "add-customer"; data: Customer };

type PaginationActions = ChangePageAction | ChangePerPageAction | ChangeTotalRowsAction;
type FilterActions = ChangeFilterAction | RemoveFilterAction | ClearFiltersAction;
type CustomerActions = LoadCustomersAction | UpdateCustomerAction | AddCustomerAction;

export type MultipleActions = {
  type: "multiple";
  actions: ChangeCustomersStateAction[];
};

export type ChangeCustomersStateAction =
  | PaginationActions
  | FilterActions
  | CustomerActions
  | ChanngeLoadingAction
  | { type: "change-columns"; columns: CustomerColumn[] }
  | { type: "load-error" }
  | { type: "apply-filters"; filters: CustomerListFilters }
  | { type: "reset-context"; scope: string; columns?: CustomerColumn[] };

// Reducer Function
export default function customersReducer(
  prev: CustomersContextState,
  action: ChangeCustomersStateAction | MultipleActions,
): CustomersContextState {
  const next = { ...prev, filters: { ...prev.filters } };

  switch (action.type) {
    case "reset-context":
      return {
        scope: action.scope,
        ...(action.columns && { columns: action.columns }),
        customers: [],
        totalRows: 0,
        filters: { page: "1", perPage: "10" },
        isLoading: false,
      };
    case "apply-filters":
      return { ...next, filters: { ...action.filters, page: "1" } };
    case "change-columns":
      return { ...next, columns: action.columns };
    case "change-loading":
      return { ...next, isLoading: action.isLoading, loadError: false };
    case "load-error":
      return { ...next, isLoading: false, loadError: true };
    case "change-page":
      // MUI uses 0-based pages, backend uses 1-based, so we add 1
      next.filters.page = (action.page + 1).toString();
      return next;
    case "change-per-page":
      next.filters.perPage = action.perPage.toString();
      next.filters.page = "1"; // Reset to first page (backend uses 1-based)
      return next;
    case "change-total-rows":
      next.totalRows = action.totalRows;
      return { ...next, totalRows: action.totalRows };
    case "change-filter":
      next.filters = {
        ...next.filters,
        [action.key]: action.value,
      } as CustomerListFilters;
      return next;
    case "clear-filters":
      next.filters = { page: prev.filters.page, perPage: prev.filters.perPage };
      return next;
    case "remove-filter":
      delete next.filters[action.key];
      return next;
    case "load-customers":
      next.customers = action.customers;
      return next;
    case "update-customer":
      return {
        ...next,
        customers: next.customers.map((customer) => {
          if (customer.CODIGO === action.id) {
            return { ...customer, ...action.data };
          }
          return customer;
        }),
      };
    case "add-customer":
      next.customers.unshift(action.data);
      return next;
    case "multiple":
      let finalState = { ...prev };

      for (const a of action.actions) {
        finalState = customersReducer(finalState, a);
      }
      return finalState;
    default:
      return next;
  }
}
