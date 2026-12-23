"use client";

import ArchiveOutlined from "@mui/icons-material/ArchiveOutlined";
import ViewCarouselOutlined from "@mui/icons-material/ViewCarouselOutlined";
import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import {
  Alert,
  Box,
  Button,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  Menu,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { type FormEvent, type MouseEvent, useCallback, useRef, useState } from "react";
import WhatsAppMessageText from "@/lib/components/whatsapp-message-text";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { metaManagementService, type MetaTemplate, type MetaTemplateView } from "@/lib/services/meta-management.service";
import {
  templateVariableLabel,
  templateVariableOptions,
  type TemplateVariableSource,
} from "@/lib/utils/message-variables";
import { templateCategory, templateStatus, templateStatusOptions } from "./meta-display";
import { useMetaMutation, useMetaQuery } from "./meta-query";
import { TemplateActionDialog, TemplateActions, TemplateStatus, type TemplateSelection } from "./meta-template-actions";
import { TemplateButtonEditor, TemplateButtonPreview } from "./meta-template-buttons";
import { blankCard, TemplateCarouselEditor, TemplateCarouselPreview } from "./meta-template-carousel";
import { TemplateRepliesDialog } from "./meta-template-replies";
import { MetaFlowBuilder } from "./meta-flow-builder";
import {
  getTemplateParameters,
  insertTemplateVariable,
  metaLanguagePattern,
  removeTemplateVariable,
  templateBodyLimit,
  templateNameLimit,
  templatePayload,
  templatePreview,
  updateTemplateBody,
  updateTemplateVariableSource,
  type TemplateDraft,
} from "./template-form";

const noFilters = { status: "", language: "" };
const firstPage = [undefined];

export function MetaTemplates({ clientId, channelLabel, token, allowCreate, allowRemoteActions }: {
  clientId: number;
  channelLabel: string;
  token: string;
  allowCreate: boolean;
  allowRemoteActions: boolean;
}) {
  const [view, setView] = useState<MetaTemplateView>("active");
  const [selection, setSelection] = useState<TemplateSelection | null>(null);
  const [replies, setReplies] = useState<MetaTemplate | null>(null);
  const [result, setResult] = useState("");
  const [filterInputs, setFilterInputs] = useState(noFilters);
  const [filters, setFilters] = useState(noFilters);
  const [filterError, setFilterError] = useState("");
  const [pages, setPages] = useState<(string | undefined)[]>(firstPage);
  const [selectedTemplate, setSelectedTemplate] = useState<MetaTemplate | null>(null);
  const [creating, setCreating] = useState(false);
  const [building, setBuilding] = useState(false);
  const [created, setCreated] = useState<MetaTemplate | null>(null);
  const after = pages.at(-1);
  const load = useCallback(
    (signal: AbortSignal) => metaManagementService.listTemplates(clientId, {
      view,
      after,
      status: filters.status || undefined,
      language: filters.language || undefined,
    }, signal),
    [clientId, view, after, filters],
  );
  const { state, reload } = useMetaQuery(load);

  function changeView(next: MetaTemplateView | null) {
    if (!next || next === view) return;
    setView(next);
    setPages(firstPage);
    setFilterInputs({ ...filters, status: "" });
    setFilters({ ...filters, status: "" });
    setFilterError("");
    setResult("");
    setCreated(null);
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const language = filterInputs.language.trim();
    if (language && !metaLanguagePattern.test(language)) {
      setFilterError("Use um código de idioma como pt_BR.");
      return;
    }
    setFilterError("");
    setPages(firstPage);
    setFilters({ ...filterInputs, language });
  }

  function refresh() {
    setPages(firstPage);
    reload();
  }

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: "column", md: "row" }} gap={1.5} alignItems={{ md: "center" }}>
        <ToggleButtonGroup
          size="small"
          color="primary"
          aria-label="Exibição de templates"
          exclusive
          value={view}
          onChange={(_, next) => changeView(next)}
          sx={{ flexShrink: 0, "& .MuiToggleButton-root": { px: 2, textTransform: "none", gap: 0.75 } }}
        >
          <ToggleButton value="active">Ativos</ToggleButton>
          <ToggleButton value="archived"><ArchiveOutlined fontSize="small" /> Arquivados</ToggleButton>
        </ToggleButtonGroup>
        <Typography variant="body2" color="text.secondary">
          {view === "active"
            ? "Os templates são compartilhados por todos os números da mesma conta do WhatsApp Business."
            : "Arquivar no in.pulse oculta a versão nas novas seleções. Arquivar na Meta bloqueia o envio e leva à exclusão definitiva após 28 dias."}
        </Typography>
      </Stack>
      {result && <Alert severity="success" role="status" onClose={() => setResult("")}>{result}</Alert>}
      {created && (
        <Alert severity={created.variableSourcesSaved === false ? "warning" : "success"} onClose={() => setCreated(null)} role="status">
          Template {created.name} enviado à Meta. Status atual: {templateStatus(created.status)}.
          {created.variableSourcesSaved === false && " As opções de preenchimento precisarão ser escolhidas no envio."}
        </Alert>
      )}
      <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" gap={2} flexWrap="wrap">
        <Stack component="form" onSubmit={applyFilters} direction={{ xs: "column", sm: "row" }} gap={1}>
          <TextField
            size="small"
            select
            label="Status"
            sx={{ minWidth: 148 }}
            value={filterInputs.status || "all"}
            onChange={(event) => setFilterInputs({ ...filterInputs, status: event.target.value === "all" ? "" : event.target.value })}
          >
            <MenuItem value="all">Todos</MenuItem>
            {view === "archived" && <MenuItem value="ARCHIVED">{templateStatus("ARCHIVED")}</MenuItem>}
            {templateStatusOptions.map((status) => (
              <MenuItem key={status} value={status}>{templateStatus(status)}</MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            label="Idioma"
            placeholder="pt_BR"
            value={filterInputs.language}
            error={Boolean(filterError)}
            helperText={filterError || undefined}
            onChange={(event) => setFilterInputs({ ...filterInputs, language: event.target.value })}
          />
          <Button type="submit" variant="outlined">Filtrar</Button>
        </Stack>
        <Stack direction={{ xs: "column", sm: "row" }} gap={1} alignItems={{ sm: "flex-start" }}>
          <Button onClick={refresh} variant="outlined">Atualizar</Button>
          {allowCreate && allowRemoteActions && (
            <Button onClick={() => setBuilding(true)} variant="outlined">Novo formulário</Button>
          )}
          {allowCreate && (
            <Button onClick={() => setCreating(true)} variant="contained" disableElevation>
              Novo template
            </Button>
          )}
        </Stack>
      </Stack>

      {state.phase === "loading" && <LinearProgress aria-label="Carregando templates" />}
      {state.phase === "failed" && (
        <Alert severity="error" action={<Button onClick={refresh} color="inherit">Tentar novamente</Button>}>
          {state.message}
        </Alert>
      )}
      {state.phase === "ready" && (
        <>
          {state.data.templates.length ? (
            <TableContainer>
              <Table
                size="small"
                aria-label="Templates da Meta"
                sx={(theme) => ({
                  [theme.breakpoints.down("sm")]: {
                    display: "block",
                    "& thead": { display: "none" },
                    "& tbody": { display: "block" },
                    "& tr": {
                      display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center",
                      py: 1, borderBottom: 1, borderColor: "divider",
                    },
                    "& th, & td": { border: 0, py: 0.25, px: 0.5, minWidth: 0 },
                    "& td:last-child": { gridColumn: 2, gridRow: "1 / 3" },
                    "& td:nth-of-type(3)": { gridColumn: "1 / -1" },
                  },
                })}
              >
                <TableHead>
                  <TableRow>
                    <TableCell>Template</TableCell>
                    <TableCell>Idioma</TableCell>
                    <TableCell>Categoria</TableCell>
                    <TableCell>Status e arquivo</TableCell>
                    <TableCell align="center" sx={{ width: "1%" }}>Ações</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {state.data.templates.map((template) => (
                    <TableRow key={template.id}>
                      <TableCell component="th" scope="row">
                        <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>
                          {template.name}
                        </Typography>
                        {!!template.buttons?.length && (
                          <Typography variant="caption" color="text.secondary">
                            {template.buttons.length === 1 ? "1 botão" : `${template.buttons.length} botões`}
                          </Typography>
                        )}
                        {!!template.cards?.length && (
                          <Typography variant="caption" color="text.secondary">Carrossel · {template.cards.length} cartões</Typography>
                        )}
                      </TableCell>
                      <TableCell>{template.language}</TableCell>
                      <TableCell>{templateCategory(template.category)}</TableCell>
                      <TableCell>
                        <TemplateStatus template={template} />
                      </TableCell>
                      <TableCell align="center" sx={{ whiteSpace: "nowrap" }}>
                        {(template.body || template.rejectionReason || Boolean(template.variableSources?.length || template.buttons?.length || template.cards?.length)) && (
                          <Tooltip title="Ver detalhes">
                            <IconButton
                              size="small"
                              aria-label={`Ver detalhes de ${template.name}`}
                              aria-haspopup="dialog"
                              onClick={() => setSelectedTemplate(template)}
                            >
                              <VisibilityOutlined fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                        <TemplateActions template={template} allowRemoteActions={allowRemoteActions} onSelect={setSelection} onReplies={setReplies} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : <Alert severity="info">
            {view === "archived" ? "Nenhuma versão arquivada encontrada." : "Nenhum template encontrado."}
          </Alert>}
          {(pages.length > 1 || state.data.nextCursor) && (
            <Stack direction="row" spacing={1} justifyContent="flex-end">
              <Button disabled={pages.length === 1} onClick={() => setPages((current) => current.slice(0, -1))}>
                Anterior
              </Button>
              <Button
                disabled={!state.data.nextCursor || pages.includes(state.data.nextCursor)}
                onClick={() => {
                  const cursor = state.data.nextCursor;
                  if (cursor) setPages((current) => [...current, cursor]);
                }}
              >
                Próxima
              </Button>
            </Stack>
          )}
        </>
      )}

      {selectedTemplate && (
        <TemplateDetailsDialog template={selectedTemplate} onClose={() => setSelectedTemplate(null)} />
      )}

      {replies && (
        <TemplateRepliesDialog
          clientId={clientId}
          channelLabel={channelLabel}
          token={token}
          template={replies}
          onClose={() => setReplies(null)}
          onSaved={() => {
            setResult(`Respostas de ${replies.name} (${replies.language}) salvas para o canal ${channelLabel}.`);
            setCreated(null);
            setReplies(null);
          }}
        />
      )}

      {selection && (
        <TemplateActionDialog
          clientId={clientId}
          token={token}
          selection={selection}
          onClose={() => setSelection(null)}
          onDone={(message) => {
            setSelection(null);
            setResult(message ?? "");
            setCreated(null);
            refresh();
          }}
        />
      )}

      {allowCreate && allowRemoteActions && building && (
        <MetaFlowBuilder
          clientId={clientId}
          channelLabel={channelLabel}
          token={token}
          onClose={() => setBuilding(false)}
          onPublished={(name, id) => {
            setBuilding(false);
            setCreated(null);
            setResult(`Formulário ${name} (#${id}) publicado na Meta. Em Novo template, use o botão Formulário para vinculá-lo.`);
          }}
        />
      )}
      {allowCreate && creating && (
        <TemplateDialog
          clientId={clientId}
          channelLabel={channelLabel}
          token={token}
          onClose={() => setCreating(false)}
          onCreated={(template) => {
            changeView("active");
            setResult("");
            setCreated(template);
            setCreating(false);
            refresh();
          }}
        />
      )}
    </Stack>
  );
}

function TemplateDetailsDialog({ template, onClose }: { template: MetaTemplate; onClose: () => void }) {
  return (
    <CrmDialog open fullWidth maxWidth="sm" aria-labelledby="meta-template-details-title" onClose={onClose}>
      <DialogTitle id="meta-template-details-title">Detalhes do template</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>
            {template.name}
          </Typography>
          {template.body && <WhatsAppMessageText text={template.body} />}
          <TemplateButtonPreview buttons={template.buttons ?? []} />
          {!!template.cards?.length && <TemplateCarouselPreview cards={template.cards} />}
          {!!template.variableSources?.length && (
            <Box component="ul" sx={{ m: 0, pl: 2.5, color: "text.secondary", typography: "body2" }}>
              {template.variableSources.map((source, index) => (
                <li key={index}>{`{{${index + 1}}} · ${templateVariableLabel(source)}`}</li>
              ))}
            </Box>
          )}
          {template.rejectionReason && (
            <Alert severity="error" sx={{ overflowWrap: "anywhere" }}>
              Motivo informado pela Meta: {template.rejectionReason}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button autoFocus onClick={onClose}>Fechar</Button>
      </DialogActions>
    </CrmDialog>
  );
}

function TemplateDialog({ clientId, channelLabel, token, onClose, onCreated }: {
  clientId: number;
  channelLabel: string;
  token: string;
  onClose: () => void;
  onCreated: (template: MetaTemplate) => void;
}) {
  const [draft, setDraft] = useState<TemplateDraft>({
    name: "", language: "pt_BR", category: "UTILITY", body: "", variables: {},
  });
  const bodyInput = useRef<HTMLTextAreaElement>(null);
  const insertionRange = useRef({ start: 0, end: 0 });
  const caretAfterInsertion = useRef<number | null>(null);
  const [variableMenu, setVariableMenu] = useState<HTMLButtonElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const { saving: creating, error, setError, run } = useMetaMutation();
  const saving = creating || uploading;

  function openVariables(event: MouseEvent<HTMLButtonElement>) {
    insertionRange.current = {
      start: bodyInput.current?.selectionStart ?? draft.body.length,
      end: bodyInput.current?.selectionEnd ?? draft.body.length,
    };
    setVariableMenu(event.currentTarget);
  }

  function chooseVariable(source: TemplateVariableSource) {
    const { draft: updated, caret } = insertTemplateVariable(draft, source, insertionRange.current);
    caretAfterInsertion.current = caret;
    setDraft(updated);
    setVariableMenu(null);
  }

  function restoreBodyCaret() {
    const caret = caretAfterInsertion.current;
    if (caret === null) return;
    caretAfterInsertion.current = null;
    bodyInput.current?.focus();
    bodyInput.current?.setSelectionRange(caret, caret);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const payload = templatePayload(draft);
    if (typeof payload === "string") {
      setError(payload);
      return;
    }
    void run((signal) => metaManagementService.createTemplate(clientId, payload, token, signal), onCreated);
  }

  return (
    <CrmDialog open fullWidth maxWidth="sm" aria-labelledby="meta-template-title" onClose={saving ? undefined : onClose}>
      <Box component="form" onSubmit={submit} sx={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
        <DialogTitle id="meta-template-title">Novo template</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              O template será enviado para análise na conta WhatsApp Business do canal {channelLabel}.
              Após a aprovação, ficará disponível aos números vinculados à conta.
            </Typography>
            <TextField
              required
              fullWidth
              label="Nome do template"
              value={draft.name}
              helperText="Use letras minúsculas, números e sublinhados."
              slotProps={{ htmlInput: { maxLength: templateNameLimit } }}
              disabled={saving}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
            <Stack direction={{ xs: "column", sm: "row" }} gap={2}>
              <TextField
                required
                fullWidth
                label="Idioma"
                value={draft.language}
                helperText="Código do idioma, como pt_BR ou en_US."
                disabled={saving}
                onChange={(event) => setDraft({ ...draft, language: event.target.value })}
              />
              <TextField
                fullWidth
                select
                label="Categoria"
                value={draft.category}
                disabled={saving || Boolean(draft.cards?.length)}
                onChange={(event) => setDraft({ ...draft, category: event.target.value as TemplateDraft["category"] })}
              >
                <MenuItem value="UTILITY">Utilidade</MenuItem>
                <MenuItem value="MARKETING">Marketing</MenuItem>
              </TextField>
            </Stack>
            <TextField
              required
              fullWidth
              multiline
              minRows={3}
              label="Texto da mensagem"
              inputRef={bodyInput}
              value={draft.body}
              helperText={`Insira uma variável no cursor ou digite {{1}}, {{2}}. ${[...draft.body].length}/${templateBodyLimit}`}
              slotProps={{ htmlInput: { maxLength: templateBodyLimit * 2 } }}
              disabled={saving}
              onChange={(event) => setDraft(updateTemplateBody(draft, event.target.value))}
            />
            <Box>
              <Button
                id="meta-template-variable-button"
                aria-haspopup="menu"
                aria-controls={variableMenu ? "meta-template-variable-menu" : undefined}
                aria-expanded={Boolean(variableMenu)}
                onClick={openVariables}
                disabled={saving}
                variant="outlined"
              >
                Adicionar variável
              </Button>
              <Menu
                id="meta-template-variable-menu"
                anchorEl={variableMenu}
                open={Boolean(variableMenu)}
                onClose={() => setVariableMenu(null)}
                slotProps={{
                  list: { "aria-labelledby": "meta-template-variable-button" },
                  transition: { onExited: restoreBodyCaret },
                }}
              >
                {templateVariableOptions.map(({ source, label }) => (
                  <MenuItem key={source} onClick={() => chooseVariable(source)}>{label}</MenuItem>
                ))}
              </Menu>
            </Box>
            {getTemplateParameters(draft.body).map((key) => (
              <Stack key={key} gap={1} sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 1 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
                  <Typography variant="subtitle2">{`Variável {{${key}}}`}</Typography>
                  <Button
                    size="small"
                    aria-label={`Remover variável {{${key}}}`}
                    onClick={() => setDraft(removeTemplateVariable(draft, key))}
                    disabled={saving}
                  >
                    Remover
                  </Button>
                </Stack>
                <TextField
                  select
                  fullWidth
                  label={`Preencher {{${key}}} com`}
                  value={draft.variables[key]?.source ?? "manual"}
                  disabled={saving}
                  onChange={(event) => setDraft(updateTemplateVariableSource(draft, key, event.target.value as TemplateVariableSource))}
                >
                  {templateVariableOptions.map(({ source, label }) => (
                    <MenuItem key={source} value={source}>{label}</MenuItem>
                  ))}
                </TextField>
                <TextField
                  required
                  fullWidth
                  label={`Exemplo para {{${key}}}`}
                  value={draft.variables[key]?.example ?? ""}
                  slotProps={{ htmlInput: { maxLength: templateBodyLimit * 2 } }}
                  disabled={saving}
                  onChange={(event) => setDraft({
                    ...draft,
                    variables: { ...draft.variables, [key]: { ...draft.variables[key], example: event.target.value } },
                  })}
                />
              </Stack>
            ))}
            {draft.cards?.length ? (
              <TemplateCarouselEditor
                cards={draft.cards} disabled={saving} clientId={clientId} token={token}
                onUploading={setUploading}
                onChange={(cards) => setDraft(current => ({ ...current, cards }))}
                preview={templatePreview(draft)}
              />
            ) : (
              <>
                <TemplateButtonEditor
                  buttons={draft.buttons ?? []}
                  disabled={saving}
                  onChange={(buttons) => setDraft({ ...draft, buttons })}
                  account={{ clientId, token }}
                />
                {!draft.buttons?.length && (
                  <Button
                    startIcon={<ViewCarouselOutlined />}
                    variant="outlined"
                    disabled={saving}
                    onClick={() => setDraft({ ...draft, category: "MARKETING", cards: [blankCard(), blankCard()] })}
                  >
                    Adicionar carrossel de marketing
                  </Button>
                )}
              </>
            )}
            {!draft.cards?.length && (draft.body.trim() || Boolean(draft.buttons?.length)) && (
              <Box sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 1 }}>
                <Typography variant="subtitle2">Prévia</Typography>
                <Box sx={{ mt: 0.5 }}>
                  <WhatsAppMessageText text={templatePreview(draft)} />
                  <TemplateButtonPreview buttons={draft.buttons ?? []} useExamples />
                </Box>
              </Box>
            )}
          </Stack>
        </DialogContent>
        {error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={saving} disableElevation>
            {saving ? "Enviando…" : "Enviar para análise"}
          </Button>
        </DialogActions>
      </Box>
    </CrmDialog>
  );
}
