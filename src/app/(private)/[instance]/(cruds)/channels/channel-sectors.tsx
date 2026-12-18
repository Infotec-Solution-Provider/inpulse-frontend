"use client";

import { useCallback, useContext, useEffect, useId, useState } from "react";
import { isAxiosError } from "axios";
import { Alert, Checkbox, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, TextField } from "@mui/material";
import { AuthContext } from "@/app/auth-context";
import { WhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { OperationalIconButton } from "@/lib/ui-system";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { Close, Groups, Save } from "@/lib/ui-system/crm-icons";

const defaultPath = "/api/whatsapp/channel-sector-access";
type Catalog = { sectors: Array<{ id: number; name: string }>; channels: Record<number, number[]> };
type SectorSelection = "all" | "none" | number;

function apiMessage(error: unknown, fallback: string) {
  const message = isAxiosError(error) && error.response?.data?.message;
  return typeof message === "string" ? message : fallback;
}

function useCatalog(enabled: boolean, path = defaultPath) {
  const { token } = useContext(AuthContext);
  const { wppApi } = useContext(WhatsappContext);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ token: typeof token; catalog: Catalog } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(() => setVersion(value => value + 1), []);
  useEffect(() => {
    setError(null);
    if (!enabled || !token) { setResult(null); return; }
    const request = new AbortController();
    void wppApi.current.ax.get<Catalog>(path, { signal: request.signal, headers: { Authorization: `Bearer ${token}` } })
      .then(({ data }) => { if (!request.signal.aborted) setResult({ token, catalog: data }); })
      .catch(reason => {
        if (!request.signal.aborted) {
          setResult(null);
          setError(apiMessage(reason, "Não foi possível consultar os setores."));
        }
      });
    return () => request.abort();
  }, [enabled, token, version, wppApi, path]);
  return { catalog: enabled && result?.token === token ? result?.catalog ?? null : null, refresh, error };
}

export function useChannelSectorFilter(enabled: boolean) {
  const { catalog, refresh, error } = useCatalog(enabled);
  const [selected, setSelected] = useState<SectorSelection>("all");
  const sectors = catalog?.sectors ?? [];
  return { sectors, selected, setSelected, refresh, error,
    includes(clientId: number) {
      if (!enabled || selected === "all") return true;
      const ids = catalog?.channels[clientId];
      return !!ids && (selected === "none" ? ids.length === 0 : ids.includes(selected));
    },
    sectorNames(clientId: number) {
      const ids = catalog?.channels[clientId];
      return ids ? sectors.filter(sector => ids.includes(sector.id)).map(sector => sector.name || `Setor #${sector.id}`) : null;
    }
  };
}

export function ChannelSectorFilter({ filter }: { filter: ReturnType<typeof useChannelSectorFilter> }) {
  return <TextField select size="small" label="Setor" value={filter.selected} sx={{ minWidth: 160, maxWidth: "100%" }}
    onChange={event => {
      const value = event.target.value;
      filter.setSelected(value === "all" || value === "none" ? value : Number(value));
    }}>
    <MenuItem value="all">Todos os setores</MenuItem>
    <MenuItem value="none">Sem setores</MenuItem>
    {filter.sectors.map(sector => <MenuItem key={sector.id} value={sector.id}>{sector.name || `Setor #${sector.id}`}</MenuItem>)}
  </TextField>;
}

export default function ChannelSectors({ clientId, channelName, onSaved, path = defaultPath }: { path?: string; clientId: number; channelName: string; onSaved: () => void }) {
  const { token } = useContext(AuthContext);
  const { wppApi } = useContext(WhatsappContext);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<number[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const { catalog, error } = useCatalog(open, path);
  const previous = catalog?.channels[clientId];
  const selected = draft ?? previous ?? [];
  const sectors = catalog?.sectors ?? [];
  const titleId = useId();
  const descriptionId = useId();
  const save = async () => {
    if (saving || !token || !previous || !draft) return;
    setSaving(true);
    setFailure(null);
    try {
      await wppApi.current.ax.put(`${path}/${clientId}`, { sectorIds: draft, expectedSectorIds: previous }, { headers: { Authorization: `Bearer ${token}` } });
      setOpen(false);
      onSaved();
    } catch (reason) {
      setFailure(apiMessage(reason, "Não foi possível salvar os setores."));
    } finally { setSaving(false); }
  };

  return <>
    <OperationalIconButton size="small" tone="transfer" label={`Editar setores de ${channelName}`} onClick={() => {
      setDraft(null); setFailure(null); setOpen(true);
    }}><Groups /></OperationalIconButton>
    <CrmDialog open={open} fullWidth maxWidth="xs" aria-labelledby={titleId} aria-describedby={descriptionId}
      onClose={() => { if (!saving) setOpen(false); }}>
      <DialogTitle id={titleId}>Setores de {channelName}</DialogTitle>
      <DialogContent>
        <p id={descriptionId}>Escolha quais setores podem ver e usar o canal. Sem setores, apenas administradores têm acesso à gestão do canal.</p>
        {(failure || error) && <Alert severity="error">{failure || error}</Alert>}
        {!catalog && !error && <span role="status">Carregando setores…</span>}
        {catalog && !previous && <Alert severity="warning">O canal não está disponível.</Alert>}
        {previous && !sectors.length && <span>Nenhum setor cadastrado.</span>}
        {previous && sectors.length > 0 && <Stack>
          <FormControlLabel label="Todos os setores" control={<Checkbox disabled={saving} checked={selected.length === sectors.length}
            indeterminate={selected.length > 0 && selected.length < sectors.length}
            onChange={(_, checked) => setDraft(checked ? sectors.map(sector => sector.id) : [])} />} />
          {sectors.map(sector => <FormControlLabel key={sector.id} label={sector.name || `Setor #${sector.id}`}
            control={<Checkbox disabled={saving} checked={selected.includes(sector.id)} onChange={(_, checked) =>
              setDraft(checked ? [...selected, sector.id] : selected.filter(id => id !== sector.id))} />} />)}
        </Stack>}
      </DialogContent>
      <DialogActions>
        <OperationalIconButton label="Cancelar" tone="info" disabled={saving} onClick={() => setOpen(false)}><Close /></OperationalIconButton>
        <OperationalIconButton label="Salvar setores" tone="success" disabled={saving || !draft || !previous} onClick={() => void save()}><Save /></OperationalIconButton>
      </DialogActions>
    </CrmDialog>
  </>;
}
