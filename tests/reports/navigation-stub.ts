import { useAuthContext } from "./auth-stub";

export const useParams = () => ({
  instance: useAuthContext().instance,
  id: "fixture-dashboard",
  reportId: "fixture-report",
});
export const useRouter = () => ({ push: (path: string) => window.history.pushState({}, "", path) });

export const usePathname = () => "/tenant-a/reports/chats";
