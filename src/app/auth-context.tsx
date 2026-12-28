"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import axios from "axios";
import { toast } from "react-toastify";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { AuthContextProps, AuthSignForm, OperatorAccessEvent } from "@/lib/types/auth-context.types";
import { ProviderProps } from "@/lib/types/generic.types";
import { User } from "@/lib/sdk-local";
import type { AccessInfo } from "@/lib/sdk-local/types/auth.types";
import { recordReturnPath } from "@/lib/record-links";
import { accessFailureMessage, authSession, watchAccessDeadline } from "@/lib/auth-session";
import useAppPresence from "@/lib/hooks/use-app-presence";
import { isUserMonitorEnabled } from "@/lib/user-monitor-config";
import authService from "../lib/services/auth.service";
import usersService from "../lib/services/users.service";
import {
  clearDevicePushForAnotherAccount,
  getPushChatId,
  unsubscribeFromPushNotifications,
} from "@/lib/utils/push-notifications";

import { activateSessionFrontendScope, clearSessionFrontendChoices } from "@/lib/frontend-selection";

function postLoginPath(instance: string) {
  const target = new URLSearchParams(window.location.search).get("record");
  return recordReturnPath(target, instance) ?? `/${instance}${pushChatSearch()}`;
}

const LAST_TENANT_STORAGE_KEY = "@inpulse/last-tenant";
const IMPERSONATION_STORAGE_KEY = "@inpulse/impersonation";
const REFRESH_RETRY_DELAYS_MS = [0, 1_000, 2_000];

function pushChatSearch() {
  const chatId = getPushChatId(window.location.search);
  return chatId ? "?pushChat=" + chatId : "";
}

type AuthStatus = AuthContextProps["status"];

function getInstanceFromPath(path: string): string {
  return path.split("/").filter(Boolean)[0] ?? "";
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export const AuthContext = createContext({} as AuthContextProps);

export function useAuthContext() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuthContext must be used within an AuthProvider");
  return context;
}

