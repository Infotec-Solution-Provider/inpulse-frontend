"use client";

import ArrowDownward from "@mui/icons-material/ArrowDownward";
import ArrowUpward from "@mui/icons-material/ArrowUpward";
import DeleteOutline from "@mui/icons-material/DeleteOutline";
import AssignmentOutlined from "@mui/icons-material/AssignmentOutlined";
import OpenInNew from "@mui/icons-material/OpenInNew";
import PhoneOutlined from "@mui/icons-material/PhoneOutlined";
import ReplyOutlined from "@mui/icons-material/ReplyOutlined";
import { Alert, Box, Button, IconButton, LinearProgress, MenuItem, Stack, TextField, Tooltip, Typography } from "@mui/material";
import { useCallback } from "react";
import { metaManagementService, type MetaButton } from "@/lib/services/meta-management.service";
import { useMetaQuery } from "./meta-query";
import { buttonLabelLimit, previewLink, showMobileNotice, templateButtonLimit } from "./template-form";

const types = {
  FLOW: { icon: AssignmentOutlined, title: "Formulário" },
  QUICK_REPLY: { icon: ReplyOutlined, title: "Resposta rápida" },
  URL: { icon: OpenInNew, title: "Link" },
  PHONE_NUMBER: { icon: PhoneOutlined, title: "Ligação" },
};

export function TemplateButtonPreview({ buttons, useExamples = false }: { buttons: MetaButton[]; useExamples?: boolean }) {
  if (!buttons.length) return null;
  return (
    <Stack spacing={0.75} mt={1}>
      {buttons.map((button, index) => {
        const { icon: Icon, title } = types[button.type];
        const destination = button.type === "URL"
          ? previewLink(button.url, useExamples ? button.example : undefined)
          : button.type === "PHONE_NUMBER" ? button.phone_number
          : button.type === "FLOW" ? `Formulário #${button.flow_id}${button.navigate_screen ? " · " + button.navigate_screen : ""}` : null;
        return (
          <Stack key={button.index ?? index} alignItems="center" sx={{ bgcolor: "background.paper", border: 1, borderColor: "divider", borderRadius: 1, p: 0.75 }}>
            <Stack direction="row" spacing={0.75} alignItems="center" color="primary.main">
              <Icon fontSize="small" titleAccess={title} />
              <Typography variant="body2" fontWeight={600}>{button.text.trim() || title}</Typography>
            </Stack>
            {destination && (
              <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere", textAlign: "center", maxWidth: "100%" }}>
                {destination}
              </Typography>
            )}
          </Stack>
        );
      })}
    </Stack>
  );
}

type FlowButton = Extract<MetaButton, { type: "FLOW" }>;
type FlowAccount = { clientId: number; token: string };

function FlowFields({ account, value, disabled, onChange }: {
  account: FlowAccount;
  value: FlowButton;
  disabled: boolean;
  onChange: (button: FlowButton) => void;
}) {
  const { clientId, token } = account;
  const load = useCallback((signal: AbortSignal) => metaManagementService.listPublishedFlows(clientId, token, signal), [clientId, token]);
  const { state, reload } = useMetaQuery(load);
  if (state.phase === "loading") return <LinearProgress aria-label="Carregando formulários publicados" />;
  if (state.phase === "failed" || !state.data.length) {
    return (
      <Alert severity={state.phase === "failed" ? "error" : "info"} action={<Button color="inherit" onClick={reload}>Atualizar</Button>}>
        {state.phase === "failed" ? state.message : "Nenhum formulário publicado nesta conta."}
      </Alert>
    );
  }
  return (
    <>
      <TextField size="small" required select label="Formulário publicado" disabled={disabled}
        value={value.flow_id} onChange={(event) => onChange({ ...value, flow_id: event.target.value })}>
        {state.data.map(flow => <MenuItem key={flow.id} value={flow.id}>{flow.name} · {flow.id}</MenuItem>)}
      </TextField>
      <TextField size="small" select label="Como abrir" disabled={disabled} value={value.flow_action}
        onChange={(event) => onChange({
          type: "FLOW", text: value.text, flow_id: value.flow_id,
          flow_action: event.target.value === "navigate" ? "navigate" : "data_exchange",
        })}>
        <MenuItem value="navigate">Abrir uma tela do formulário</MenuItem>
        <MenuItem value="data_exchange">Consultar o servidor do formulário</MenuItem>
      </TextField>
      {value.flow_action === "navigate" ? (
        <TextField size="small" label="ID da tela inicial" disabled={disabled} value={value.navigate_screen ?? ""}
          helperText="Deixe em branco para abrir a primeira tela." slotProps={{ htmlInput: { maxLength: 256 } }}
          onChange={(event) => onChange({ ...value, navigate_screen: event.target.value || undefined })} />
      ) : <Typography variant="caption">O formulário publicado deve ter um servidor de troca de dados configurado.</Typography>}
    </>
  );
}

