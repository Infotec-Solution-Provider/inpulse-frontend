import axios, {
  AxiosError,
  AxiosInstance,
  AxiosRequestConfig,
  InternalAxiosRequestConfig,
} from "axios";
import { MessageSendStageError } from "./utils/message-send-diagnostics";
import { DefinitiveMessageSendError } from "./utils/reliable-message-send";

export type AuthRequestConfig = InternalAxiosRequestConfig & {
  skipAuthInjection?: boolean;
  skipAuthRefresh?: boolean;
  authRefreshRetried?: boolean;
};

function messageAuthenticationFailure(config: AxiosRequestConfig, error: unknown): unknown {
  if (config.method?.toLowerCase() !== "post" || !/^\/api\/whatsapp\/[^/]+\/messages$/.test(config.url || ""))
    return error;
  // Called only before HTTP dispatch, or after an explicit auth rejection.
  // A failed lookup after a possibly delivered POST must remain uncertain.
  return new DefinitiveMessageSendError(
    "Não foi possível validar sua sessão. A mensagem não foi enviada. Recupere para tentar novamente.",
    new MessageSendStageError("authentication", error),
  );
}

interface AuthSessionConfiguration {
  instance: string;
  refresh: () => Promise<string>;
  onInvalid: () => void;
}

const REFRESH_EARLY_MS = 60_000;

function accessClaims(token: string | null): { exp?: unknown; sid?: unknown; accessExpiresAt?: unknown } | null {
  if (!token) return null;
  try {
    const encodedPayload = (token.split(".")[1] || "").replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(encodedPayload));
  } catch {
    return null;
  }
}

export function accessFailureMessage(error: unknown): string | null {
  const failure = error instanceof Error && error.cause ? error.cause : error;
  if (!axios.isAxiosError(failure)) return null;
  switch (failure.response?.data?.code) {
    case "CRM_ACCESS_EXPIRED": return "Seu acesso venceu. Peça a renovação ao administrador.";
    case "CRM_ACCESS_REVOKED": return "Sua sessão foi encerrada. Entre novamente.";
    default: return null;
  }
}

export function tokenSessionId(token: string | null): string | null {
  const id = accessClaims(token)?.sid;
  return typeof id === "string" && id ? id : null;
}

/** Background tabs can wake after a deadline and long timers overflow above ~24 days. */
export function watchAccessDeadline(deadline: number, expire: () => void, source: EventTarget = document) {
  let timer: ReturnType<typeof setTimeout>;
  const stop = () => {
    clearTimeout(timer);
    source.removeEventListener("visibilitychange", schedule);
  };
  const schedule = () => {
    clearTimeout(timer);
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      stop();
      expire();
      return;
    }
    timer = setTimeout(schedule, Math.min(remaining, 86_400_000));
  };
  source.addEventListener("visibilitychange", schedule);
  schedule();
  return stop;
}

function responseStatus(error: unknown): number | undefined {
  if (axios.isAxiosError(error)) return error.response?.status;
  if (error instanceof Error && axios.isAxiosError(error.cause)) return error.cause.response?.status;
  return undefined;
}

class AuthSessionCoordinator {
  private accessToken: string | null = null;
  private configuration: AuthSessionConfiguration | null = null;
  private refreshPromise: Promise<string> | null = null;
  private globalInterceptorsInstalled = false;

  public configure(configuration: AuthSessionConfiguration): void {
    this.configuration = configuration;
  }

  public clearConfiguration(): void {
    this.configuration = null;
    this.accessToken = null;
    this.refreshPromise = null;
  }

  public setAccessToken(token: string | null): void {
    this.accessToken = token;
  }

  public getAccessToken(): string | null {
    return this.accessToken;
  }

  public expiresWithin(milliseconds: number): boolean {
    const claims = accessClaims(this.accessToken);
    if (typeof claims?.exp !== "number" || !Number.isFinite(claims.exp)) return false;
    const expiresAt = claims.exp * 1000;
    const remaining = expiresAt - Date.now();
    // Renewing early cannot extend a token already capped by the account deadline.
    if (remaining > 0 && claims.accessExpiresAt === expiresAt) return false;
    return remaining <= milliseconds;
  }

