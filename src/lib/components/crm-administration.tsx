"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, LinearProgress, Stack, Tab, Tabs } from "@mui/material";
import { useSelectionGuard } from "./administration/selection-guard";
import { useAuthContext } from "@/app/auth-context";
import { useSearchParams } from "next/navigation";
import { CrmPage } from "@/lib/ui-system";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import Client, {
  type AdminReceipt,
  type AdminDecisionReceipt,
  type BlockDecision,
} from "@/lib/sdk-local/crm-administration.client";
import type { AdminDecision } from "./administration/shared";
import Release from "./administration/release";
import Blocks from "./administration/blocks";
import axios from "axios";
import ScheduleTransfers from "./schedule-transfers";
import NoActionCustomers from "./crm-no-action-customers";
type Mode = "transfer" | "release" | "blocks";
type PendingOperation =
  | { mode: "transfer" | "release"; operationId: string }
  | { mode: "blocks"; operationId: string; decision: BlockDecision };

const title = {
  transfer: "Transferência",
  release: "Desfidelização",
  blocks: "Clientes a bloquear",
  "no-action": "Clientes sem ação",
};

function errorResponse(error: unknown) {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  return axios.isAxiosError(cause) ? cause.response : undefined;
}

function errorText(error: unknown) {
  const message = errorResponse(error)?.data?.message;
  return typeof message === "string"
    ? message
    : "Não foi possível concluir a solicitação. Tente novamente.";
}

function savedOperation(value: string | null): PendingOperation | null {
  if (!value) return null;
  if (!value.startsWith("{")) return { mode: "transfer", operationId: value };
  const operation = JSON.parse(value) as PendingOperation;
  if (typeof operation?.operationId !== "string") return null;
  if (operation.mode === "transfer" || operation.mode === "release") return operation;
  if (
    operation.mode === "blocks" &&
    (operation.decision === "approve" || operation.decision === "reject")
  ) {
    return operation;
  }
  return null;
}

function confirmedMessage(
  operation: PendingOperation,
  receipt: AdminReceipt | Extract<AdminDecisionReceipt, { status: "applied" }>,
) {
  if (operation.mode === "transfer" && "transferId" in receipt) {
    return "Transferência de clientes confirmada. Consulte o histórico para ver os detalhes.";
  }
  const label =
    operation.mode === "release"
      ? "Desfidelização concluída"
      : operation.mode === "blocks" && operation.decision === "approve"
        ? "Aprovação concluída"
        : "Reprovação concluída";
  const affected = "affected" in receipt ? receipt.affected : 0;
  return `${label}. ${affected} ${affected === 1 ? "registro processado" : "registros processados"}.`;
}

