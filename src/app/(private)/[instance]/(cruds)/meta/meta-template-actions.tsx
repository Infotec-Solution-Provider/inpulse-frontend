"use client";

import ArchiveOutlined from "@mui/icons-material/ArchiveOutlined";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import MoreVert from "@mui/icons-material/MoreVert";
import ReplyOutlined from "@mui/icons-material/ReplyOutlined";
import UnarchiveOutlined from "@mui/icons-material/UnarchiveOutlined";
import {
  Alert, Box, Button, Checkbox, Chip, DialogActions, DialogContent, DialogTitle, Divider,
  FormControlLabel, IconButton, LinearProgress, ListItemIcon, Menu, MenuItem, Stack, Tooltip, Typography,
} from "@mui/material";
import { useCallback, useId, useState } from "react";
import {
  metaManagementService,
  type MetaTemplate,
  type MetaTemplateAction,
  type MetaTemplateImpact,
} from "@/lib/services/meta-management.service";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { formatMetaChannel, templateStatus } from "./meta-display";
import { useMetaMutation, useMetaQuery } from "./meta-query";

const labels = {
  "archive-local": "Arquivar no in.pulse",
  "restore-local": "Restaurar no in.pulse",
  "archive-meta": "Arquivar na Meta",
  "restore-meta": "Restaurar na Meta",
  delete: "Excluir esta versão",
};

const results = {
  "archive-local": "Versão arquivada no in.pulse.",
  "restore-local": "Versão restaurada no in.pulse.",
  "archive-meta": "Versão arquivada na Meta.",
  "restore-meta": "Versão restaurada na Meta.",
  delete: "A Meta aceitou a solicitação de exclusão desta versão.",
};

export function templateActions(template: MetaTemplate, allowRemoteActions: boolean) {
  if (["PENDING_DELETION", "DELETED"].includes(template.status)) return [];
  const actions: MetaTemplateAction[] = [template.localArchivedAt ? "restore-local" : "archive-local"];
  if (!allowRemoteActions) return actions;
  if (template.status === "ARCHIVED") actions.push("restore-meta");
  if (["APPROVED", "REJECTED"].includes(template.status)) actions.push("archive-meta");
  if (template.status !== "DISABLED") actions.push("delete");
  return actions;
}

function recoveryDeadline(template: MetaTemplate) {
  if (template.status !== "ARCHIVED" || !template.metaArchivedAt) return null;
  const since = Date.parse(template.metaArchivedAt);
  if (!Number.isFinite(since)) return null;
  return new Date(since + 28 * 24 * 60 * 60 * 1000).toLocaleString("pt-BR", {
    dateStyle: "short", timeStyle: "short",
  });
}

function effect(action: MetaTemplateAction, template: MetaTemplate) {
  switch (action) {
    case "archive-local":
      return "Esta versão ficará oculta nos envios manuais e nas novas automações de todos os números da conta nesta empresa. As automações existentes poderão continuar a usá-la enquanto a Meta permitir.";
    case "restore-local":
      return template.status === "ARCHIVED"
        ? "Esta versão continuará arquivada na Meta. Restaure-a também na Meta para voltar a utilizá-la."
        : "Esta versão sairá do arquivo do in.pulse. O envio continua dependendo da aprovação na Meta.";
    case "archive-meta":
      return "Todos os números da conta ficarão impedidos de enviar esta versão, inclusive em automações. A Meta a excluirá definitivamente se você não a restaurar em até 28 dias.";
    case "restore-meta":
      return template.localArchivedAt
        ? "A Meta restaurará o status anterior. Esta versão continuará arquivada no in.pulse e oculta nas novas seleções."
        : "A Meta restaurará o status anterior desta versão para todos os números da conta. O envio depende desse status.";
    case "delete":
      return "Esta versão será excluída da Meta para todos os números da conta. Os outros idiomas serão preservados. A exclusão é irreversível."
        + (template.status === "APPROVED" ? " A Meta impede a reutilização do nome por 30 dias." : "");
  }
}

