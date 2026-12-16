"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogTitle, FormControlLabel, MenuItem, Paper, Stack, TextField, Typography,
} from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { CrmPage } from "@/lib/ui-system";
import {
  UserGoalsClient, userGoalsEnabled, type GoalDraft, type GoalIndicator, type GoalOptions,
  type GoalVersion, type LegacyGoal, type Person, type UserGoal,
} from "@/lib/services/user-goals.service";

const errorMessage = (error: unknown) => error instanceof Error ? error.message : "O cadastro de metas está indisponível.";
const dateLabel = (date: string) => date.split("-").reverse().join("/");
const instantLabel = (date: string, timeZone: string) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone }).format(new Date(date));
function valueLabel(value: number | null, indicator?: GoalIndicator) {
  if (value === null) return "Sem amostra";
  if (indicator?.unit === "BRL") return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return [value.toLocaleString("pt-BR", { maximumFractionDigits: 2 }), indicator?.unit].filter(Boolean).join(" ");
}

function Progress({ version, indicator }: { version: GoalVersion; indicator: GoalIndicator | undefined }) {
  const reading = version.evaluation;
  if (!reading) return <Typography color="text.secondary">Aguardando apuração</Typography>;
  if (reading.state === "scheduled") return <Typography color="text.secondary">Período futuro</Typography>;
  if (reading.state === "unavailable") return (
    <Stack spacing={0.5}>
      <Typography color="warning.main">Indisponível</Typography>
      <Typography variant="body2">{reading.reason}</Typography>
      {reading.lastValid?.total && reading.lastValid.through && (
        <Typography variant="caption">Última leitura válida em {instantLabel(reading.lastValid.through, version.timeZone)} · {valueLabel(reading.lastValid.total.value, indicator)}</Typography>
      )}
    </Stack>
  );
  return (
    <Stack spacing={0.75}>
      <Typography variant="h6">{valueLabel(reading.total?.value ?? null, indicator)}</Typography>
      {reading.through && <Typography variant="caption">Apurado até {instantLabel(reading.through, version.timeZone)}</Typography>}
      {reading.firstMetAt && <Typography variant="caption">Primeiro atingimento registrado em {instantLabel(reading.firstMetAt, version.timeZone)}</Typography>}
      {version.kind === "collective" && reading.participants?.map((person) => (
        <Typography variant="body2" key={person.id}>
          {version.participants.find(({ id }) => id === person.id)?.name ?? `Usuário #${person.id}`}
          {" · "}{valueLabel(person.value, indicator)}
          {indicator?.aggregation === "average" && ` · ${person.samples} amostra(s)`}
        </Typography>
      ))}
      {version.kind === "collective" && indicator?.aggregation === "distinct" && (
        <Typography variant="caption">Cada cliente conta uma vez no total da equipe.</Typography>
      )}
    </Stack>
  );
}

