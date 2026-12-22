"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Alert,
  Box,
  Button,
  IconButton,
  InputAdornment,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { ArrowUpRight, List, ListOrdered, PanelLeft, Plus, Search, X } from "lucide-react";
import { useAuthContext } from "@/app/auth-context";
import { useCrmSession } from "./shared";
import {
  CampaignResults,
  UnitRail,
  UnitTable,
  unitName,
  narrow,
  railBreakpoint,
  countSx,
  type Unit,
} from "./campaign-list-views";
import CampaignRepair from "./campaign-repair";
import { workspaceSx } from "./workspace-styles";

type View = "units" | "compact";
const normalize = (v: string) =>
  v
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
function useView() {
  const { instance } = useCrmSession();
  const { user } = useAuthContext();
  const key = `crm:campaigns:view:${instance}:${user?.CODIGO}`;
  const [preferred, setPreferred] = useState<View>(() => {
    try {
      return window.localStorage.getItem(key) === "compact" ? "compact" : "units";
    } catch {
      return "units";
    }
  });
  function choose(view: View) {
    setPreferred(view);
    try {
      window.localStorage.setItem(key, view);
      return true;
    } catch {
      return false;
    }
  }
  return { preferred, choose };
}

function UnitSearch({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  return (
    <TextField
      label="Buscar unidade pelo nome"
      size="small"
      fullWidth
      value={value}
      onChange={(event) => onChange(event.target.value)}
      slotProps={{
        htmlInput: { maxLength: 150 },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <Search size={16} />
            </InputAdornment>
          ),
          endAdornment: value && (
            <InputAdornment position="end">
              <IconButton
                aria-label="Limpar busca de unidades"
                size="small"
                edge="end"
                onClick={() => onChange("")}
              >
                <X size={16} />
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

function UnitSelect({
  units,
  value,
  onChange,
  allLabel,
}: {
  units: Unit[];
  value: string;
  onChange: (v: string) => void;
  allLabel: string;
}) {
  return (
    <TextField
      select
      size="small"
      fullWidth
      label="Unidade"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
    >
      <MenuItem value="">{allLabel}</MenuItem>
      {value && !units.some((u) => String(u.CODIGO) === value) && (
        <MenuItem value={value} disabled>
          Unidade {value}
        </MenuItem>
      )}
      {units.map((u) => (
        <MenuItem
          key={u.CODIGO}
          value={String(u.CODIGO)}
          sx={{ whiteSpace: "normal", overflowWrap: "anywhere" }}
        >
          {unitName(u)}
        </MenuItem>
      ))}
    </TextField>
  );
}

/** Both entry points share a view preference. Preserve each route's historical q filter. */
export default function CampaignBrowser({ unitsRoute = false }: { unitsRoute?: boolean }) {
  const { client, instance } = useCrmSession();
  const router = useRouter();
  const params = useSearchParams();
  const { preferred, choose } = useView();
  const explicit = params.get("view");
  const view = explicit === "compact" || explicit === "units" ? explicit : preferred;
  const compact = view === "compact",
    grouped = compact && unitsRoute;
  const base = `/${instance}/crm-`;
  const rawUnit = params.get("unit") ?? "";
  const requested = /^\d+$/.test(rawUnit) || (unitsRoute && rawUnit === "none") ? rawUnit : "";
  const paused = params.get("paused") ?? "";
  const query = params.get(unitsRoute ? "campaign" : "q") ?? "";
  const unitQuery = params.get(unitsRoute ? "q" : "uq") ?? "";
  const [search, setSearch] = useState(unitQuery);
  const [draft, setDraft] = useState(query);
  const [catalog, setCatalog] = useState<Unit[]>();
  const [failure, setFailure] = useState(false);
  const [retry, setRetry] = useState(0);
  const sort = params.get("sort") ?? "name";
  const unitSort = params.get("unitSort") ?? "";
  useEffect(() => setDraft(query), [query]);
  useEffect(() => setSearch(unitQuery), [unitQuery]);
  useEffect(() => {
    let active = true;
    setFailure(false);
    void client
      .units()
      .then((res) => {
        if (active) setCatalog(res.data);
      })
      .catch(() => {
        if (active) setFailure(true);
      });
    return () => {
      active = false;
    };
  }, [client, retry]);

  const units = catalog ?? [];
  const matches = units.filter((u) => normalize(unitName(u)).includes(normalize(search)));
  const selected =
    (unitsRoute ? matches : units).find((u) => String(u.CODIGO) === requested) ??
    (unitsRoute && !(grouped && requested === "none") ? matches[0] : undefined);
  const unitId = unitsRoute ? (selected ? String(selected.CODIGO) : "") : requested;
  const page =
    search !== unitQuery && unitsRoute
      ? 1
      : Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const filtered = Boolean(query || paused || (!unitsRoute && unitId));

  function url(changes: Record<string, string> = {}, toUnits = unitsRoute) {
    const next = new URLSearchParams(params.toString());
    // The same search parameter refers to a different entity on each legacy route.
    for (const key of ["campaign", "q", "uq"]) next.delete(key);
    const values = {
      [toUnits ? "q" : "uq"]: search,
      [toUnits ? "campaign" : "q"]: query,
      ...(unitsRoute && selected ? { unit: unitId } : {}),
      ...changes,
    };
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return base + (toUnits ? "units" : "campaigns") + (next.size ? "?" + next : "");
  }
  function change(changes: Record<string, string>) {
    router.replace(url(changes), { scroll: false });
  }
  function changeView(value: View | null) {
    if (!value || view === value) return;
    const saved = choose(value);
    if (explicit || !saved) change({ view: value });
  }
  const returnTo = url({ page: page > 1 ? String(page) : "" });
  const allHref = url({ unit: "", page: "", q: draft.trim() }, false);
  const unitsHref = url({ unit: "", page: "", campaign: draft.trim() }, true);
  function activate(code: string) {
    if (!code) router.push(allHref);
    else if (unitsRoute) change({ unit: code, page: "" });
    else router.push(url({ unit: code, page: "" }, true));
  }
  const nameKey = unitsRoute ? "campaign" : "q";
  const createQuery = new URLSearchParams({ returnTo });
  if (unitId) createQuery.set("unit", unitId);
  const openUnit = (u: Unit) => (
    <Button
      component={Link}
      href={`${base}units/${u.CODIGO}?returnTo=${encodeURIComponent(returnTo)}`}
      size="small"
      aria-label="Abrir unidade"
      endIcon={<ArrowUpRight size={15} />}
      sx={{ fontSize: 12, whiteSpace: "nowrap", flexShrink: 0 }}
    >
      Ver unidade
    </Button>
  );
  const finder = <UnitSearch value={search} onChange={setSearch} />;
  const filters = (
    <Stack gap={0.5} minWidth={0}>
      <Box
        component="form"
        onSubmit={(e) => {
          e.preventDefault();
          change({ [nameKey]: draft.trim(), page: "" });
        }}
        sx={{
          display: "grid",
          gap: 1.25,
          alignItems: "center",
          minWidth: 0,
          gridTemplateColumns:
            compact && !unitsRoute
              ? "minmax(0,1.6fr) minmax(140px,1fr) 158px"
              : "minmax(0,1fr) 158px",
          [narrow]: {
            gridTemplateColumns:
              compact && !unitsRoute ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1fr) 125px",
          },
          "@container (max-width: 470px)": {
            gridTemplateColumns:
              compact && !unitsRoute ? "minmax(0,1.3fr) minmax(0,1fr)" : "minmax(0,1fr)",
          },
        }}
      >
        <TextField
          size="small"
          label="Buscar campanha pelo nome"
          value={draft}
          sx={{ minWidth: 0, [narrow]: { gridColumn: compact && !unitsRoute ? "1 / -1" : "auto" } }}
          onChange={(e) => setDraft(e.target.value)}
          slotProps={{
            htmlInput: { maxLength: 150 },
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton type="submit" aria-label="Buscar" edge="end" size="small">
                    <Search size={18} />
                  </IconButton>
                </InputAdornment>
              ),
            },
          }}
        />
        {compact && !unitsRoute && (
          <UnitSelect
            units={units}
            value={unitId}
            allLabel="Todas"
            onChange={(value) => change({ unit: value, q: draft.trim(), page: "" })}
          />
        )}
        <TextField
          select
          label="Situação"
          size="small"
          value={paused}
          slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
          onChange={(e) => change({ paused: e.target.value, [nameKey]: draft.trim(), page: "" })}
        >
          <MenuItem value="">Todas</MenuItem>
          <MenuItem value="NAO">Ativas</MenuItem>
          <MenuItem value="SIM">Pausadas</MenuItem>
        </TextField>
      </Box>
      {filtered && (
        <Button
          size="small"
          startIcon={<X size={14} />}
          sx={{ alignSelf: "flex-end" }}
          onClick={() => {
            setDraft("");
            change({ [nameKey]: "", paused: "", page: "", ...(!unitsRoute ? { unit: "" } : {}) });
          }}
        >
          Limpar filtros
        </Button>
      )}
    </Stack>
  );
  const results = (!unitsRoute || selected) && (
    <CampaignResults
      unitId={unitId}
      units={units}
      compact={compact}
      nested={grouped}
      returnTo={returnTo}
      query={query}
      paused={paused}
      page={page}
      sort={sort}
      onPage={(p) => change({ page: String(p) })}
      onSort={(s) => change({ sort: s, page: "" })}
    />
  );
  return (
    <Stack
      gap={2}
      sx={{
        ...workspaceSx,
        containerType: "inline-size",
        width: "100%",
        "& .MuiPaper-outlined": { borderRadius: "13px" },
        "& .MuiButton-root": { ...workspaceSx["& .MuiButton-root"], borderRadius: "9px" },
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        gap={1.5}
        sx={{
          flexWrap: "wrap",
          [railBreakpoint]: { flexDirection: "column", alignItems: "stretch" },
        }}
      >
        <ToggleButtonGroup
          value={view}
          exclusive
          onChange={(_, v: View | null) => changeView(v)}
          size="small"
          aria-label="Modo de exibição"
          sx={{
            bgcolor: "background.paper",
            borderRadius: 2,
            "& .MuiToggleButton-root": {
              minHeight: 40,
              flex: 1,
              px: 1.75,
              whiteSpace: "nowrap",
              fontSize: 13,
              gap: 0.8,
              fontWeight: 550,
              textTransform: "none",
              "&.Mui-selected": {
                color: "primary.main",
                bgcolor: "action.selected",
                fontWeight: 650,
              },
              "@container (max-width: 420px)": { px: 0.75, fontSize: 12 },
              "@container (max-width: 300px)": { "& svg": { display: "none" } },
            },
          }}
        >
          <ToggleButton value="units">
            <PanelLeft size={17} />
            Por unidade
          </ToggleButton>
          <ToggleButton value="compact">
            <List size={17} />
            Lista compacta
          </ToggleButton>
        </ToggleButtonGroup>
        <Stack
          direction="row"
          gap={1}
          sx={{
            "& a": { whiteSpace: "nowrap" },
            [railBreakpoint]: { "& a": { flex: 1 } },
            "@container (max-width: 420px)": {
              "& a": { fontSize: 12, px: 0.5 },
              "& .MuiButton-startIcon": { mx: 0.3 },
            },
            "@container (max-width: 300px)": { "& .MuiButton-startIcon": { display: "none" } },
          }}
        >
          <Button
            variant={catalog && !catalog.length ? "contained" : "outlined"}
            component={Link}
            startIcon={<Plus size={17} />}
            href={`${base}units/new?returnTo=${encodeURIComponent(returnTo)}`}
          >
            Nova unidade
          </Button>
          {(!catalog || catalog.length > 0) && (
            <Button
              variant="contained"
              component={Link}
              startIcon={<Plus size={17} />}
              href={`${base}campaigns/new?${createQuery}`}
            >
              Nova campanha
            </Button>
          )}
        </Stack>
      </Stack>
      {compact && (
        <Tabs value={unitsRoute ? "units" : "campaigns"} aria-label="Listagem" sx={{ mt: -0.5 }}>
          <Tab
            label="Campanhas"
            value="campaigns"
            component={Link}
            href={unitsRoute ? allHref : returnTo}
          />
          <Tab
            label="Unidades"
            value="units"
            component={Link}
            href={unitsRoute ? returnTo : unitsHref}
          />
        </Tabs>
      )}
      {failure && (
        <Alert
          severity="warning"
          action={<Button onClick={() => setRetry((r) => r + 1)}>Tentar novamente</Button>}
        >
          Não foi possível carregar as unidades.
          {unitsRoute && (
            <Button component={Link} href={allHref}>
              Todas as campanhas
            </Button>
          )}
        </Alert>
      )}
      {!catalog && !failure ? (
        <LinearProgress aria-label="Carregando unidades" />
      ) : unitsRoute && !catalog ? null : unitsRoute && !units.length ? (
        <Paper variant="outlined" sx={{ p: 3 }}>
          <Typography variant="h6">Crie sua primeira unidade</Typography>
          <Typography color="text.secondary">A unidade reúne campanhas relacionadas.</Typography>
          <Button component={Link} href={allHref}>
            Todas as campanhas
          </Button>
        </Paper>
      ) : compact ? (
        grouped ? (
          <>
            {finder}
            <UnitTable
              units={matches}
              selected={selected}
              activate={activate}
              unitLink={openUnit}
              sort={unitSort}
              changeSort={(s) => change({ unitSort: s })}
            >
              {(filtered || draft) && <Box sx={{ px: 2, pt: 2 }}>{filters}</Box>}
              {results}
            </UnitTable>
          </>
        ) : (
          <>
            {filters}
            {results}
          </>
        )
      ) : (
        <Box
          sx={{
            display: "grid",
            gap: 2.25,
            gridTemplateColumns: "clamp(235px, 26%, 310px) minmax(0,1fr)",
            [railBreakpoint]: { gridTemplateColumns: "minmax(0,1fr)", gap: 1.5 },
          }}
        >
          <UnitRail
            units={matches}
            selected={selected}
            search={finder}
            allHref={allHref}
            onSelect={activate}
          />
          <Stack gap={1.5} minWidth={0}>
            <Box sx={{ display: "none", [railBreakpoint]: { display: "block" } }}>
              <UnitSelect
                units={units}
                value={unitId}
                allLabel="Todas as campanhas"
                onChange={(code) => {
                  setSearch("");
                  router.push(
                    url({ unit: code, page: "", ...(code ? { q: "" } : { uq: "" }) }, !!code),
                  );
                }}
              />
            </Box>
            {unitsRoute && !selected ? (
              <Button sx={{ alignSelf: "start" }} onClick={() => setSearch("")}>
                Limpar busca de unidades
              </Button>
            ) : (
              <>
                <Stack
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  gap={1}
                  sx={{ [railBreakpoint]: { display: selected ? "flex" : "none" } }}
                >
                  <Stack direction="row" alignItems="center" gap={1} minWidth={0}>
                    <Typography
                      component="h2"
                      variant="h6"
                      fontWeight={600}
                      sx={{ overflowWrap: "anywhere", [railBreakpoint]: { display: "none" } }}
                    >
                      {selected
                        ? unitName(selected)
                        : unitId
                          ? `Unidade ${unitId}`
                          : "Todas as campanhas"}
                    </Typography>
                    {selected && (
                      <Box component="span" sx={countSx}>
                        {selected.campaignCount}
                        <Box
                          component="span"
                          sx={{ display: "none", [railBreakpoint]: { display: "inline" } }}
                        >
                          {selected.campaignCount === 1 ? " campanha" : " campanhas"}
                        </Box>
                      </Box>
                    )}
                  </Stack>
                  {selected && openUnit(selected)}
                </Stack>
                {filters}
                {results}
              </>
            )}
          </Stack>
        </Box>
      )}
      <Stack
        direction="row"
        gap={1}
        flexWrap="wrap"
        sx={{ borderTop: 1, borderColor: "divider", pt: 1.5 }}
      >
        <Button
          component={Link}
          href={`/${instance}/crm-ordering?list=campaigns`}
          startIcon={<ListOrdered size={17} />}
        >
          Ordenar campanhas
        </Button>
        <CampaignRepair />
      </Stack>
    </Stack>
  );
}
