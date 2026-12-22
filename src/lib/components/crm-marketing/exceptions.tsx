"use client";
import { CrmDialog as Dialog } from "@/lib/ui-system/crm-dialog";
import { OperationalIconButton, UiIcon } from "@/lib/ui-system";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { useCrmQueryState } from "@/lib/ui-system/query-state";
import { crmError } from "@/lib/crm-marketing-form";
import type {
  CrmExceptionKind,
  CrmExceptionRecord,
} from "@/lib/sdk-local/types/crm-marketing.types";
import {
  Alert,
  Box,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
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
import { useEffect, useRef, useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ExceptionFields, type ExceptionDraft } from "./exception-fields";
import { CrmMarketingFrame, useCrmMutation, useCrmSession } from "./shared";
const definitions: Record<
  CrmExceptionKind,
  { title: string; field: string; label: string; max: number; help: string }
> = {
  cities: {
    title: "Cidades",
    field: "CIDADE",
    label: "Nome da cidade",
    max: 255,
    help: "A UF filtra a lista de cidades. A exceção vale para todas as cidades com o mesmo nome, em qualquer estado.",
  },
  states: {
    title: "Estados",
    field: "ESTADO",
    label: "Estado / UF",
    max: 100,
    help: "A exceção vale para os clientes cadastrados na UF selecionada.",
  },
  customers: {
    title: "Clientes",
    field: "COD_ERP",
    label: "Código ERP do cliente",
    max: 15,
    help: "A busca mostra clientes com código ERP. A exceção vale para todos os cadastros com o mesmo código.",
  },
  segments: {
    title: "Segmentos",
    field: "SEGMENTO",
    label: "Segmento",
    max: 11,
    help: "A exceção usa o segmento do CRM associado ao cliente.",
  },
};

function editDraft(row: CrmExceptionRecord, field: string): ExceptionDraft {
  return {
    original: row,
    value: String(row[field] ?? ""),
    segmentName: typeof row.SEGMENTO_NOME === "string" ? row.SEGMENTO_NOME : null,
  };
}

export default function CrmExceptionsPage() {
  const requested = useSearchParams()?.get("kind") ?? "cities";
  const selected = Object.hasOwn(definitions, requested)
    ? definitions[requested as CrmExceptionKind]
    : definitions.cities;
  return (
    <CrmMarketingFrame title="Exceções" section={selected.title}>
      <ExceptionsWorkspace />
    </CrmMarketingFrame>
  );
}
function ExceptionsWorkspace() {
  const search = useSearchParams(),
    router = useRouter(),
    pathname = usePathname();
  const requested = search?.get("kind") ?? "cities";
  const kind: CrmExceptionKind = Object.hasOwn(definitions, requested)
    ? (requested as CrmExceptionKind)
    : "cities";
  return (
    <Stack gap={2}>
      <Typography color="text.secondary">
        As exceções são compartilhadas pelas campanhas desta instância e excluem clientes do público
        elegível.
      </Typography>
      <Tabs
        value={kind}
        onChange={(_event, value) => router.push(`${pathname}?kind=${value}`, { scroll: false })}
        variant="scrollable"
        allowScrollButtonsMobile
      >
        {(Object.keys(definitions) as CrmExceptionKind[]).map((value) => (
          <Tab key={value} value={value} label={definitions[value].title} />
        ))}
      </Tabs>
      {(Object.keys(definitions) as CrmExceptionKind[]).map((value) => (
        <Box key={value} hidden={value !== kind}>
          <ExceptionPanel kind={value} />
        </Box>
      ))}
    </Stack>
  );
}
export function ExceptionPanel({ kind }: { kind: CrmExceptionKind }) {
  const spec = definitions[kind],
    { client } = useCrmSession(),
    current = useRef(client),
    mutation = useCrmMutation();
  current.current = client;
  const [rows, setRows] = useState<CrmExceptionRecord[]>([]),
    [total, setTotal] = useState(0),
    [page, setPage] = useCrmQueryState(`exceptions:${kind}` + ":page", 0),
    [perPage, setPerPage] = useCrmQueryState(`exceptions:${kind}` + ":perPage", 20),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useCrmQueryState(`exceptions:${kind}` + ":filter", ""),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(""),
    [reload, setReload] = useState(0),
    [editor, setEditor] = useState<ExceptionDraft | null>(null),
    [deleting, setDeleting] = useState<CrmExceptionRecord | null>(null),
    [reading, setReading] = useState(false),
    [discard, setDiscard] = useState(false);
  useEffect(() => {
    setSearch(filter);
  }, [filter]);
  const lastTarget = useRef<CrmExceptionRecord | null>(null),
    alive = useRef(true),
    sequence = useRef(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      sequence.current++;
    };
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    void client
      .exceptions(kind, { page: page + 1, perPage, search: filter })
      .then((result) => {
        if (!active) return;
        const last = Math.max(0, Math.ceil(result.page.totalRows / perPage) - 1);
        if (page > last) {
          setPage(last);
          return;
        }
        setRows(result.data);
        setTotal(result.page.totalRows);
      })
      .catch(() => {
        if (active) setLoadError("Não foi possível carregar as exceções.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client, kind, page, perPage, filter, reload]);
  function expected(row: CrmExceptionRecord): CrmExceptionRecord {
    return {
      [spec.field]: row[spec.field],
      ...(kind === "segments" ? { CODIGO: row["CODIGO"] } : {}),
    };
  }
  async function reconcile() {
    const started = client,
      version = ++sequence.current;
    setReading(true);
    try {
      if (lastTarget.current) {
        const matches = await client.inspectException(kind, lastTarget.current);
        if (!alive.current || current.current !== started || version !== sequence.current) return;
        setEditor(matches.length === 1 ? editDraft(matches[0], spec.field) : null);
        setDeleting(null);
      }
      if (!alive.current || current.current !== started || version !== sequence.current) return;
      mutation.reconcile();
      mutation.setSuccess("Dados conferidos. Revise a exceção antes de continuar.");
      setReload((value) => value + 1);
    } catch (error) {
      if (alive.current) mutation.setError(crmError(error).message);
    } finally {
      if (alive.current && version === sequence.current) setReading(false);
    }
  }
  const disabled = mutation.busy || mutation.gate || reading;
  const dirty = !!editor && editor.value !== String(editor.original?.[spec.field] ?? "");
  const invalidErp = kind === "customers" && !!editor?.customer && editor.value.length > spec.max;
  const canSave =
    !disabled && dirty && !!editor?.value && !invalidErp && (kind !== "cities" || !!editor.uf);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editor || !canSave) return;
    const raw = editor.value,
      value = kind === "segments" ? Number(raw) : raw.trim();
    if (
      value === "" ||
      (typeof value === "string" &&
        ([...value].length > spec.max || /[^\u0020-\u007e\u00a0-\u00ff]/.test(value))) ||
      (kind === "segments" &&
        (!Number.isInteger(value) || Number(value) < 1 || Number(value) > 2147483647))
    ) {
      mutation.setError("Informe um valor válido para a exceção.");
      return;
    }
    const changes = { [spec.field]: value };
    lastTarget.current = changes;
    const result = await mutation.write(() =>
      editor.original
        ? client.patchException(kind, changes, expected(editor.original))
        : client.createException(kind, changes),
    );
    if (result) {
      setEditor(null);
      setReload((value) => value + 1);
      mutation.setSuccess("Exceção salva.");
    }
  }
  async function remove() {
    if (!deleting) return;
    lastTarget.current = { [spec.field]: deleting[spec.field] };
    const result = await mutation.write(() => client.removeException(kind, expected(deleting)));
    if (result) {
      setDeleting(null);
      setReload((value) => value + 1);
      mutation.setSuccess("Exceção excluída.");
    }
  }
  function close() {
    if (mutation.busy || !editor) return;
    if (dirty) setDiscard(true);
    else setEditor(null);
  }
  useCrmLeaveGuard(dirty, mutation.busy, mutation.gate);
  return (
    <Stack gap={2}>
      <Typography variant="body2" color="text.secondary">
        {spec.help}
      </Typography>
      {loadError && <Alert severity="error">{loadError}</Alert>}
      {mutation.error && (
        <Alert
          severity="error"
          action={
            mutation.gate ? (
              <Button disabled={reading || mutation.busy} onClick={() => void reconcile()}>
                Conferir dados
              </Button>
            ) : undefined
          }
        >
          {mutation.error}
        </Alert>
      )}
      {mutation.success && <Alert severity="success">{mutation.success}</Alert>}
      <Stack
        component="form"
        direction="row"
        useFlexGap
        flexWrap="wrap"
        gap={1}
        onSubmit={(event) => {
          event.preventDefault();
          setPage(0);
          setFilter(search);
        }}
      >
        <TextField
          size="small"
          label={`Buscar em ${spec.title.toLocaleLowerCase("pt-BR")}`}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <OperationalIconButton type="submit" label="Buscar">
          <UiIcon name="search" />
        </OperationalIconButton>
        <OperationalIconButton
          label="Atualizar lista"
          disabled={mutation.busy}
          onClick={() => (mutation.gate ? void reconcile() : setReload((value) => value + 1))}
        >
          <UiIcon name="refresh" />
        </OperationalIconButton>
        <Button
          startIcon={<UiIcon name="add" scale="row" />}
          variant="contained"
          disabled={disabled}
          onClick={() => {
            mutation.setError("");
            setEditor({ value: "" });
          }}
        >
          Nova exceção
        </Button>
      </Stack>
      {!loading && !loadError && (
        <Typography variant="caption" color="text.secondary">
          {total.toLocaleString("pt-BR")} {total === 1 ? "registro" : "registros"}
        </Typography>
      )}
      {loading && <LinearProgress aria-label={`Carregando ${spec.title}`} />}
      <TableContainer
        className="ip-crud-table"
        sx={{ border: 1, borderColor: "divider", borderRadius: 2 }}
      >
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>{spec.label}</TableCell>
              {kind === "segments" && <TableCell>Nome do segmento</TableCell>}
              <TableCell>Situação</TableCell>
              <TableCell align="right">Ações</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow key={`${row[spec.field]}:${row["CODIGO"] ?? index}`}>
                <TableCell data-label={spec.label}>
                  {row[spec.field] === null ? "Sem valor (histórico)" : String(row[spec.field])}
                </TableCell>
                {kind === "segments" && (
                  <TableCell data-label="Nome do segmento">
                    {row["SEGMENTO_NOME"] ?? "Não localizado"}
                  </TableCell>
                )}
                <TableCell data-label="Situação">
                  {Number(row["occurrences"]) > 1 ? "Duplicidade histórica" : "Ativa"}
                </TableCell>
                <TableCell data-label="Ações" align="right" sx={{ whiteSpace: "nowrap" }}>
                  <OperationalIconButton
                    label={`Editar exceção ${row[spec.field] ?? "sem valor"}`}
                    disabled={disabled || Number(row["occurrences"]) > 1}
                    onClick={() => {
                      mutation.setError("");
                      setEditor(editDraft(row, spec.field));
                    }}
                  >
                    <UiIcon name="edit" scale="row" />
                  </OperationalIconButton>
                  <OperationalIconButton
                    label={`Excluir exceção ${row[spec.field] ?? "sem valor"}`}
                    disabled={disabled || Number(row["occurrences"]) > 1}
                    onClick={() => {
                      mutation.setError("");
                      setDeleting(row);
                    }}
                  >
                    <UiIcon name="delete" scale="row" />
                  </OperationalIconButton>
                </TableCell>
              </TableRow>
            ))}
            {!loading && !rows.length && (
              <TableRow>
                <TableCell colSpan={kind === "segments" ? 4 : 3} align="center">
                  Nenhuma exceção cadastrada.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        component="div"
        count={total}
        page={page}
        rowsPerPage={perPage}
        onPageChange={(_event, value) => setPage(value)}
        rowsPerPageOptions={[10, 20, 50, 100]}
        onRowsPerPageChange={(event) => {
          setPerPage(Number(event.target.value));
          setPage(0);
        }}
        labelRowsPerPage="Por página"
      />
      <Dialog
        className="ip-crud-editor"
        fullWidth
        maxWidth="sm"
        open={!!editor}
        onClose={close}
        // O portal das listas fica dentro do modal. A rolagem do formulário cabe ao DialogContent.
        slotProps={{
          paper: {
            sx: {
              overflow: "visible",
              "& .MuiAutocomplete-listbox": { maxHeight: "min(38dvh, 50dvh - 44px)" },
            },
          },
        }}
      >
        <Box
          component="form"
          onSubmit={save}
          sx={{
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
            maxHeight: "calc(100dvh - 64px)",
          }}
        >
          <DialogTitle>
            {editor?.original ? "Editar exceção" : "Nova exceção"} · {spec.title}
          </DialogTitle>
          <DialogContent dividers>
            <Stack gap={2}>
              {mutation.error && <Alert severity="error">{mutation.error}</Alert>}
              {kind !== "segments" && (
                <Typography variant="body2" color="text.secondary">
                  {spec.help}
                </Typography>
              )}
              {editor && (
                <ExceptionFields
                  key={editor.original?.[spec.field]}
                  kind={kind}
                  draft={editor}
                  disabled={disabled}
                  onChange={(next) => {
                    mutation.setError("");
                    setEditor(next);
                  }}
                />
              )}
              {invalidErp && (
                <Alert severity="warning">
                  O código ERP excede o limite de {spec.max} caracteres. Selecione outro cliente.
                </Alert>
              )}
            </Stack>
          </DialogContent>
          <DialogActions style={{ backgroundColor: "transparent" }}>
            <Button disabled={mutation.busy} onClick={close}>
              Cancelar
            </Button>
            {mutation.gate && (
              <Button disabled={reading} onClick={() => void reconcile()}>
                Conferir dados
              </Button>
            )}
            <Button type="submit" variant="contained" disabled={!canSave}>
              Salvar
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
      <Dialog
        open={!!deleting}
        onClose={() => {
          if (!mutation.busy) setDeleting(null);
        }}
      >
        <DialogTitle>Excluir exceção?</DialogTitle>
        <DialogContent>
          <Typography>Remover a exceção “{deleting?.[spec.field] ?? "sem valor"}”?</Typography>
          {mutation.error && <Alert severity="error">{mutation.error}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button disabled={mutation.busy} onClick={() => setDeleting(null)}>
            Cancelar
          </Button>
          {mutation.gate && <Button onClick={() => void reconcile()}>Conferir dados</Button>}
          <Button color="error" disabled={disabled} onClick={() => void remove()}>
            Excluir
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={discard} onClose={() => setDiscard(false)}>
        <DialogTitle>Descartar alterações?</DialogTitle>
        <DialogActions>
          <Button onClick={() => setDiscard(false)}>Continuar editando</Button>
          <Button
            color="error"
            onClick={() => {
              setDiscard(false);
              setEditor(null);
            }}
          >
            Descartar
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
