"use client";

import Add from "@mui/icons-material/Add";
import ArrowBack from "@mui/icons-material/ArrowBack";
import ArrowDownward from "@mui/icons-material/ArrowDownward";
import ArrowForward from "@mui/icons-material/ArrowForward";
import ArrowUpward from "@mui/icons-material/ArrowUpward";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import {
  Alert, Box, Button, Checkbox, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, IconButton, MenuItem, Stack, Tab, Tabs, TextField, Typography,
} from "@mui/material";
import { useState } from "react";
import { metaManagementService, type MetaFlowInputField, type MetaFlowInput } from "@/lib/services/meta-management.service";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { useMetaMutation } from "./meta-query";

const categories = {
  APPOINTMENT_BOOKING: "Agendamento",
  LEAD_GENERATION: "Captação de interessados",
  CONTACT_US: "Fale conosco",
  OTHER: "Outra",
};
const kinds = { text: "Texto", number: "Número", email: "E-mail", phone: "Telefone", textarea: "Texto longo" };
type Screen = MetaFlowInput["screens"][number];

const emptyField = (): MetaFlowInputField => ({ key: "", label: "", kind: "text", required: false });
const emptyScreen = (): Screen => ({ title: "", fields: [emptyField()] });

export function moveEntry<T>(items: T[], from: number, to: number) {
  if (from === to || to < 0 || to >= items.length || from < 0 || from >= items.length) return items;
  const next = items.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function flowError({ name, screens }: MetaFlowInput) {
  if (!name.trim() || name.trim().length > 100) return "Informe um nome para o formulário com até 100 caracteres.";
  if (screens.length < 1 || screens.length > 6) return "Use de uma a seis telas.";
  const keys = new Set<string>();
  for (const [i, screen] of screens.entries()) {
    if (!screen.title.trim() || screen.title.trim().length > 30) return `Informe um título com até 30 caracteres na tela ${i + 1}.`;
    if (screen.fields.length < 1 || screen.fields.length > 8) return `Use de um a oito campos na tela ${i + 1}.`;
    for (const [j, field] of screen.fields.entries()) {
      const label = `Tela ${i + 1}, campo ${j + 1}`;
      if (!field.label.trim() || field.label.trim().length > 20) return label + " precisa de um rótulo de até 20 caracteres.";
      if (!/^[a-z][a-z0-9_]{0,47}$/.test(field.key) || ["flow_token", "constructor", "prototype"].includes(field.key)) {
        return label + " precisa de uma chave válida. Comece com uma letra minúscula e use apenas letras minúsculas, números e sublinhados.";
      }
      if (keys.has(field.key)) return label + ` repete a chave “${field.key}”. Use uma chave única em todo o formulário.`;
      keys.add(field.key);
    }
  }
  return null;
}

function suggestKey(label: string) {
  return label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "_").replace(/^[^a-z]+|_+$/g, "").slice(0, 48);
}

function FlowPreview({ screens, selected, onSelect }: {
  screens: Screen[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  const current = screens[selected];
  const last = selected === screens.length - 1;
  return (
    <Stack spacing={1.25} sx={{ position: { md: "sticky" }, top: 0, alignSelf: "start", width: "100%" }}>
      <Typography variant="subtitle2">Prévia · tela {selected + 1} de {screens.length}</Typography>
      <Stack spacing={1.5} sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 2, bgcolor: "background.paper" }}>
        <Typography variant="subtitle1" fontWeight={600} sx={{ overflowWrap: "anywhere" }}>
          {current.title.trim() || "Título da tela"}
        </Typography>
        {current.fields.map((field, index) => (
          <TextField
            key={index}
            size="small"
            label={field.label.trim() || `Campo ${index + 1}`}
            required={field.required}
            multiline={field.kind === "textarea"}
            rows={field.kind === "textarea" ? 2 : undefined}
            placeholder={kinds[field.kind]}
            slotProps={{ input: { readOnly: true }, inputLabel: { shrink: true } }}
          />
        ))}
        <Stack direction="row" gap={1}>
          {selected > 0 && <Button size="small" onClick={() => onSelect(selected - 1)}>Voltar</Button>}
          <Button fullWidth size="small" variant="contained" disableElevation disabled={last} onClick={() => onSelect(selected + 1)}>
            {last ? "Enviar" : "Continuar"}
          </Button>
        </Stack>
      </Stack>
    </Stack>
  );
}

