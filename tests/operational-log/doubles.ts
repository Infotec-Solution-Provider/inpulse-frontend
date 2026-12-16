import { createContext, useSyncExternalStore } from "react";

const params = new URLSearchParams(location.search);
const listeners = new Set<() => void>();
let auth = {
  instance: "tenant-a",
  token: "token-a",
  user: { CODIGO: 7, NIVEL: params.has("operator") ? "OPERADOR" : "ADMIN" },
  status: "authenticated",
};

export const AuthContext = createContext(auth);

export function switchTenant() {
  auth = { ...auth, instance: "tenant-b", token: "token-b" };
  listeners.forEach((listener) => listener());
}

export function useAuthContext() {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, () => auth);
}

const customerContext = {
  searchCustomers: async (text: string) => text.toLowerCase().includes("azul")
    ? [{ CODIGO: 88, RAZAO: "Oficina Azul", FANTASIA: "Azul", COD_ERP: "A-88", CPF_CNPJ: null }]
    : [],
};

export function useCustomersContext() {
  return customerContext;
}
