"use client";

import { useState } from "react";
import {
  Box,
  Button,
  Chip,
  IconButton,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { ArrowRight, CircleMinus, Eye, RotateCcw } from "lucide-react";
import { EmailPreview, panel } from "./editor";
import {
  fieldLabel,
  personalize,
  type CampaignRow,
  type RecipientChanges,
  type Variable,
} from "./model";
import type { Variables } from "./types";

export function CampaignTable({
  rows,
  keys,
  defaults,
  selected,
  select,
  change,
  toggleExcluded,
  subject,
  html,
}: {
  rows: CampaignRow[];
  keys: Variable[];
  defaults: Variables;
  selected?: CampaignRow;
  select: (email: string) => void;
  change: (email: string, changes: RecipientChanges) => void;
  toggleExcluded: (email: string) => void;
  subject: string;
  html: string;
}) {
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(10);
  const actualPage = Math.max(0, Math.min(page, Math.ceil(rows.length / limit) - 1));
  const required = keys.filter((key) => !defaults[key]?.trim());
  const included = rows.filter((row) => !row.excluded);
  const pending = included.filter((row) => row.pending);
  const next = () => {
    const index = pending.findIndex((r) => r.email === selected?.email);
    const recipient = pending[(index + 1) % pending.length];
    if (!recipient) return;
    setPage(Math.floor(rows.indexOf(recipient) / limit));
    select(recipient.email);
  };
  const value = (key: Variable, row: CampaignRow) => row.variables[key] ?? "";
  if (!rows.length)
    return (
      <Typography color="text.secondary" variant="body2">
        Inclua endereços para personalizar e revisar cada mensagem.
      </Typography>
    );
  return (
    <Stack gap={1.5}>
      <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1} aria-live="polite">
        <Typography variant="subtitle2">{included.length} destinatário(s)</Typography>
        <Chip
          color="success"
          variant="outlined"
          size="small"
          label={included.length - pending.length + " pronto(s)"}
        />
        {!!pending.length && (
          <Chip
            size="small"
            color="warning"
            variant="outlined"
            label={pending.length + " pendência(s)"}
          />
        )}
        {rows.length !== included.length && (
          <Typography variant="caption">{rows.length - included.length} fora da lista</Typography>
        )}
        {!!pending.length && (
          <Button
            size="small"
            sx={{ ml: "auto" }}
            onClick={next}
            endIcon={<ArrowRight size={15} />}
          >
            Próxima pendência
          </Button>
        )}
      </Stack>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "minmax(0,1fr)", lg: "minmax(0,1.7fr) minmax(290px,1fr)" },
          gap: 1.5,
          alignItems: "start",
        }}
      >
        <Box sx={{ ...panel, overflow: "hidden" }}>
          <TableContainer sx={{ maxHeight: 420 }}>
            <Table
              size="small"
              stickyHeader
              aria-label="Personalizar destinatários"
              sx={{ "& td,& th": { p: 1 } }}
            >
              <TableHead>
                <TableRow>
                  <TableCell>E-mail</TableCell>
                  {required.map((key) => (
                    <TableCell key={key}>{fieldLabel(key)}</TableCell>
                  ))}
                  <TableCell align="right">Prévia</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.slice(actualPage * limit, (actualPage + 1) * limit).map((r) => (
                  <TableRow
                    key={r.email}
                    selected={r.email === selected?.email}
                    onClick={() => select(r.email)}
                    onFocus={() => select(r.email)}
                  >
                    <TableCell sx={{ minWidth: 160, maxWidth: 225, overflowWrap: "anywhere" }}>
                      <Typography variant="body2">{r.email}</Typography>
                      <Typography
                        variant="caption"
                        color={
                          r.excluded
                            ? "text.secondary"
                            : r.pending
                              ? "warning.main"
                              : "success.main"
                        }
                      >
                        {r.excluded
                          ? "Excluído"
                          : r.invalid
                            ? "E-mail inválido"
                            : r.conflict
                              ? "Escolher cadastro"
                              : r.pending
                                ? "Falta preencher"
                                : "Pronto"}
                      </Typography>
                      {!r.excluded && r.contacts.length > 1 && (
                        <TextField
                          select
                          fullWidth
                          size="small"
                          label="Cadastro"
                          sx={{ mt: 1 }}
                          value={r.selected?.key || ""}
                          onChange={(e) =>
                            change(r.email, { selected: e.target.value, values: {} })
                          }
                        >
                          {r.contacts.map((c) => (
                            <MenuItem key={c.key} value={c.key}>
                              {c.label || c.email}
                            </MenuItem>
                          ))}
                        </TextField>
                      )}
                      {r.selected && r.contacts.length === 1 && (
                        <Typography component="div" color="text.secondary" variant="caption">
                          {r.selected.label}
                        </Typography>
                      )}
                    </TableCell>
                    {required.map((key) => (
                      <TableCell key={key} sx={{ minWidth: 158 }}>
                        <TextField
                          size="small"
                          fullWidth
                          value={value(key, r)}
                          disabled={r.excluded || r.conflict}
                          multiline={key === "OBS_DIGITADA" || key === "ASSINATURA"}
                          maxRows={3}
                          placeholder={fieldLabel(key)}
                          slotProps={{
                            htmlInput: { "aria-label": fieldLabel(key) + " de " + r.email },
                          }}
                          error={!r.excluded && !r.conflict && !value(key, r).trim()}
                          onChange={(e) =>
                            change(r.email, {
                              selected: r.selected?.key,
                              values: { ...r.variables, [key]: e.target.value },
                            })
                          }
                        />
                      </TableCell>
                    ))}
                    <TableCell align="right">
                      <IconButton
                        size="small"
                        aria-label={"Ver prévia de " + r.email}
                        color={selected?.email === r.email ? "primary" : "default"}
                        onClick={() => select(r.email)}
                      >
                        <Eye size={17} />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {rows.length > 10 && (
            <TablePagination
              component="div"
              count={rows.length}
              rowsPerPage={limit}
              page={actualPage}
              rowsPerPageOptions={[10, 25, 50]}
              labelRowsPerPage="Por página"
              labelDisplayedRows={({ from, to, count }) => from + "–" + to + " de " + count}
              onPageChange={(_, p) => setPage(p)}
              onRowsPerPageChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(0);
              }}
            />
          )}
          <Typography component="div" variant="caption" color="text.secondary" sx={{ p: 1.5 }}>
            As alterações valem só para esta campanha.
          </Typography>
        </Box>
        {selected && (
          <Stack sx={{ ...panel, p: 1.5, overflowWrap: "anywhere" }} gap={1}>
            <Typography variant="subtitle2">Prévia do e-mail</Typography>
            <Typography variant="body2" fontWeight={600}>
              {personalize(subject, selected.variables, false)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Para {selected.email}
            </Typography>
            <EmailPreview
              html={personalize(html, selected.variables)}
              responsive={false}
              height={238}
            />
            <Button
              size="small"
              sx={{ alignSelf: "flex-start" }}
              onClick={() => toggleExcluded(selected.email)}
              startIcon={selected.excluded ? <RotateCcw size={16} /> : <CircleMinus size={16} />}
            >
              {selected.excluded ? "Reincluir endereço" : "Retirar da campanha"}
            </Button>
          </Stack>
        )}
      </Box>
    </Stack>
  );
}
