"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AuthContext } from "@/app/auth-context";

interface ReportReturn {
  scope: string;
  target: string;
  href: string;
  reportId: string;
  visited: boolean;
}

const ReportNavigationContext = createContext<{
  origin: ReportReturn | null;
  remember: (origin: Omit<ReportReturn, "scope" | "visited">) => void;
  clear: () => void;
  pathname: string;
} | null>(null);

export function ReportNavigationProvider({ children }: { children: ReactNode }) {
  const { instance, user } = useContext(AuthContext);
  const actualPath = usePathname();
  const basePath = process.env.NEXT_PUBLIC_FRONTEND_BASE_PATH || "";
  const pathname =
    basePath && actualPath.startsWith(basePath + "/")
      ? actualPath.slice(basePath.length)
      : actualPath;
  const scope = instance + ":" + (user?.CODIGO ?? "");
  const [origin, setOrigin] = useState<ReportReturn | null>(null);

  useEffect(() => {
    setOrigin((current) => {
      if (!current || current.scope !== scope) return null;
      if (isReportDestination(pathname, current.target)) {
        return current.visited ? current : { ...current, visited: true };
      }
      return pathname === "/" + instance + "/reports" ? current : null;
    });
  }, [instance, pathname, scope]);

  return (
    <ReportNavigationContext.Provider
      value={{
        origin: origin?.scope === scope ? origin : null,
        remember: (next) => setOrigin({ ...next, scope, visited: false }),
        clear: () => setOrigin(null),
        pathname,
      }}
    >
      {children}
    </ReportNavigationContext.Provider>
  );
}

export function useReportNavigation() {
  return useContext(ReportNavigationContext);
}

export function isReportDestination(pathname: string, target: string) {
  return pathname === target || pathname.startsWith(target + "/");
}
