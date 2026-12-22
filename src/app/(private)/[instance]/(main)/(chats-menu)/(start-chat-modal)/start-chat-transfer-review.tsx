import { useEffect, useRef, useState } from "react";
import { Box, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";
import { TransferReasonField } from "@/lib/components/transfer-reason";
import type { WppContactWithCustomer } from "@/lib/sdk-local";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon } from "@/lib/ui-system/icons";
import formatStartChatPhone from "./format-start-chat-phone";

interface ReviewProps {
  items: { contact: WppContactWithCustomer; transferChatId: number | null }[];
  destination: string;
  mode?: string;
  busy: boolean;
  blocked: boolean;
  needsTemplate: boolean;
  onBack: () => void;
  onConfirm: (reason?: string) => void;
}

export default function StartChatTransferReview({
  items,
  destination,
  mode,
  busy,
  blocked,
  needsTemplate,
  onBack,
  onConfirm,
}: ReviewProps) {
  const [reason, setReason] = useState("");
  const content = useRef<HTMLDivElement>(null);
  const transfers = items.filter((item) => item.transferChatId !== null).length;
  const starts = items.length - transfers;
  const field = mode === "required" || mode === "optional";
  const invalid = mode === "required" && !reason.trim();
  const title = starts
    ? "Iniciar e transferir selecionados"
    : transfers > 1
      ? "Transferir selecionados"
      : "Transferir atendimento";
  const confirm = needsTemplate
    ? "Continuar para o template"
    : items.length > 1
      ? "Confirmar ações selecionadas"
      : "Confirmar transferência";

  useEffect(() => {
    content.current?.querySelector("textarea")?.focus();
  }, []);

  return (
    <Box
      role="dialog"
      aria-modal="true"
      aria-labelledby="start-chat-review"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          if (!busy) onBack();
        }
      }}
      sx={{
        width: "min(37rem, calc(100vw - 24px))",
        maxHeight: "calc(100dvh - 24px)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        bgcolor: "var(--ip-surface-raised)",
        borderRadius: "var(--ip-panel-radius)",
        boxShadow: "var(--ip-shadow-overlay)",
        color: "text.primary",
      }}
    >
      <DialogTitle id="start-chat-review" sx={{ py: 1.5, px: 2 }}>
        {title}
      </DialogTitle>
      <DialogContent ref={content} dividers sx={{ px: 2, py: 2, minHeight: 0 }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            mb: 1.5,
            p: 1.5,
            borderRadius: 2,
            bgcolor: "var(--ip-accent-soft)",
            color: "var(--ip-accent)",
            flexWrap: "wrap",
          }}
        >
          <Typography variant="body2" sx={{ flexGrow: 1 }}>
            {starts > 0 && `${starts} para iniciar · `}
            {transfers} para transferir
          </Typography>
          <Typography variant="body2" fontWeight={600} sx={{ overflowWrap: "anywhere" }}>
            Destino · {destination}
          </Typography>
        </Box>
        <Box
          component="ul"
          aria-label="Atendimentos a confirmar"
          sx={{
            p: 0,
            m: 0,
            mb: 2.5,
            maxHeight: "30dvh",
            overflowY: "auto",
            borderRadius: 2,
            border: 1,
            borderColor: "divider",
          }}
        >
          {items.map(({ contact, transferChatId }) => (
            <Box
              component="li"
              key={contact.id}
              sx={{
                p: 1.25,
                display: "grid",
                alignItems: "center",
                gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
                gap: 0.75,
                overflowWrap: "anywhere",
                "& + li": { borderTop: 1, borderColor: "divider" },
              }}
            >
              <Box>
                <Typography variant="body2" fontWeight={600}>
                  {contact.name}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {formatStartChatPhone(contact.phone)}
                </Typography>
              </Box>
              <Typography
                variant="body2"
                sx={{
                  display: "flex",
                  gap: 1,
                  alignItems: "center",
                  color: transferChatId === null ? "var(--ip-outline-green)" : "var(--ip-accent)",
                }}
              >
                <UiIcon name={transferChatId === null ? "conversations" : "transfer"} />
                {transferChatId === null
                  ? "Iniciar atendimento"
                  : contact.chatingWith
                    ? `Transferir de ${contact.chatingWith}`
                    : "Transferir atendimento"}
              </Typography>
            </Box>
          ))}
        </Box>
        {field && (
          <>
            <TransferReasonField mode={mode} value={reason} onChange={setReason} disabled={busy} />
            <Box sx={{ display: "flex", gap: 1, mt: 0.5, justifyContent: "space-between" }}>
              <Typography variant="caption" color="text.secondary">
                {mode === "required" ? "Obrigatório" : "Opcional"}
                {transfers > 1
                  ? ` · O mesmo motivo vale para as ${transfers} transferências.`
                  : starts > 0
                    ? " · Somente para a transferência."
                    : ""}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {reason.length}/255
              </Typography>
            </Box>
          </>
        )}
        {blocked && (
          <Typography role="alert" color="error">
            Volte à lista e revise a seleção e o destino.
          </Typography>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1 }}>
        <OperationalIconButton label="Voltar à busca" onClick={onBack} disabled={busy}>
          <UiIcon name="back" />
        </OperationalIconButton>
        <OperationalIconButton
          label={confirm}
          tone="success"
          disabled={busy || blocked || invalid}
          onClick={() => onConfirm(field ? reason.trim() || undefined : undefined)}
        >
          <UiIcon name={needsTemplate ? "conversations" : "finish"} />
        </OperationalIconButton>
      </DialogActions>
    </Box>
  );
}
