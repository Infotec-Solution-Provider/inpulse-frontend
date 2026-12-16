import { useAuthContext } from "@/app/auth-context";
import { TRANSFER_REASON_KEY, TransferReasonField, TransferReasonSettings } from "@/lib/components/transfer-reason";
import { Alert, Button, IconButton, MenuItem, TextField } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useContext, useEffect, useRef, useState } from "react";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { AppContext } from "../../../app-context";
import { WhatsappContext } from "../../../whatsapp-context";
import { InternalChatContext } from "../../../internal-context";
import { canTransferTo, canTransferToOperator } from "@/lib/tenant-ui-policy";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import useChatActionScope from "./use-chat-action-scope";

interface TransferChatModalProps {
  chatId?: number;
  onSuccess?: () => void;
}

export default function TransferChatModal({ chatId, onSuccess }: TransferChatModalProps = {}) {
  const scope = useChatActionScope();
  const { user } = useAuthContext();
  const canConfigureReason = user?.NIVEL === "ADMIN" || String(user?.NIVEL) === "SUPERVISOR";
  const { closeModal } = useContext(AppContext);
  const { currentChat, transferAttendance, transferToSector, tenantPolicy, parameters, refreshParameters, wppApi } = useContext(WhatsappContext);
  const { users } = useContext(InternalChatContext);

  const [reason, setReason] = useState("");
  const reasonMode = parameters[TRANSFER_REASON_KEY];
  const reasonReady = reasonMode !== "required" || Boolean(reason.trim());
  const transferReason = reasonMode === "disabled" ? undefined : reason.trim() || undefined;
  const [selectedUser, setSelectedUser] = useState<number | null>(null);
  const [targetId] = useState(chatId ?? currentChat?.id);
  const [destination, setDestination] = useState<"user" | "sector">("user");
  const [sectors, setSectors] = useState<{ id: number; name: string }[]>([]);
  const [selectedSector, setSelectedSector] = useState<number | null>(null);
  const canChooseSector = scope.valid && tenantPolicy?.canTransferAttendance !== false && isFeatureEnabled(parameters, FEATURE_FLAGS.triage);
  useEffect(() => {
    if (scope.valid) void refreshParameters?.().catch(() => {});
  }, [refreshParameters, scope.valid]);
  useEffect(() => {
    if (!canChooseSector || !targetId) return;
    const ctl = new AbortController();
    void wppApi.current.transferSectors(targetId, ctl.signal)
      .then((items) => { if (!ctl.signal.aborted) setSectors(items); })
      .catch(() => { if (!ctl.signal.aborted) setSectors([]); });
    return () => ctl.abort();
  }, [canChooseSector, targetId, wppApi]);
  const toSector = canChooseSector && destination === "sector";
  const ready = toSector ? sectors.some((s) => s.id === selectedSector) : selectedUser !== null && canTransferTo(tenantPolicy, selectedUser);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);

  const handleTransfer = async () => {
    if (!ready || !reasonReady || !targetId || submitting.current || !scope.isActive()) return;
    submitting.current = true;
    setIsSubmitting(true);
    setError(null);
    try {
      if (toSector && selectedSector !== null) await transferToSector(targetId, selectedSector, transferReason);
      else if (selectedUser !== null) await transferAttendance(targetId, selectedUser, undefined, transferReason);
      if (!scope.isActive()) return;
      closeModal();
      onSuccess?.();
    } catch (failure) {
      if (scope.isActive()) {
        const detail = failure instanceof Error ? ` ${failure.message}` : "";
        setError(`Não foi possível confirmar a transferência.${detail}`);
        void refreshParameters?.().catch(() => {});
      }
    } finally {
      submitting.current = false;
      if (scope.isActive()) setIsSubmitting(false);
    }
  };

  if (!scope.valid) return null;
  if (tenantPolicy?.canTransferAttendance === false) return <Alert severity="warning">Seu perfil não permite transferir atendimentos.</Alert>;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-chat-title"
      className="w-[26rem] max-w-[calc(100vw-2rem)] rounded-md bg-slate-100 px-4 py-4 text-slate-900 dark:bg-slate-700 dark:text-white"
    >
      <header className="flex items-center justify-between pb-8">
        <h1 id="transfer-chat-title" className="text-xl">
          Transferir conversa
        </h1>
        <IconButton onClick={closeModal} disabled={isSubmitting} aria-label="Fechar transferência">
          <CloseIcon />
        </IconButton>
      </header>
      <form className="flex flex-col gap-6">
        {error && <Alert severity="error">{error}</Alert>}
        {canChooseSector && sectors.length > 0 && <TextField select label="Tipo de destino" value={destination} disabled={isSubmitting}
          onChange={(e) => { setError(null); setDestination(e.target.value as "user" | "sector"); }}>
          <MenuItem value="user">Atendente</MenuItem><MenuItem value="sector">Fila do setor</MenuItem>
        </TextField>}
        {toSector ? <TextField select required label="Setor de destino" value={selectedSector ?? ""} disabled={isSubmitting}
          helperText="O atendimento ficará disponível para o setor. Seus gatilhos de transferência poderão iniciar um bot."
          onChange={(e) => setSelectedSector(Number(e.target.value))}>
          {sectors.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
        </TextField> : <TextField
          select
          label="Usuário"
          required
          value={selectedUser ?? ""}
          disabled={isSubmitting}
          onChange={(e) => setSelectedUser(Number(e.target.value))}
          slotProps={{
            select: {
              MenuProps: {
                PaperProps: {
                  className: "scrollbar-whatsapp",
                  style: {
                    maxHeight: 48 * 5 + 8, // 5 itens de 48px + padding
                  },
                },
              },
            },
          }}
        >
          {canTransferTo(tenantPolicy, -1) && <MenuItem key={`admin:-1`} value={-1}>
            Todos os supervisores
          </MenuItem>}
          {users?.filter((user) => canTransferToOperator(tenantPolicy, user)).map((user) => (
            <MenuItem key={user.CODIGO} value={user.CODIGO}>
              {user.NOME_EXIBICAO || user.NOME}
            </MenuItem>
          ))}
        </TextField>}
        <TransferReasonField mode={reasonMode} value={reason} onChange={setReason} disabled={isSubmitting} />
        {canConfigureReason && <TransferReasonSettings mode={reasonMode} onSaved={refreshParameters} />}
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="contained"
            color="secondary"
            className="w-32"
            onClick={closeModal}
            disabled={isSubmitting}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="contained"
            color="primary"
            className="ip-action-solid w-32"
            data-action-tone="transfer"
            startIcon={<ActionIcon name="arrows-left-right" />}
            disabled={!ready || !reasonReady || isSubmitting}
            onClick={handleTransfer}
          >
            {isSubmitting ? "Transferindo..." : "Transferir"}
          </Button>
        </div>
      </form>
    </div>
  );
}
