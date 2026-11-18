"use client";
import { CrmDialog as Dialog } from "@/lib/ui-system/crm-dialog";

import { FileDownload as FileDownloadIcon } from "@/lib/ui-system/crm-icons";
import {
  Alert,
  Button,
  CircularProgress,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Menu,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
} from "@mui/material";
import { useContext, useState } from "react";
import { SqlReportsContext } from "./sql-reports-context";

export default function SqlReportForm() {
  const {
    executeReport,
    exportReport,
    loading,
    error,
    sql,
    setSql,
    description,
    setDescription,
    resultData,
    resultColumns,
  } = useContext(SqlReportsContext);

  const [applied, setApplied] = useState<{ sql: string; description: string } | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || !sql.trim() || !description.trim()) return;

    try {
      await executeReport(sql, description);
      setApplied({ sql, description });
      setModalOpen(true);
    } catch {
      // erro já tratado
    }
  }

  const handleExportClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleExportFormat = async (format: "pdf" | "csv") => {
    setAnchorEl(null);
    if (loading || !applied) return;
    try {
      await exportReport(applied.sql, applied.description, format);
    } catch {
      // erro tratado no contexto
    }
  };

  return (
    <>
      <form
        onSubmit={onSubmit}
        className="flex min-w-0 flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:p-5"
      >
        <TextField
          label="Descrição"
          variant="outlined"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          slotProps={{ htmlInput: { maxLength: 191 } }}
        />
        <TextField
          label="SQL SELECT"
          variant="outlined"
          multiline
          rows={12}
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          required
          spellCheck={false}
          helperText="Use uma consulta SELECT nas tabelas autorizadas do CRM."
          slotProps={{ htmlInput: { style: { fontFamily: "monospace" }, maxLength: 12_000 } }}
        />
        {error && !modalOpen && <Alert severity="error">{error}</Alert>}
        <Button type="submit" variant="contained" disabled={loading}>
          {loading ? <CircularProgress size={24} /> : "Executar consulta"}
        </Button>
      </form>

      <Dialog open={modalOpen} onClose={() => setModalOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle>Resultado da Consulta</DialogTitle>
        <DialogContent dividers>
          {error && <Alert severity="error">{error}</Alert>}
          {resultData.length === 0 ? (
            <p>Nenhum dado retornado.</p>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  {resultColumns.map((col) => (
                    <TableCell key={col}>{col}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {resultData.map((row, i) => (
                  <TableRow key={i}>
                    {resultColumns.map((col) => (
                      <TableCell key={col}>{String(row[col] ?? "")}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setModalOpen(false)}>Fechar</Button>

          <Tooltip title="Exportar relatório">
            <IconButton
              aria-label="Exportar consulta"
              onClick={handleExportClick}
              disabled={loading || !applied || resultData.length === 0}
            >
              <FileDownloadIcon />
            </IconButton>
          </Tooltip>

          <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={() => setAnchorEl(null)}>
            {(["pdf", "csv"] as const).map((format) => (
              <MenuItem key={format} onClick={() => handleExportFormat(format)}>
                Exportar como {format.toUpperCase()}
              </MenuItem>
            ))}
          </Menu>
        </DialogActions>
      </Dialog>
    </>
  );
}
