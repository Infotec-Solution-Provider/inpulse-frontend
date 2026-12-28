import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuthContext } from "@/app/auth-context";
import { type MessageTemplate, useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";

const empty: MessageTemplate[] = [];

/** Fetch when a selector opens. A previous tenant, channel or modal must never seed the next selection. */
export function useSendableTemplates(channelId?: number, enabled = true) {
  const { instance, user } = useAuthContext();
  const { wppApi, globalChannel, channels, loaded } = useWhatsappContext();
  const channel = channelId === undefined ? globalChannel.current : channels.find((item) => item.id === channelId);
  const clientId = channel?.type === "WABA" || channel?.type === "GUPSHUP" ? channel.id : null;
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const request = useMemo(
    () => enabled && loaded && clientId ? { clientId, instance, userId: user?.CODIGO, revision } : null,
    [enabled, loaded, clientId, instance, user?.CODIGO, revision],
  );
  const [result, setResult] = useState<{ request: typeof request; templates: MessageTemplate[]; error: string } | null>(null);

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    void wppApi.current.ax.get<{ templates: MessageTemplate[] }>(`/api/whatsapp/${request.clientId}/templates`, {
      signal: controller.signal,
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      if (!Array.isArray(data.templates)) throw new Error();
      setResult({ request, templates: data.templates, error: "" });
    }).catch(() => {
      if (!controller.signal.aborted) {
        setResult({ request, templates: empty, error: "Não foi possível consultar os templates deste canal." });
      }
    });
    return () => controller.abort();
  }, [request, wppApi]);

  const current = request && result?.request === request ? result : null;
  return {
    clientId: current ? request?.clientId : undefined,
    templates: current?.templates ?? empty,
    uploadMedia: current && request && channel?.type === "WABA"
      ? (file: File) => wppApi.current.uploadTemplateMedia(request.clientId, file)
      : undefined,
    loading: enabled && (!loaded || (!!request && !current)),
    error: enabled && loaded && !clientId
      ? channel ? "Este canal não oferece templates." : "Canal de WhatsApp indisponível."
      : current?.error ?? "",
    reload,
  };
}
