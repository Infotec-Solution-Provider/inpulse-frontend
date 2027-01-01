import { useCallback } from "react";
import { useAuthContext } from "@/app/auth-context";
import { UsersClient, type User } from "@/lib/sdk-local";
import { useRecord } from "@/lib/components/record-page";

const USERS_URL = process.env.NEXT_PUBLIC_USERS_URL || "http://localhost:8001";

export function useUserRecord(id: number | null) {
  const { instance, user, token } = useAuthContext();
  const allowed = user?.NIVEL === "ADMIN";
  const load = useCallback(async (auth: string, signal: AbortSignal) => {
    const api = new UsersClient(USERS_URL);
    const { data } = await api.ax.get<{ data: User }>(`/api/users/${id}`, {
      headers: { Authorization: `Bearer ${auth}` }, signal,
    });
    if (data.data?.CODIGO === id) return data.data;
  }, [id]);
  const record = useRecord(`${instance}:${user?.CODIGO}:${id}`, token, allowed && id !== null, load);
  return { ...record, allowed };
}
