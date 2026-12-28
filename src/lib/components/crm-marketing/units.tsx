"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Add, ArrowBack, EditOutlined, ExpandMore } from "@mui/icons-material";
import {
  Alert,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Box,
  Button,
  Chip,
  LinearProgress,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { CrmMarketingFrame, useCrmMutation, useCrmSession } from "./shared";
import InactivityWarning from "./inactivity-warning";
import { crmError } from "@/lib/crm-marketing-form";
import type { CrmUnitDetail, CrmUnitList } from "@/lib/sdk-local/types/crm-units.types";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { CampaignCard, campaignUrl, cycleLabels } from "./campaign-common";
import CampaignEditor from "./campaign-editor";
import { workspaceSx, formActionsSx } from "./workspace-styles";
import CampaignBrowser from "./campaign-browser";

export default function CrmUnitsPage({
  unitId,
  create = false,
}: {
  unitId?: number;
  create?: boolean;
}) {
  return (
    <CrmMarketingFrame title="Campanhas">
      {unitId === undefined && !create ? (
        <CampaignBrowser unitsRoute />
      ) : (
        <UnitsPanel key={unitId ?? "new"} unitId={unitId} create={create} />
      )}
    </CrmMarketingFrame>
  );
}
function UnitsPanel({ unitId, create }: { unitId?: number; create: boolean }) {
  const { client, instance } = useCrmSession(),
    mutation = useCrmMutation(),
    router = useRouter(),
    searchParams = useSearchParams();
  const base = `/${instance}/crm-units`,
    [list, setList] = useState<CrmUnitList["data"]>([]),
    [selected, setSelected] = useState<CrmUnitDetail | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [editing, setEditing] = useState(create),
    [adding, setAdding] = useState(false),
    [tab, setTab] = useState(searchParams.get("tab") === "rules" ? 1 : 0);
  const [rulesVisited, setRulesVisited] = useState(tab === 1);
  const [draft, setDraft] = useState({ name: "", recent: "", old: "" }),
    [saved, setSaved] = useState(draft),
    [reload, setReload] = useState(0);
  const [candidates, setCandidates] = useState<CrmUnitList["data"]>([]);
  const version = useRef(0),
    current = useRef(client);
  current.current = client;
  const dirty = editing && (
    draft.name.trim() !== saved.name.trim() || draft.recent !== saved.recent || draft.old !== saved.old
  ),
    locked = loading || mutation.busy || mutation.gate;
  useCrmLeaveGuard(dirty, mutation.busy, mutation.gate);
  useEffect(() => {
    const request = ++version.current,
      started = client;
    setLoading(true);
    setError("");
    void (unitId === undefined ? client.units() : client.unit(unitId))
      .then((result) => {
        if (request !== version.current || started !== current.current) return;
        if ("campaigns" in result) {
          const detail = result as CrmUnitDetail;
          if (!dirty) {
            setSelected(detail);
            const value = {
              name: detail.data.DESCRICAO ?? "",
              recent: String(detail.data.INATIVOS_RECENTES ?? ""),
              old: String(detail.data.INATIVOS_ANTIGOS ?? ""),
            };
            setDraft(value);
            setSaved(value);
          }
        } else setList((result as CrmUnitList).data);
      })
      .catch((f) => {
        if (request === version.current) setError(crmError(f).message);
      })
      .finally(() => {
        if (request === version.current) setLoading(false);
      });
    return () => {
      version.current++;
    };
  }, [client, unitId, reload]);
  const back = searchParams.get("returnTo"),
    returnTo =
      back && [base, `/${instance}/crm-campaigns`].includes(back.split("?")[0]) ? back : base;
  function field(key: keyof typeof draft, value: string) {
    setDraft((d) => ({ ...d, [key]: value }));
  }
  async function save() {
    const name = draft.name.trim();
    const nameChanged = name !== saved.name.trim();
    if ((create || nameChanged) && !name) {
      mutation.setError("Informe o nome da unidade.");
      return;
    }
    const recentChanged = draft.recent !== saved.recent;
    const oldChanged = draft.old !== saved.old;
    const customPeriods = selected ? recentChanged || oldChanged : Boolean(draft.recent || draft.old);
    const recent = selected && !recentChanged ? selected.data.INATIVOS_RECENTES : Number(draft.recent);
    const old = selected && !oldChanged ? selected.data.INATIVOS_ANTIGOS : Number(draft.old);
    if (customPeriods && (
      recent === null || old === null || !Number.isInteger(recent) || !Number.isInteger(old) ||
      recent < 1 || recent >= old || old > 2147483647
    )) {
      mutation.setError(
        "Informe períodos inteiros positivos. Os inativos antigos devem começar depois dos recentes.",
      );
      return;
    }
    if (selected) {
      const changes = {
        ...(nameChanged && { DESCRICAO: name }),
        ...(recentChanged && { INATIVOS_RECENTES: Number(draft.recent) }),
        ...(oldChanged && { INATIVOS_ANTIGOS: Number(draft.old) }),
      };
      if (!Object.keys(changes).length) return;
      const result = await mutation.write(() =>
        client.patchUnit(selected.data.CODIGO, changes, selected.data),
      );
      if (result) {
        setSaved(draft);
        setEditing(false);
        setReload((r) => r + 1);
        mutation.setSuccess("Dados da unidade atualizados.");
      }
    } else {
      const result = await mutation.write(() =>
        client.createUnit({
          fields: {
            DESCRICAO: name,
            ...(customPeriods ? { INATIVOS_RECENTES: recent, INATIVOS_ANTIGOS: old } : {}),
          },
          campaigns: [],
        }),
      );
      if (result) {
        setSaved(draft);
        router.replace(
          `${base}/${result.value.CODIGO}?created=1&returnTo=${encodeURIComponent(returnTo)}`,
        );
      }
    }
  }
  function cancel() {
    if (mutation.gate) return;
    if (dirty && !window.confirm("Descartar alterações da unidade?")) return;
    const value = selected
      ? {
          name: selected.data.DESCRICAO ?? "",
          recent: String(selected.data.INATIVOS_RECENTES ?? ""),
          old: String(selected.data.INATIVOS_ANTIGOS ?? ""),
        }
      : saved;
    setDraft(value);
    setSaved(value);
    if (create) router.push(returnTo);
    else setEditing(false);
  }
  async function reconcile() {
    setLoading(true);
    try {
      if (unitId !== undefined) {
        const detail = await client.unit(unitId);
        setSelected(detail);
        mutation.reconcile();
        mutation.setSuccess(
          "Dados gravados conferidos. Revise suas alterações antes de salvar novamente.",
        );
      } else {
        const result = await client.units();
        const matches = result.data.filter(
          (unit) =>
            !list.some((before) => before.CODIGO === unit.CODIGO) &&
            unit.DESCRICAO === draft.name.trim() &&
            (!(draft.recent || draft.old) ||
              (unit.INATIVOS_RECENTES === Number(draft.recent) &&
                unit.INATIVOS_ANTIGOS === Number(draft.old))),
        );
        setCandidates(matches);
        mutation.setSuccess(
          matches.length
            ? "Há unidades compatíveis com a solicitação. Abra o cadastro para conferir o resultado."
            : "Nenhuma nova unidade correspondente foi localizada. A criação continua bloqueada para evitar repetição.",
        );
      }
    } catch (failure) {
      setError(crmError(failure).message);
    } finally {
      setLoading(false);
    }
  }
  function switchTab(next: number) {
    if (next === 1) setRulesVisited(true);
    setTab(next);
    const params = new URLSearchParams(searchParams.toString());
    if (next) params.set("tab", "rules");
    else params.delete("tab");
    router.replace(`${base}/${unitId}?${params}`, { scroll: false });
  }
  const renameReason = selected?.data.capabilities?.rename?.reasons.map((r) => r.message).join(" ");
  const periods = (
    <Stack gap={2}>
      <TextField
        type="number"
        label="Inativos recentes a partir de (dias)"
        value={draft.recent}
        disabled={locked}
        onChange={(e) => field("recent", e.target.value)}
        inputProps={{ min: 1, max: 2147483647 }}
      />
      <TextField
        type="number"
        label="Inativos antigos a partir de (dias)"
        value={draft.old}
        disabled={locked}
        onChange={(e) => field("old", e.target.value)}
        inputProps={{ min: 1, max: 2147483647 }}
      />
    </Stack>
  );
  return (
    <Stack gap={2} sx={workspaceSx}>
      {loading && <LinearProgress aria-label="Carregando unidades" />}
      {(error || mutation.error) && <Alert severity="error">{error || mutation.error}</Alert>}
      {mutation.success && <Alert severity="success">{mutation.success}</Alert>}
      {mutation.gate && (
        <Alert severity="warning">
          Confira os dados gravados antes de continuar.{" "}
          <Button disabled={mutation.busy || loading} onClick={() => void reconcile()}>
            Conferir unidade
          </Button>
        </Alert>
      )}
      {candidates.map((unit) => (
        <Button
          key={unit.CODIGO}
          variant="outlined"
          onClick={() => router.replace(`${base}/${unit.CODIGO}`)}
        >
          Conferir {unit.DESCRICAO} · código {unit.CODIGO}
        </Button>
      ))}
      <Button
        component={Link}
        href={returnTo}
        startIcon={<ArrowBack />}
        sx={{ alignSelf: "flex-start" }}
      >
        {returnTo.split("?")[0] === base ? "Por unidade" : "Todas as campanhas"}
      </Button>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        gap={2}
        justifyContent="space-between"
        alignItems={{ sm: "center" }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h5" component="h2" sx={{ overflowWrap: "anywhere" }}>
            {create ? "Nova unidade" : (selected?.data.DESCRICAO ?? "Unidade")}
          </Typography>
          {selected && (
            <Typography variant="body2" color="text.secondary">
              Código {selected.data.CODIGO} · {selected.campaigns.length} campanhas
            </Typography>
          )}
        </Box>
        {!editing && selected && (
          <Button
            startIcon={<EditOutlined />}
            onClick={() => {
              const value = {
                name: selected.data.DESCRICAO ?? "",
                recent: String(selected.data.INATIVOS_RECENTES ?? ""),
                old: String(selected.data.INATIVOS_ANTIGOS ?? ""),
              };
              setDraft(value);
              setSaved(value);
              setEditing(true);
            }}
            disabled={adding || locked}
          >
            Editar dados
          </Button>
        )}
      </Stack>
      {searchParams.get("created") === "1" && !editing && (
        <Alert severity="success">
          Unidade criada. Adicione a primeira campanha para continuar.
        </Alert>
      )}
      {editing ? (
        <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, maxWidth: 760 }}>
          <Stack
            component="form"
            noValidate
            gap={2}
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <Typography variant="h6">
              {create ? "Dados da unidade" : "Editar dados da unidade"}
            </Typography>
            <TextField
              required={create || draft.name !== saved.name}
              autoFocus
              label="Nome da unidade"
              value={draft.name}
              disabled={locked || Boolean(renameReason)}
              onChange={(e) => field("name", e.target.value)}
              inputProps={{ maxLength: 50 }}
              helperText={renameReason}
            />
            {create ? (
              <>
                <Typography variant="body2" color="text.secondary">
                  A unidade usará os períodos padrão cadastrados no CRM. Personalize-os abaixo se
                  necessário ou adicione campanhas por público depois de criar.
                </Typography>
                <Accordion disableGutters>
                  <AccordionSummary expandIcon={<ExpandMore />}>
                    <Typography>Personalizar períodos do ciclo de compra</Typography>
                  </AccordionSummary>
                  <AccordionDetails>{periods}</AccordionDetails>
                </Accordion>
              </>
            ) : (
              <>
                <Typography variant="body2" color="text.secondary">
                  Os novos períodos serão usados nos próximos cálculos do ciclo de compra. Salvar
                  os períodos preserva os agendamentos existentes.
                </Typography>
                {periods}
              </>
            )}
            {dirty && <Typography variant="caption">Alterações não salvas</Typography>}
            <Stack direction="row" gap={1} justifyContent="flex-end" sx={formActionsSx}>
              <Button onClick={cancel} disabled={mutation.busy || mutation.gate}>
                Cancelar
              </Button>
              <Button type="submit" variant="contained" disabled={locked || !dirty}>
                {mutation.busy ? "Salvando…" : create ? "Criar unidade" : "Salvar alterações"}
              </Button>
            </Stack>
          </Stack>
        </Paper>
      ) : (
        selected && (
          <>
            <Tabs
              value={tab}
              onChange={(_, value) => switchTab(value)}
              aria-label="Seções da unidade"
            >
              <Tab label="Campanhas" />
              <Tab label="Regras da unidade" />
            </Tabs>
            <Box hidden={tab !== 0}>
              {!adding ? (
                <>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
                    <Typography variant="h6">Campanhas</Typography>
                    <Button
                      startIcon={<Add />}
                      variant="contained"
                      onClick={() => setAdding(true)}
                      disabled={locked}
                    >
                      Adicionar campanha
                    </Button>
                  </Stack>
                  <Stack gap={1.5}>
                    {selected.campaigns.map((c) => (
                      <CampaignCard
                        key={c.CODIGO}
                        campaign={{
                          ...c,
                          OPERATION_MODE: selected.campaignModes?.[String(c.CODIGO)] ?? null,
                        }}
                        instance={instance}
                        returnTo={`${base}/${unitId}?returnTo=${encodeURIComponent(returnTo)}`}
                      />
                    ))}
                  </Stack>
                  {!selected.campaigns.length && (
                    <Typography color="text.secondary">
                      Nenhuma campanha nesta unidade. Adicione uma campanha e configure seu público.
                    </Typography>
                  )}
                </>
              ) : (
                <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
                  <Typography variant="h6" mb={2}>
                    Adicionar campanha
                  </Typography>
                  <CampaignEditor
                    unitId={selected.data.CODIGO}
                    unitName={selected.data.DESCRICAO}
                    usedTypes={selected.campaigns.map((c) => String(c.TIPO))}
                    onCancel={() => {
                      setAdding(false);
                      setReload((r) => r + 1);
                    }}
                    onSaved={(c) => {
                      setAdding(false);
                      router.push(
                        campaignUrl(
                          instance,
                          c.CODIGO,
                          `${base}/${unitId}?returnTo=${encodeURIComponent(returnTo)}`,
                          "audience",
                        ),
                      );
                    }}
                  />
                </Paper>
              )}
            </Box>
            <Box hidden={tab !== 1}>
              <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
                <Stack gap={2}>
                  <Typography variant="h6">Ciclo de compra</Typography>
                  <Typography>
                    Inativos recentes: a partir de{" "}
                    {selected.data.INATIVOS_RECENTES ?? "não definido"} dias. Inativos antigos: a
                    partir de {selected.data.INATIVOS_ANTIGOS ?? "não definido"} dias.
                  </Typography>
                  {rulesVisited && selected.data.CODIGO > 0 && (
                    <InactivityWarning key={`${instance}:${selected.data.CODIGO}`}
                      unitId={selected.data.CODIGO} period={selected.data.INATIVOS_RECENTES} />
                  )}
                  <Typography fontWeight={600}>Composição do ciclo</Typography>
                  <Stack direction="row" flexWrap="wrap" gap={1}>
                    {Object.entries(cycleLabels).map(([type, label]) => (
                      <Chip
                        key={type}
                        variant="outlined"
                        color={
                          selected.campaigns.some((c) => c.TIPO === type) ? "success" : "default"
                        }
                        label={`${label}: ${selected.campaigns.some((c) => c.TIPO === type) ? "configurada" : "a configurar"}`}
                      />
                    ))}
                  </Stack>
                  <Typography variant="body2">
                    Campanhas adicionais por público têm geração manual. Elas complementam o ciclo;
                    um cliente pode participar de campanhas diferentes. Mudanças no público afetam
                    as próximas gerações.
                  </Typography>
                  <Button
                    component={Link}
                    href={`/${instance}/crm-ordering?list=campaigns`}
                    sx={{ alignSelf: "flex-start" }}
                  >
                    Organizar prioridade global das campanhas
                  </Button>
                </Stack>
              </Paper>
            </Box>
          </>
        )
      )}
    </Stack>
  );
}
