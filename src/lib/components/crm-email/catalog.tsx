"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  LinearProgress,
  ListItemButton,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { Copy, FileText, Plus, Save, UsersRound } from "lucide-react";
import { validRecipientEmail } from "@/lib/email-recipients";
import { EmailClient, addresses, emailError } from "./client";
import { Attachments, EmailPreview, panel, RichEditor } from "./editor";
import {
  access,
  blankTemplate,
  changesFor,
  duplicate,
  fields,
  locations,
  personalize,
  profiles,
  samples,
  toggle,
  variableIssue,
  variableKeys,
} from "./model";
import type { EmailLocation, EmailTemplate, TemplateCatalog } from "./types";

const row = { direction: "row", gap: 1, alignItems: "center", flexWrap: "wrap" } as const;
type Update = (changes: Partial<EmailTemplate>) => void;
function Permissions({
  data,
  model,
  update,
}: {
  data: TemplateCatalog;
  model: EmailTemplate;
  update: Update;
}) {
  const [filter, setFilter] = useState("");
  const users = data.users.filter((person) =>
    (person.name + " " + person.id).toLocaleLowerCase().includes(filter.toLocaleLowerCase()),
  );
  const options = data.users.filter(
    (person) =>
      person.active && Object.hasOwn(profiles, person.profile) && person.profile !== "ADMIN",
  );
  return (
    <Stack gap={2}>
      <Typography variant="subtitle2">Permitir por setor ou perfil</Typography>
      <Typography variant="body2" color="text.secondary">
        O acesso acompanha automaticamente quem atender a pelo menos um dos critérios.
      </Typography>
      <Autocomplete
        multiple
        disableCloseOnSelect
        size="small"
        options={data.sectors.map((s) => s.id)}
        value={model.sectorIds}
        onChange={(_, sectorIds) => update({ sectorIds })}
        getOptionKey={(id) => id}
        getOptionLabel={(id) => data.sectors.find((s) => s.id === id)?.name || "Setor #" + id}
        renderInput={(params) => (
          <TextField {...params} label="Setores" placeholder="Buscar setor" />
        )}
        noOptionsText="Nenhum setor encontrado"
      />
      <Stack {...row}>
        {data.profiles.map((profile) => (
          <FormControlLabel
            key={profile}
            label={profiles[profile] || profile}
            control={
              <Checkbox
                size="small"
                checked={model.profiles.includes(profile)}
                onChange={() => update({ profiles: toggle(model.profiles, profile) })}
              />
            }
          />
        ))}
      </Stack>
      <Stack {...row} justifyContent="space-between">
        <Typography variant="subtitle2">Exceções individuais</Typography>
        <Chip
          size="small"
          icon={<UsersRound size={16} />}
          label={
            data.users.filter((person) => access(model, person).granted).length +
            " de " +
            data.users.length +
            " com permissão"
          }
        />
      </Stack>
      <Typography variant="body2" color="text.secondary">
        Permitir cria um vínculo direto também no Delphi. Bloquear suspende o uso só na web e
        preserva o vínculo. Herdar remove a liberação direta nos dois sistemas.
      </Typography>
      <TextField
        label="Buscar por nome ou código"
        size="small"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <Box sx={{ maxHeight: 330, overflowY: "auto" }}>
        {!users.length && <Typography variant="body2">Nenhum usuário encontrado.</Typography>}
        {users.map((person) => {
          const { reason, granted, direct, blocked, eligible } = access(model, person);
          return (
            <Stack
              key={person.id}
              {...row}
              sx={{ borderBottom: 1, borderColor: "divider", py: 1, px: 0.5 }}
              justifyContent="space-between"
            >
              <Box sx={{ flex: "1 1 200px", minWidth: 0, overflowWrap: "anywhere" }}>
                <Typography variant="body2" fontWeight={600}>
                  {person.name} · #{person.id}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {data.sectors.find((s) => s.id === person.sectorId)?.name || "Sem setor"} ·{" "}
                  {profiles[person.profile] || person.profile}
                </Typography>
                <Typography
                  variant="caption"
                  component="div"
                  color={granted ? "success.main" : blocked ? "error.main" : "text.secondary"}
                >
                  {reason}
                  {blocked && direct ? " · Mantém vínculo no Delphi" : ""}
                </Typography>
              </Box>
              <TextField
                select
                size="small"
                disabled={!person.active}
                sx={{ minWidth: 146 }}
                slotProps={{
                  select: { SelectDisplayProps: { "aria-label": "Acesso de " + person.name } },
                }}
                value={blocked ? "block" : direct ? "allow" : "inherit"}
                onChange={(e) => {
                  const value = e.target.value;
                  const without = (ids: number[]) => ids.filter((id) => id !== person.id);
                  update({
                    userIds:
                      value === "block"
                        ? model.userIds
                        : value === "allow"
                          ? [...without(model.userIds), person.id]
                          : without(model.userIds),
                    blockedIds:
                      value === "block"
                        ? [...without(model.blockedIds), person.id]
                        : without(model.blockedIds),
                  });
                }}
              >
                <MenuItem value="inherit">Herdar</MenuItem>
                <MenuItem disabled={!eligible} value="allow">
                  Permitir
                </MenuItem>
                <MenuItem value="block">Bloquear</MenuItem>
              </TextField>
            </Stack>
          );
        })}
      </Box>
      <Autocomplete
        multiple
        disableCloseOnSelect
        size="small"
        options={options.map((u) => u.id)}
        value={model.editorIds}
        onChange={(_, editorIds) => update({ editorIds })}
        getOptionKey={(id) => id}
        getOptionLabel={(id) => {
          const person = data.users.find((u) => u.id === id);
          return (
            (person?.name || "Usuário") + " #" + id + (person?.active === false ? " · Inativo" : "")
          );
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            label="Delegar edição do conteúdo"
            placeholder="Escolher editores"
            helperText="Os editores podem alterar o assunto e o corpo compartilhados. O acesso para envio é independente."
          />
        )}
        noOptionsText="Nenhum editor disponível"
      />
    </Stack>
  );
}

