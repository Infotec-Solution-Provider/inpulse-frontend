"use client";

import {
  Alert, Autocomplete, Button, Checkbox, FormControlLabel, LinearProgress,
  MenuItem, Stack, TextField, Typography,
} from "@mui/material";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { crmError } from "@/lib/crm-marketing-form";
import instancesService, { type GeoMunicipality, type GeoStateOption } from "@/lib/services/instances.service";
import type { LocalityOrdering, LocalityOrderingCommand } from "@/lib/sdk-local/types/crm-marketing.types";
import { useCrmLeaveGuard } from "@/lib/ui-system/leave-guard";
import { CatalogOrderingPanel } from "./catalog-ordering";
import { useCrmMutation, useCrmSession } from "./shared";
import { VisualOrderList, type VisualOrderItem } from "./visual-order-list";

type Option = { id: string; name: string; uf?: string };
const keyOf = (city: GeoMunicipality): Option => ({ id: String(city.id), name: city.name, uf: city.uf });

export function LocalityOrderingPanel({ active, mark }: { active: boolean; mark: (key: string, dirty: boolean) => void }) {
  const { client, instance } = useCrmSession();
  const mutation = useCrmMutation();
  const [snapshot, setSnapshot] = useState<LocalityOrdering>();
  const [scope, setScope] = useState("states");
  const [draft, setDraft] = useState<string[]>();
  const [states, setStates] = useState<GeoStateOption[]>([]);
  const [cities, setCities] = useState<GeoMunicipality[]>([]);
  const [catalogError, setCatalogError] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [catalogRefresh, setCatalogRefresh] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [legacy, setLegacy] = useState<"states" | "cities">();
  const dirty = draft !== undefined;
  useCrmLeaveGuard(dirty, mutation.busy, mutation.gate);
  useEffect(() => {
    mark("localities", dirty || mutation.gate);
  }, [dirty, mark, mutation.gate]);

  useEffect(() => {
    if (!active || dirty || mutation.gate) return;
    let current = true;
    setLoading(true);
    setError("");
    client.localityOrdering().then((result) => {
      if (!current) return;
      setSnapshot(result);
      setConfirmed(false);
    }).catch((failure) => {
      if (current) setError(crmError(failure).message);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [client, refresh, active, dirty, mutation.gate]);

  useEffect(() => {
    if (!active) return;
    let current = true;
    setCatalogError(false);
    Promise.all([instancesService.getStates(), instancesService.getMunicipalities()]).then(([ufs, municipalities]) => {
      if (!current) return;
      setStates(ufs);
      setCities(municipalities);
    }).catch(() => { if (current) setCatalogError(true); });
    return () => { current = false; };
  }, [active, catalogRefresh]);

  const options = useMemo(() => scope === "states"
    ? states.map(({ code, name }): Option => ({ id: code, name }))
    : cities.filter(city => scope === "national" || city.uf === scope).map(keyOf),
  [states, cities, scope]);
  const named = useMemo(() => new Map(options.map(item => [item.id, item])), [options]);
  const savedIds = snapshot?.available ? snapshot.ranks.filter(rank => rank.scope === scope).map(rank => rank.locality) : [];
  const ids = draft ?? savedIds;
  const selected = new Set(ids);
  const list: VisualOrderItem[] = ids.map(id => ({ id, name: id, ...named.get(id), showId: false }));

  function change(next: string[]) {
    setDraft(next.length === savedIds.length && next.every((id, index) => id === savedIds[index]) ? undefined : next);
    setConfirmed(false);
  }

  async function apply(command: LocalityOrderingCommand) {
    const result = await mutation.write(() => client.localityOrdering(command));
    if (!result) return;
    setSnapshot(result.value);
    setDraft(undefined);
    setConfirmed(false);
    if (command.action === "prepare") {
      setCatalogRefresh(value => value + 1);
      mutation.setSuccess(result.value.active
        ? "Catálogo de municípios atualizado."
        : "Catálogo atualizado. Confira a comparação antes de ativar.");
    } else if (command.action === "save") {
      mutation.setSuccess("Prioridades salvas.");
    } else if (command.action === "activate") {
      mutation.setSuccess("Prioridade por localidades ativada.");
    }
  }

  const disabled = loading || mutation.busy || mutation.gate || Boolean(error);
  const reviewed = snapshot?.available && snapshot.review;
  const differences = reviewed && Boolean(reviewed.changed.length || reviewed.unmapped.length);
  return (
    <Stack gap={2}>
      {loading && <LinearProgress aria-label="Carregando localidades" />}
      {error && <Alert severity="error">{error}</Alert>}
      {mutation.error && <Alert severity="error">{mutation.error}</Alert>}
      {mutation.success && <Alert severity="success">{mutation.success}</Alert>}
      {snapshot && !snapshot.available && (
        <Alert severity="info">O banco desta empresa ainda precisa ser preparado para usar prioridades por localidades.</Alert>
      )}
      {snapshot?.available && !snapshot.active && (
        <Alert severity="info">A fila usa a configuração anterior até a ativação. A comparação aponta diferenças de peso em clientes ativos com agendamentos em aberto.</Alert>
      )}
      {catalogError && <Alert severity="warning" action={
        <Button size="small" onClick={() => setCatalogRefresh(value => value + 1)}>Tentar novamente</Button>
      }>O catálogo do IBGE está indisponível.</Alert>}
      {snapshot?.available && (
        <>
          {!snapshot.prepared ? (
            <Button variant="contained" sx={{ alignSelf: "flex-start" }} disabled={disabled}
              onClick={() => void apply({ action: "prepare", revision: snapshot.revision })}>
              Importar prioridades atuais
            </Button>
          ) : (
            <>
              <Typography variant="body2" color="text.secondary">
                Modo em uso na aba Critérios {snapshot.cityMode === "S" ? "· Ordem nacional" : "· Por UF"}.
                As localidades fora da lista seguem a prioridade padrão.
              </Typography>
              {snapshot.cityMode === "N" && (
                <Typography variant="body2" color="text.secondary">
                  Para agrupar as ligações por UF, coloque Ordem dos estados antes de Ordem das cidades na aba Critérios.
                </Typography>
              )}
              <TextField select label="Lista de prioridades" value={scope} disabled={disabled || dirty}
                onChange={event => setScope(event.target.value)} size="small" sx={{ maxWidth: 360 }}>
                <MenuItem value="states">Estados</MenuItem>
                <MenuItem value="national">Municípios · ordem nacional</MenuItem>
                {states.map(({ code, name }) => <MenuItem key={code} value={code}>Municípios · {name} ({code})</MenuItem>)}
              </TextField>
              <Autocomplete
                options={options.filter(option => !selected.has(option.id))}
                value={null}
                disabled={disabled || catalogError}
                getOptionKey={option => option.id}
                getOptionLabel={option => option.uf ? `${option.name} / ${option.uf}` : `${option.name} (${option.id})`}
                filterOptions={(values, { inputValue, getOptionLabel }) => {
                  const normalize = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
                  const search = normalize(inputValue);
                  return values.filter(value => normalize(getOptionLabel(value)).includes(search)).slice(0, 75);
                }}
                onChange={(_, option) => { if (option) change([...ids, option.id]); }}
                renderInput={params => <TextField {...params} size="small" label={scope === "states" ? "Adicionar estado" : "Adicionar município"} />}
              />
              {ids.length ? (
                <VisualOrderList key={scope} items={list} disabled={disabled}
                  onChange={items => change(items.map(item => String(item.id)))}
                  onRemove={id => change(ids.filter(item => item !== id))} />
              ) : <Typography color="text.secondary">Nenhuma localidade priorizada nesta lista.</Typography>}
              <Stack direction="row" gap={1} flexWrap="wrap">
                <Button variant="contained" disabled={disabled || !dirty}
                  onClick={() => void apply({ action: "save", revision: snapshot.revision, scope, ids })}>
                  Salvar prioridades
                </Button>
                {dirty && <Button disabled={mutation.busy} onClick={() => setDraft(undefined)}>Descartar mudanças</Button>}
                {!snapshot.active && (
                  <Button disabled={disabled || dirty}
                    onClick={() => void apply({ action: "review", revision: snapshot.revision })}>
                    Comparar com a ordem atual
                  </Button>
                )}
                <Button disabled={disabled || dirty}
                  onClick={() => void apply({ action: "prepare", revision: snapshot.revision })}>
                  Atualizar catálogo do IBGE
                </Button>
              </Stack>
              {reviewed && !dirty && (
                <Stack gap={1}>
                  <Alert severity={differences ? "warning" : "success"}>
                    {reviewed.changed.length
                      ? `${reviewed.changed.length > 20 ? "Mais de 20" : reviewed.changed.length} cliente(s) na fila com peso diferente.`
                      : "A comparação encontrou os mesmos pesos para os clientes na fila."}
                    {reviewed.unmapped.length > 0 && ` ${reviewed.unmapped.length > 20 ? "Mais de 20" : reviewed.unmapped.length} localidade(s) antigas com prioridade sem correspondência única no IBGE.`}
                  </Alert>
                  {reviewed.changed.slice(0, 20).map(({ id, city, state }) => (
                    <Typography key={id} variant="body2">Cliente {id} · {[city, state].filter(Boolean).join(" / ") || "Localidade ausente"}</Typography>
                  ))}
                  {reviewed.unmapped.slice(0, 20).map(({ city, state }, index) => (
                    <Typography key={index} variant="body2">{city} / {state}</Typography>
                  ))}
                  {differences && (
                    <FormControlLabel label="Revisei e aceito as diferenças na ordem da fila"
                      control={<Checkbox checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />} />
                  )}
                  <Button variant="contained" sx={{ alignSelf: "flex-start" }}
                    disabled={disabled || (differences && !confirmed)}
                    onClick={() => void apply({
                      action: "activate", revision: snapshot.revision, reviewRevision: reviewed.revision,
                      acceptDifferences: confirmed,
                    })}>
                    Ativar prioridade por localidades
                  </Button>
                </Stack>
              )}
            </>
          )}
        </>
      )}
      {(error || mutation.gate) && <Button sx={{ alignSelf: "flex-start" }} disabled={loading || mutation.busy}
        onClick={() => {
          if (dirty && !window.confirm("Descartar as mudanças locais e recarregar as prioridades?")) return;
          setDraft(undefined);
          mutation.reconcile();
          setRefresh(value => value + 1);
        }}>Recarregar prioridades</Button>}
      {snapshot && !snapshot.active && (
        <>
          <Stack direction="row" flexWrap="wrap" gap={1}>
            <Button component={Link} href={`/${instance}/crm-catalogs/states`}>Cadastro anterior de estados</Button>
            <Button component={Link} href={`/${instance}/crm-catalogs/cities`}>Cadastro anterior de cidades</Button>
            <Button onClick={() => setLegacy(legacy === "states" ? undefined : "states")}>Ordem anterior dos estados</Button>
            <Button onClick={() => setLegacy(legacy === "cities" ? undefined : "cities")}>Ordem anterior das cidades</Button>
          </Stack>
          {legacy && <CatalogOrderingPanel key={legacy} kind={legacy} active={active} />}
        </>
      )}
    </Stack>
  );
}