export function MetaFlowBuilder({ clientId, channelLabel, token, onClose, onPublished }: {
  clientId: number;
  channelLabel: string;
  token: string;
  onClose: () => void;
  onPublished: (name: string, id: string) => void;
}) {
  const [draft, setDraft] = useState<MetaFlowInput>({ name: "", category: "OTHER", screens: [emptyScreen()] });
  const [selected, setSelected] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  const { saving, error, setError, run } = useMetaMutation();
  const { screens } = draft;
  const current = screens[selected];
  const fields = current.fields;
  function changeScreen(patch: Partial<Screen>) {
    setDraft({ ...draft, screens: screens.map((screen, index) => index === selected ? { ...screen, ...patch } : screen) });
  }
  function changeField(index: number, patch: Partial<MetaFlowInputField>) {
    changeScreen({ fields: fields.map((field, i) => i === index ? { ...field, ...patch } : field) });
  }
  function moveScreen(next: number) {
    setDraft({ ...draft, screens: moveEntry(screens, selected, next) });
    setSelected(next);
  }
  function review() {
    const problem = flowError(draft);
    setError(problem ?? "");
    if (!problem) {
      setSelected(0);
      setReviewing(true);
    }
  }
  function publish() {
    if (!reviewing || saving || flowError(draft)) return;
    void run(signal => metaManagementService.publishFlow(clientId, draft, token, signal), result => {
      onPublished(draft.name.trim(), result.id);
    });
  }

  return (
    <CrmDialog open fullWidth maxWidth="md" aria-labelledby="flow-builder-title" onClose={saving ? undefined : onClose}>
      <DialogTitle id="flow-builder-title">{reviewing ? "Confirmar publicação na Meta" : "Novo formulário do WhatsApp"}</DialogTitle>
      <DialogContent dividers key={reviewing ? "review" : "editor"}>
        <Box sx={{ display: "grid", alignItems: "start", gridTemplateColumns: { xs: "minmax(0,1fr)", md: "minmax(0,1fr) 280px" }, gap: 2 }}>
          {reviewing ? (
            <Stack spacing={1.5} sx={{ overflowWrap: "anywhere" }}>
              <Alert severity="warning">
                A confirmação cria e publica este formulário na conta da Meta vinculada ao canal {channelLabel}.
                A publicação não envia mensagens aos clientes.
              </Alert>
              <Typography variant="subtitle1" fontWeight={600}>{draft.name} · {categories[draft.category]}</Typography>
              {screens.map((screen, i) => (
                <Box key={i}>
                  <Button size="small" onClick={() => setSelected(i)}>{i + 1}. {screen.title}</Button>
                  {screen.fields.map(field => (
                    <Typography key={field.key} variant="body2" sx={{ mb: 0.5 }}>
                      {field.label} · {kinds[field.kind]}{field.required && " · Obrigatório"} · <code>{field.key}</code>
                    </Typography>
                  ))}
                </Box>
              ))}
            </Stack>
          ) : (
            <Stack spacing={2} sx={{ minWidth: 0 }}>
              <Typography variant="body2" color="text.secondary">
                Crie até seis telas para a conta do canal {channelLabel}. Você poderá revisar o formulário antes de publicá-lo na Meta.
              </Typography>
              <Stack direction={{ xs: "column", sm: "row" }} gap={1.5}>
                <TextField label="Nome do formulário" size="small" required fullWidth value={draft.name}
                  slotProps={{ htmlInput: { maxLength: 100 } }} onChange={event => setDraft({ ...draft, name: event.target.value })} />
                <TextField label="Categoria do formulário" size="small" select fullWidth value={draft.category}
                  onChange={event => setDraft({ ...draft, category: event.target.value as MetaFlowInput["category"] })}>
                  {Object.entries(categories).map(([key, name]) => <MenuItem key={key} value={key}>{name}</MenuItem>)}
                </TextField>
              </Stack>
              <Tabs variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile aria-label="Telas do formulário"
                value={selected} onChange={(_, next) => setSelected(next)}>
                {screens.map((_, index) => <Tab key={index} label={`Tela ${index + 1}`} />)}
              </Tabs>
              <Stack direction="row" alignItems="center" flexWrap="wrap">
                <Button startIcon={<Add />} disabled={screens.length === 6} onClick={() => {
                  setDraft({ ...draft, screens: [...screens, emptyScreen()] });
                  setSelected(screens.length);
                }}>Adicionar tela</Button>
                <Box flexGrow={1} />
                <IconButton aria-label="Mover tela para a esquerda" size="small" disabled={selected === 0}
                  onClick={() => moveScreen(selected - 1)}><ArrowBack fontSize="small" /></IconButton>
                <IconButton aria-label="Mover tela para a direita" size="small" disabled={selected === screens.length - 1}
                  onClick={() => moveScreen(selected + 1)}><ArrowForward fontSize="small" /></IconButton>
                <IconButton aria-label="Remover tela" size="small" disabled={screens.length === 1} onClick={() => {
                  setDraft({ ...draft, screens: screens.filter((_, i) => i !== selected) });
                  setSelected(Math.max(0, selected - 1));
                }}><DeleteOutline fontSize="small" /></IconButton>
              </Stack>
              <TextField label="Título da tela" size="small" required value={current.title}
                slotProps={{ htmlInput: { maxLength: 30 } }} onChange={event => changeScreen({ title: event.target.value })} />
              <Typography variant="body2" color="text.secondary">
                O cliente vê o rótulo. A chave identifica a resposta em “Configurar respostas” e deve ser única no formulário.
              </Typography>
              {fields.map((field, index) => (
                <Stack key={index} spacing={1.5} sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1.5 }}>
                  <Stack direction="row" alignItems="center">
                    <Typography variant="subtitle2" flexGrow={1}>Campo {index + 1}</Typography>
                    <IconButton aria-label={`Subir campo ${index + 1}`} size="small" disabled={!index}
                      onClick={() => changeScreen({ fields: moveEntry(fields, index, index - 1) })}><ArrowUpward fontSize="small" /></IconButton>
                    <IconButton aria-label={`Descer campo ${index + 1}`} size="small" disabled={index === fields.length - 1}
                      onClick={() => changeScreen({ fields: moveEntry(fields, index, index + 1) })}><ArrowDownward fontSize="small" /></IconButton>
                    <IconButton aria-label={`Remover campo ${index + 1}`} size="small" disabled={fields.length === 1}
                      onClick={() => changeScreen({ fields: fields.filter((_, i) => i !== index) })}><DeleteOutline fontSize="small" /></IconButton>
                  </Stack>
                  <Stack direction={{ xs: "column", sm: "row" }} gap={1.5}>
                    <TextField label="Rótulo" required size="small" fullWidth value={field.label}
                      slotProps={{ htmlInput: { maxLength: 20 } }}
                      onChange={event => {
                        const label = event.target.value;
                        const key = field.key === suggestKey(field.label) ? suggestKey(label) : field.key;
                        changeField(index, { label, key });
                      }} />
                    <TextField label="Chave" required size="small" fullWidth value={field.key}
                      slotProps={{ htmlInput: { maxLength: 48 } }} onChange={event => changeField(index, { key: event.target.value })} />
                  </Stack>
                  <Stack direction={{ xs: "column", sm: "row" }} gap={1.5}>
                    <TextField label="Tipo de campo" size="small" select fullWidth value={field.kind}
                      onChange={event => changeField(index, { kind: event.target.value as MetaFlowInputField["kind"] })}>
                      {Object.entries(kinds).map(([key, label]) => <MenuItem key={key} value={key}>{label}</MenuItem>)}
                    </TextField>
                    <FormControlLabel label="Obrigatório" control={<Checkbox checked={field.required}
                      onChange={(_, required) => changeField(index, { required })} />} />
                  </Stack>
                </Stack>
              ))}
              <Button variant="outlined" startIcon={<Add />} disabled={fields.length === 8}
                onClick={() => changeScreen({ fields: [...fields, emptyField()] })}>Adicionar campo</Button>
            </Stack>
          )}
          <FlowPreview screens={screens} selected={selected} onSelect={setSelected} />
        </Box>
      </DialogContent>
      {error && <Alert severity="error">{error}</Alert>}
      <DialogActions>
        <Button disabled={saving} onClick={reviewing ? () => { setReviewing(false); setError(""); } : onClose}>
          {reviewing ? "Voltar à edição" : "Cancelar"}
        </Button>
        {reviewing
          ? <Button variant="contained" disableElevation disabled={saving || Boolean(error)} onClick={publish}>
              {saving ? "Publicando…" : "Criar e publicar na Meta"}
            </Button>
          : <Button variant="contained" disableElevation onClick={review}>Revisar formulário</Button>}
      </DialogActions>
    </CrmDialog>
  );
}
