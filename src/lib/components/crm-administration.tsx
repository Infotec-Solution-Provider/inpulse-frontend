"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  LinearProgress,
  Paper,
  Stack,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { useSearchParams } from "next/navigation";
import { CrmPage } from "@/lib/ui-system";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import Client, {
  type AdminOption,
  type AdminCustomer,
  type BlockRequest,
  type AdminPreview,
  type AdminReceipt,
  type AdminDecisionReceipt,
  type AdminRow,
  type BlockDecision,
} from "@/lib/sdk-local/crm-administration.client";
import axios from "axios";
import AdministrationHistory from "./crm-administration-history";
import NoActionCustomers from "./crm-no-action-customers";
type Mode = "transfer" | "release" | "blocks";
type PendingOperation =
  | { mode: "transfer" | "release"; operationId: string }
  | { mode: "blocks"; operationId: string; decision: BlockDecision };

const title = {
  transfer: "Transferência",
  release: "Desfidelização",
  blocks: "Clientes a bloquear",
};

function errorResponse(error: unknown) {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  return axios.isAxiosError(cause) ? cause.response : undefined;
}

function errorText(error: unknown) {
  const message = errorResponse(error)?.data?.message;
  return typeof message === "string" ? message : "Não foi possível concluir a solicitação. Tente novamente.";
}

function customerStatus(value: string) {
  if (value === "SIM") return "Ativo";
  if (value === "NAO") return "Inativo";
  return value;
}

function savedOperation(value: string | null): PendingOperation | null {
  if (!value) return null;
  if (!value.startsWith("{")) return { mode: "transfer", operationId: value };
  const operation = JSON.parse(value) as PendingOperation;
  if (typeof operation?.operationId !== "string") return null;
  if (operation.mode === "transfer" || operation.mode === "release") return operation;
  if (operation.mode === "blocks" && (operation.decision === "approve" || operation.decision === "reject")) {
    return operation;
  }
  return null;
}

function confirmedMessage(
  operation: PendingOperation,
  receipt: AdminReceipt | Extract<AdminDecisionReceipt, { status: "applied" }>,
  recovered: boolean,
) {
  if (operation.mode === "transfer" && "transferId" in receipt) {
    return `Transferência #${receipt.transferId} ${recovered ? "confirmada" : "concluída"}. Operação ${operation.operationId}.`;
  }
  const label = operation.mode === "release" ? "Desfidelização concluída"
    : operation.mode === "blocks" && operation.decision === "approve" ? "Aprovação concluída"
    : "Reprovação concluída";
  const affected = "affected" in receipt ? receipt.affected : 0;
  return `${label}. ${affected} ${affected === 1 ? "registro processado" : "registros processados"}. Operação ${operation.operationId}.`;
}

