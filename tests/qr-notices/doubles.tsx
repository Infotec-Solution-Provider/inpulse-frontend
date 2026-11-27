import { createContext, lazy, Suspense, type ComponentType } from "react";

type Role = "ADMIN" | "ATIVO";

export const AuthContext = createContext({
  instance: "fixture",
  token: "qr-test-token",
  user: { CODIGO: 1, SETOR: 4, NIVEL: "ADMIN" as Role },
});

export const WhatsappContext = createContext({
  notifications: [],
  getNotifications: async () => ({ notifications: [], totalCount: 0 }),
  markAllAsReadNotification: async () => undefined,
  markAsReadNotificationById: async () => undefined,
});

const router = { push: () => undefined };
export const useParams = () => ({ instance: "fixture" });
export const useRouter = () => router;

export function dynamic<T extends object>(loader: () => Promise<{ default: ComponentType<T> }>) {
  const Component = lazy(loader);
  return function DynamicComponent(props: T) {
    return <Suspense fallback={null}><Component {...props} /></Suspense>;
  };
}
