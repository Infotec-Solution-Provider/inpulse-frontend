import type { ReactNode } from "react";
import { ReportNavigationProvider } from "@/lib/reports/report-navigation";

export default function ReportLayout({ children }: { children: ReactNode }) {
  return <ReportNavigationProvider>{children}</ReportNavigationProvider>;
}
