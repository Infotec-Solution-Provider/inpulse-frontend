"use client";
import { UiIcon } from "@/lib/ui-system";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { CatalogOrderingPanel } from "./catalog-ordering";
import { LocalityOrderingPanel } from "./locality-ordering";
import { VisualOrderList } from "./visual-order-list";
import { useRouter, useSearchParams } from "next/navigation";
import { workspaceSx, formActionsSx } from "./workspace-styles";
import { crmError } from "@/lib/crm-marketing-form";
import type { CrmOrderCriterion, CrmOrdering } from "@/lib/sdk-local/types/crm-marketing.types";
import {
  Alert,
  Box,
  Button,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { canAccessCallOrder } from "@/lib/reports/call-order-access";
import { CrmMarketingFrame, useCrmMutation, useCrmSession } from "./shared";
export const orderLabels: Record<CrmOrderCriterion, string> = {
  TIPODEAGENDAMENTO: "Tipo de agendamento",
  PRIORIDADECAMPANHA: "Prioridade da campanha",
  DATAAGENDAMENTO: "Data do agendamento",
  CIDADES: "Ordem das cidades",
  ESTADOS: "Ordem dos estados",
  SEGMENTOS: "Ordem dos segmentos",
  POTENCIAL: "Potencial do cliente (maior primeiro)",
  CADASTRO: "Ordem de cadastro na campanha",
};
export default function CrmOrderingPage() {
  return (
    <CrmMarketingFrame title="Ordenar campanhas">
      <OrderingWorkspace />
    </CrmMarketingFrame>
  );
}

function OrderingWorkspace() {
  const { instance } = useCrmSession();
  const params = useSearchParams();
  const router = useRouter();
  const requested = params.get("list");
  const tab =
    requested === "campaigns" || requested === "segments"
      ? requested
      : ["localities", "states", "cities"].includes(requested ?? "")
        ? "localities"
        : "criteria";
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<CrmOrdering | null>(null);
  const mark = useCallback((key: string, dirty: boolean) => {
    setPending((prev) => (!!prev[key] === dirty ? prev : { ...prev, [key]: dirty }));
  }, []);
  function select(value: string) {
    const next = new URLSearchParams(params.toString());
    next.set("list", value);
    router.replace(`/${instance}/crm-ordering?${next}`, { scroll: false });
  }
  return (
    <Stack gap={2} sx={workspaceSx}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        justifyContent="space-between"
        alignItems={{ md: "center" }}
        gap={1}
      >
        <Tabs
          value={tab}
          onChange={(_, value) => select(value)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          aria-label="Listas de ordenação"
        >
          {[
            ["criteria", "Critérios"],
            ["campaigns", "Campanhas"],
            ["segments", "Segmentos"],
            ["localities", "Localidades"],
          ].map(([value, label]) => (
            <Tab
              key={value}
              id={`ordering-tab-${value}`}
              aria-controls={`ordering-panel-${value}`}
              value={value}
              label={label}
              title={pending[value] ? "Alterações não salvas" : undefined}
              sx={
                pending[value]
                  ? {
                      "&::after": {
                        content: '""',
                        height: 7,
                        width: 7,
                        borderRadius: "50%",
                        bgcolor: "warning.main",
                        position: "absolute",
                        right: 4,
                        top: 9,
                      },
                    }
                  : undefined
              }
            />
          ))}
        </Tabs>
        {canAccessCallOrder(instance) && (
          <Button
            component={Link}
            href={`/${instance}/reports/call-order`}
            size="small"
            startIcon={<UiIcon name="view" scale="row" />}
          >
            Ver ordem prevista de ligações
          </Button>
        )}
      </Stack>
      <Box
        role="tabpanel"
        id="ordering-panel-criteria"
        aria-labelledby="ordering-tab-criteria"
        hidden={tab !== "criteria"}
      >
        <OrderingPanel mark={mark} onSaved={setSaved} />
      </Box>
      {(["campaigns", "segments"] as const).map((kind) => {
        const position =
          saved?.criteria.indexOf(kind === "campaigns" ? "PRIORIDADECAMPANHA" : "SEGMENTOS") ?? -1;
        const label = kind === "campaigns" ? "Prioridade da campanha" : "Ordem dos segmentos";
        return (
          <Box
            key={kind}
            role="tabpanel"
            id={`ordering-panel-${kind}`}
            aria-labelledby={`ordering-tab-${kind}`}
            hidden={tab !== kind}
          >
            <Stack gap={1.5}>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                gap={1}
                alignItems={{ sm: "center" }}
                justifyContent="space-between"
              >
                <Box>
                  <Typography variant="h6" component="h2">
                    {kind === "campaigns" ? "Prioridade das campanhas" : "Prioridade dos segmentos"}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {kind === "campaigns"
                      ? "A primeira campanha tem a maior prioridade. A ordem vale para todas as unidades e preserva as pausas."
                      : "O primeiro segmento tem a maior prioridade."}
                  </Typography>
                </Box>
                <Button
                  component={Link}
                  href={`/${instance}/${kind === "campaigns" ? "crm-campaigns" : "customer-segments"}`}
                >
                  {kind === "campaigns" ? "Todas as campanhas" : "Cadastro de segmentos"}
                </Button>
              </Stack>
              {saved && !saved.managed && (
                <Typography variant="body2" color="text.secondary">
                  A fila usa uma configuração anterior. Revise a aba Critérios antes de aplicar esta
                  prioridade.
                </Typography>
              )}
              {saved?.managed &&
                (position < 0 ? (
                  <Alert
                    severity="info"
                    action={<Button onClick={() => select("criteria")}>Ver critérios</Button>}
                  >
                    Para usar esta lista na fila, adicione “{label}” aos critérios e salve a ordem.
                  </Alert>
                ) : (
                  <Typography variant="body2">
                    {label} é o {position + 1}º critério da fila.
                  </Typography>
                ))}
              <CatalogOrderingPanel kind={kind} active={tab === kind} mark={mark} />
            </Stack>
          </Box>
        );
      })}
      <Box
        role="tabpanel"
        id="ordering-panel-localities"
        aria-labelledby="ordering-tab-localities"
        hidden={tab !== "localities"}
      >
        <LocalityOrderingPanel active={tab === "localities"} mark={mark} />
      </Box>
    </Stack>
  );
}
function OrderingPanel({
  mark,
  onSaved,
}: {
  mark: (key: string, dirty: boolean) => void;
  onSaved: (value: CrmOrdering | null) => void;
}) {
  const { client } = useCrmSession(),
    mutation = useCrmMutation(),
    [original, setOriginal] = useState<CrmOrdering | null>(null),
    [criteria, setCriteria] = useState<CrmOrderCriterion[]>([]),
    [cityMode, setCityMode] = useState<"S" | "N" | "">(""),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [reload, setReload] = useState(0),
    [explicitReload, setExplicitReload] = useState(false);
  const modeRef = useRef(cityMode);
  modeRef.current = cityMode;
  const dirty = Boolean(
    original &&
      (JSON.stringify(criteria) !== JSON.stringify(original.criteria) ||
        cityMode !== (original.data.ORDENACAO_APENAS_CIDADE ?? "")),
  );
  const originalRef = useRef(original),
    criteriaRef = useRef(criteria);
  originalRef.current = original;
  criteriaRef.current = criteria;
  const gateRef = useRef(false);
  gateRef.current = mutation.gate;
  useEffect(() => {
    if (gateRef.current && !explicitReload) return;
    let active = true;
    setLoading(true);
    setError("");
    void client
      .ordering()
      .then((data) => {
        if (active) {
          if (
            explicitReload ||
            !originalRef.current ||
            (JSON.stringify(criteriaRef.current) === JSON.stringify(originalRef.current.criteria) &&
              modeRef.current === (originalRef.current.data.ORDENACAO_APENAS_CIDADE ?? ""))
          ) {
            setOriginal(data);
            setCriteria(data.criteria);
            setCityMode(
              data.data.ORDENACAO_APENAS_CIDADE === "S"
                ? "S"
                : data.data.ORDENACAO_APENAS_CIDADE === "N"
                  ? "N"
                  : "",
            );
          }
          if (explicitReload) {
            mutation.reconcile();
            setExplicitReload(false);
            mutation.setSuccess("Ordem recarregada. Revise os critérios antes de salvar.");
          }
        }
      })
      .catch((error) => {
        if (active) setError(crmError(error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client, reload]);
  async function save() {
    if (!original || !criteria.length) return;
    const result = await mutation.write(() =>
      client.saveOrdering(criteria, original.data, cityMode || undefined),
    );
    if (result) {
      setOriginal(result.value);
      setCriteria(result.value.criteria);
      setCityMode(result.value.data.ORDENACAO_APENAS_CIDADE === "S" ? "S" : "N");
      mutation.setSuccess("Ordem dos critérios salva.");
    }
  }
  function update(next: CrmOrderCriterion[]) {
    setCriteria(next);
    mutation.setSuccess("");
  }
  function reloadOrder() {
    if (original && dirty && !window.confirm("Descartar a ordem ainda não salva e recarregar?"))
      return;
    setExplicitReload(true);
    setReload((value) => value + 1);
  }
  useCrmLeaveGuard(dirty, mutation.busy, mutation.gate);
  useEffect(() => {
    mark("criteria", dirty || mutation.gate);
  }, [mark, dirty, mutation.gate]);
  useEffect(() => {
    onSaved(error ? null : original);
  }, [original, error, onSaved]);
  const disabled = mutation.busy || mutation.gate || loading || Boolean(error),
    available = (original?.supportedCriteria ?? []).filter((key) => !criteria.includes(key));
  return (
    <Stack gap={2}>
      {loading && <LinearProgress aria-label="Carregando ordenação" />}
      {error && <Alert severity="error">{error}</Alert>}
      {mutation.error && <Alert severity="error">{mutation.error}</Alert>}
      {mutation.success && <Alert severity="success">{mutation.success}</Alert>}
      {original && !original.managed && (
        <Alert severity="info">
          A fila usa uma configuração anterior. Ao salvar, você a substitui pelos critérios desta
          tela.
        </Alert>
      )}
      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1.7fr) minmax(270px,1fr)" },
          alignItems: "start",
        }}
      >
        <Stack gap={1.5} minWidth={0}>
          <Box>
            <Typography variant="h6" component="h2">
              Ordem da fila de ligações
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Cada critério desempata o anterior. Em caso de empate final, vale o código do
              agendamento.
            </Typography>
          </Box>
          {original && (
            <VisualOrderList
              criteria
              items={criteria.map((key) => ({ id: key, name: orderLabels[key], showId: false }))}
              disabled={disabled}
              onRemove={(key) => update(criteria.filter((value) => value !== key))}
              onChange={(items) => update(items.map((item) => item.id as CrmOrderCriterion))}
            />
          )}
        </Stack>
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Stack gap={2.5}>
            <Typography variant="subtitle1" component="h3" fontWeight={600}>
              Configurar critérios
            </Typography>
            <TextField
              select
              size="small"
              label="Adicionar critério"
              value=""
              disabled={disabled || !available.length}
              helperText={
                available.length
                  ? "O novo critério vai para o fim da lista."
                  : original
                    ? "Todos os critérios já estão na lista."
                    : undefined
              }
              onChange={(event) => update([...criteria, event.target.value as CrmOrderCriterion])}
            >
              {available.map((key) => (
                <MenuItem key={key} value={key}>
                  {orderLabels[key]}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="Modo de cidades"
              value={cityMode}
              disabled={disabled}
              required
              onChange={(event) => {
                setCityMode(event.target.value as "S" | "N");
                mutation.setSuccess("");
              }}
              helperText={
                !cityMode
                  ? "Escolha um modo para salvar."
                  : cityMode === "S"
                    ? "Usa a lista nacional antes dos critérios de estado ou cidade."
                    : "Para agrupar por UF, coloque estados antes de cidades."
              }
            >
              <MenuItem value="N">Por estado</MenuItem>
              <MenuItem value="S">Ordem nacional</MenuItem>
            </TextField>
          </Stack>
        </Paper>
      </Box>
      <Stack gap={1} sx={formActionsSx} alignItems="center" justifyContent="flex-end">
        {dirty && (
          <Typography color="text.secondary" variant="body2" sx={{ mr: { sm: "auto" } }}>
            Alterações não salvas
          </Typography>
        )}
        <Button
          startIcon={<UiIcon name="refresh" scale="row" />}
          disabled={mutation.busy || loading}
          onClick={reloadOrder}
        >
          {mutation.gate ? "Conferir ordenação" : "Recarregar"}
        </Button>
        <Button
          disabled={disabled || !dirty}
          onClick={() => {
            if (original) {
              update(original.criteria);
              const mode = original.data.ORDENACAO_APENAS_CIDADE;
              setCityMode(mode === "S" || mode === "N" ? mode : "");
            }
          }}
        >
          Desfazer movimentos
        </Button>
        <Button
          startIcon={<UiIcon name="finish" scale="row" />}
          variant="contained"
          disabled={
            disabled || !original || !criteria.length || (!dirty && original.managed) || !cityMode
          }
          onClick={() => void save()}
        >
          {mutation.busy ? "Salvando…" : "Salvar ordem"}
        </Button>
      </Stack>
    </Stack>
  );
}
