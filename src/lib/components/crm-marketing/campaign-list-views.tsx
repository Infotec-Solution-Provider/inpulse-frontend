"use client";
import { useState, useEffect, type ReactNode } from "react";
import Link from "next/link";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  LinearProgress,
  Paper,
  Stack,
  Tab,
  Tabs,
  Typography,
} from "@mui/material";
import {
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  LayoutGrid,
} from "lucide-react";
import { crmError } from "@/lib/crm-marketing-form";
import type { CrmMarketingRecord } from "@/lib/sdk-local/types/crm-marketing.types";
import type { CrmUnitList } from "@/lib/sdk-local/types/crm-units.types";
import { useCrmSession } from "./shared";
import { CampaignCard, CampaignCompactRow, campaignColumns } from "./campaign-common";
import { UnitMark } from "./campaign-unit-mark";
export type Unit = CrmUnitList["data"][number];
type Sort = "name" | "status" | "count";
const perPage = 20;
export const unitName = (u: Unit) => u.DESCRICAO?.trim() || `Unidade ${u.CODIGO}`;
const modes: Record<string, string> = {
  "audience-manual": "Geração manual",
  "purchase-cycle": "Ciclo de compra",
  mixed: "Modo misto",
};
const unitMode = (u: Unit) =>
  u.campaignCount ? (modes[u.mode ?? ""] ?? "Campanhas do CRM") : "Sem campanhas";
export const narrow = "@container (max-width: 680px)";
export const railBreakpoint = "@container (max-width: 760px)";
export const countSx = {
  display: "inline-block",
  fontSize: 12,
  fontVariantNumeric: "tabular-nums",
  fontWeight: 600,
  borderRadius: 1.25,
  px: 0.8,
  py: 0.15,
  bgcolor: "action.selected",
  color: "text.secondary",
};
const headerSx = {
  display: "grid",
  alignItems: "center",
  gap: 1.5,
  px: 2,
  py: 0.7,
  color: "text.secondary",
  bgcolor: "action.hover",
  fontSize: 12,
  fontWeight: 500,
  [narrow]: { display: "none" },
};

export function UnitRail({
  units,
  selected,
  search,
  allHref,
  onSelect,
}: {
  units: Unit[];
  selected?: Unit;
  search: ReactNode;
  allHref: string;
  onSelect: (id: string) => void;
}) {
  return (
    <Paper
      variant="outlined"
      component="aside"
      aria-label="Unidades"
      sx={{
        minWidth: 0,
        p: 1.25,
        alignSelf: "start",
        [railBreakpoint]: { display: "none" },
      }}
    >
      <Stack gap={1.75} sx={{ p: 0.75, pb: 1.5 }}>
        <Stack direction="row" alignItems="center" gap={1}>
          <Typography component="h2" variant="subtitle1" fontWeight={600}>
            Unidades
          </Typography>
          <Box component="span" sx={countSx}>
            {units.length}
          </Box>
        </Stack>
        {search}
      </Stack>
      <Tabs
        orientation="vertical"
        variant="scrollable"
        scrollButtons={false}
        value={selected ? (units.includes(selected) ? String(selected.CODIGO) : false) : "all"}
        aria-label="Unidades e campanhas"
        sx={{
          maxHeight: "max(320px, 60vh)",
          borderBottom: "none !important",
          "& .MuiTabs-indicator": { display: "none" },
          "& .MuiTab-root": {
            maxWidth: "none",
            textAlign: "left",
            minWidth: 0,
            px: 1.25,
            py: 1.25,
            borderRadius: 2,
            color: "text.primary",
            alignItems: "stretch",
            opacity: 1,
            mb: 0.25,
            "&:hover": { bgcolor: "action.hover" },
            "&.Mui-selected": { bgcolor: "action.selected", color: "primary.main" },
            "&.Mui-focusVisible": {
              outline: "2px solid",
              outlineColor: "primary.main",
              outlineOffset: -2,
            },
          },
        }}
      >
        <Tab
          value="all"
          component={Link}
          href={allHref}
          label={
            <Stack component="span" direction="row" gap={1.25} alignItems="center">
              <Box component="span" sx={{ width: 32, display: "grid", placeItems: "center" }}>
                <LayoutGrid size={18} />
              </Box>
              Todas as campanhas
            </Stack>
          }
        />
        {units.map((u) => (
          <Tab
            key={u.CODIGO}
            value={String(u.CODIGO)}
            onClick={() => onSelect(String(u.CODIGO))}
            aria-label={unitName(u)}
            label={
              <Stack component="span" direction="row" gap={1.25} alignItems="center">
                <UnitMark code={u.CODIGO} />
                <Stack component="span" gap={0.25} flex={1} minWidth={0}>
                  <Typography
                    component="span"
                    variant="body2"
                    fontWeight={600}
                    sx={{ overflowWrap: "anywhere" }}
                  >
                    {unitName(u)}
                  </Typography>
                  <Typography
                    component="span"
                    variant="caption"
                    color="text.secondary"
                    sx={{ lineHeight: 1.35 }}
                  >
                    {unitMode(u)}
                  </Typography>
                </Stack>
                <Box component="span" sx={{ ...countSx, bgcolor: "background.paper" }}>
                  {u.campaignCount}
                </Box>
              </Stack>
            }
          />
        ))}
      </Tabs>
      {!units.length && (
        <Typography variant="body2" color="text.secondary" p={1}>
          Nenhuma unidade encontrada.
        </Typography>
      )}
    </Paper>
  );
}