function Lookup({
  api,
  kind,
  label,
  value,
  onChange,
  disabled,
  activeOnly = false,
}: {
  api: Client;
  kind: "operators" | "campaigns";
  label: string;
  value: AdminOption | null;
  onChange: (value: AdminOption | null) => void;
  disabled: boolean;
  activeOnly?: boolean;
}) {
  const [search, setSearch] = useState(""),
    [options, setOptions] = useState<AdminOption[]>([]),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      api
        .options(kind, search, activeOnly)
        .then((page) => {
          if (alive) setOptions(page.items);
        })
        .catch((error) => {
          if (alive) setError(errorText(error));
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    }, 200);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [api, kind, search, activeOnly]);
  return (
    <Autocomplete
      sx={{ minWidth: 220, flex: 1 }}
      disabled={disabled}
      options={options}
      value={value}
      loading={loading}
      filterOptions={(rows) => rows}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      getOptionLabel={(option) => `${option.name} (#${option.id})`}
      onInputChange={(_event, text, reason) => {
        if (reason === "input") setSearch(text);
      }}
      onChange={(_event, row) => onChange(row)}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          error={!!error}
          helperText={error || "Digite para localizar pelo nome"}
        />
      )}
    />
  );
}
function LinksTable({
  label,
  rows,
  names,
}: {
  label: string;
  rows: AdminRow[];
  names: Map<string, string>;
}) {
  if (!rows.length) return <Typography>{label}: nenhum vínculo.</Typography>;
  return (
    <Box>
      <Typography component="h3" variant="subtitle1">
        {label} ({rows.length})
      </Typography>
      <TableContainer component={Paper}>
        <Table size="small" aria-label={label}>
          <TableHead>
            <TableRow>
              {[
                "Registro",
                "Cliente",
                "Campanha / agenda de origem",
                "Operador",
                "Fidelização / agenda",
              ].map((label) => (
                <TableCell key={label}>{label}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={String(row.CODIGO)}>
                <TableCell>{row.CODIGO}</TableCell>
                <TableCell>
                  {names.get(String(row.CLIENTE ?? row.CODIGO)) ?? row.CLIENTE ?? row.CODIGO}
                </TableCell>
                <TableCell>
                  {row.CC_CODIGO != null
                    ? `Agenda #${row.CC_CODIGO}`
                    : (row.CAMPANHA ?? row.COD_CAMPANHA ?? "—")}
                </TableCell>
                <TableCell>{row.OPERADOR ?? row.OPERADOR_CRIACAO ?? "—"}</TableCell>
                <TableCell>
                  {row.DT_AGENDAMENTO ?? row.QTDE_FIDELIZAR ?? "—"}
                  {row.FIDELIZA ? ` · ${row.FIDELIZA}` : ""}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}
export function AdministrationWorkspace({
  api, storageKey, noActionEnabled, initialCustomerId,
}: { api: Client; storageKey: string; noActionEnabled?: boolean; initialCustomerId?: number }) {
  const [showNoAction, setShowNoAction] = useState(false);
  const [mode, setMode] = useState<Mode>(initialCustomerId ? "release" : "transfer"),
    [source, setSource] = useState<AdminOption | null>(null),
    [destination, setDestination] = useState<AdminOption | null>(null),
    [campaign, setCampaign] = useState<AdminOption | null>(null),
    [search, setSearch] = useState(""),
    [customerId, setCustomerId] = useState(initialCustomerId ? String(initialCustomerId) : "");
  const [customers, setCustomers] = useState<AdminCustomer[]>([]),
    [blocks, setBlocks] = useState<BlockRequest[]>([]),
    [selected, setSelected] = useState<number[]>(initialCustomerId ? [initialCustomerId] : []),
    [nextAfter, setNextAfter] = useState<number | null>(null),
    [loaded, setLoaded] = useState(false),
    [preview, setPreview] = useState<AdminPreview | null>(null),
    [decision, setDecision] = useState<BlockDecision>("approve");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [confirm, setConfirm] = useState(false),
    [pending, setPending] = useState<PendingOperation | null>(null),
    alive = useRef(true),
    locked = useRef(false),
    sequence = useRef(0);
  useCrmLeaveGuard(selected.length > 0, busy, !!pending);
  useEffect(() => {
    alive.current = true;
    try {
      setPending(savedOperation(sessionStorage.getItem(storageKey)));
    } catch {}
    return () => {
      alive.current = false;
      sequence.current++;
    };
  }, [storageKey]);
  function invalidate() {
    sequence.current++;
    setPreview(null);
    setSelected([]);
    setCustomers([]);
    setBlocks([]);
    setNextAfter(null);
    setLoaded(false);
    setSuccess("");
    setError("");
  }
  async function run(work: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (error) {
      if (alive.current) setError(errorText(error));
    } finally {
      locked.current = false;
      if (alive.current) setBusy(false);
    }
  }
  function searchRows(after?: number) {
    const revision = sequence.current;
    void run(async () => {
      const filters: Record<string, string | number> = {
        search,
        ...(campaign ? { campaignId: campaign.id } : {}),
        ...(after ? { after } : {}),
      };
      if (mode !== "blocks") {
        if (source) filters.operatorId = source.id;
        if (customerId) {
          const id = Number(customerId);
          if (!Number.isInteger(id) || id < 1) throw new Error("Código de cliente inválido.");
          filters.customerId = id;
        }
      }
      const page = mode === "blocks" ? await api.blocks(filters) : await api.customers(filters);
      if (!alive.current || revision !== sequence.current) return;
      if (mode === "blocks")
        setBlocks((current) =>
          after ? [...current, ...(page.items as BlockRequest[])] : (page.items as BlockRequest[]),
        );
      else
        setCustomers((current) =>
          after
            ? [...current, ...(page.items as AdminCustomer[])]
            : (page.items as AdminCustomer[]),
        );
      setNextAfter(page.nextAfter);
      setLoaded(true);
      if (!after) {
        setSelected([]);
        setPreview(null);
      }
    });
  }
  const toggle = (id: number) => {
    setPreview(null);
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  };
  function prepare() {
    const revision = sequence.current;
    void run(async () => {
      const value =
        mode === "blocks"
          ? await api.blockPreview(selected, decision)
          : await api.preview(mode, {
              customerIds: selected,
              ...(mode === "transfer" && source && destination
                ? { source: source.id, destination: destination.id }
                : {}),
            });
      if (alive.current && revision === sequence.current) {
        setPreview(value);
        setSuccess("");
      }
    });
  }
  async function apply() {
    if (locked.current || !preview?.version || !preview.executionAvailable || !selected.length || pending) return;
    const operationId = crypto.randomUUID();
    const request = { operationId, version: preview.version };
    let submit;
    if (mode === "blocks") {
      submit = () => api.decideBlock(decision, { ...request, requestIds: selected });
    } else if (mode === "release") {
      submit = () => api.release({ ...request, customerIds: selected });
    } else {
      if (!source || !destination) return;
      submit = () => api.transfer({ ...request, source: source.id, destination: destination.id, customerIds: selected });
    }
    setConfirm(false);
    const operation: PendingOperation = mode === "blocks" ? { mode, operationId, decision } : { mode, operationId };
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(operation));
    } catch {
      setError(
        "Não foi possível guardar o identificador da operação. Habilite o armazenamento desta aba antes de confirmar.",
      );
      return;
    }
    setPending(operation);
    await run(async () => {
      try {
        const receipt = await submit();
        if (!alive.current) return;
        if (receipt.status === "applied") {
          complete(operation, receipt, false);
        } else {
          setError("A operação ficou sem confirmação. Consulte o comprovante antes de continuar.");
        }
      } catch (error) {
        if (!alive.current) return;
        const response = errorResponse(error);
        const outcome = response?.data?.outcome;
        if (outcome === "NOT_COMMITTED" ||
          (outcome !== "UNKNOWN" && response && response.status >= 400 && response.status < 500)) {
          sessionStorage.removeItem(storageKey);
          setPending(null);
          setPreview(null);
          setError(errorText(error));
        } else {
          setError("A operação ficou sem confirmação. Consulte o comprovante antes de continuar.");
        }
      }
    });
  }

  function complete(
    operation: PendingOperation,
    receipt: AdminReceipt | Extract<AdminDecisionReceipt, { status: "applied" }>,
    recovered: boolean,
  ) {
    sessionStorage.removeItem(storageKey);
    setPending(null);
    invalidate();
    setSuccess(confirmedMessage(operation, receipt, recovered));
  }

  function checkReceipt() {
    if (!pending) return;
    void run(async () => {
      const receipt = pending.mode === "transfer" ? await api.receipt(pending.operationId)
        : await api.decisionReceipt(pending.mode, pending.operationId);
      if (!alive.current) return;
      if (receipt.status === "applied") {
        complete(pending, receipt, true);
      } else
        setError(
          ("message" in receipt && receipt.message) ||
            "Comprovante ainda não encontrado. Aguarde antes de consultar novamente.",
        );
    });
  }
  const rows = mode === "blocks" ? blocks : customers,
    disabled = busy || !!pending,
    names = new Map([
      ...customers.map(({ id, name }) => [String(id), name] as const),
      ...(preview?.snapshot?.customers ?? []).map((row) => [String(row.CODIGO), String(row.RAZAO)] as const),
    ]);
  const ready = !!preview?.version && preview.executionAvailable;
  const requestCount = `${selected.length} ${selected.length === 1 ? "solicitação" : "solicitações"}`;
  const customerCount = `${selected.length} ${selected.length === 1 ? "cliente" : "clientes"}`;
  const action = mode === "release" ? "Desfidelizar" : decision === "approve" ? "Aprovar" : "Reprovar";
  const confirmLabel = mode === "release" ? "Confirmar desfidelização"
    : decision === "approve" ? "Confirmar aprovação" : "Confirmar reprovação";
  return (
    <Stack spacing={2}>
      <Tabs
        value={showNoAction ? "no-action" : mode}
        variant="scrollable"
        allowScrollButtonsMobile
        onChange={(_event, value: Mode | "no-action") => {
          invalidate();
          setShowNoAction(value === "no-action");
          if (value !== "no-action") setMode(value);
        }}
        aria-label="Administração de clientes"
      >
        <Tab disabled={disabled} value="transfer" label="Transferência" />
        <Tab disabled={disabled} value="release" label="Desfidelização" />
        <Tab disabled={disabled} value="blocks" label="Clientes a bloquear" />
        {noActionEnabled && <Tab disabled={disabled} value="no-action" label="Clientes sem ação" />}
      </Tabs>
      {showNoAction && <NoActionCustomers api={api} storageKey={storageKey + ":no-action"} />}
      {!showNoAction && <>
      {error && <Alert severity="error">{error}</Alert>}
      {success && <Alert severity="success">{success}</Alert>}
      {pending && (
        <Alert severity="warning">
          <Typography>
            Operação {pending.operationId} aguardando confirmação.
          </Typography>
          <Button disabled={busy} onClick={checkReceipt}>
            Consultar comprovante
          </Button>
        </Alert>
      )}
      <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
        {mode !== "blocks" && (
          <Lookup
            api={api}
            kind="operators"
            label={mode === "transfer" ? "Operador de origem" : "Operador (opcional)"}
            value={source}
            onChange={(value) => {
              invalidate();
              setSource(value);
            }}
            disabled={disabled}
          />
        )}
        {mode === "transfer" && (
          <Lookup
            api={api}
            kind="operators"
            label="Operador de destino"
            value={destination}
            onChange={(value) => {
              setPreview(null);
              setDestination(value);
            }}
            disabled={disabled}
            activeOnly
          />
        )}
        <Lookup
          api={api}
          kind="campaigns"
          label="Campanha (opcional)"
          value={campaign}
          onChange={(value) => {
            invalidate();
            setCampaign(value);
          }}
          disabled={disabled}
        />
      </Stack>
      <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
        <TextField
          fullWidth
          label="Nome do cliente"
          value={search}
          disabled={disabled}
          onChange={(event) => {
            invalidate();
            setSearch(event.target.value);
          }}
        />
        {mode !== "blocks" && (
          <TextField
            label="Código do cliente (opcional)"
            value={customerId}
            inputProps={{ inputMode: "numeric" }}
            disabled={disabled}
            onChange={(event) => {
              invalidate();
              setCustomerId(event.target.value);
            }}
          />
        )}
        <Button
          variant="contained"
          disabled={disabled || (mode === "transfer" && !source)}
          onClick={() => searchRows()}
        >
          Consultar
        </Button>
      </Stack>
      {busy && <LinearProgress aria-label="Processando administração" />}
      {loaded && (
        <>
          <Typography>
            {rows.length} registros consultados · {selected.length} selecionados (máximo 100).
          </Typography>
          <FormControlLabel
            label="Selecionar registros exibidos"
            control={
              <Checkbox
                disabled={disabled || rows.length > 100}
                checked={!!rows.length && rows.every((row) => selected.includes(row.id))}
                onChange={(_event, checked) => {
                  setPreview(null);
                  setSelected(checked ? rows.map((row) => row.id) : []);
                }}
              />
            }
          />
          <TableContainer component={Paper}>
            <Table size="small" aria-label={title[mode]}>
              <TableHead>
                <TableRow>
                  <TableCell>Selecionar</TableCell>
                  <TableCell>Cliente</TableCell>
                  <TableCell>Campanha</TableCell>
                  <TableCell>
                    {mode === "blocks" ? "Situação / solicitação" : "Responsável"}
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Checkbox
                        inputProps={{
                          "aria-label": `Selecionar ${"customerName" in row ? row.customerName : row.name}`,
                        }}
                        disabled={
                          disabled || (!selected.includes(row.id) && selected.length >= 100)
                        }
                        checked={selected.includes(row.id)}
                        onChange={() => toggle(row.id)}
                      />
                    </TableCell>
                    <TableCell>
                      {"customerName" in row
                        ? `${row.customerName} (#${row.customerId})`
                        : `${row.name} (#${row.id})`}
                    </TableCell>
                    <TableCell>
                      {"campaignName" in row
                        ? `${row.campaignName ?? "Campanha"} (#${row.campaignId})`
                        : (row.campaignId ?? "—")}
                    </TableCell>
                    <TableCell>
                      {"blocked" in row
                        ? `Pendente · #${row.id} · ${row.createdAt}${row.result == null ? "" : ` · Resultado #${row.result}`}`
                        : (row.operatorId ?? "—")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {!rows.length && <Typography>Nenhum registro encontrado.</Typography>}
          {nextAfter && (
            <Button disabled={disabled} onClick={() => searchRows(nextAfter)}>
              Carregar mais
            </Button>
          )}
        </>
      )}
      {mode === "release" && initialCustomerId && !loaded && selected.length > 0 && (
        <Typography>Cliente #{initialCustomerId} selecionado para desfidelização.</Typography>
      )}
      {mode === "blocks" && (
        <Stack direction="row" spacing={1}>
          <Button
            disabled={disabled}
            variant={decision === "approve" ? "contained" : "outlined"}
            onClick={() => {
              setPreview(null);
              setDecision("approve");
            }}
          >
            Prévia de aprovação
          </Button>
          <Button
            disabled={disabled}
            variant={decision === "reject" ? "contained" : "outlined"}
            onClick={() => {
              setPreview(null);
              setDecision("reject");
            }}
          >
            Prévia de reprovação
          </Button>
        </Stack>
      )}
      <Button
        variant="outlined"
        disabled={
          disabled ||
          !selected.length ||
          (mode === "transfer" && (!destination || source?.id === destination.id))
        }
        onClick={prepare}
      >
        {mode === "transfer" ? `Revisar ${selected.length} selecionados` : `Revisar ${mode === "blocks" ? requestCount : customerCount}`}
      </Button>
      {preview && (
        <Stack spacing={2}>
          <Typography variant="h6" component="h2">
            Prévia · {title[mode]}
          </Typography>
          {preview.blockedReason && <Alert severity="warning">{preview.blockedReason}</Alert>}
          {preview.scope && <Alert severity="info">{preview.scope}</Alert>}
          {mode === "transfer" && (
            <Typography>
              Origem: {source?.name} (#{source?.id}) → destino: {destination?.name} (#
              {destination?.id}). Apenas vínculos da origem serão transferidos.
            </Typography>
          )}
          {mode === "transfer" && preview.snapshot && (
            <>
              <LinksTable
                label="Responsáveis dos clientes"
                rows={preview.effects.customers ?? []}
                names={names}
              />
              <LinksTable
                label="Agendamentos pendentes"
                rows={Array.isArray(preview.effects.schedules) ? preview.effects.schedules : []}
                names={names}
              />
              <LinksTable
                label="Fidelizações"
                rows={preview.effects.loyalties ?? []}
                names={names}
              />
            </>
          )}
          {mode === "release" && (
            <>
              <Typography>
                A prévia considera todas as agendas pendentes dos clientes selecionados. O histórico de atendimentos é preservado.
              </Typography>
              <LinksTable
                label={preview.effects.loyalties ? "Contadores de fidelização a zerar" : "Fidelizações consultadas"}
                rows={preview.effects.loyalties ?? preview.snapshot?.loyalties ?? []}
                names={names}
              />
              <LinksTable
                label={Array.isArray(preview.effects.schedules) ? "Agendas pendentes a mover para a agenda pública" : "Agendas pendentes consultadas"}
                rows={Array.isArray(preview.effects.schedules) ? preview.effects.schedules : preview.snapshot?.schedules ?? []}
                names={names}
              />
            </>
          )}
          {mode === "blocks" && (
            <>
              <Typography>
                {requestCount} para {decision === "approve" ? "aprovação" : "reprovação"}.
              </Typography>
              {ready && (
                <Typography>
                  {decision === "approve"
                    ? "A aprovação encerra a solicitação e inativa o cliente. O resultado do atendimento é preservado."
                    : "A reprovação encerra a solicitação e preserva o cadastro do cliente e o resultado do atendimento."}
                </Typography>
              )}
              {!!preview.effects.changes?.length && (
                <TableContainer component={Paper}>
                  <Table size="small" aria-label="Situação dos clientes">
                    <TableHead>
                      <TableRow>
                        <TableCell>Cliente</TableCell>
                        <TableCell>Situação atual</TableCell>
                        <TableCell>Situação após a decisão</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {preview.effects.changes.map((change) => (
                        <TableRow key={change.customerId}>
                          <TableCell>{change.customerName} (#{change.customerId})</TableCell>
                          <TableCell>{customerStatus(change.beforeActive)}</TableCell>
                          <TableCell>{customerStatus(change.afterActive)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </>
          )}
          {!!preview.preserved?.length && <Typography>Preservados: {preview.preserved.join("; ")}.</Typography>}
          <Button
            variant="contained"
            disabled={disabled || !ready}
            onClick={() => setConfirm(true)}
          >
            {mode === "transfer" ? "Confirmar transferência" : action}
          </Button>
        </Stack>
      )}
      {mode === "transfer" && (
        <AdministrationHistory
          api={api}
          operatorId={source?.id}
          customerId={customerId}
          disabled={disabled}
        />
      )}
      <CrmDialog
        open={confirm}
        onClose={() => {
          if (!busy) setConfirm(false);
        }}
      >
        <DialogTitle>
          {mode === "transfer" ? `Transferir ${customerCount}?` : `${action} ${mode === "blocks" ? requestCount : customerCount}?`}
        </DialogTitle>
        <DialogContent>
          {mode === "transfer" ? (
            <Typography>
              De {source?.name} para {destination?.name}. Confira todos os vínculos na prévia. A
              operação preserva históricos e mantém o operador de origem ativo.
            </Typography>
          ) : mode === "release" ? (
            <Typography>
              As agendas pendentes listadas vão para a agenda pública e os contadores de fidelização da prévia serão zerados.
            </Typography>
          ) : (
            <Typography>Confirme a aplicação dos efeitos exibidos na prévia.</Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setConfirm(false)}>
            Voltar à prévia
          </Button>
          <Button variant="contained" disabled={disabled || !ready} onClick={() => void apply()}>
            {mode === "transfer" ? "Transferir clientes" : confirmLabel}
          </Button>
        </DialogActions>
      </CrmDialog>
      </>}
    </Stack>
  );
}
export default function AdministrationPage() {
  const { user, instance, token, status } = useAuthContext();
  const searchParams = useSearchParams();
  const requestedCustomer = searchParams?.get("desfidelizar") ?? "";
  const initialCustomerId = /^[1-9]\d{0,9}$/.test(requestedCustomer) && Number(requestedCustomer) <= 2147483647
    ? Number(requestedCustomer)
    : undefined;
  const api = useMemo(
    () =>
      token && instance
        ? new Client(process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002", {
            instance,
            token,
          })
        : null,
    [instance, token],
  );
  if (status === "loading") return <LinearProgress />;
  if (user?.NIVEL !== "ADMIN" || !api)
    return <Alert severity="warning">Acesso restrito a administradores.</Alert>;
  return (
    <CrmPage
      title="Administração de clientes"
      breadcrumbs={[{ label: "Clientes" }, { label: "Administração" }]}
    >
      <AdministrationWorkspace
        key={`${instance}:${user.CODIGO}:${token}:${initialCustomerId ?? ""}`}
        api={api}
        initialCustomerId={initialCustomerId}
        noActionEnabled={
          process.env.NEXT_PUBLIC_HOMOLOG_LEGACY_FEATURE_ACCESS === "true" &&
          ["homolog", "suprimaxxi", "infotec"].includes(instance)
        }
        storageKey={`crm-administration:${instance}:${user.CODIGO}`}
      />
    </CrmPage>
  );
}
