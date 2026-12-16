"use client";

import { useAuthContext } from "@/app/auth-context";
import { UserGoalsScreen } from "@/lib/components/user-goals";
import { userGoalsEnabled } from "@/lib/services/user-goals.service";
import GoalsDashboardReport from "./goals-dashboard-report";

export default function GoalsDashboardPage() {
  const { instance } = useAuthContext();
  return userGoalsEnabled(instance) ? <UserGoalsScreen mode="report" title="Metas e Indicadores" /> : <GoalsDashboardReport />;
}
