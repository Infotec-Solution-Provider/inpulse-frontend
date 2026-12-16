import { Button, IconButton, Paper, TextField, Typography } from "@mui/material";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import CloseIcon from "@mui/icons-material/Close";
import { useContext, useId, useState, type FormEvent } from "react";
import { AppContext } from "../../../app-context";
import { WhatsappContext } from "../../../whatsapp-context";

interface ScheduleChatModalProps {
  integratedChatId?: number;
  onScheduleStart?: () => void;
  onScheduleAttempt?: () => void;
}

export default function ScheduleChatModal({
  integratedChatId,
  onScheduleStart,
  onScheduleAttempt,
}: ScheduleChatModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const { closeModal } = useContext(AppContext);
  const { createSchedule, currentChat, currentChatRef, isReadOnlyMode } =
    useContext(WhatsappContext);
  const [date, setDate] = useState("");
  const integrated = integratedChatId !== undefined;

  const handleClickSchedule = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (currentChat?.chatType !== "wpp" || !date) return;
    if (integrated && (
      currentChat.id !== integratedChatId ||
      currentChatRef.current?.chatType !== "wpp" ||
      currentChatRef.current.id !== currentChat.id ||
      currentChat.isFinished ||
      isReadOnlyMode
    )) return;

    const selectedDate = new Date(date);
    if (Number.isNaN(selectedDate.getTime())) return;

    onScheduleStart?.();
    void createSchedule(currentChat, selectedDate).finally(onScheduleAttempt);
    closeModal();
  };

  return (
    <Paper
      component="section"
      elevation={0}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={integrated ? descriptionId : undefined}
      sx={{ width: "26rem", maxWidth: "calc(100vw - 24px)", p: 2 }}
    >
      <header className="flex items-center justify-between pb-4">
        <h2 id={titleId} className="text-xl">Agendar retorno</h2>
        <IconButton onClick={closeModal} aria-label="Fechar agendamento">
          <CloseIcon />
        </IconButton>
      </header>
      {integrated && (
        <Typography id={descriptionId} color="text.secondary" variant="body2" sx={{ pb: 2 }}>
          Ao agendar o retorno pelo WhatsApp, a conversa atual será encerrada.
        </Typography>
      )}
      <form className="flex flex-col gap-4" onSubmit={handleClickSchedule}>
        <TextField
          label="Data e hora"
          type="datetime-local"
          required
          value={date}
          onChange={(event) => setDate(event.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" onClick={closeModal}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="contained"
            className="ip-action-solid"
            data-action-tone="schedule"
            startIcon={<ActionIcon name="calendar-plus" />}
            disabled={!date}
          >
            Agendar
          </Button>
        </div>
      </form>
    </Paper>
  );
}
