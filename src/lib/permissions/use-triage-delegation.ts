import { useEffect, useState } from "react";
import { triageApi } from "@/lib/services/triage.service";
export function useTriageDelegation(token: string | null | undefined, enabled: boolean) {
  const [granted, setGranted] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled || !token) return;
    const abort = new AbortController();
    triageApi(token, abort.signal)
      .context()
      .then((v) => {
        if (!abort.signal.aborted) setGranted(v.channels.length ? token : null);
      })
      .catch(() => {
        if (!abort.signal.aborted) setGranted(null);
      });
    return () => abort.abort();
  }, [enabled, token]);
  return Boolean(enabled && token && granted === token);
}