function Impact({
  before,
  after,
  data,
}: {
  before?: EmailTemplate;
  after: EmailTemplate;
  data: TemplateCatalog;
}) {
  const gained: string[] = [],
    lost: string[] = [];
  const usable = (template: EmailTemplate | undefined, person: TemplateCatalog["users"][number]) =>
    template?.active && template.locations.length && access(template, person).granted;
  for (const person of data.users) {
    const had = !!usable(before, person),
      has = !!usable(after, person);
    if (had !== has) (has ? gained : lost).push(person.name + " #" + person.id);
  }
  const removed = before?.userIds.filter((id) => !after.userIds.includes(id)) ?? [];
  const added = after.userIds.filter((id) => !before?.userIds.includes(id));
  return (
    <Stack gap={1.5}>
      {!!gained.length && (
        <Typography variant="body2">
          <b>Ganham acesso na web ({gained.length})</b>
          <br />
          {gained.join(", ")}
        </Typography>
      )}
      {!!lost.length && (
        <Typography variant="body2">
          <b>Perdem acesso na web ({lost.length})</b>
          <br />
          {lost.join(", ")}
        </Typography>
      )}
      {!!(added.length || removed.length) && (
        <Alert severity="warning">
          Os vínculos diretos também mudam no Delphi. {added.length} inclusão(ões) e{" "}
          {removed.length} remoção(ões).
        </Alert>
      )}
      <Typography variant="body2">
        {after.active && after.locations.length
          ? "Locais na web — " + after.locations.map((l) => locations[l]).join(", ")
          : "O modelo não estará disponível para uso na web."}
      </Typography>
      <Typography color="text.secondary" variant="body2">
        O bloqueio individual, os locais de uso e a desativação se aplicam somente à web.
      </Typography>
    </Stack>
  );
}

