"use client";

import { useAuthContext } from "@/app/auth-context";
import { UserGoalsScreen } from "@/lib/components/user-goals";
import { userGoalsEnabled } from "@/lib/services/user-goals.service";
import TeamGoalsReport from "./team-goals-report";

export default function TeamGoalsPage() {
  const { instance } = useAuthContext();
  return userGoalsEnabled(instance) ? <UserGoalsScreen mode="report" title="Equipe x Metas" /> : <TeamGoalsReport />;
}
