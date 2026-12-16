"use client";

import VisibilityOutlined from "@mui/icons-material/VisibilityOutlined";
import {
  Alert,
  Box,
  Button,
  Chip,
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
  Tooltip,
  Typography,
} from "@mui/material";
import { type FormEvent, type MouseEvent, useCallback, useRef, useState } from "react";
import WhatsAppMessageText from "@/lib/components/whatsapp-message-text";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { metaManagementService, type MetaTemplate } from "@/lib/services/meta-management.service";
import {
  templateVariableLabel,
  templateVariableOptions,
  type TemplateVariableSource,
} from "@/lib/utils/message-variables";
import { templateCategory, templateStatus, templateStatusOptions } from "./meta-display";
import { useMetaMutation, useMetaQuery } from "./meta-query";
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

export function MetaTemplates({ clientId, channelLabel, token, allowCreate }: {
  clientId: number;
  channelLabel: string;
  token: string;
  allowCreate: boolean;
}) {
  const [filterInputs, setFilterInputs] = useState(noFilters);
  const [filters, setFilters] = useState(noFilters);
  const [filterError, setFilterError] = useState("");
  const [pages, setPages] = useState<(string | undefined)[]>(firstPage);
  const [selectedTemplate, setSelectedTemplate] = useState<MetaTemplate | null>(null);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<MetaTemplate | null>(null);
  const after = pages.at(-1);
  const load = useCallback(
    (signal: AbortSignal) => metaManagementService.listTemplates(clientId, {
      after,
      status: filters.status || undefined,
      language: filters.language || undefined,
    }, signal),
    [clientId, after, filters],
  );
  const { state, reload } = useMetaQuery(load);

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
      <Typography variant="body2" color="text.secondary">
        Os templates pertencem à conta WhatsApp Business vinculada ao canal selecionado.
      </Typography>
      {created && (
        <Alert severity={created.variableSourcesSaved === false ? "warning" : "success"} onClose={() => setCreated(null)} role="status">
          Template {created.name} enviado à Meta. Status atual: {templateStatus(created.status)}.
          {created.variableSourcesSaved === false && " As opções de preenchimento precisarão ser escolhidas no envio."}
        </Alert>
      )}
      <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" gap={2}>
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
              <Table size="small" aria-label="Templates da Meta" sx={{ minWidth: 510 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Template</TableCell>
                    <TableCell>Idioma</TableCell>
                    <TableCell>Categoria</TableCell>
                    <TableCell>Status</TableCell>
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
                      </TableCell>
                      <TableCell>{template.language}</TableCell>
                      <TableCell>{templateCategory(template.category)}</TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={templateStatus(template.status)}
                          color={template.status === "APPROVED" ? "success" : template.status === "REJECTED" ? "error" : "default"}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell align="center">
                        {(template.body || template.rejectionReason || Boolean(template.variableSources?.length)) && (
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
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : <Alert severity="info">Nenhum template encontrado.</Alert>}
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

      {allowCreate && creating && (
        <TemplateDialog
          clientId={clientId}
          channelLabel={channelLabel}
          token={token}
          onClose={() => setCreating(false)}
          onCreated={(template) => {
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
  const { saving, error, setError, run } = useMetaMutation();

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
    const payload = templatePayload(draft);
    if (typeof payload === "string") {
      setError(payload);
      return;
    }
    void run((signal) => metaManagementService.createTemplate(clientId, payload, token, signal), onCreated);
  }

  return (
    <CrmDialog open fullWidth maxWidth="sm" aria-labelledby="meta-template-title" onClose={saving ? undefined : onClose}>
      <Box component="form" onSubmit={submit}>
        <DialogTitle id="meta-template-title">Novo template</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              O template será enviado para análise na conta WhatsApp Business do canal {channelLabel}.
              Após a aprovação, ficará disponível aos números vinculados à conta.
            </Typography>
            {error && <Alert severity="error">{error}</Alert>}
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
                disabled={saving}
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
            {draft.body.trim() && (
              <Box sx={{ p: 1.5, bgcolor: "action.hover", borderRadius: 1 }}>
                <Typography variant="subtitle2">Prévia</Typography>
                <Box sx={{ mt: 0.5 }}>
                  <WhatsAppMessageText text={templatePreview(draft)} />
                </Box>
              </Box>
            )}
          </Stack>
        </DialogContent>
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