export function TemplateButtonEditor({ buttons, disabled, onChange, account, card = false }: {
  buttons: MetaButton[];
  disabled: boolean;
  onChange: (buttons: MetaButton[]) => void;
  account?: FlowAccount;
  card?: boolean;
}) {
  function replace(index: number, button: MetaButton) {
    onChange(buttons.map((item, position) => position === index ? button : item));
  }

  function move(index: number, direction: number) {
    const next = buttons.slice();
    const [item] = next.splice(index, 1);
    next.splice(index + direction, 0, item);
    onChange(next);
  }

  function add(button: MetaButton) {
    // WhatsApp requires all quick replies to be adjacent, including after adding a link.
    const group = button.type === "QUICK_REPLY";
    const last = buttons.map(({ type }) => type === "QUICK_REPLY").lastIndexOf(group);
    const next = buttons.slice();
    next.splice(last < 0 ? buttons.length : last + 1, 0, button);
    onChange(next);
  }

  const limit = card ? 2 : templateButtonLimit;
  const full = disabled || buttons.length >= limit || buttons.some(button => button.type === "FLOW");
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">Botões opcionais · {buttons.length}/{limit}</Typography>
      {buttons.map((button, index) => {
        const { icon: Icon, title } = types[button.type];
        const position = index + 1;
        return (
          <Box key={index} sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 1 }}>
            <Stack spacing={1.5}>
              <Stack direction="row" alignItems="center">
                <Icon fontSize="small" color="action" />
                <Typography variant="subtitle2" sx={{ flex: 1, ml: 1 }}>{position}. {title}</Typography>
                <IconButton size="small" aria-label={`Subir botão ${position}`} disabled={disabled || !index} onClick={() => move(index, -1)}>
                  <ArrowUpward fontSize="small" />
                </IconButton>
                <IconButton size="small" aria-label={`Descer botão ${position}`} disabled={disabled || position === buttons.length} onClick={() => move(index, 1)}>
                  <ArrowDownward fontSize="small" />
                </IconButton>
                <Tooltip title="Remover botão">
                  <IconButton
                    disabled={disabled} size="small" aria-label={`Remover botão ${position}`}
                    onClick={() => onChange(buttons.filter((_, i) => i !== index))}
                  >
                    <DeleteOutline fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
              <TextField
                label={`Texto do botão ${position}`} size="small" required disabled={disabled} value={button.text}
                slotProps={{ htmlInput: { maxLength: buttonLabelLimit * 2 } }}
                helperText={`${[...button.text].length}/${buttonLabelLimit}`}
                error={[...button.text].length > buttonLabelLimit}
                onChange={(event) => replace(index, { ...button, text: event.target.value })}
              />
              {button.type === "PHONE_NUMBER" && (
                <TextField
                  label="Telefone com código do país" type="tel" size="small" required disabled={disabled}
                  placeholder="+55 11 99999-9999" value={button.phone_number}
                  onChange={(event) => replace(index, { ...button, phone_number: event.target.value })}
                />
              )}
              {button.type === "FLOW" && account && (
                <FlowFields account={account} value={button} disabled={disabled} onChange={next => replace(index, next)} />
              )}
              {button.type === "URL" && (
                <>
                  <TextField
                    label="Endereço do link" size="small" required disabled={disabled} value={button.url}
                    placeholder="https://loja.exemplo/pedidos/"
                    helperText="Para variar o destino em cada envio, termine o link com {{1}}."
                    onChange={(event) => {
                      const url = event.target.value;
                      replace(index, {
                        type: "URL", text: button.text, url,
                        ...(url.trim().endsWith("{{1}}") && button.example ? { example: button.example } : {}),
                      });
                    }}
                  />
                  {button.url.trim().endsWith("{{1}}") && (
                    <TextField
                      label="Exemplo da variável do link" size="small" required disabled={disabled} value={button.example ?? ""}
                      helperText="Informe apenas a parte variável. O exemplo será enviado para análise da Meta."
                      onChange={(event) => replace(index, { ...button, example: event.target.value })}
                    />
                  )}
                </>
              )}
            </Stack>
          </Box>
        );
      })}
      {!full && <Stack direction="row" gap={1} flexWrap="wrap">
        <Button variant="outlined" size="small" startIcon={<ReplyOutlined />} disabled={full}
          onClick={() => add({ type: "QUICK_REPLY", text: "" })}>
          Resposta rápida
        </Button>
        <Button variant="outlined" size="small" startIcon={<OpenInNew />} disabled={full || buttons.filter(b => b.type === "URL").length >= 2}
          onClick={() => add({ type: "URL", text: "", url: "" })}>
          Link
        </Button>
        <Button variant="outlined" size="small" startIcon={<PhoneOutlined />} disabled={full || buttons.some(b => b.type === "PHONE_NUMBER")}
          onClick={() => add({ type: "PHONE_NUMBER", text: "", phone_number: "" })}>
          Ligação
        </Button>
        {account && !buttons.length && !card && (
          <Button variant="outlined" size="small" startIcon={<AssignmentOutlined />}
            onClick={() => add({ type: "FLOW", text: "", flow_id: "", flow_action: "navigate" })}>
            Formulário
          </Button>
        )}
      </Stack>}
      {buttons.some(b => b.type === "QUICK_REPLY") && (
        <Typography variant="caption" color="text.secondary">
          Depois de criar o template, use “Configurar respostas” no menu de ações para escolher o destino de cada resposta.
        </Typography>
      )}
      {!card && showMobileNotice(buttons) && (
        <Alert severity="info">Esta combinação de botões só pode ser visualizada no celular. O WhatsApp para computador orientará o cliente a abrir a mensagem no telefone.</Alert>
      )}
    </Stack>
  );
}