function GoalEditor({ goal, client, options, close, saved }: {
  goal: UserGoal | null; client: UserGoalsClient; options: GoalOptions; close: () => void; saved: () => void;
}) {
  const [kind, setKind] = useState<GoalDraft["kind"]>(goal?.kind ?? "individual");
  const [indicator, setIndicator] = useState(goal?.indicator ?? "");
  const [target, setTarget] = useState(goal?.target.toString() ?? "");
  const [startOn, setStartOn] = useState(goal?.startOn ?? "");
  const [endOn, setEndOn] = useState(goal?.endOn ?? "");
  const [visible, setVisible] = useState(goal?.visible ?? false);
  const [selected, setSelected] = useState<Person[]>(goal?.participants ?? []);
  const [search, setSearch] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const [cursor, setCursor] = useState(0);
  const [next, setNext] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [directoryError, setDirectoryError] = useState("");
  const receipt = useRef<{ key: string; id: string } | null>(null);
  const individualEdit = goal?.kind === "individual";

  useEffect(() => {
    if (individualEdit || !options.canSelectParticipants) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setDirectoryError("");
      void client.people(search, cursor, controller.signal).then((page) => {
        setPeople(page.items);
        setNext(page.next);
      }).catch((error: unknown) => { if (!controller.signal.aborted) setDirectoryError(errorMessage(error)); });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [client, search, cursor, individualEdit, options.canSelectParticipants]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const numeric = Number(target.replace(",", "."));
    if (!indicator || !target.trim() || !Number.isFinite(numeric) || numeric < 0 || !startOn || !endOn || startOn > endOn || selected.length === 0) {
      setError("Preencha o indicador, o alvo, o período e pelo menos um participante.");
      return;
    }
    const draft = { kind, indicator, target: numeric, startOn, endOn, visible, participantIds: selected.map(({ id }) => id) };
    setBusy(true);
    setError("");
    try {
      if (goal) await client.update(goal.id, goal.version, { action: "edit", draft });
      else {
        const key = JSON.stringify(draft);
        if (receipt.current?.key !== key) receipt.current = { key, id: crypto.randomUUID() };
        await client.create(draft, receipt.current.id);
      }
      saved();
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={busy ? undefined : close}>
      <Box component="form" onSubmit={submit}>
        <DialogTitle>{goal ? "Editar meta" : "Criar metas"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField select label="Tipo de meta" value={kind} disabled={Boolean(goal)} onChange={(event) => setKind(event.target.value as GoalDraft["kind"])}>
              <MenuItem value="individual">Individual por participante</MenuItem>
              <MenuItem value="collective">Coletiva com alvo compartilhado</MenuItem>
            </TextField>
            <TextField select required label="Indicador" value={indicator} onChange={(event) => setIndicator(event.target.value)}>
              {Object.entries(options.indicators).map(([key, item]) => <MenuItem key={key} value={key}>{item.label}</MenuItem>)}
            </TextField>
            <TextField required label="Valor-alvo" value={target} slotProps={{ htmlInput: { inputMode: "decimal" } }} onChange={(event) => setTarget(event.target.value)} />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField fullWidth required type="date" label="Início" slotProps={{ inputLabel: { shrink: true } }} value={startOn} onChange={(event) => setStartOn(event.target.value)} />
              <TextField fullWidth required type="date" label="Fim" slotProps={{ inputLabel: { shrink: true } }} value={endOn} onChange={(event) => setEndOn(event.target.value)} />
            </Stack>
            <FormControlLabel control={<Checkbox checked={visible} onChange={(_, checked) => setVisible(checked)} />} label="Visível aos participantes" />
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
              {selected.map((person) => <Chip key={person.id} label={person.name} onDelete={individualEdit ? undefined : () => setSelected((items) => items.filter(({ id }) => id !== person.id))} />)}
            </Stack>
            {!individualEdit && options.canSelectParticipants && (
              <>
                <TextField label="Buscar participantes da equipe" value={search} onChange={(event) => { setSearch(event.target.value); setCursor(0); setPeople([]); setNext(null); }} />
                {directoryError && <Alert severity="warning">{directoryError}</Alert>}
                <Box sx={{ maxHeight: 210, overflow: "auto" }}>
                  {people.map((person) => <FormControlLabel sx={{ display: "flex" }} key={person.id}
                    label={person.name} control={<Checkbox checked={selected.some(({ id }) => id === person.id)} onChange={(_, checked) => {
                      setSelected((items) => checked ? [...items, person] : items.filter(({ id }) => id !== person.id));
                    }} />} />)}
                </Box>
                {(cursor > 0 || next !== null) && <Stack direction="row">
                  <Button disabled={cursor === 0} onClick={() => setCursor(0)}>Primeira página</Button>
                  <Button disabled={next === null} onClick={() => next !== null && setCursor(next)}>Próxima página</Button>
                </Stack>}
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={close}>Voltar</Button>
          <Button disabled={busy} type="submit" variant="contained">{busy ? "Salvando…" : "Salvar"}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function GoalHistory({ goal, client, indicator, close }: {
  goal: UserGoal; client: UserGoalsClient; indicator: (key: string) => GoalIndicator | undefined; close: () => void;
}) {
  const [versions, setVersions] = useState<GoalVersion[]>([]);
  const [before, setBefore] = useState<number>();
  const [next, setNext] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    setStatus("Carregando…");
    void client.history(goal.id, before, abort.signal).then((page) => {
      setVersions((items) => before ? [...items, ...page.items] : page.items);
      setNext(page.next);
      setStatus("");
    }).catch((error: unknown) => { if (!abort.signal.aborted) setStatus(errorMessage(error)); });
    return () => abort.abort();
  }, [goal.id, client, before]);
  const actions: Record<string, string> = { create: "Criação", edit: "Edição", close: "Encerramento", cancel: "Cancelamento" };
  return (
    <Dialog open fullWidth maxWidth="sm" onClose={close}>
      <DialogTitle>Histórico da meta</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {status && <Typography role="status">{status}</Typography>}
          {versions.map((version) => <Paper key={version.version} variant="outlined" sx={{ p: 2 }}>
            <Typography fontWeight={700}>{actions[version.action ?? ""] ?? "Revisão"} · versão {version.version}</Typography>
            <Typography variant="body2">{indicator(version.indicator)?.label} · alvo {valueLabel(version.target, indicator(version.indicator))}</Typography>
            <Typography variant="body2">{dateLabel(version.startOn)} a {dateLabel(version.endOn)} · {version.visible ? "Visível aos participantes" : "Oculta dos participantes"}</Typography>
            <Typography variant="body2">{instantLabel(version.createdAt, version.timeZone)} · {version.participants.map(({ name }) => name).join(", ")}</Typography>
            {version.reason && <Typography variant="body2">{version.reason}</Typography>}
            <Progress version={version} indicator={indicator(version.indicator)} />
          </Paper>)}
          {next !== null && <Button onClick={() => setBefore(next)}>Mais revisões</Button>}
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={close}>Fechar</Button></DialogActions>
    </Dialog>
  );
}

function LegacyArchive({ client, close }: { client: UserGoalsClient; close: () => void }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [person, setPerson] = useState(0);
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<LegacyGoal[]>([]);
  const [page, setPage] = useState(0);
  const [next, setNext] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(() => void client.people(search, 0, abort.signal, true)
      .then((result) => setPeople(result.items))
      .catch((error: unknown) => { if (!abort.signal.aborted) setStatus(errorMessage(error)); }), 250);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [client, search]);
  useEffect(() => {
    if (!person) return;
    const abort = new AbortController();
    setStatus("Carregando…");
    void client.legacy(person, page, abort.signal).then((result) => {
      setItems(result.items);
      setNext(result.next);
      setStatus(result.items.length === 0 ? "Nenhum registro copiado para este usuário." : "");
    }).catch((error: unknown) => { if (!abort.signal.aborted) setStatus(errorMessage(error)); });
    return () => abort.abort();
  }, [client, person, page]);
  return <Dialog open onClose={close} fullWidth maxWidth="sm">
    <DialogTitle>Metas copiadas do legado</DialogTitle>
    <DialogContent>
      <Stack spacing={2} sx={{ pt: 1 }}>
        <TextField label="Buscar usuário" value={search} onChange={(event) => setSearch(event.target.value)} />
        <TextField select label="Usuário" value={person} onChange={(event) => { setItems([]); setPage(0); setPerson(Number(event.target.value)); }}>
          <MenuItem value={0}>Selecione</MenuItem>
          {people.map(({ id, name }) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
        </TextField>
        {status && <Typography role="status">{status}</Typography>}
        {items.map((item) => <Paper variant="outlined" key={item.sourceId} sx={{ p: 1.5 }}>
          <Typography>{String(item.month).padStart(2, "0")}/{item.year} · {item.target === null ? "Sem valor cadastrado" : Number(item.target).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</Typography>
          <Typography variant="caption">Registro de origem {item.sourceId}</Typography>
        </Paper>)}
        {next !== null && <Button onClick={() => setPage(next)}>Próxima página</Button>}
      </Stack>
    </DialogContent>
    <DialogActions><Button onClick={close}>Fechar</Button></DialogActions>
  </Dialog>;
}

export function UserGoalsScreen({ mode, title }: { mode: "manage" | "mine" | "report"; title: string }) {
  const { token, instance, user } = useAuthContext();
  if (!token || !user) return <CircularProgress size={22} aria-label="Carregando sessão" />;
  if (!userGoalsEnabled(instance)) return <Alert severity="info">Metas de usuários ainda indisponíveis para esta empresa.</Alert>;
  return <ActiveUserGoals key={`${instance}:${user.CODIGO}:${mode}`} token={token} instance={instance} mode={mode} title={title} />;
}

function ActiveUserGoals({ token, instance, mode, title }: {
  token: string; instance: string; mode: "manage" | "mine" | "report"; title: string;
}) {
  const client = useMemo(() => new UserGoalsClient(token, instance), [token, instance]);
  const [options, setOptions] = useState<GoalOptions>();
  const [goals, setGoals] = useState<UserGoal[]>([]);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [filter, setFilter] = useState({ first: "", last: "", mine: mode === "mine" });
  const [cursor, setCursor] = useState("");
  const [next, setNext] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reason, setReason] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [dialog, setDialog] = useState<
    { mode: "edit"; goal: UserGoal | null } | { mode: "history" | "close" | "cancel"; goal: UserGoal } | { mode: "legacy" } | null
  >(null);
  const visibleOption = (key: string) => options?.indicators[key];

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError("");
    void Promise.all([client.options(abort.signal), client.goals({ ...filter, after: cursor }, abort.signal)])
      .then(([config, page]) => {
        setOptions(config);
        setGoals(page.items);
        setNext(page.next);
      }).catch((error: unknown) => { if (!abort.signal.aborted) { setGoals([]); setError(errorMessage(error)); } })
      .finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [client, filter, cursor, revision]);

  function refresh() { setDialog(null); setRevision((value) => value + 1); }
  async function finish() {
    if (dialog?.mode !== "close" && dialog?.mode !== "cancel") return;
    setSaving(true);
    setDialogError("");
    try { await client.update(dialog.goal.id, dialog.goal.version, { action: dialog.mode, reason: reason.trim() }); refresh(); }
    catch (error) { setDialogError(errorMessage(error)); }
    finally { setSaving(false); }
  }

  return (
    <CrmPage title={title} actions={
      <Stack direction="row" spacing={1}>
        {mode === "manage" && options?.canReadLegacy && <Button onClick={() => setDialog({ mode: "legacy" })}>Metas legadas</Button>}
        {mode === "manage" && options?.canSelectParticipants && <Button variant="contained" onClick={() => setDialog({ mode: "edit", goal: null })}>Criar meta</Button>}
        {mode === "report" && options?.canManage && <Button component={Link} href={`/${instance}/users/goals`}>Gerenciar metas</Button>}
      </Stack>
    }>
      <Stack spacing={2}>
        <Stack component="form" direction={{ xs: "column", sm: "row" }} spacing={1} onSubmit={(event) => {
          event.preventDefault();
          if (first && last && first > last) { setError("A data final deve ser igual ou posterior à inicial."); return; }
          setCursor("");
          setFilter({ first, last, mine: mode === "mine" });
        }}>
          <TextField type="date" label="De" size="small" slotProps={{ inputLabel: { shrink: true } }} value={first} onChange={(event) => setFirst(event.target.value)} />
          <TextField type="date" label="Até" size="small" slotProps={{ inputLabel: { shrink: true } }} value={last} onChange={(event) => setLast(event.target.value)} />
          <Button type="submit" variant="outlined">Filtrar</Button>
          <Button onClick={refresh}>Atualizar</Button>
        </Stack>
        {error && <Alert severity="error">{error}</Alert>}
        {loading && <CircularProgress size={22} aria-label="Carregando metas" />}
        {!loading && !error && goals.length === 0 && <Typography color="text.secondary">Nenhuma meta no período selecionado.</Typography>}
        {!loading && goals.map((goal) => <Paper key={goal.id} variant="outlined" sx={{ p: 2 }}>
          <Stack direction={{ xs: "column", md: "row" }} spacing={2} justifyContent="space-between">
            <Stack spacing={0.5}>
              <Typography fontWeight={700}>{visibleOption(goal.indicator)?.label}</Typography>
              <Typography variant="body2">{dateLabel(goal.startOn)} a {dateLabel(goal.endOn)} · {goal.kind === "collective" ? `Coletiva · ${goal.participantCount} participantes` : `Individual · ${goal.participants[0]?.name}`}</Typography>
              <Typography variant="body2">Alvo de {valueLabel(goal.target, visibleOption(goal.indicator))} ou {visibleOption(goal.indicator)?.direction === "lower" ? "menos" : "mais"}</Typography>
              {goal.canManage && <Typography variant="caption">{goal.visible ? "Visível aos participantes" : "Oculta dos participantes"}</Typography>}
              <Stack direction="row" spacing={1}>
                <Chip size="small" label={goal.status === "cancelled" ? "Cancelada" : goal.status === "closed" ? "Encerrada" : "Em acompanhamento"} />
                {goal.status !== "cancelled" && goal.evaluation?.met && <Chip color="success" size="small" label="Atingida" />}
              </Stack>
            </Stack>
            <Progress version={goal} indicator={visibleOption(goal.indicator)} />
            {goal.canManage && mode === "manage" && <Stack direction="row" flexWrap="wrap" alignItems="start">
              <Button onClick={() => setDialog({ mode: "history", goal })}>Histórico</Button>
              {goal.status === "open" && <>
                <Button onClick={() => setDialog({ mode: "edit", goal })}>Editar</Button>
                <Button onClick={() => { setReason(""); setDialogError(""); setDialog({ mode: "close", goal }); }}>Encerrar</Button>
                <Button color="error" onClick={() => { setReason(""); setDialogError(""); setDialog({ mode: "cancel", goal }); }}>Cancelar</Button>
              </>}
            </Stack>}
          </Stack>
        </Paper>)}
        {(cursor || next) && <Stack direction="row" spacing={1}>
          <Button disabled={!cursor || loading} onClick={() => setCursor("")}>Primeira página</Button>
          <Button disabled={!next || loading} onClick={() => next && setCursor(next)}>Próxima página</Button>
        </Stack>}
      </Stack>
      {dialog?.mode === "edit" && options && <GoalEditor key={dialog.goal?.id ?? "new"} goal={dialog.goal} client={client} options={options} close={() => setDialog(null)} saved={refresh} />}
      {dialog?.mode === "history" && <GoalHistory goal={dialog.goal} indicator={visibleOption} client={client} close={() => setDialog(null)} />}
      {dialog?.mode === "legacy" && <LegacyArchive client={client} close={() => setDialog(null)} />}
      {(dialog?.mode === "close" || dialog?.mode === "cancel") && <Dialog open fullWidth maxWidth="xs" onClose={saving ? undefined : () => setDialog(null)}>
        <DialogTitle>{dialog.mode === "cancel" ? "Cancelar meta" : "Encerrar meta"}</DialogTitle>
        <DialogContent>
          {dialogError && <Alert severity="error">{dialogError}</Alert>}
          <TextField fullWidth multiline label={dialog.mode === "cancel" ? "Justificativa" : "Razão do encerramento (opcional)"} value={reason} sx={{ mt: 1 }}
            slotProps={{ htmlInput: { maxLength: 500 } }} onChange={(event) => setReason(event.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setDialog(null)}>Voltar</Button>
          <Button variant="contained" color={dialog.mode === "cancel" ? "error" : "primary"} disabled={saving || (dialog.mode === "cancel" && !reason.trim())} onClick={() => void finish()}>Confirmar</Button>
        </DialogActions>
      </Dialog>}
    </CrmPage>
  );
}