function SortButton({
  field,
  current,
  onChange,
  children,
}: {
  field: Sort;
  current: string;
  onChange: (next: string) => void;
  children: ReactNode;
}) {
  const active = current === field || current === "-" + field;
  const Icon = active ? (current.startsWith("-") ? ArrowDown : ArrowUp) : ArrowDownUp;
  return (
    <ButtonBase
      onClick={() => onChange(current === field ? "-" + field : field)}
      sx={{
        display: "inline-flex",
        justifySelf: "start",
        gap: 0.5,
        fontSize: 12,
        fontWeight: 550,
        minHeight: 26,
        color: active ? "primary.main" : "inherit",
        "&:hover": { textDecoration: "underline" },
      }}
    >
      {children}
      <Icon size={14} />
    </ButtonBase>
  );
}

const unitColumns = campaignColumns(false);
export function UnitTable({
  units,
  selected,
  activate,
  unitLink,
  sort,
  changeSort,
  children,
}: {
  units: Unit[];
  selected?: Unit;
  activate: (code: string) => void;
  unitLink: (u: Unit) => ReactNode;
  sort: string;
  changeSort: (next: string) => void;
  children: ReactNode;
}) {
  const sorted = !sort
    ? units
    : [...units].sort((a, b) => {
        const compare = sort.endsWith("count")
          ? a.campaignCount - b.campaignCount
          : unitName(a).localeCompare(unitName(b), "pt-BR");
        return sort.startsWith("-") ? -compare : compare;
      });
  return (
    <Paper variant="outlined" sx={{ overflow: "clip", containerType: "inline-size" }}>
      <Box sx={{ ...headerSx, gridTemplateColumns: unitColumns }}>
        <SortButton field="name" current={sort} onChange={changeSort}>
          Unidade
        </SortButton>
        <span>Modo</span>
        <SortButton field="count" current={sort} onChange={changeSort}>
          Campanhas
        </SortButton>
      </Box>
      {sorted.map((unit) => {
        const open = unit.CODIGO === selected?.CODIGO;
        const Arrow = open ? ChevronDown : ChevronRight;
        return (
          <Box key={unit.CODIGO}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: unitColumns,
                alignItems: "center",
                gap: 1.5,
                px: 2,
                py: 0.5,
                borderTop: 1,
                borderColor: "divider",
                bgcolor: open ? "action.selected" : "background.paper",
                [narrow]: {
                  gridTemplateColumns: "minmax(0,1fr) auto",
                  gap: 0.25,
                  px: 1.25,
                  py: 0.75,
                },
              }}
            >
              <ButtonBase
                aria-label={`Campanhas de ${unitName(unit)}`}
                aria-expanded={open}
                onClick={() => activate(open ? "none" : String(unit.CODIGO))}
                sx={{
                  justifyContent: "flex-start",
                  gap: 1,
                  minWidth: 0,
                  minHeight: 40,
                  textAlign: "left",
                  fontSize: 14,
                  fontWeight: 600,
                  overflowWrap: "anywhere",
                  color: open ? "primary.main" : "text.primary",
                  "&:hover": { color: "primary.main" },
                  "& svg": { flexShrink: 0 },
                }}
              >
                <Arrow size={16} />
                <UnitMark code={unit.CODIGO} size={28} />
                {unitName(unit)}
              </ButtonBase>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ [narrow]: { gridRow: 2, pl: 3, fontSize: 12 } }}
              >
                {unitMode(unit)}
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  [narrow]: { gridRow: 1, gridColumn: 2, textAlign: "right", fontSize: 12, pr: 1 },
                }}
              >
                {unit.campaignCount}
                <Box component="span" sx={{ display: "none", [narrow]: { display: "inline" } }}>
                  {" "}
                  camp.
                </Box>
              </Typography>
              <Box sx={{ justifySelf: "end" }}>{unitLink(unit)}</Box>
            </Box>
            {open && (
              <Box
                role="region"
                aria-label={unitName(unit)}
                sx={{ bgcolor: "action.hover", borderLeft: 3, borderColor: "divider" }}
              >
                {children}
              </Box>
            )}
          </Box>
        );
      })}
      {!sorted.length && (
        <Typography variant="body2" sx={{ p: 2 }}>
          Nenhuma unidade encontrada.
        </Typography>
      )}
    </Paper>
  );
}

