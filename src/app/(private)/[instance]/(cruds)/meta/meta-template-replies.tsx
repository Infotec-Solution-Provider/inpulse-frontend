"use client";

import { Alert, Button, DialogActions, DialogContent, DialogTitle, LinearProgress, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { useCallback, useState } from "react";
import {
  metaManagementService,
  type MetaDestination,
  type MetaReplyOptions,
  type MetaReplyRules,
  type MetaTemplate,
} from "@/lib/services/meta-management.service";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { useMetaMutation, useMetaQuery } from "./meta-query";
import { FlowFieldRules, validFieldRules } from "./flow-field-rules";

interface ReplyProps {
  clientId: number;
  channelLabel: string;
  template: MetaTemplate;
  token: string;
  onClose: () => void;
  onSaved: () => void;
}

export function replyTargets(template: MetaTemplate, rules: MetaReplyRules): MetaReplyRules {
  const groups = template.cards?.length ? template.cards.map((card, cardIndex) => ({ buttons: card.buttons, cardIndex }))
    : [{ buttons: template.buttons ?? [], cardIndex: undefined }];
  return {
    fallback: rules.fallback,
    ...(template.buttons?.some(b => b.type === "FLOW") ? { fields: rules.fields ?? [] } : {}),
    buttons: groups.flatMap(({ buttons, cardIndex }) => buttons.flatMap((button, position) => {
      if (button.type !== "QUICK_REPLY") return [];
      const index = button.index ?? position;
      const target = rules.buttons.find(item => item.index === index && item.cardIndex === cardIndex)?.target ?? { type: "normal" };
      return [{ index, target, ...(cardIndex == null ? {} : { cardIndex }) }];
    })),
  };
}

export function validTarget(target: MetaDestination, options: MetaReplyOptions, fallback: boolean) {
  if (target.type === "normal") return true;
  if (target.type === "record") return !fallback;
  if (target.type === "origin") return fallback;
  if (target.type !== "sector" && target.type !== "bot") return false;
  if (!options.sectors.some(sector => sector.id === target.sectorId)) return false;
  return target.type === "sector" || options.bots.some(bot => bot.id === target.botId && bot.sectorId === target.sectorId);
}

function DestinationField({ title, fallback = false, target, options, disabled, onChange }: {
  title: string;
  fallback?: boolean;
  target: MetaDestination;
  options: MetaReplyOptions;
  disabled: boolean;
  onChange: (target: MetaDestination) => void;
}) {
  const { sectors, bots } = options;
  const available = target.type === "bot" ? bots.filter(bot => bot.sectorId === target.sectorId) : [];
  const valid = validTarget(target, options, fallback);
  function changeType(type: string) {
    if (type === "normal" || type === "origin" || type === "record") onChange({ type });
    if (type === "sector") onChange({ type, sectorId: 0 });
    if (type === "bot") onChange({ type, sectorId: 0, botId: 0 });
  }

  return (
    <Stack spacing={1.5} sx={{ borderTop: 1, borderColor: "divider", pt: 1.5 }}>
      <Typography variant="subtitle2">{title}</Typography>
      <TextField select size="small" label={fallback ? "Destino sem botão" : "Ação do botão"}
        value={target.type} disabled={disabled} onChange={(event) => changeType(event.target.value)}>
        <MenuItem value="normal">Distribuição normal do canal</MenuItem>
        {fallback
          ? <MenuItem value="origin">Encaminhar ao operador que enviou</MenuItem>
          : <MenuItem value="record">Apenas registrar no histórico</MenuItem>}
        <MenuItem value="sector" disabled={!sectors.length}>Encaminhar para um setor</MenuItem>
        <MenuItem value="bot" disabled={!bots.length}>Iniciar um bot publicado</MenuItem>
      </TextField>
      {(target.type === "sector" || target.type === "bot") && (
        <TextField select size="small" required label="Setor" disabled={disabled}
          value={sectors.some(sector => sector.id === target.sectorId) ? target.sectorId : ""}
          onChange={(event) => {
            const sectorId = Number(event.target.value);
            onChange(target.type === "bot" ? { type: "bot", sectorId, botId: 0 } : { type: "sector", sectorId });
          }}>
          {sectors.map(sector => (
            <MenuItem key={sector.id} value={sector.id} disabled={target.type === "bot" && !bots.some(bot => bot.sectorId === sector.id)}>
              {sector.name}
            </MenuItem>
          ))}
        </TextField>
      )}
      {target.type === "bot" && (
        <TextField select size="small" required label="Bot publicado" disabled={disabled || !available.length}
          value={available.some(bot => bot.id === target.botId) ? target.botId : ""}
          onChange={(event) => onChange({ ...target, botId: Number(event.target.value) })}>
          {available.map(bot => <MenuItem key={bot.id} value={bot.id}>{bot.name}</MenuItem>)}
        </TextField>
      )}
      {!valid && <Typography variant="caption" color="warning.main">Selecione um destino disponível neste canal.</Typography>}
    </Stack>
  );
}

function ReplyForm({ clientId, template, token, options, channelLabel, onClose, onSaved }: ReplyProps & { options: MetaReplyOptions }) {
  const [rules, setRules] = useState(() => replyTargets(template, options.rules));
  const { run, saving, error } = useMetaMutation();
  const valid = validTarget(rules.fallback, options, true) && rules.buttons.every(({ target }) => validTarget(target, options, false));
  function save() {
    if (!valid || !validFieldRules(rules.fields ?? []) || saving) return;
    void run((signal) => metaManagementService.saveTemplateReplies(clientId, template, rules, token, signal), onSaved);
  }

  return (
    <CrmDialog open fullWidth maxWidth="sm" aria-labelledby="meta-replies-title" onClose={saving ? undefined : onClose}>
      <DialogTitle id="meta-replies-title">Configurar respostas</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ overflowWrap: "anywhere" }}>
          <Stack>
            <Typography variant="subtitle1" fontWeight={600}>{template.name} · {template.language}</Typography>
            <Typography variant="body2" color="text.secondary">Estas regras valem apenas para o canal {channelLabel}.</Typography>
          </Stack>
          <Alert severity="info">Se já houver atendimento, a resposta ficará com o responsável atual. Abrir um link ou fazer uma ligação não envia uma resposta.</Alert>
          {rules.fields && <FlowFieldRules fields={rules.fields} sectors={options.sectors} disabled={saving}
            onChange={fields => setRules({ ...rules, fields })} />}
          {rules.buttons.map(({ index, target, cardIndex }) => {
            const source = cardIndex == null ? template.buttons : template.cards?.[cardIndex]?.buttons;
            const button = source?.find((entry, position) => (entry.index ?? position) === index);
            const prefix = cardIndex == null ? "" : `Oferta ${cardIndex + 1} · `;
            return (
              <DestinationField
                key={prefix + index} title={`${prefix}Botão ${index + 1} · ${button?.text}`} target={target} disabled={saving} options={options}
                onChange={(value) => setRules({
                  ...rules, buttons: rules.buttons.map(item => item.index === index && item.cardIndex === cardIndex ? { ...item, target: value } : item),
                })}
              />
            );
          })}
          <DestinationField title="Resposta sem botão" fallback target={rules.fallback} options={options}
            disabled={saving} onChange={(fallback) => setRules({ ...rules, fallback })} />
          <Typography variant="caption" color="text.secondary">
            Sem uma citação, o CRM usa este destino apenas quando há um único envio pendente para o contato neste número nas últimas 24 horas.
          </Typography>
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancelar</Button>
        <Button variant="contained" disableElevation onClick={save} disabled={saving || !valid || !validFieldRules(rules.fields ?? [])}>
          {saving ? "Salvando…" : "Salvar respostas"}
        </Button>
      </DialogActions>
    </CrmDialog>
  );
}

export function TemplateRepliesDialog(props: ReplyProps) {
  const { clientId, template, token, onClose } = props;
  const load = useCallback((signal: AbortSignal) => metaManagementService.getTemplateReplies(
    clientId, template, token, signal,
  ), [clientId, template, token]);
  const { state, reload } = useMetaQuery(load);
  if (state.phase === "ready") return <ReplyForm {...props} options={state.data} />;
  return (
    <CrmDialog open fullWidth maxWidth="sm" aria-labelledby="meta-replies-title" onClose={onClose}>
      <DialogTitle id="meta-replies-title">Configurar respostas</DialogTitle>
      <DialogContent dividers>
        {state.phase === "loading"
          ? <LinearProgress aria-label="Carregando destinos das respostas" />
          : <Alert severity="error">{state.message}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Fechar</Button>
        {state.phase === "failed" && <Button onClick={reload}>Tentar novamente</Button>}
      </DialogActions>
    </CrmDialog>
  );
}