export function Catalog({
  client,
  onDirty,
}: {
  client: EmailClient;
  onDirty: (dirty: boolean) => void;
}) {
  const [data, setData] = useState<TemplateCatalog>();
  const [previous, setPrevious] = useState<EmailTemplate>();
  const [draft, setDraft] = useState<EmailTemplate>();
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false),
    [reading, setReading] = useState(false);
  const [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [cc, setCc] = useState(""),
    [bcc, setBcc] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const current = useRef<AbortController | null>(null);
  function edit(item: EmailTemplate) {
    setPrevious(item.id ? item : undefined);
    setDraft(item);
    setDirty(!item.id);
    setCc(item.cc.join(";"));
    setBcc(item.bcc.join(";"));
    setTab(0);
    setUncertain(false);
  }
  const load = useCallback(
    async (id?: number, refresh = true) => {
      current.current?.abort();
      const abort = (current.current = new AbortController());
      setBusy(true);
      setError("");
      try {
        const catalog = refresh ? await client.catalog(abort.signal) : undefined;
        if (abort.signal.aborted) return;
        if (catalog) setData(catalog);
        const selected = id || catalog?.templates[0]?.id;
        if (!selected) {
          setDraft(undefined);
          setPrevious(undefined);
          setDirty(false);
          return;
        }
        const item = await client.template(selected, abort.signal);
        if (!abort.signal.aborted) edit(item);
      } catch (err) {
        if (!abort.signal.aborted) setError(emailError(err));
      } finally {
        if (!abort.signal.aborted) setBusy(false);
      }
    },
    [client],
  );
  useEffect(() => {
    void load();
    return () => current.current?.abort();
  }, [load]);
  useEffect(() => {
    onDirty(dirty || busy || reading);
    return () => onDirty(false);
  }, [dirty, busy, reading, onDirty]);
  const admin = !!data?.admin;
  const update: Update = (changes) => {
    setNotice("");
    setError("");
    setDirty(true);
    setDraft((old) => old && { ...old, ...changes });
  };
  function leave() {
    if (dirty && !window.confirm("Descartar as alterações deste modelo?")) return false;
    setNotice("");
    setError("");
    return true;
  }
  function create(copy?: EmailTemplate) {
    if (!copy && !leave()) return;
    if (copy && dirty && !window.confirm("Usar o rascunho na cópia e sair do original sem salvar?"))
      return;
    edit(copy ? duplicate(copy) : blankTemplate());
    setNotice(copy ? "Cópia sem acessos ou editores. Confira o nome antes de salvar." : "");
    setError("");
  }
  function review() {
    if (!draft) return;
    if (!draft.description.trim() || draft.description.length > 50) {
      setTab(0);
      return setError("Informe o nome do modelo com até 50 caracteres.");
    }
    if (
      !draft.subject.trim() ||
      draft.subject.length > 60 ||
      (!draft.html.trim() && draft.html !== previous?.html)
    ) {
      setTab(0);
      return setError("Informe o assunto com até 60 caracteres e o corpo da mensagem.");
    }
    const problem = variableIssue(draft.html === previous?.html ? "" : draft.html, draft.subject);
    if (problem) {
      setTab(0);
      return setError(problem);
    }
    const { cc, bcc } = changesFor(draft, previous, admin);
    if (
      [cc, bcc].some(
        (a) => a && (a.join(";").length > 60 || a.some((val) => !validRecipientEmail(val))),
      )
    ) {
      setTab(1);
      return setError("Revise CC e CCO. Use endereços válidos e até 60 caracteres em cada campo.");
    }
    setConfirm(true);
  }
  async function save() {
    if (!draft || busy || uncertain) return;
    setBusy(true);
    setError("");
    setConfirm(false);
    try {
      const saved = await client.saveTemplate(changesFor(draft, previous, admin), previous);
      setNotice("Modelo salvo.");
      setDirty(false);
      setDraft(undefined);
      setPrevious(undefined);
      setFilter("");
      await load(saved.id);
    } catch (err) {
      const status = (err as { response?: { status: number } }).response?.status;
      if (!status || status >= 500) setUncertain(true);
      setError(emailError(err));
      setBusy(false);
    }
  }
  const list = data?.templates.filter((t) =>
    (t.description + " " + t.id).toLocaleLowerCase().includes(filter.toLocaleLowerCase()),
  );
  return (
    <Stack gap={1}>
      {busy && <LinearProgress aria-label="Atualizando modelos" />}
      {error && (
        <Alert
          severity="error"
          action={
            <Button disabled={busy} onClick={() => leave() && void load()}>
              Recarregar
            </Button>
          }
        >
          {error}
          {uncertain &&
            " A gravação não pôde ser confirmada. Confira o catálogo antes de tentar novamente."}
        </Alert>
      )}
      {notice && (
        <Alert severity="success" onClose={() => setNotice("")}>
          {notice}
        </Alert>
      )}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "minmax(0,1fr)", md: "minmax(215px, 26%) minmax(0,1fr)" },
          gap: 2,
          alignItems: "start",
        }}
      >
        <Stack gap={1.5} sx={{ ...panel, p: 1.5 }}>
          <Stack {...row} justifyContent="space-between">
            <Typography variant="subtitle1" fontWeight={600}>
              Modelos {data && "(" + data.templates.length + ")"}
            </Typography>
            {admin && (
              <Button
                size="small"
                variant="contained"
                startIcon={<Plus size={16} />}
                disabled={busy || reading}
                onClick={() => create()}
              >
                Novo modelo
              </Button>
            )}
          </Stack>
          <TextField
            size="small"
            label="Buscar modelo"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <Box sx={{ maxHeight: { xs: 164, md: "62vh" }, overflowY: "auto" }}>
            {list?.map((t) => (
              <ListItemButton
                key={t.id}
                selected={t.id === draft?.id}
                disabled={busy || reading}
                sx={{ p: 1.25, gap: 1, borderRadius: 1, alignItems: "flex-start" }}
                onClick={() => {
                  if (t.id !== draft?.id && leave()) void load(t.id, false);
                }}
              >
                <FileText size={17} style={{ flexShrink: 0, marginTop: 3 }} />
                <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                  <Typography variant="body2" fontWeight={600}>
                    {t.description}
                  </Typography>
                  <Typography
                    variant="caption"
                    color={t.active ? "text.secondary" : "warning.main"}
                  >
                    #{t.id} · {t.active ? "Ativo" : "Inativo na web"}
                  </Typography>
                </Box>
              </ListItemButton>
            ))}
            {!busy && list?.length === 0 && (
              <Typography variant="body2" color="text.secondary" p={1}>
                {admin || filter
                  ? "Nenhum modelo encontrado."
                  : "Nenhum modelo delegado para edição."}
              </Typography>
            )}
          </Box>
        </Stack>
        {draft && data ? (
          <Box component="fieldset" disabled={busy || reading} sx={{ ...panel, p: 0, m: 0 }}>
            <Stack {...row} justifyContent="space-between" p={2} pb={1}>
              <Typography variant="h6" sx={{ overflowWrap: "anywhere" }}>
                {draft.description || "Novo modelo"}
                {dirty ? " •" : ""}
              </Typography>
              <Stack {...row}>
                {admin && (
                  <Button
                    startIcon={<Copy size={16} />}
                    disabled={busy || reading}
                    onClick={() => create(draft)}
                  >
                    Duplicar
                  </Button>
                )}
                <Button
                  variant="contained"
                  startIcon={<Save size={16} />}
                  onClick={review}
                  disabled={busy || reading || !dirty || uncertain}
                >
                  Salvar modelo
                </Button>
              </Stack>
            </Stack>
            <Tabs
              value={tab}
              variant="scrollable"
              scrollButtons="auto"
              onChange={(_, v) => setTab(v)}
              sx={{ borderBottom: 1, borderColor: "divider", px: 1 }}
            >
              <Tab label="Conteúdo" value={0} />
              {admin && <Tab label="Uso e envio" value={1} />}
              {admin && <Tab label="Acessos" value={2} />}
              <Tab label="Prévia" value={3} />
            </Tabs>
            <Stack gap={2} sx={{ p: { xs: 1.5, sm: 2.5 } }}>
              {draft.compatibilityWarning && (
                <Alert severity="warning">
                  O original do Delphi tem formatação incompatível. Confira a prévia antes de
                  alterar o conteúdo.{admin && " Duplique para preservar o original."}
                </Alert>
              )}
              {(!!variableKeys(draft.subject).length ||
                variableKeys(draft.html).some((key) => !Object.hasOwn(fields, key))) && (
                <Alert severity="warning">
                  No Delphi, as variáveis do assunto e as variáveis personalizadas do corpo aparecem
                  como foram digitadas, sem substituição.
                </Alert>
              )}
              {draft.invalidCopies && (
                <Alert severity="warning">
                  O cadastro tem endereços de cópia inválidos.{" "}
                  {admin
                    ? "Revise CC e CCO em Uso e envio antes do uso individual."
                    : "Peça ao administrador que revise CC e CCO antes do uso individual."}
                </Alert>
              )}
              {!admin && (
                <Alert severity="info">
                  Você pode editar o assunto e o corpo deste modelo compartilhado.
                </Alert>
              )}
              {tab === 0 && (
                <>
                  {admin && (
                    <TextField
                      size="small"
                      label="Nome do modelo"
                      value={draft.description}
                      slotProps={{ htmlInput: { maxLength: 50 } }}
                      onChange={(e) => update({ description: e.target.value })}
                    />
                  )}
                  <TextField
                    size="small"
                    label="Assunto"
                    value={draft.subject}
                    slotProps={{ htmlInput: { maxLength: 60 } }}
                    onChange={(e) => update({ subject: e.target.value })}
                  />
                  <RichEditor
                    html={draft.html}
                    onChange={(html) => update({ html })}
                    disabled={busy}
                  />
                  <Attachments
                    items={draft.attachments}
                    onBusy={setReading}
                    onChange={admin ? (attachments) => update({ attachments }) : undefined}
                  />
                  <Typography variant="caption" color="text.secondary">
                    Assunto e mensagem são compartilhados com o Delphi. Os anexos ficam disponíveis
                    só na web.
                  </Typography>
                </>
              )}
              {tab === 1 && admin && (
                <>
                  <Typography variant="subtitle2">Onde usar este modelo</Typography>
                  <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
                    {(Object.keys(locations) as EmailLocation[]).map((key) => (
                      <FormControlLabel
                        key={key}
                        label={locations[key]}
                        control={
                          <Checkbox
                            checked={draft.locations.includes(key)}
                            onChange={() => update({ locations: toggle(draft.locations, key) })}
                          />
                        }
                      />
                    ))}
                  </Box>
                  {!draft.locations.length && (
                    <Alert severity="info">
                      Sem locais marcados, o modelo não aparece nos envios da web.
                    </Alert>
                  )}
                  <FormControlLabel
                    label="Permitir alterar assunto e corpo antes de enviar"
                    control={
                      <Switch
                        checked={draft.editable}
                        onChange={(_, editable) => update({ editable })}
                      />
                    }
                  />
                  <Typography variant="subtitle2">Cópias no envio individual</Typography>
                  <TextField
                    size="small"
                    label="CC · Editável pelo operador"
                    value={cc}
                    onChange={(e) => {
                      setCc(e.target.value);
                      update({ cc: addresses(e.target.value) });
                    }}
                  />
                  <TextField
                    size="small"
                    label="CCO · Fixo no modelo"
                    value={bcc}
                    onChange={(e) => {
                      setBcc(e.target.value);
                      update({ bcc: addresses(e.target.value) });
                    }}
                    helperText="Até 60 caracteres por campo. Use ponto e vírgula para separar os endereços. Campanhas não enviam cópias."
                  />
                  <FormControlLabel
                    label="Ativo na web"
                    control={
                      <Switch checked={draft.active} onChange={(_, active) => update({ active })} />
                    }
                  />
                  <Typography variant="body2" color="text.secondary">
                    Desativar preserva o acesso pelo Delphi e as configurações deste modelo.
                  </Typography>
                </>
              )}
              {tab === 2 && admin && <Permissions data={data} model={draft} update={update} />}
              {tab === 3 && (
                <>
                  <Typography variant="subtitle2">
                    {personalize(draft.subject, samples, false) || "Sem assunto"}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Prévia com dados fictícios de {samples.CONTATO_MAIL}
                  </Typography>
                  <EmailPreview html={personalize(draft.html, samples)} height={360} />
                  <Attachments items={draft.attachments} />
                </>
              )}
            </Stack>
            <Dialog open={confirm} fullWidth maxWidth="sm" onClose={() => setConfirm(false)}>
              <DialogTitle>Salvar {draft.description}?</DialogTitle>
              <DialogContent>
                <Stack gap={2}>
                  <Typography variant="body2">
                    O assunto e o conteúdo do modelo serão usados nas próximas mensagens da equipe.
                  </Typography>
                  {admin && <Impact before={previous} after={draft} data={data} />}
                  {draft.compatibilityWarning && previous?.html !== draft.html && (
                    <Alert severity="warning">
                      Esta edição substitui o HTML original pela versão compatível com a web.
                    </Alert>
                  )}
                </Stack>
              </DialogContent>
              <DialogActions>
                <Button onClick={() => setConfirm(false)}>Voltar</Button>
                <Button variant="contained" onClick={() => void save()}>
                  Confirmar alterações
                </Button>
              </DialogActions>
            </Dialog>
          </Box>
        ) : (
          !busy && (
            <Box sx={{ ...panel, p: 4, textAlign: "center" }}>
              <FileText size={28} />
              <Typography variant="subtitle1">
                {admin
                  ? "Crie seu primeiro modelo ou selecione um no catálogo."
                  : "Selecione um modelo para editar."}
              </Typography>
            </Box>
          )
        )}
      </Box>
    </Stack>
  );
}
