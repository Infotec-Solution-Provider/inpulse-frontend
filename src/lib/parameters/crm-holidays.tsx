"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { getCustomerSegmentsError } from "@/lib/customer-segments-error";
import type { CrmRequestContext } from "@/lib/sdk-local/crm-request-context";
import crmHolidaysService, {
  holidaysPerPage,
  type CrmHoliday,
  type HolidayPage,
  type HolidayValues,
} from "@/lib/services/crm-holidays.service";

const noHoliday: HolidayValues = { DATA: null, DESCRICAO: null };
const holidayDate = /^\d{4}-\d{2}-\d{2}$/;
const displayDate = (date: string | null) =>
  date && holidayDate.test(date) && !date.startsWith("0000-")
    ? date.split("-").reverse().join("/")
    : "Sem data válida";

type Editor = { kind: "create" } | { kind: "edit" | "delete"; row: CrmHoliday };

export function CrmHolidays({ instance, token }: CrmRequestContext) {
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<HolidayPage | null>(null);
  const [loadError, setLoadError] = useState("");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [mutationError, setMutationError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setLoadError("");
    void crmHolidaysService
      .list(page, { instance, token }, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        const last = Math.max(1, Math.ceil(data.page.totalRows / holidaysPerPage));
        if (page > last) setPage(last);
        else setResult(data);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(
          failure instanceof Error ? failure.message : "Não foi possível consultar os feriados.",
        );
      });
    return () => controller.abort();
  }, [instance, token, page, reload]);

  function open(next: Editor) {
    const original = next.kind === "create" ? noHoliday : next.row;
    setDate(original.DATA ?? "");
    setDescription(original.DESCRICAO ?? "");
    setMutationError("");
    setNotice("");
    setEditor(next);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || pending.current) return;
    const context = { instance, token };
    const values = { DATA: date, DESCRICAO: description.trim() };
    if (
      editor.kind !== "delete" &&
      (!holidayDate.test(date) || date < "1000-01-01" || !values.DESCRICAO)
    )
      return setMutationError("Preencha a data e a descrição do feriado.");
    pending.current = true;
    setSaving(true);
    setMutationError("");
    try {
      if (editor.kind === "create") await crmHolidaysService.create(values, context);
      else {
        const { CODIGO, DATA, DESCRICAO } = editor.row;
        const original = { DATA, DESCRICAO };
        if (editor.kind === "delete") await crmHolidaysService.remove(CODIGO, original, context);
        else {
          const changes = {
            ...(DATA === values.DATA ? {} : { DATA: values.DATA }),
            ...(DESCRICAO === values.DESCRICAO ? {} : { DESCRICAO: values.DESCRICAO }),
          };
          if (Object.keys(changes).length)
            await crmHolidaysService.update(CODIGO, changes, original, context);
        }
      }
      setEditor(null);
      setNotice(editor.kind === "delete" ? "Feriado excluído." : "Feriado salvo.");
      setReload((value) => value + 1);
    } catch (failure) {
      const { code, status, outcome } = getCustomerSegmentsError(failure);
      if (outcome === "UNKNOWN" || status == null || code === "CATALOG_CHANGED" || status === 404) {
        setEditor(null);
        setNotice(
          code === "CATALOG_CHANGED" || status === 404
            ? "O cadastro mudou. Confira os dados atualizados."
            : "Não foi possível confirmar a gravação. Confira os dados atualizados antes de tentar novamente.",
        );
        setReload((value) => value + 1);
      } else {
        setMutationError(
          failure instanceof Error ? failure.message : "Não foi possível salvar o feriado.",
        );
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <section aria-label="Cadastro de feriados" className="space-y-4">
      <Stack direction={{ xs: "column", sm: "row" }} gap={2} justifyContent="space-between">
        <Typography variant="body2" color="text.secondary">
          As datas cadastradas valem para a empresa inteira.
        </Typography>
        <Button variant="contained" disabled={!result} onClick={() => open({ kind: "create" })}>
          Cadastrar feriado
        </Button>
      </Stack>
      {notice && <Alert severity="info">{notice}</Alert>}
      {loadError && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={() => setReload((value) => value + 1)}>
              Tentar novamente
            </Button>
          }
        >
          {loadError}
        </Alert>
      )}
      {!result && !loadError && <p role="status">Carregando feriados…</p>}
      {result &&
        (result.data.length ? (
          <>
            <Table size="small" aria-label="Feriados cadastrados">
              <TableHead>
                <TableRow>
                  <TableCell>Data</TableCell>
                  <TableCell>Descrição</TableCell>
                  <TableCell align="right">Ações</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {result.data.map((row) => (
                  <TableRow key={row.CODIGO}>
                    <TableCell>{displayDate(row.DATA)}</TableCell>
                    <TableCell>{row.DESCRICAO || "Sem descrição"}</TableCell>
                    <TableCell align="right">
                      <Button size="small" onClick={() => open({ kind: "edit", row })}>
                        Editar
                      </Button>
                      <Button
                        size="small"
                        color="error"
                        onClick={() => open({ kind: "delete", row })}
                      >
                        Excluir
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {result.page.totalRows > holidaysPerPage && (
              <Stack direction="row" gap={1} alignItems="center" justifyContent="flex-end">
                <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Anterior
                </Button>
                <span>Página {page}</span>
                <Button
                  disabled={page * holidaysPerPage >= result.page.totalRows}
                  onClick={() => setPage(page + 1)}
                >
                  Próxima
                </Button>
              </Stack>
            )}
          </>
        ) : (
          <p>Nenhum feriado cadastrado.</p>
        ))}
      {editor && (
        <Dialog
          open
          fullWidth
          maxWidth="xs"
          onClose={() => !saving && setEditor(null)}
          aria-labelledby="holiday-editor-title"
        >
          <form onSubmit={(event) => void save(event)}>
            <DialogTitle id="holiday-editor-title">
              {editor.kind === "create"
                ? "Cadastrar feriado"
                : editor.kind === "edit"
                  ? "Editar feriado"
                  : "Excluir feriado"}
            </DialogTitle>
            <DialogContent>
              <Stack gap={2} pt={1}>
                {editor.kind === "delete" ? (
                  <Typography>
                    Excluir {editor.row.DESCRICAO || "o feriado"} ({displayDate(editor.row.DATA)})?
                  </Typography>
                ) : (
                  <>
                    <TextField
                      required
                      label="Data"
                      type="date"
                      value={date}
                      onChange={(event) => setDate(event.target.value)}
                      disabled={saving}
                      slotProps={{
                        inputLabel: { shrink: true },
                        htmlInput: { min: "1000-01-01", max: "9999-12-31" },
                      }}
                    />
                    <TextField
                      required
                      label="Descrição"
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      disabled={saving}
                      slotProps={{ htmlInput: { maxLength: 60 } }}
                    />
                  </>
                )}
                {mutationError && <Alert severity="error">{mutationError}</Alert>}
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button disabled={saving} onClick={() => setEditor(null)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="contained"
                disabled={saving}
                color={editor.kind === "delete" ? "error" : "primary"}
              >
                {editor.kind === "delete" ? "Excluir" : "Salvar"}
              </Button>
            </DialogActions>
          </form>
        </Dialog>
      )}
    </section>
  );
}