export default function AuthProvider({ children }: ProviderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const instanceRef = useRef(getInstanceFromPath(pathname));
  const tokenRef = useRef<string | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const sessionEpochRef = useRef(0);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [access, setAccess] = useState<AccessInfo>({});
  const accessRead = useRef(0);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [refreshRetryPending, setRefreshRetryPending] = useState(false);
  const [impersonating, setImpersonating] = useState(false);
  const impersonationRef = useRef(false);
  const releaseImpersonationLockRef = useRef<(() => void) | null>(null);
  const impersonationClaimRef = useRef<Promise<boolean> | null>(null);
  const impersonationRedeemRef = useRef<ReturnType<typeof authService.impersonation> | null>(null);
  const leavePresence = useAppPresence(
    status === "authenticated" && token && user && !impersonating
      ? instanceRef.current
      : null,
    token,
    tokenRef,
    isUserMonitorEnabled(instanceRef.current),
  );

  const claimImpersonationTab = useCallback(async (credential: string): Promise<boolean> => {
    if (impersonationClaimRef.current) return impersonationClaimRef.current;
    if (!navigator.locks) return false;
    let resolveClaim: (claimed: boolean) => void = () => undefined;
    const claimed = new Promise<boolean>((resolve) => { resolveClaim = resolve; });
    impersonationClaimRef.current = claimed;
    void navigator.locks.request(`inpulse-impersonation:${credential.split(".")[0]}`, { ifAvailable: true }, async (lock) => {
      if (!lock) { resolveClaim(false); return; }
      resolveClaim(true);
      await new Promise<void>((resolve) => { releaseImpersonationLockRef.current = resolve; });
    }).catch(() => resolveClaim(false));
    return claimed;
  }, []);

  const clearLocalSession = useCallback((redirect = true) => {
    leavePresence.current?.();
    clearSessionFrontendChoices();
    sessionEpochRef.current += 1;
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    tokenRef.current = null;
    accessRead.current += 1;
    setAccess({});
    authSession.clearConfiguration();
    setToken(null);
    setUser(null);
    setStatus("anonymous");
    setRefreshRetryPending(false);
    delete axios.defaults.headers.common.Authorization;
    delete axios.defaults.headers.authorization;
    if (instanceRef.current) {
      if (!impersonationRef.current) localStorage.removeItem(`@inpulse/${instanceRef.current}/token`);
      if (redirect) router.replace(`/${instanceRef.current}/login`);
    } else if (redirect) {
      router.replace("/");
    }
  }, [router, leavePresence]);

  const interruptAccess = useCallback((message: string) => {
    if (!tokenRef.current) return;
    if (impersonationRef.current) {
      sessionStorage.setItem(IMPERSONATION_STORAGE_KEY, "ended");
      releaseImpersonationLockRef.current?.();
      releaseImpersonationLockRef.current = null;
    }
    clearLocalSession(true);
    toast.error(message, { toastId: "crm-access-interrupted", autoClose: false });
  }, [clearLocalSession]);

  const checkAccess = useCallback(async () => {
    const current = tokenRef.current;
    if (!current) return;
    const read = ++accessRead.current;
    try {
      const result = await authService.access({ instance: instanceRef.current, token: current });
      if (read !== accessRead.current || current !== tokenRef.current) return;
      setAccess({ accessExpiresAt: result.expiresAt, canChangePassword: result.canChangePassword });
    } catch (error) {
      if (read !== accessRead.current || current !== tokenRef.current) return;
      const message = accessFailureMessage(error);
      if (message) interruptAccess(message);
      else setAccess((previous) => ({ ...previous, canChangePassword: false }));
    }
  }, [interruptAccess]);

  const onAccessChanged = useCallback((event: OperatorAccessEvent) => {
    if (!tokenRef.current) return;
    if (event.expired || event.revoked) {
      interruptAccess(event.expired
        ? "Seu acesso venceu. Peça a renovação ao administrador."
        : "Sua sessão foi encerrada. Entre novamente.");
      return;
    }
    accessRead.current += 1;
    setAccess({ accessExpiresAt: event.accessExpiresAt, canChangePassword: event.canChangePassword });
    if (event.canChangePassword === undefined) void checkAccess();
  }, [checkAccess, interruptAccess]);

  const applySession = useCallback((session: AccessInfo & { token: string; user: User }) => {
    toast.dismiss("crm-access-interrupted");
    activateSessionFrontendScope(instanceRef.current, session.user.CODIGO);
    tokenRef.current = session.token;
    accessRead.current += 1;
    setAccess({ canChangePassword: session.canChangePassword, accessExpiresAt: session.accessExpiresAt });
    authSession.setAccessToken(session.token);
    setToken(session.token);
    setUser((current) => {
      const unchanged = current && Object.keys(current).length === Object.keys(session.user).length &&
        Object.entries(session.user).every(([key, value]) => Object.is(current[key as keyof User], value));
      return unchanged ? current : session.user;
    });
    setStatus("authenticated");
    setRefreshRetryPending(false);
    axios.defaults.headers.common.Authorization = `Bearer ${session.token}`;
    usersService.setAuth(session.token);
    if (instanceRef.current && !impersonationRef.current) localStorage.removeItem(`@inpulse/${instanceRef.current}/token`);
  }, []);

  const refreshSession = useCallback(async (): Promise<string> => {
    let lastError: unknown;
    const epoch = sessionEpochRef.current;
    const instance = instanceRef.current;
    const abortController = new AbortController();
    refreshAbortRef.current = abortController;
    try {
      for (const delay of REFRESH_RETRY_DELAYS_MS) {
        if (delay) await wait(delay);
        if (abortController.signal.aborted || epoch !== sessionEpochRef.current) {
          throw new Error("session refresh cancelled");
        }
        try {
          const session = impersonationRef.current
            ? await authService.impersonation("refresh", instance, sessionStorage.getItem(IMPERSONATION_STORAGE_KEY) || "")
            : await authService.refresh(instance, abortController.signal);
          if (!session) throw new Error("impersonation session unavailable");
          if (
            abortController.signal.aborted ||
            epoch !== sessionEpochRef.current ||
            instance !== instanceRef.current
          ) {
            throw new Error("session refresh cancelled");
          }
          applySession(session);
          return session.token;
        } catch (error) {
          lastError = error;
          if (axios.isCancel(error) || abortController.signal.aborted) throw error;
          if (authSession.isDefinitiveRefreshFailure(error)) {
            const message = accessFailureMessage(error);
            if (message && epoch === sessionEpochRef.current) {
              if (tokenRef.current) interruptAccess(message);
              else toast.error(message, { toastId: "crm-access-interrupted" });
            }
            throw error;
          }
        }
      }
      setRefreshRetryPending(true);
      if (!tokenRef.current) setStatus("recovering");
      throw lastError;
    } finally {
      if (refreshAbortRef.current === abortController) refreshAbortRef.current = null;
    }
  }, [applySession, interruptAccess]);

  useEffect(() => {
    authSession.installGlobalAxios();
    authSession.configure({
      instance: instanceRef.current,
      refresh: refreshSession,
      onInvalid: () => { if (tokenRef.current) clearLocalSession(true); },
    });
  }, [clearLocalSession, refreshSession]);

  const signIn = useCallback(async (instance: string, { login, password }: AuthSignForm) => {
    if (sessionStorage.getItem(IMPERSONATION_STORAGE_KEY)) {
      toast.error("Feche esta aba e volte à aba original para acessar sua conta.");
      return;
    }
    sessionEpochRef.current += 1;
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    authSession.clearConfiguration();
    try {
      const session = await authService.login(instance, login, password);
      await clearDevicePushForAnotherAccount({ instance, userId: session.user.CODIGO }).catch(() => undefined);
      localStorage.setItem(LAST_TENANT_STORAGE_KEY, instance);
      instanceRef.current = instance;
      authSession.configure({
        instance,
        refresh: refreshSession,
        onInvalid: () => { if (tokenRef.current) clearLocalSession(true); },
      });
      applySession(session);
      router.replace(postLoginPath(instance));
    } catch (err) {
      toast.error(accessFailureMessage(err) ?? ("Falha ao logar!\n" + sanitizeErrorMessage(err)));
    }
  }, [applySession, clearLocalSession, refreshSession, router]);

  const signOut = useCallback(async () => {
    const instance = instanceRef.current;
    if (impersonationRef.current) {
      const credential = sessionStorage.getItem(IMPERSONATION_STORAGE_KEY) || "";
      sessionStorage.setItem(IMPERSONATION_STORAGE_KEY, "ended");
      releaseImpersonationLockRef.current?.();
      releaseImpersonationLockRef.current = null;
      clearLocalSession(false);
      try { await authService.impersonation("end", instance, credential); } catch { /* local exit still succeeds */ }
      window.close();
      router.replace(`/${instance}/login`);
      return;
    }
    const token = tokenRef.current;
    const userId = user?.CODIGO;
    clearLocalSession(false);
    try {
      if (instance && token && userId) {
        await unsubscribeFromPushNotifications({ instance, token, userId }).catch(() => undefined);
      }
      if (instance) await authService.logout(instance);
    } catch {
      // Local logout must still complete when the API is unavailable.
    } finally {
      channelRef.current?.postMessage({ type: "logout", instance });
      router.replace(instance ? `/${instance}/login` : "/");
    }
  }, [clearLocalSession, router, user?.CODIGO]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("inpulse-auth");
    channelRef.current = channel;
    channel.onmessage = (event: MessageEvent<{ type?: string; instance?: string }>) => {
      if (!impersonationRef.current && event.data?.type === "logout" && event.data.instance === instanceRef.current) {
        clearLocalSession(true);
      }
    };
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [clearLocalSession]);

  useEffect(() => {
    const instance = getInstanceFromPath(pathname);
    const isRootPath = pathname === "/";
    const isLoginPath = pathname.includes("/login");
    const requiresAuth = !isRootPath && !isLoginPath;

    if (!instance) {
      instanceRef.current = "";
      setStatus("anonymous");
      return;
    }

    if (instanceRef.current === instance && tokenRef.current) {
      if (isLoginPath) router.replace(postLoginPath(instance));
      return;
    }

    sessionEpochRef.current += 1;
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    authSession.clearConfiguration();
    tokenRef.current = null;
    setToken(null);
    setUser(null);
    setRefreshRetryPending(false);
    instanceRef.current = instance;
    authSession.configure({
      instance,
      refresh: refreshSession,
      onInvalid: () => { if (tokenRef.current) clearLocalSession(true); },
    });
    localStorage.setItem(LAST_TENANT_STORAGE_KEY, instance);

    if (isLoginPath) {
      setStatus("anonymous");
      return;
    }

    setStatus("loading");
    let cancelled = false;
    const bootstrapEpoch = sessionEpochRef.current;
    const isStaleBootstrap = () => (
      cancelled ||
      bootstrapEpoch !== sessionEpochRef.current ||
      instance !== instanceRef.current
    );

    const bootstrap = async () => {
      try {
        const fragment = new URLSearchParams(window.location.hash.slice(1));
        const stored = sessionStorage.getItem(IMPERSONATION_STORAGE_KEY);
        const handoff = fragment.get("impersonation") || (stored?.startsWith("handoff:") ? stored.slice(8) : null);
        if (handoff) {
          history.replaceState(null, "", window.location.pathname + window.location.search);
          sessionStorage.setItem(IMPERSONATION_STORAGE_KEY, `handoff:${handoff}`);
          impersonationRef.current = true;
          setImpersonating(true);
          if (!await claimImpersonationTab(handoff)) throw new Error("impersonation tab unavailable");
          impersonationRedeemRef.current ??= authService.impersonation("redeem", instance, handoff);
          const session = await impersonationRedeemRef.current;
          if (!session || isStaleBootstrap()) return;
          sessionStorage.setItem(IMPERSONATION_STORAGE_KEY, session.credential);
          applySession(session);
          return;
        }
        const isolatedCredential = sessionStorage.getItem(IMPERSONATION_STORAGE_KEY);
        if (isolatedCredential) {
          impersonationRef.current = true;
          setImpersonating(true);
          if (isolatedCredential === "ended" || isolatedCredential === "pending") {
            setStatus("anonymous");
            router.replace(`/${instance}/login`);
            return;
          }
          if (!await claimImpersonationTab(isolatedCredential)) throw new Error("impersonation already active in another tab");
        }
        await authSession.forceRefresh();
        if (isStaleBootstrap()) return;
        if (isLoginPath) router.replace(postLoginPath(instance));
        return;
      } catch (refreshError) {
        if (isStaleBootstrap()) return;
        if (impersonationRef.current) {
          sessionStorage.setItem(IMPERSONATION_STORAGE_KEY, "ended");
          setStatus("anonymous");
          toast.error("Sessão de impersonação indisponível. Volte à aba original.");
          router.replace(`/${instance}/login`);
          return;
        }
        const legacyToken = localStorage.getItem(`@inpulse/${instance}/token`);
        if (legacyToken) {
          try {
            const sessionData = await authService.fetchSessionData(legacyToken);
            if (isStaleBootstrap()) return;
            tokenRef.current = legacyToken;
            authSession.setAccessToken(legacyToken);
            usersService.setAuth(legacyToken);
            const legacyUser = await usersService.getUserById(sessionData.userId);
            if (isStaleBootstrap()) return;
            applySession({ ...sessionData, token: legacyToken, user: legacyUser });
            if (isLoginPath) router.replace(postLoginPath(instance));
            return;
          } catch {
            tokenRef.current = null;
            authSession.setAccessToken(null);
            localStorage.removeItem(`@inpulse/${instance}/token`);
          }
        }

        if (!authSession.isDefinitiveRefreshFailure(refreshError)) {
          setStatus("recovering");
          if (requiresAuth) {
            toast.error("Não foi possível renovar a sessão. Verifique a conexão e tente novamente.");
            return;
          }
        }
        setStatus("anonymous");
        if (requiresAuth) {
          const destination = recordReturnPath(pathname, instance);
          const search = destination ? "?record=" + encodeURIComponent(destination) : pushChatSearch();
          router.replace("/" + instance + "/login" + search);
        }
      }
    };

    void bootstrap();
    return () => { cancelled = true; };
  }, [applySession, claimImpersonationTab, pathname, refreshSession, router]);

  useEffect(() => {
    if (!token) return;
    const deadline = access.accessExpiresAt;
    if (deadline == null || !Number.isFinite(deadline)) return;
    return watchAccessDeadline(deadline, () => {
      if (tokenRef.current === token) {
        interruptAccess("Seu acesso venceu. Peça a renovação ao administrador.");
      }
    });
  }, [access.accessExpiresAt, token, interruptAccess]);

  useEffect(() => {
    if (!token) return;
    const refreshWhenNeeded = () => {
      if (authSession.expiresWithin(60_000)) void authSession.forceRefresh().catch(() => undefined);
    };
    const interval = setInterval(refreshWhenNeeded, 30_000);
    const onVisibility = () => { if (document.visibilityState === "visible") refreshWhenNeeded(); };
    refreshWhenNeeded();
    window.addEventListener("focus", refreshWhenNeeded);
    window.addEventListener("online", refreshWhenNeeded);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", refreshWhenNeeded);
      window.removeEventListener("online", refreshWhenNeeded);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [token]);

  useEffect(() => {
    if (status !== "recovering" && !refreshRetryPending) return;
    let cancelled = false;
    const retryUntilRecovered = async () => {
      while (!cancelled) {
        await wait(5_000);
        if (cancelled) return;
        try {
          await authSession.forceRefresh();
          return;
        } catch (error) {
          if (cancelled) return;
          if (authSession.isDefinitiveRefreshFailure(error)) {
            if (!tokenRef.current) clearLocalSession(true);
            return;
          }
        }
      }
    };
    void retryUntilRecovered();
    return () => { cancelled = true; };
  }, [clearLocalSession, refreshRetryPending, status]);

  const requiresAuth = pathname !== "/" && !pathname.includes("/login");
  const blockPrivateContent = requiresAuth && !token;

  return (
    <AuthContext.Provider value={{
      status,
      user,
      token,
      isAuthenticated: status === "authenticated" || (status === "recovering" && !!token),
      signIn,
      signOut,
      impersonating,
      canChangePassword: !!token && !impersonating && access.canChangePassword === true,
      checkAccess,
      onAccessChanged,
      instance: instanceRef.current,
      pathname,
    }}>
      {impersonating && status === "authenticated" && (
        <div role="alert" className="fixed bottom-4 left-1/2 z-[9999] flex -translate-x-1/2 items-center gap-4 rounded-lg bg-amber-400 px-5 py-3 text-sm font-bold text-black shadow-xl">
          <span>Modo impersonação: {user?.NOME}</span>
          <button type="button" className="rounded bg-black px-3 py-1 text-white" onClick={() => void signOut()}>Encerrar impersonação</button>
        </div>
      )}
      {blockPrivateContent ? (
        <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
          {status === "recovering" ? "Reconectando sua sessão..." : "Carregando sua sessão..."}
        </div>
      ) : children}
    </AuthContext.Provider>
  );
}