  public async tokenForRequest(): Promise<string | null> {
    const token = this.accessToken;
    if (!this.configuration) return token;
    if (!token || this.expiresWithin(0)) {
      return this.refreshAccessToken();
    }
    if (this.expiresWithin(REFRESH_EARLY_MS)) {
      // The current token remains valid while its replacement is requested.
      void this.refreshAccessToken().catch(() => undefined);
    }
    return token;
  }

  public async forceRefresh(): Promise<string> {
    return this.refreshAccessToken();
  }

  public install(instance: AxiosInstance): void {
    instance.interceptors.request.use(async (rawConfig) => {
      const config = rawConfig as AuthRequestConfig;
      if (config.skipAuthInjection) return config;
      let token: string | null;
      try {
        token = await this.tokenForRequest();
      } catch (error) {
        throw messageAuthenticationFailure(config, error);
      }
      if (token) config.headers.set("Authorization", `Bearer ${token}`);
      return config;
    });
  }

  public async retryUnauthorized<T>(error: AxiosError, instance: AxiosInstance): Promise<T> {
    const config = error.config as AuthRequestConfig | undefined;
    if (!config || config.skipAuthRefresh || config.authRefreshRetried || error.response?.status !== 401) {
      throw error;
    }

    config.authRefreshRetried = true;
    let token: string;
    try {
      token = await this.forceRefresh();
    } catch (refreshError) {
      throw messageAuthenticationFailure(config, refreshError);
    }
    config.headers.set("Authorization", `Bearer ${token}`);
    return instance.request(config) as Promise<T>;
  }

  public installGlobalAxios(): void {
    if (this.globalInterceptorsInstalled) return;
    this.globalInterceptorsInstalled = true;
    this.install(axios);
    axios.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => this.retryUnauthorized(error, axios),
    );
  }

  public async fetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
    const token = await this.tokenForRequest();
    const headers = new Headers(init.headers);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const response = await fetch(input, { ...init, headers });
    if (response.status !== 401) return response;

    const nextToken = await this.forceRefresh();
    headers.set("Authorization", `Bearer ${nextToken}`);
    return fetch(input, { ...init, headers });
  }

  public isDefinitiveRefreshFailure(error: unknown): boolean {
    const status = responseStatus(error);
    return status === 401 || status === 403;
  }

  private async refreshAccessToken(): Promise<string> {
    if (this.refreshPromise) return this.refreshPromise;
    if (!this.configuration) throw new Error("authentication session is not configured");
    const configuration = this.configuration;

    const execute = async () => {
      if (this.configuration !== configuration) {
        throw new Error("authentication session changed");
      }
      try {
        const token = await configuration.refresh();
        if (this.configuration !== configuration) {
          throw new Error("authentication session changed");
        }
        this.accessToken = token;
        return token;
      } catch (error) {
        if (this.configuration === configuration && this.isDefinitiveRefreshFailure(error)) {
          configuration.onInvalid();
        }
        throw error;
      }
    };

    const lockName = `inpulse-auth-refresh:${configuration.instance}`;
    const refreshPromise = Promise.resolve(typeof navigator !== "undefined" && navigator.locks
      ? navigator.locks.request(lockName, execute)
      : execute());
    this.refreshPromise = refreshPromise;

    try {
      return await refreshPromise;
    } finally {
      if (this.refreshPromise === refreshPromise) this.refreshPromise = null;
    }
  }
}

export const authSession = new AuthSessionCoordinator();
export const authenticatedFetch = authSession.fetch.bind(authSession);

export function skipAuthInterceptors(): AxiosRequestConfig & {
  skipAuthInjection: true;
  skipAuthRefresh: true;
} {
  return { skipAuthInjection: true, skipAuthRefresh: true };
}
