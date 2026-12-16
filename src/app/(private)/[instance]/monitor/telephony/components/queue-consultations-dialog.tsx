"use client";

import telephonyMonitorService from "@/lib/services/telephony-monitor.service";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from "@mui/material";
import { useEffect, useState } from "react";
import type { TelephonyConsultationPage, TelephonyConsultationSource } from "../types";

const sourceLabels: Record<TelephonyConsultationSource, string> = {
  monitor: "Monitoria",
  attendance: "Próxima ligação",
  "next-dial": "Próxima ligação automática",
};

const filterLabels = new Map([
  ["scheduledAt", "Data do agendamento"],
  ["scheduledDays", "Data do agendamento"],
  ["searchText", "Busca"],
  ["customerName", "Razão social"],
  ["customerId", "Código CRM"],
  ["erpCode", "Código ERP"],
  ["overdueOnly", "Vencidos"],
  ["repurchaseAt", "Previsão de recompra"],
  ["lastPurchaseAt", "Última compra"],
  ["lastContactAt", "Último contato"],
  ["customerOperatorId", "Operador do cliente"],
  ["neverWorked", "Nunca trabalhados"],
  ["monthlyActivity", "Atividade no mês"],
  ["campaignIds", "Campanhas"],
  ["groupIds", "Grupos"],
  ["segmentIds", "Segmentos"],
  ["originIds", "Origens"],
  ["productIds", "Produtos"],
  ["states", "Estados"],
  ["cities", "Cidades"],
  ["neighborhoods", "Bairros"],
  ["dueOnly", "Agendamentos disponíveis"],
  ["finishedId", "Atendimento finalizado"],
  ["sortBy", "Ordenação"],
]);

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "medium",
});

export default function QueueConsultationsDialog({
  instance,
  onClose,
}: {
  instance: string;
  onClose: () => void;
}) {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const [page, setPage] = useState<TelephonyConsultationPage | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const cursor = cursors[cursors.length - 1];
  const busy = page === null && !error;
  const next = page?.next;

  useEffect(() => {
    const request = new AbortController();
    void telephonyMonitorService.queueConsultations(instance, cursor, request.signal).then(
      (result) => {
        if (!request.signal.aborted) setPage(result);
      },
      () => {
        if (!request.signal.aborted) setError(true);
      },
    );
    return () => request.abort();
  }, [attempt, cursor, instance]);

  function changePage(nextCursors: (string | null)[]) {
    setPage(null);
    setError(false);
    setCursors(nextCursors);
  }

  return (
    <Dialog open fullWidth maxWidth="md" onClose={onClose} aria-labelledby="queue-consultations-title">
      <DialogTitle id="queue-consultations-title">Histórico de consultas da fila</DialogTitle>
      <DialogContent dividers aria-busy={busy}>
        <DialogContentText>Consultas realizadas nos últimos 7 dias.</DialogContentText>
        {busy && <p role="status" className="mt-3">Carregando consultas…</p>}
        {error && (
          <Alert
            severity="error"
            className="mt-3"
            action={<Button color="inherit" onClick={() => {
              setError(false);
              setAttempt((value) => value + 1);
            }}>Tentar novamente</Button>}
          >
            Não foi possível carregar o histórico.
          </Alert>
        )}
        {page && (page.items.length === 0 ? (
          <p className="mt-3">Nenhuma consulta neste período.</p>
        ) : (
          <TableContainer className="mt-3">
            <Table size="small" aria-label="Consultas da fila">
              <TableHead>
                <TableRow>
                  <TableCell>Data e hora</TableCell>
                  <TableCell>Origem</TableCell>
                  <TableCell>Usuário</TableCell>
                  <TableCell>Filtros</TableCell>
                  <TableCell align="right">Resultados</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {page.items.map((item) => {
                  const filters = [...new Set(item.filterKinds.map((key) => filterLabels.get(key)))];
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="whitespace-nowrap">
                        <time dateTime={item.at}>{dateTime.format(new Date(item.at))}</time>
                      </TableCell>
                      <TableCell>{sourceLabels[item.source]}</TableCell>
                      <TableCell>#{item.actorId}</TableCell>
                      <TableCell>{filters.filter(Boolean).join(", ") || "—"}</TableCell>
                      <TableCell align="right">{item.resultCount.toLocaleString("pt-BR")}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        ))}
      </DialogContent>
      <DialogActions>
        <Button disabled={busy || cursors.length === 1} onClick={() => changePage(cursors.slice(0, -1))}>
          Anterior
        </Button>
        <Button disabled={busy || !next} onClick={() => next && changePage([...cursors, next])}>
          Próxima
        </Button>
        <Button onClick={onClose}>Fechar</Button>
      </DialogActions>
    </Dialog>
  );
}
