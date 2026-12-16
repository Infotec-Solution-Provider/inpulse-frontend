"use client";

import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useId, useState, type FormEvent } from "react";
import {
  metaManagementService,
  type MetaOperatorBudget,
} from "@/lib/services/meta-management.service";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { SettingsPanel } from "@/lib/ui-system/settings-sections";
import { costNumber, formatCost, maxBudgetCents, parseBudgetCents } from "./meta-costs-display";
import { useMetaMutation } from "./meta-query";

type Editor =
  | { action: "add"; operator?: MetaOperatorBudget }
  | { action: "edit" | "remove"; operator: MetaOperatorBudget };

export function MetaOperatorBudgets({
  month,
  token,
  operators,
  estimateAvailable,
  reload,
}: {
  month: string;
  token: string;
  operators: MetaOperatorBudget[];
  estimateAvailable: boolean;
  reload: () => void;
}) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const rows = operators.filter(
    (operator) =>
      operator.budgetCents !== null || operator.paidMessages > 0 || operator.unpricedMessages > 0,
  );
  const candidates = operators.filter(
    (operator) => operator.active && operator.budgetCents === null,
  );
  return (
    <SettingsPanel
      title="Orçamentos por operador"
      description="Orçamentos mensais em reais para a empresa inteira. Ultrapassar o orçamento não impede envios."
    >
      <Stack gap={2}>
        <Box>
          <Button
            variant="contained"
            disabled={!candidates.length}
            onClick={() => setEditor({ action: "add" })}
          >
            Adicionar orçamento
          </Button>
        </Box>
        {!estimateAvailable && (
          <Alert severity="info">
            O consumo e o saldo ficam disponíveis quando há uma estimativa para o mês.
          </Alert>
        )}
        {!rows.length ? (
          <Typography variant="body2" color="text.secondary">
            Nenhum orçamento ou gasto atribuído a operadores neste mês.
          </Typography>
        ) : (
          <TableContainer>
            <Table size="small" aria-label="Orçamentos mensais por operador">
              <TableHead>
                <TableRow>
                  <TableCell>Operador</TableCell>
                  <TableCell align="right">Orçamento</TableCell>
                  <TableCell align="right">Gasto estimado</TableCell>
                  <TableCell align="right">Saldo estimado</TableCell>
                  <TableCell align="right">Ações</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((operator) => (
                  <BudgetRow
                    key={operator.operatorId}
                    operator={operator}
                    estimateAvailable={estimateAvailable}
                    setEditor={setEditor}
                  />
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Stack>
      {editor && (
        <BudgetEditor
          editor={editor}
          candidates={candidates}
          month={month}
          token={token}
          onClose={() => setEditor(null)}
          onSuccess={() => {
            setEditor(null);
            reload();
          }}
        />
      )}
    </SettingsPanel>
  );
}

function BudgetRow({
  operator,
  estimateAvailable,
  setEditor,
}: {
  operator: MetaOperatorBudget;
  estimateAvailable: boolean;
  setEditor: (editor: Editor) => void;
}) {
  const { budgetCents, spentCents, unpricedMessages, active, name } = operator;
  const showSpend = estimateAvailable && (unpricedMessages === 0 || spentCents > 0);
  const balance = showSpend && budgetCents !== null ? budgetCents - spentCents : null;
  return (
    <TableRow>
      <TableCell component="th" scope="row">
        <Stack direction="row" alignItems="center" gap={1}>
          {name}
          {!active && <Chip size="small" label="Inativo" />}
        </Stack>
      </TableCell>
      <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
        {budgetCents === null ? "Sem orçamento" : formatCost(budgetCents / 100)}
      </TableCell>
      <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
        {showSpend ? formatCost(spentCents / 100) : "—"}
        {estimateAvailable && unpricedMessages > 0 && (
          <Typography display="block" variant="caption" color="text.secondary">
            {costNumber.format(unpricedMessages)} sem custo calculado
          </Typography>
        )}
      </TableCell>
      <TableCell
        align="right"
        sx={{
          color: balance !== null && balance < 0 ? "error.main" : undefined,
          whiteSpace: "nowrap",
        }}
      >
        {balance === null ? "—" : formatCost(balance / 100)}
        {balance !== null && unpricedMessages > 0 && (
          <Typography display="block" variant="caption" color="text.secondary">
            Saldo parcial
          </Typography>
        )}
        {balance !== null && balance < 0 && (
          <Typography display="block" variant="caption" color="inherit">
            Orçamento ultrapassado
          </Typography>
        )}
      </TableCell>
      <TableCell align="right">
        {budgetCents === null ? (
          active && (
            <Button
              size="small"
              aria-label={"Adicionar orçamento de " + name}
              onClick={() => setEditor({ action: "add", operator })}
            >
              Adicionar
            </Button>
          )
        ) : (
          <Stack direction="row" justifyContent="flex-end">
            {active && (
              <Button
                size="small"
                aria-label={"Editar orçamento de " + name}
                onClick={() => setEditor({ action: "edit", operator })}
              >
                Editar
              </Button>
            )}
            <Button
              color="error"
              size="small"
              aria-label={"Remover orçamento de " + name}
              onClick={() => setEditor({ action: "remove", operator })}
            >
              Remover
            </Button>
          </Stack>
        )}
      </TableCell>
    </TableRow>
  );
}

function BudgetEditor({
  editor,
  candidates,
  month,
  token,
  onClose,
  onSuccess,
}: {
  editor: Editor;
  candidates: MetaOperatorBudget[];
  month: string;
  token: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const dialogTitle = useId();
  const [operator, setOperator] = useState(editor.operator ?? null);
  const [draft, setDraft] = useState(() => {
    const initialValue = editor.operator?.budgetCents;
    return initialValue === null || initialValue === undefined
      ? ""
      : (initialValue / 100).toFixed(2).replace(".", ",");
  });
  const { saving, error, setError, run } = useMetaMutation();
  const removing = editor.action === "remove";
  const chooseOperator = editor.action === "add" && !editor.operator;
  const amount = parseBudgetCents(draft);
  const title = removing
    ? "Remover orçamento"
    : editor.action === "edit"
      ? "Editar orçamento"
      : "Adicionar orçamento";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!operator) return;
    if (!removing && amount === null)
      return setError(
        "Informe um valor de até " +
          formatCost(maxBudgetCents / 100) +
          " com até duas casas decimais.",
      );
    void run(
      (signal) =>
        metaManagementService.setOperatorBudget(
          operator.operatorId,
          month,
          removing ? null : amount,
          token,
          signal,
        ),
      onSuccess,
    );
  }

  return (
    <CrmDialog
      open
      fullWidth
      maxWidth="sm"
      aria-labelledby={dialogTitle}
      onClose={saving ? undefined : onClose}
    >
      <Box component="form" onSubmit={submit}>
        <DialogTitle id={dialogTitle}>{title}</DialogTitle>
        <DialogContent dividers>
          <Stack gap={2}>
            {error && <Alert severity="error">{error}</Alert>}
            {removing ? (
              <Typography variant="body2">
                Remover o orçamento de {operator?.name} neste mês? Os gastos registrados continuam
                visíveis no painel.
              </Typography>
            ) : (
              <>
                {chooseOperator ? (
                  <Autocomplete
                    options={candidates}
                    getOptionLabel={(entry) => entry.name + " (#" + entry.operatorId + ")"}
                    isOptionEqualToValue={(option, value) => option.operatorId === value.operatorId}
                    value={operator}
                    onChange={(_, value) => setOperator(value)}
                    disabled={saving}
                    renderInput={(params) => <TextField {...params} label="Operador" />}
                  />
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    Operador: {operator?.name}
                  </Typography>
                )}
                <TextField
                  label="Orçamento mensal"
                  placeholder="0,00"
                  required
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  disabled={saving}
                  slotProps={{
                    input: { startAdornment: <InputAdornment position="start">R$</InputAdornment> },
                    htmlInput: { inputMode: "decimal", maxLength: 13 },
                  }}
                />
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            type="submit"
            color={removing ? "error" : "primary"}
            variant="contained"
            disabled={saving || !operator}
          >
            {removing ? "Remover orçamento" : "Salvar orçamento"}
          </Button>
        </DialogActions>
      </Box>
    </CrmDialog>
  );
}
