"use client";
import { Alert, Chip, CircularProgress } from "@mui/material";
import type { AxiosInstance } from "axios";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { Ban, QrCode, RotateCw, X } from "lucide-react";
import { OperationalIconButton } from "@/lib/ui-system";
import type { SessionLibrary } from "./session-topology";
type AuthItemStatus =
  | "WAITING"
  | "READY"
  | "ACTIVATING"
  | "QR_PENDING"
  | "CONNECTED"
  | "FAILED"
  | "CANCELED";

interface AuthBatchItem {
  id: number;
  sessionId: string;
  clientId: number;
  instance: string;
  library: SessionLibrary;
  role: "PRIMARY" | "SHADOW";
  position: number;
  status: AuthItemStatus;
  attempts: number;
  lastError: string | null;
}

interface AuthBatch {
  id: string;
  groupId: string;
  groupName: string;
  expectedPhone: string;
  status: "ACTIVE" | "COMPLETED" | "CANCELED" | "FAILED";
  items: AuthBatchItem[];
}

export default function AuthBatchWizard({
  channel,
  api,
  onClose,
}: {
  channel: { id: number; monitorGroupId?: string | null; sessionId?: string | null };
  api: AxiosInstance;
  onClose: () => void;
}) {
  const [batch, setBatch] = useState<AuthBatch | null>(null);
  const [qr, setQr] = useState<{ qr: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const basePath = `/api/whatsapp/session-monitor/clients/${channel.id}/auth-batches`;

  useEffect(() => {
    let active = true;
    const create = async () => {
      try {
        const response = await api.post<AuthBatch>(basePath, {
          monitorGroupId: channel.monitorGroupId,
          sessionId: channel.sessionId,
        });
        if (channel.sessionId && (response.data.items.length !== 1 || response.data.items[0]?.sessionId !== channel.sessionId)) {
          throw new Error("O host ainda não oferece pareamento individual para esta sessão.");
        }
        if (active) setBatch(response.data);
      } catch (requestError) {
        if (active)
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Falha ao iniciar a autenticação do grupo",
          );
      }
    };
    void create();
    return () => {
      active = false;
    };
  }, [api, basePath, channel.monitorGroupId, channel.sessionId]);

  useEffect(() => {
    if (!batch) return;
    let active = true;
    const poll = async () => {
      try {
        const response = await api.get<AuthBatch>(`${basePath}/${batch.id}`);
        if (!active) return;
        setBatch(response.data);
        const current = response.data.items.find(
          (item) => item.status === "ACTIVATING" || item.status === "QR_PENDING",
        );
        if (!current) {
          setQr(null);
          return;
        }
        try {
          const qrResponse = await api.get<{ qr: string; expiresAt: string }>(
            `${basePath}/${batch.id}/qr`,
          );
          if (active) setQr(qrResponse.data);
        } catch {
          if (active) setQr(null);
        }
      } catch (requestError) {
        if (active)
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Falha ao atualizar a fila de autenticação",
          );
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 2_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [api, basePath, batch?.id]);

  const activateNext = async () => {
    if (!batch) return;
    setBusy(true);
    setError(null);
    try {
      const response = await api.post<AuthBatch>(`${basePath}/${batch.id}/next`);
      setBatch(response.data);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Falha ao ativar a próxima sessão",
      );
    } finally {
      setBusy(false);
    }
  };

  const retry = async (item: AuthBatchItem) => {
    if (!batch) return;
    setBusy(true);
    setError(null);
    try {
      const response = await api.post<AuthBatch>(`${basePath}/${batch.id}/items/${item.id}/retry`);
      setBatch(response.data);
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Falha ao preparar nova tentativa",
      );
    } finally {
      setBusy(false);
    }
  };

  const cancelPairing = async () => {
    if (!batch || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.post(`${basePath}/${batch.id}/cancel`);
      onClose();
    } catch {
      setError("Não foi possível cancelar o pareamento. Tente novamente.");
    } finally {
      setBusy(false);
    }
  };

  const ready = batch?.items.find((item) => item.status === "READY");
  const current = batch?.items.find(
    (item) => item.status === "ACTIVATING" || item.status === "QR_PENDING",
  );
  const failed = batch?.items.find((item) => item.status === "FAILED");
  const completed = batch?.items.filter((item) => item.status === "CONNECTED").length || 0;
  const qrExpired = qr ? new Date(qr.expiresAt).getTime() <= Date.now() : false;

  return (
    <div className="max-h-[92dvh] w-[min(560px,94vw)] overflow-y-auto rounded-md bg-[var(--ip-surface)] p-5 text-[var(--ip-text)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{channel.sessionId ? "Parear sessão" : "Autenticar grupo"}</h2>
          <p className="text-sm text-[var(--ip-muted)]">
            {batch?.groupName || channel.monitorGroupId}
          </p>
        </div>
        <div className="flex gap-1">
          {batch?.status === "ACTIVE" && (
            <OperationalIconButton label="Cancelar pareamento" tone="danger" disabled={busy} onClick={() => void cancelPairing()}>
              <Ban />
            </OperationalIconButton>
          )}
          <OperationalIconButton label="Fechar" tone="info" onClick={onClose} disabled={busy}>
            <X />
          </OperationalIconButton>
        </div>
      </div>
      {batch && (
        <p className="mt-3 text-sm">
          Progresso:{" "}
          <strong>
            {completed} de {batch.items.length}
          </strong>{" "}
          sessões conectadas
        </p>
      )}
      {error && (
        <Alert severity="error" className="mt-3">
          {error}
        </Alert>
      )}

      <div className="my-4 space-y-2">
        {batch?.items.map((item) => (
          <div
            key={item.id}
            className={`rounded border p-3 ${item.id === current?.id ? "border-blue-500" : "border-[var(--ip-border)]"}`}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <strong>{item.instance}</strong>
                <p className="text-xs text-[var(--ip-muted)]">
                  {item.library} · {item.role}
                </p>
              </div>
              <Chip
                size="small"
                color={
                  item.status === "CONNECTED"
                    ? "success"
                    : item.status === "FAILED"
                      ? "error"
                      : item.status === "QR_PENDING"
                        ? "info"
                        : "default"
                }
                label={item.status}
              />
            </div>
            {item.lastError && <p className="mt-2 text-xs text-red-600">{item.lastError}</p>}
          </div>
        ))}
      </div>

      {batch?.status === "COMPLETED" ? (
        <Alert severity="success">Todas as sessões do grupo foram autenticadas.</Alert>
      ) : current ? (
        <>
          <p className="text-center text-sm font-medium">
            Leia o QR de {current.instance} ({current.role})
          </p>
          <div className="mx-auto my-4 flex aspect-square w-[min(380px,80vw)] items-center justify-center bg-[var(--ip-surface)] p-3">
            {qr && !qrExpired ? (
              <QRCodeSVG value={qr.qr} className="h-full w-full" />
            ) : qrExpired ? (
              <Alert severity="warning">QR expirado; aguarde a renovação do provider.</Alert>
            ) : (
              <CircularProgress />
            )}
          </div>
        </>
      ) : failed ? (
        <div className="text-center">
          <OperationalIconButton
            label="Preparar nova tentativa"
            tone="info"
            disabled={busy}
            onClick={() => void retry(failed)}
          >
            <RotateCw />
          </OperationalIconButton>
        </div>
      ) : ready ? (
        <div className="text-center">
          <p className="mb-3 text-sm">
            Prepare o telefone para autenticar <strong>{ready.instance}</strong>.
          </p>
          <OperationalIconButton
            label={channel.sessionId ? "Gerar QR desta sessão" : "Gerar próximo QR"}
            tone="edit"
            disabled={busy}
            onClick={() => void activateNext()}
          >
            <QrCode />
          </OperationalIconButton>
        </div>
      ) : (
        <div className="flex justify-center">
          <CircularProgress size={28} />
        </div>
      )}
    </div>
  );
}
