"use client";

import {
  ActionDispatch,
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useMemo,
} from "react";

import { useAuthContext } from "@/app/auth-context";
import {
  CreateCustomerDTO,
  Customer,
  CustomersClient,
  RequestFilters,
} from "@/lib/sdk-local";
import { Logger, sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { toast } from "react-toastify";
import { isExternalOperator } from "@/lib/permissions/operator-access";
import customersReducer, {
  ChangeCustomersStateAction,
  CustomersContextState,
  MultipleActions,
} from "./(table)/customers-reducer";
import { canCustomizeRegisteredCustomers, COMPACT_CUSTOMER_COLUMNS, CUSTOMER_COLUMNS, DEFAULT_CUSTOMER_COLUMNS, validColumns } from "./_views/model";
import { createCacheScope } from "@/lib/cache/cache-scope";
import { hybridCache } from "@/lib/cache/hybrid-cache";

interface ICustomersProviderProps {
  children: ReactNode;
}

export type ContactCustomerSearchField = "RAZAO" | "FANTASIA" | "CPF_CNPJ" | "CODIGO" | "COD_ERP";

interface ICustomersContext {
  state: CustomersContextState;
  dispatch: ActionDispatch<[action: ChangeCustomersStateAction | MultipleActions]>;
  createCustomer: (data: CreateCustomerDTO) => Promise<boolean>;
  canCreateCustomer: boolean;
  createCustomerForContact: (data: CreateCustomerDTO) => Promise<Customer>;
  searchContactCustomers: (
    term: string,
    field: ContactCustomerSearchField,
    signal?: AbortSignal,
  ) => Promise<Customer[]>;
  loadCustomers: () => void;
  loadCustomer: (id: number) => Promise<Customer>;
  searchCustomers: (
    term: string,
    filterBy?: "RAZAO" | "COD_ERP" | "CODIGO" | "CPF_CNPJ",
  ) => Promise<Customer[]>;
}

export const CustomersContext = createContext<ICustomersContext | undefined>(undefined);
export const useCustomersContext = () => {
  const context = useContext(CustomersContext);
  if (!context) {
    throw new Error("useCustomersContext must be used within a CustomersProvider");
  }
  return context;
};

const CUSTOMERS_BASE_URL: string =
  process.env["NEXT_PUBLIC_CUSTOMERS_URL"] || "https://inpulse.infotecrs.inf.br";

export default function CustomersProvider({ children }: ICustomersProviderProps) {
  const api = useRef(new CustomersClient(CUSTOMERS_BASE_URL));
  const { token, user, instance } = useAuthContext();
  const scope = `${instance}:${user?.CODIGO ?? "anonymous"}`;
  const contactSession = token && user ? scope : null;
  const contactSessionRef = useRef(contactSession);
  contactSessionRef.current = contactSession;
  const canCreateCustomer = Boolean(contactSession && instance && !isExternalOperator(user?.NIVEL));
  const cacheScope = useMemo(
    () => (user ? createCacheScope(instance, user.CODIGO) : null),
    [instance, user?.CODIGO],
  );
  useEffect(() => {
    // Retire pages persisted by older versions; search controls and rows stay in memory.
    if (cacheScope) void hybridCache.invalidateResource(cacheScope, "customer-page");
  }, [cacheScope]);
  const [state, dispatch] = useReducer(customersReducer, {
    customers: [],
    totalRows: 0,
    filters: {
      page: "1",
      perPage: "10",
    },
    isLoading: false,
  });

  const defaultColumns =
    canCustomizeRegisteredCustomers(instance, user?.NIVEL)
      ? DEFAULT_CUSTOMER_COLUMNS
      : COMPACT_CUSTOMER_COLUMNS;
  const columns = state.columns ?? defaultColumns;
  const storageKey = `customer-list-columns:${scope}`;
  const queryColumns = [...columns].sort();
  const currentContext = JSON.stringify([scope, token, state.filters, queryColumns]);
  const contextRef = useRef(currentContext);
  contextRef.current = currentContext;
  const sequence = useRef(0);

  const createCustomer = useCallback(
    async (data: CreateCustomerDTO) => {
      try {
        if (token) {
          api.current.setAuth(token);
          await api.current.createCustomer(data);
          if (cacheScope) void hybridCache.invalidateResource(cacheScope, "customer-page");
          toast.success("Cliente cadastrado com sucesso!");
          return true;
        }
        return false;
      } catch (err) {
        Logger.error("Error creating customer", err as Error);
        toast.error(`Falha ao cadastrar cliente: ${sanitizeErrorMessage(err)}`);
        return false;
      }
    },
    [cacheScope, token],
  );

  const createCustomerForContact = useCallback(
    async (data: CreateCustomerDTO) => {
      if (!canCreateCustomer || !token || contactSessionRef.current !== contactSession) {
        throw new Error("Cadastro de cliente indisponível nesta sessão.");
      }
      const { data: customer } = await api.current.createCustomer(data, { instance, token });
      if (cacheScope) void hybridCache.invalidateResource(cacheScope, "customer-page");
      if (contactSessionRef.current !== contactSession) {
        throw new Error("Sua sessão mudou. Confira o cadastro do cliente antes de continuar.");
      }
      const id = Number(customer?.CODIGO);
      if (!Number.isSafeInteger(id) || id <= 0) {
        throw new Error("Não foi possível confirmar o código. Busque o cliente antes de cadastrar novamente.");
      }
      return { ...customer, CODIGO: id };
    },
    [cacheScope, canCreateCustomer, contactSession, instance, token],
  );

  const loadCustomers = useCallback(async () => {
    if (state.scope !== scope) return;
    const started = currentContext,
      request = ++sequence.current;
    const active = () => contextRef.current === started && sequence.current === request;
    api.current.setAuth(token ?? "");
    dispatch({ type: "change-loading", isLoading: true });

    try {
      if (!token) {
        return dispatch({ type: "change-loading", isLoading: false });
      }
      const res = await api.current.getCustomerList(state.filters, queryColumns);
      if (!active()) return;
      dispatch({
        type: "multiple",
        actions: [
          { type: "change-total-rows", totalRows: res.page.totalRows || 0 },
          { type: "change-loading", isLoading: false },
          { type: "load-customers", customers: res.data },
        ],
      });
    } catch (err) {
      if (!active()) return;
      dispatch({ type: "load-error" });
      Logger.error("Error loading customers", err as Error);
      toast.error("Falha ao carregar clientes!");
    }
  }, [currentContext, token, scope, state.scope]);

  const loadCustomer = useCallback(async (id: number) => {
    api.current.setAuth(token ?? "");
    const response = await api.current.getCustomerFullDetail(id);
    return response.data.customer;
  }, [token]);

  const searchCustomers = useCallback(
    async (term: string, filterBy: "RAZAO" | "COD_ERP" | "CODIGO" | "CPF_CNPJ" = "RAZAO") => {
      if (!token) return [];

      try {
        api.current.setAuth(token);
        const filters: RequestFilters<Customer> = {
          perPage: "20",
          page: "1",
        };

        if (term.trim()) {
          const trimmed = term.trim();
          const digitsOnly = trimmed.replace(/\D/g, "");
          if (filterBy === "RAZAO") {
            filters.RAZAO = trimmed;
          } else if (filterBy === "COD_ERP") {
            filters.COD_ERP = trimmed;
          } else if (filterBy === "CODIGO") {
            filters.CODIGO = digitsOnly || trimmed;
          } else if (filterBy === "CPF_CNPJ") {
            filters.CPF_CNPJ = digitsOnly || trimmed;
          }
        }

        const res = await api.current.getCustomers(filters);
        return res.data;
      } catch (err) {
        Logger.error("Error searching customers", err as Error);
        return [];
      }
    },
    [token],
  );

  const searchContactCustomers = useCallback(
    async (term: string, field: ContactCustomerSearchField, signal?: AbortSignal) => {
      const query = term.trim();
      if (!query || !token || !contactSession || contactSessionRef.current !== contactSession) {
        return [];
      }
      const value = field === "CPF_CNPJ" ? query.replace(/[.\/\-\s]/g, "") : query;
      if (field === "CPF_CNPJ" && !/^\d{11}(?:\d{3})?$/.test(value)) return [];
      if (field === "CODIGO" && !/^\d+$/.test(value)) return [];

      const response = await api.current.getCustomers(
        { page: "1", perPage: "20", [field]: value },
        { context: { instance, token }, signal },
      );
      if (contactSessionRef.current !== contactSession) return [];
      const selectableCustomers = new Map<number, Customer>();
      for (const customer of response.data) {
        const id = Number(customer.CODIGO);
        if (Number.isSafeInteger(id) && id > 0) {
          selectableCustomers.set(id, { ...customer, CODIGO: id });
        }
      }
      return [...selectableCustomers.values()];
    },
    [contactSession, instance, token],
  );

  useEffect(() => {
    if (state.scope === scope) return;
    let savedColumns: unknown;
    try {
      savedColumns = JSON.parse(window.sessionStorage.getItem(storageKey) ?? "null");
    } catch {
      // The table still works when session storage is unavailable.
    }
    dispatch({
      type: "reset-context",
      scope,
      ...(Array.isArray(savedColumns) && { columns: validColumns(savedColumns, CUSTOMER_COLUMNS, defaultColumns) }),
    });
  }, [scope, state.scope, storageKey, defaultColumns]);
  useEffect(() => {
    if (!user || state.scope !== scope || !state.columns) return;
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(state.columns));
    } catch {
      // Keep the in-memory selection when session storage is unavailable.
    }
  }, [scope, state.scope, state.columns, storageKey, user]);
  useEffect(
    () => () => {
      sequence.current++;
    },
    [],
  );
  const visibleState =
    state.scope === scope
      ? state
      : {
          scope,
          customers: [],
          totalRows: 0,
          filters: { page: "1", perPage: "10" },
          isLoading: false,
        };

  return (
    <CustomersContext.Provider
      value={{
        state: visibleState,
        dispatch,
        createCustomer,
        canCreateCustomer,
        createCustomerForContact,
        searchContactCustomers,
        loadCustomers,
        loadCustomer,
        searchCustomers,
      }}
    >
      {children}
    </CustomersContext.Provider>
  );
}