export function TemplateStatus({ template }: { template: MetaTemplate }) {
  const deadline = recoveryDeadline(template);
  return (
    <Stack spacing={0.5} alignItems="flex-start">
      <Chip
        size="small"
        label={templateStatus(template.status)}
        color={template.status === "APPROVED" ? "success" : template.status === "REJECTED" ? "error"
          : template.status === "ARCHIVED" ? "warning" : "default"}
        variant="outlined"
      />
      {deadline && <Typography variant="caption">Restaurar antes de {deadline}</Typography>}
      {template.localArchivedAt && <Chip size="small" color="info" variant="outlined" label="Arquivado no in.pulse" />}
    </Stack>
  );
}

export type TemplateSelection = { template: MetaTemplate; action: MetaTemplateAction };

export function TemplateActions({ template, allowRemoteActions, onSelect, onReplies }: {
  template: MetaTemplate;
  allowRemoteActions: boolean;
  onSelect: (selection: TemplateSelection) => void;
  onReplies: (template: MetaTemplate) => void;
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const id = useId();
  const actions = templateActions(template, allowRemoteActions);
  if (!actions.length) return null;
  const title = `Ações de ${template.name} (${template.language})`;
  return (
    <>
      <Tooltip title="Mais ações">
        <IconButton
          aria-label={title}
          aria-haspopup="menu"
          aria-controls={anchor ? id : undefined}
          aria-expanded={Boolean(anchor)}
          size="small"
          onClick={(event) => setAnchor(event.currentTarget)}
        >
          <MoreVert fontSize="small" />
        </IconButton>
      </Tooltip>
      {anchor && (
        <Menu
          anchorEl={anchor}
          open
          onClose={() => setAnchor(null)}
          slotProps={{ list: { id, "aria-label": title } }}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
        >
          {allowRemoteActions && ["UTILITY", "MARKETING"].includes(template.category) && (
            <MenuItem onClick={() => {
              setAnchor(null);
              onReplies(template);
            }}>
              <ListItemIcon><ReplyOutlined fontSize="small" /></ListItemIcon>
              Configurar respostas
            </MenuItem>
          )}
          {actions.map((action) => {
            const Icon = action === "delete" ? DeleteOutline : action.startsWith("restore") ? UnarchiveOutlined : ArchiveOutlined;
            return (
              <MenuItem
                key={action}
                sx={action === "delete" ? { color: "error.main", borderTop: 1, borderColor: "divider" } : undefined}
                onClick={() => {
                  setAnchor(null);
                  onSelect({ action, template });
                }}
              >
                <ListItemIcon sx={{ color: "inherit" }}><Icon fontSize="small" /></ListItemIcon>
                {labels[action]}
              </MenuItem>
            );
          })}
        </Menu>
      )}
    </>
  );
}

function Dependencies({ title, items }: { title: string; items: string[] }) {
  return (
    <>
      <Typography variant="subtitle2">{title}</Typography>
      <Box component="ul" sx={{ mt: 0.5, mb: 0, pl: 2 }}>
        {items.map((name, index) => <li key={index}>{name}</li>)}
      </Box>
    </>
  );
}

function TemplateImpact({ impact, acceptPossible, onAccept, saving }: {
  impact: MetaTemplateImpact;
  acceptPossible: boolean;
  onAccept: (value: boolean) => void;
  saving: boolean;
}) {
  return (
    <>
      <Box>
        <Typography variant="subtitle2">Conta do WhatsApp Business · {impact.accountId}</Typography>
        <Typography variant="body2" color="text.secondary">Canais vinculados nesta empresa</Typography>
        <Box component="ul" sx={{ mt: 0.5, mb: 0, pl: 2.5, typography: "body2" }}>
          {impact.channels.map(({ id, name, phone }) => <li key={id}>{formatMetaChannel({ clientId: id, name, phone })}</li>)}
        </Box>
      </Box>
      {impact.confirmed.length > 0 && (
        <Alert severity="error">
          <Dependencies title="Vínculos confirmados" items={impact.confirmed} />
          Troque ou remova o template dessas automações para prosseguir.
        </Alert>
      )}
      {impact.possible.length > 0 && (
        <Alert severity="warning">
          <Dependencies title="Possíveis vínculos" items={impact.possible} />
          {impact.confirmed.length === 0 && (
            <FormControlLabel
              sx={{ mr: 0, mt: 0.5 }}
              control={<Checkbox checked={acceptPossible} disabled={saving} onChange={(_, checked) => onAccept(checked)} />}
              label="Entendo que essas automações podem parar de enviar esta versão."
            />
          )}
        </Alert>
      )}
    </>
  );
}

export function TemplateActionDialog({ clientId, token, selection, onClose, onDone }: {
  clientId: number;
  token: string;
  selection: TemplateSelection;
  onClose: () => void;
  onDone: (result?: string) => void;
}) {
  const { template, action } = selection;
  const { name, language, id } = template;
  const [acceptedPreview, setAcceptedPreview] = useState<MetaTemplateImpact | null>(null);
  const load = useCallback((signal: AbortSignal) => metaManagementService.previewTemplateAction(
    clientId, id, { action, name, language }, token, signal,
  ), [clientId, id, action, name, language, token]);
  const { state } = useMetaQuery(load);
  const { saving, error, run } = useMetaMutation();
  const impact = state.phase === "ready" ? state.data : null;
  const acceptPossible = impact !== null && impact === acceptedPreview;
  const failed = state.phase === "failed" || Boolean(error);
  const blocked = Boolean(impact?.confirmed.length);
  const allowed = impact && !failed && !blocked && (!impact.possible.length || acceptPossible);
  const close = failed ? () => onDone() : onClose;

  function apply() {
    if (!allowed || saving) return;
    void run(
      (signal) => metaManagementService.applyTemplateAction(clientId, id, {
        action, name, language, confirmation: impact.confirmation, acceptPossible,
      }, token, signal),
      () => onDone(`${name} (${language}) · ${results[action]}`),
    );
  }

  return (
    <CrmDialog open fullWidth maxWidth="sm" aria-labelledby="meta-action-title" onClose={saving ? undefined : close}>
      <DialogTitle id="meta-action-title">{labels[action]}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ overflowWrap: "anywhere" }}>
          <Box>
            <Typography variant="subtitle1" fontWeight={600}>{name} · {language}</Typography>
            <Typography variant="body2" color="text.secondary" mb={1}>ID da versão · {id}</Typography>
            <TemplateStatus template={template} />
          </Box>
          <Divider />
          {state.phase === "loading" && <LinearProgress aria-label="Verificando impacto da alteração" />}
          {state.phase === "failed" && <Alert severity="error">{state.message}</Alert>}
          {impact && (
            <>
              <Alert severity={action === "delete" || action === "archive-meta" ? "warning" : "info"}>
                {effect(action, template)}
              </Alert>
              <TemplateImpact
                impact={impact}
                acceptPossible={acceptPossible}
                onAccept={(checked) => setAcceptedPreview(checked ? impact : null)}
                saving={saving}
              />
            </>
          )}
          {error && <Alert severity="error">{error} Confira o status atualizado antes de tentar novamente.</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button autoFocus disabled={saving} onClick={close}>{failed ? "Fechar e atualizar" : blocked ? "Fechar" : "Cancelar"}</Button>
        {impact && !blocked && !failed && (
          <Button
            variant="contained"
            disableElevation
            color={action === "delete" ? "error" : "primary"}
            disabled={saving || !allowed}
            onClick={apply}
          >
            {saving ? "Aguarde…" : labels[action]}
          </Button>
        )}
      </DialogActions>
    </CrmDialog>
  );
}
