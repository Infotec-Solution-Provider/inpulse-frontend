"use client";

import {
  Alert,
  Box,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useId, useState, type ReactNode } from "react";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import type { CrmRequestContext } from "@/lib/sdk-local/crm-request-context";
import crmUserSettings, {
  type OperatorHistoryFilters,
  type OperatorHistoryItem,
  type OperatorHistoryPage,
  type OperatorHistoryView,
} from "@/lib/services/crm-user-settings.service";
import RecordLink from "./record-link";

const tabs: { id: OperatorHistoryView; label: string }[] = [
  { id: "outbound", label: "Ligações ativas" },
  { id: "receptive", label: "Ligações receptivas" },
  { id: "agenda", label: "Agenda" },
];

const date = (value?: string | null) => {
  if (!value) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}${match[4] ? ` ${match[4]}` : ""}` : value;
};

type Column = { label: string; cell: (item: OperatorHistoryItem) => ReactNode };

const customer: Column = {
  label: "Cliente",
  cell: (item) =>
    item.customerId ? (
      <RecordLink reference={{ kind: "customer", id: item.customerId }}>
        {item.customerName || `Cliente #${item.customerId}`}
      </RecordLink>
    ) : (
      item.customerName || "—"
    ),
};
const scheduled: Column = { label: "Agendado para", cell: (item) => date(item.scheduledAt) };
const campaign: Column = { label: "Campanha", cell: (item) => item.campaignName || "—" };
const result: Column = { label: "Resultado", cell: (item) => item.resultName || "—" };
const end: Column = { label: "Fim", cell: (item) => date(item.finishedAt) };
const phone: Column = { label: "Telefone", cell: (item) => item.phone || "—" };

const columns: Record<OperatorHistoryView, Column[]> = {
  outbound: [
    { label: "Início", cell: (item) => date(item.startedAt) },
    end,
    scheduled,
    customer,
    campaign,
    result,
    { label: "Data do resultado", cell: (item) => date(item.resultAt) },
    { label: "Telefones", cell: (item) => item.phones?.filter(Boolean).join(" · ") || "—" },
    { label: "Telefone discado", cell: (item) => item.dialedPhone || "—" },
  ],
  receptive: [
    { label: "Recebida em", cell: (item) => date(item.receivedAt) },
    end,
    customer,
    result,
    phone,
    {
      label: "Excedeu o tempo",
      cell: (item) => (item.exceeded == null ? "—" : item.exceeded ? "Sim" : "Não"),
    },
    { label: "Tempo excedido", cell: (item) => item.exceededTime ?? "—" },
    { label: "Ação", cell: (item) => item.action || "—" },
  ],
  agenda: [scheduled, customer, campaign, phone],
};

const agendaDefaults = { customerActive: "active", customerException: "all" } as const;

