import { useEffect, useState } from "react";
import telephonyMonitorService from "@/lib/services/telephony-monitor.service";
import type { BatchOptions } from "./schedule-batch";

export default function useScheduleBatchOptions(instance: string | null | undefined, actorId: number | null | undefined) {
  const [capability, setCapability] = useState<{ instance: string; actorId: number; options: BatchOptions }>();
  useEffect(() => {
    if (!instance || !actorId) return;
    const request = new AbortController();
    void telephonyMonitorService.scheduleBatchOptions(instance, request.signal).then(options => {
      if (!request.signal.aborted) setCapability({ instance, actorId, options });
    }).catch(() => {
      if (!request.signal.aborted) setCapability(undefined);
    });
    return () => request.abort();
  }, [instance, actorId]);
  return capability && capability.instance === instance && capability.actorId === actorId ? capability.options : undefined;
}
