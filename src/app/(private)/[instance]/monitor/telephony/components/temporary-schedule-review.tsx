"use client";

import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle } from "@mui/material";
import { useEffect, useState } from "react";
import telephonyMonitorService from "@/lib/services/telephony-monitor.service";
import type { TemporaryReviews } from "../schedule-batch";
import { dialogPaperSx } from "../../surface";

interface Props {
  instance: string;
  onClose: () => void;
  onResolve: (id: number) => void;
}

export default function TemporaryScheduleReview({ instance, onClose, onResolve }: Props) {
  const [after, setAfter] = useState(0);
  const [page, setPage] = useState<TemporaryReviews>();
  const [error, setError] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    void telephonyMonitorService.temporaryScheduleReviews(instance, after, request.signal).then(result => {
      if (!request.signal.aborted) setPage(result);
    }).catch(() => {
      if (!request.signal.aborted) setError(true);
    });
    return () => request.abort();
  }, [instance, after]);

  function navigate(cursor: number) {
    setPage(undefined);
    setError(false);
    setAfter(cursor);
  }

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={onClose} aria-labelledby="schedule-temporary-review-title"
      slotProps={{ paper: { sx: dialogPaperSx } }}>
      <DialogTitle id="schedule-temporary-review-title">Revisão de validades</DialogTitle>
      <DialogContent dividers>
        {error ? <Alert severity="error">Não foi possível consultar as ligações em revisão.</Alert> :
          !page ? <p role="status">Consultando ligações…</p> :
            page.items.length === 0 ? <p>Nenhuma ligação em revisão nesta página.</p> :
              <ul className="space-y-3">
                {page.items.map(item => (
                  <li key={item.scheduleId} className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p>{item.customerName} · #{item.scheduleId}</p>
                      <p className="ip-muted">{item.reason === "ORIGINAL_OPERATOR" ?
                        "Operador original indisponível" : "Agenda pública original indisponível"}</p>
                    </div>
                    <Button onClick={() => onResolve(item.scheduleId)}>Definir destino</Button>
                  </li>
                ))}
              </ul>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Fechar</Button>
        {after > 0 && <Button onClick={() => navigate(0)}>Primeira página</Button>}
        {page?.next != null && <Button onClick={() => navigate(page.next!)}>Próxima página</Button>}
      </DialogActions>
    </Dialog>
  );
}