export default function CrmUserHistoryDialog({
  userId,
  name,
  context,
  onClose,
}: {
  userId: number;
  name: string;
  context: CrmRequestContext;
  onClose: () => void;
}) {
  const title = useId();
  const [view, setView] = useState<OperatorHistoryView>("outbound");
  const [draft, setDraft] = useState<OperatorHistoryFilters>({});
  const [filters, setFilters] = useState<OperatorHistoryFilters>({});
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [response, setResponse] = useState<OperatorHistoryPage | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const { instance, token } = context;

  useEffect(() => {
    const abort = new AbortController();
    setError("");
    setLoading(true);
    setResponse(null);
    void crmUserSettings
      .history(userId, view, page, size, filters, { instance, token }, abort.signal)
      .then((data) => {
        if (!abort.signal.aborted) setResponse(data);
      })
      .catch((failure: unknown) => {
        if (!abort.signal.aborted)
          setError(
            failure instanceof Error ? failure.message : "Não foi possível consultar o histórico.",
          );
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => abort.abort();
  }, [userId, instance, token, view, page, size, filters]);

  const invalidPeriod = Boolean(draft.from && draft.to && draft.from > draft.to);
  const activeCols = columns[view];
  const submit = () => {
    if (invalidPeriod) return;
    setPage(1);
    setFilters({ ...draft });
  };

  return (
    <CrmDialog open onClose={onClose} fullWidth maxWidth="lg" aria-labelledby={title}>
      <DialogTitle id={title}>Histórico de {name}</DialogTitle>
      <DialogContent dividers>
        <Tabs
          value={view}
          onChange={(_, next: OperatorHistoryView) => {
            const defaults = next === "agenda" ? agendaDefaults : {};
            setView(next);
            setPage(1);
            setDraft(defaults);
            setFilters(defaults);
          }}
          variant="scrollable"
          allowScrollButtonsMobile
          aria-label="Consultas do histórico"
        >
          {tabs.map((tab) => (
            <Tab
              key={tab.id}
              value={tab.id}
              label={tab.label}
              id={`${title}-${tab.id}`}
              aria-controls={`${title}-results`}
            />
          ))}
        </Tabs>
        <Box role="tabpanel" id={`${title}-results`} aria-labelledby={`${title}-${view}`}>
          <Box
            component="form"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
            sx={{ my: 2 }}
          >
            <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
              <TextField
                type="date"
                size="small"
                label="De"
                value={draft.from ?? ""}
                onChange={(e) => setDraft({ ...draft, from: e.target.value || undefined })}
                slotProps={{ inputLabel: { shrink: true } }}
              />
              <TextField
                type="date"
                size="small"
                label="Até"
                value={draft.to ?? ""}
                error={invalidPeriod}
                helperText={invalidPeriod ? "Informe um período válido." : undefined}
                onChange={(e) => setDraft({ ...draft, to: e.target.value || undefined })}
                slotProps={{ inputLabel: { shrink: true } }}
              />
              {view === "agenda" && (
                <>
                  <TextField
                    select
                    size="small"
                    label="Clientes ativos"
                    value={draft.customerActive ?? "active"}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        customerActive: e.target.value as OperatorHistoryFilters["customerActive"],
                      })
                    }
                  >
                    <MenuItem value="active">Sim</MenuItem>
                    <MenuItem value="inactive">Não</MenuItem>
                    <MenuItem value="all">Todos</MenuItem>
                  </TextField>
                  <TextField
                    select
                    size="small"
                    label="Clientes com exceção"
                    value={draft.customerException ?? "all"}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        customerException: e.target
                          .value as OperatorHistoryFilters["customerException"],
                      })
                    }
                  >
                    <MenuItem value="all">Todos</MenuItem>
                    <MenuItem value="with">Sim</MenuItem>
                    <MenuItem value="without">Não</MenuItem>
                  </TextField>
                </>
              )}
              <Button type="submit" variant="contained" disabled={invalidPeriod}>
                Consultar
              </Button>
            </Stack>
          </Box>
          {loading && <LinearProgress aria-label="Carregando histórico" />}
          {error && (
            <Alert severity="error" action={<Button onClick={submit}>Tentar novamente</Button>}>
              {error}
            </Alert>
          )}
          {response && (
            <TableContainer>
              <Table size="small" aria-label={tabs.find((tab) => tab.id === view)?.label}>
                <TableHead>
                  <TableRow>
                    {activeCols.map((col) => (
                      <TableCell key={col.label}>{col.label}</TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {response.items.map((item) => (
                    <TableRow key={item.id} hover>
                      {activeCols.map((col) => (
                        <TableCell key={col.label}>{col.cell(item)}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {!response.items.length && (
                <Typography color="text.secondary" sx={{ p: 2 }}>
                  Nenhum registro encontrado.
                </Typography>
              )}
              <TablePagination
                component="div"
                count={response.totalCount}
                page={response.page - 1}
                rowsPerPage={size}
                rowsPerPageOptions={[20, 50, 100]}
                labelRowsPerPage="Por página"
                onPageChange={(_, next) => setPage(next + 1)}
                onRowsPerPageChange={(event) => {
                  setSize(Number(event.target.value));
                  setPage(1);
                }}
              />
            </TableContainer>
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Fechar</Button>
      </DialogActions>
    </CrmDialog>
  );
}