// Only the visible list is queried, including when a single unit is expanded.
export function CampaignResults({
  unitId,
  units,
  query,
  paused,
  page,
  sort,
  compact,
  nested,
  returnTo,
  onPage,
  onSort,
}: {
  unitId: string;
  units: Unit[];
  query: string;
  paused: string;
  page: number;
  sort: string;
  compact: boolean;
  nested: boolean;
  returnTo: string;
  onPage: (p: number) => void;
  onSort: (next: string) => void;
}) {
  const { client, instance } = useCrmSession();
  const [result, setResult] = useState<{ data: CrmMarketingRecord[]; total: number }>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setResult(undefined);
    setError("");
    void client
      .list("campaigns", {
        page,
        perPage,
        NOME: query,
        ...(unitId ? { UNIDADE: unitId } : {}),
        ...(paused ? { PAUSADA: paused } : {}),
        sortBy: sort.endsWith("status") ? "PAUSADA" : "NOME",
        sortDirection: sort.startsWith("-") ? "desc" : "asc",
      })
      .then((res) => {
        if (active) setResult({ data: res.data, total: res.page.totalRows });
      })
      .catch((e) => {
        if (active) setError(crmError(e).message);
      });
    return () => {
      active = false;
    };
  }, [client, unitId, page, query, paused, sort, retry]);
  if (error)
    return (
      <Alert
        severity="error"
        action={<Button onClick={() => setRetry((v) => v + 1)}>Tentar novamente</Button>}
      >
        {error}
      </Alert>
    );
  if (!result) return <LinearProgress aria-label="Carregando campanhas" />;
  const { data, total } = result;
  const Row = compact ? CampaignCompactRow : CampaignCard;
  const rows = data.map((c) => {
    const code = c.organizationalUnitId ?? c.UNIDADE;
    const name =
      c.unitName ??
      units.find((u) => String(u.CODIGO) === String(code))?.DESCRICAO ??
      (code == null ? "Sem unidade vinculada" : `Unidade ${code}`);
    return (
      <Row
        key={c.CODIGO}
        campaign={{ ...c, OPERATION_MODE: c.operationMode ?? c.OPERATION_MODE ?? null }}
        unitName={unitId ? undefined : String(name)}
        instance={instance}
        returnTo={returnTo}
      />
    );
  });
  const paged = total > perPage || page > 1;
  return (
    <Stack gap={nested ? 0 : 1.25} minWidth={0}>
      {!data.length ? (
        <Box
          sx={{ p: nested ? 1.5 : 3, bgcolor: "background.paper", borderRadius: nested ? 0 : 3 }}
        >
          <Typography fontWeight={600}>
            {!query && !paused && unitId && page === 1
              ? "Esta unidade ainda não tem campanhas"
              : "Nenhuma campanha encontrada"}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {page > 1
              ? "Volte para uma página anterior."
              : query || paused
                ? "Ajuste a busca ou limpe os filtros."
                : "Use Nova campanha para começar."}
          </Typography>
        </Box>
      ) : compact && !nested ? (
        <Paper variant="outlined" sx={{ overflow: "clip", containerType: "inline-size" }}>
          <Box sx={{ ...headerSx, gridTemplateColumns: campaignColumns(!unitId) }}>
            <SortButton field="name" current={sort} onChange={onSort}>
              Campanha
            </SortButton>
            {!unitId && <span>Unidade</span>}
            <span>Modo</span>
            <SortButton field="status" current={sort} onChange={onSort}>
              Situação
            </SortButton>
          </Box>
          {rows}
        </Paper>
      ) : (
        rows
      )}
      {(!nested || paged) && (
        <Stack
          direction="row"
          flexWrap="wrap"
          alignItems="center"
          justifyContent="space-between"
          gap={1}
          px={nested ? 1.5 : 0}
        >
          <Typography variant="body2" color="text.secondary" role="status">
            {total.toLocaleString("pt-BR")} {total === 1 ? "campanha" : "campanhas"}
          </Typography>
          {paged && (
            <Stack direction="row" alignItems="center" gap={1}>
              <Button disabled={page <= 1} onClick={() => onPage(page - 1)}>
                Anterior
              </Button>
              <Typography variant="body2">
                {page} de {Math.max(1, Math.ceil(total / perPage))}
              </Typography>
              <Button disabled={page * perPage >= total} onClick={() => onPage(page + 1)}>
                Próxima
              </Button>
            </Stack>
          )}
        </Stack>
      )}
    </Stack>
  );
}