export function AdministrationWorkspace({
  api,
  storageKey,
  noActionEnabled,
  initialCustomerId,
}: {
  api: Client;
  storageKey: string;
  noActionEnabled?: boolean;
  initialCustomerId?: number;
}) {
  const [mode, setMode] = useState<Mode | "no-action">(initialCustomerId ? "release" : "transfer");
  const [childLocked, setChildLocked] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [deepLink, setDeepLink] = useState(initialCustomerId);
  const [busy, setBusy] = useState(false),
    [pending, setPending] = useState<PendingOperation | null>(null);
  const [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  const locked = useRef(false),
    alive = useRef(true);
  const disabled = busy || !!pending || childLocked;
  useCrmLeaveGuard(dirty && (mode === "release" || mode === "blocks"), busy, !!pending);
  useEffect(() => {
    alive.current = true;
    try {
      const recovered = savedOperation(sessionStorage.getItem(storageKey));
      if (recovered) {
        setPending(recovered);
        setMode(recovered.mode);
      }
    } catch {
      setError(
        "Não foi possível ler as operações desta aba. Verifique o armazenamento do navegador.",
      );
    }
    return () => {
      alive.current = false;
    };
  }, [storageKey]);
  function clearReview() {
    setDirty(false);
    setDeepLink(undefined);
    setGeneration((n) => n + 1);
  }
  const guard = useSelectionGuard(dirty, disabled);
  function changeTab(next: typeof mode) {
    if (next === mode) return;
    guard.request(`Ao abrir ${title[next]}, você perderá as marcações de ${title[mode]}.`, () => {
      clearReview();
      setError("");
      setSuccess("");
      setMode(next);
    });
  }
  function complete(
    operation: PendingOperation,
    receipt: AdminReceipt | Extract<AdminDecisionReceipt, { status: "applied" }>,
  ) {
    sessionStorage.removeItem(storageKey);
    setPending(null);
    clearReview();
    setSuccess(confirmedMessage(operation, receipt));
  }
  async function submit(input: AdminDecision) {
    if (
      locked.current ||
      disabled ||
      mode !== input.mode ||
      !input.version ||
      !input.ids.length ||
      input.ids.length > 100 ||
      new Set(input.ids).size !== input.ids.length
    )
      return;
    const operationId = crypto.randomUUID();
    const operation: PendingOperation =
      input.mode === "blocks"
        ? { mode: input.mode, operationId, decision: input.decision }
        : { mode: input.mode, operationId };
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(operation));
    } catch {
      setError("Habilite o armazenamento desta aba para guardar o comprovante antes de confirmar.");
      return;
    }
    locked.current = true;
    setPending(operation);
    setBusy(true);
    setError("");
    setSuccess("");
    const request = { operationId, version: input.version };
    const uncertain =
      "A operação ficou sem confirmação. Consulte o comprovante antes de continuar.";
    try {
      const receipt =
        input.mode === "release"
          ? await api.release({ ...request, customerIds: input.ids })
          : await api.decideBlock(input.decision, { ...request, requestIds: input.ids });
      if (!alive.current) return;
      if (receipt.status === "applied" && receipt.operationId === operationId)
        complete(operation, receipt);
      else setError(uncertain);
    } catch (failure) {
      if (!alive.current) return;
      const response = errorResponse(failure);
      const outcome = response?.data?.outcome;
      if (
        outcome === "NOT_COMMITTED" ||
        (outcome !== "UNKNOWN" && response && response.status >= 400 && response.status < 500)
      ) {
        sessionStorage.removeItem(storageKey);
        setPending(null);
        clearReview();
        setError(errorText(failure));
      } else setError(uncertain);
    } finally {
      locked.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function checkReceipt() {
    if (!pending || locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const receipt =
        pending.mode === "transfer"
          ? await api.receipt(pending.operationId)
          : await api.decisionReceipt(pending.mode, pending.operationId);
      if (!alive.current) return;
      if (receipt.status === "applied" && receipt.operationId === pending.operationId)
        complete(pending, receipt);
      else
        setError(
          ("message" in receipt && receipt.message) ||
            "Comprovante ainda não encontrado. Aguarde antes de consultar novamente.",
        );
    } catch (failure) {
      if (alive.current) setError(errorText(failure));
    } finally {
      locked.current = false;
      if (alive.current) setBusy(false);
    }
  }
  const decisionProps = { api, disabled, onSubmit: submit, onDirty: setDirty };
  return (
    <Stack spacing={2}>
      <Tabs
        value={mode}
        variant="scrollable"
        allowScrollButtonsMobile
        onChange={(_, value) => changeTab(value)}
        aria-label="Administração de clientes"
      >
        {(Object.keys(title) as (keyof typeof title)[])
          .filter((k) => k !== "no-action" || noActionEnabled)
          .map((key) => (
            <Tab key={key} disabled={disabled} value={key} label={title[key]} />
          ))}
      </Tabs>
      {guard.dialog}
      {error && (
        <Alert severity="error" onClose={() => setError("")}>
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" onClose={() => setSuccess("")}>
          {success}
        </Alert>
      )}
      {busy && <LinearProgress aria-label="Processando administração" />}
      {pending && !busy && (
        <Alert
          severity="warning"
          action={
            <Button color="inherit" onClick={checkReceipt}>
              Consultar comprovante
            </Button>
          }
        >
          Operação aguardando confirmação.
        </Alert>
      )}
      {mode === "transfer" && !pending && (
        <ScheduleTransfers
          api={api}
          storageKey={storageKey + ":schedules"}
          onLock={setChildLocked}
          onDirty={setDirty}
        />
      )}
      {mode === "release" && (
        <Release key={generation} {...decisionProps} initialCustomerId={deepLink} />
      )}
      {mode === "blocks" && <Blocks key={generation} {...decisionProps} />}
      {mode === "no-action" && noActionEnabled && (
        <NoActionCustomers
          api={api}
          storageKey={storageKey + ":no-action"}
          onLock={setChildLocked}
          onDirty={setDirty}
        />
      )}
    </Stack>
  );
}

export default function AdministrationPage() {
  const { user, instance, token, status } = useAuthContext();
  const searchParams = useSearchParams();
  const requestedCustomer = searchParams?.get("desfidelizar") ?? "";
  const initialCustomerId =
    /^[1-9]\d{0,9}$/.test(requestedCustomer) && Number(requestedCustomer) <= 2147483647
      ? Number(requestedCustomer)
      : undefined;
  const api = useMemo(
    () =>
      token && instance
        ? new Client(process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002", {
            instance,
            token,
          })
        : null,
    [instance, token],
  );
  if (status === "loading") return <LinearProgress />;
  if (user?.NIVEL !== "ADMIN" || !api)
    return <Alert severity="warning">Acesso restrito a administradores.</Alert>;
  return (
    <CrmPage
      title="Administração de clientes"
      breadcrumbs={[{ label: "Clientes" }, { label: "Administração" }]}
    >
      <AdministrationWorkspace
        key={`${instance}:${user.CODIGO}:${token}:${initialCustomerId ?? ""}`}
        api={api}
        initialCustomerId={initialCustomerId}
        noActionEnabled={
          process.env.NEXT_PUBLIC_HOMOLOG_LEGACY_FEATURE_ACCESS === "true" &&
          ["homolog", "suprimaxxi", "infotec"].includes(instance)
        }
        storageKey={`crm-administration:${instance}:${user.CODIGO}`}
      />
    </CrmPage>
  );
}
