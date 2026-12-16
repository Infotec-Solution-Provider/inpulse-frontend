import { MessageTemplate, useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { useAuthContext } from "@/app/auth-context";
import { Customer, User, WppContact } from "@/lib/sdk-local";
import CloseIcon from "@mui/icons-material/Close";
import { Autocomplete, Button, IconButton, MenuItem, TextField } from "@mui/material";
import { useState } from "react";
import { TemplateVariables } from "../types/chats.types";
import {
  legacyTemplateVariableSource,
  messageGreeting,
  templateVariableOptions,
  type InpulseMessageVariableKey,
  type TemplateVariableSource,
} from "../utils/message-variables";
import { getFirstName, getFullName } from "../utils/name";
import WhatsAppMessageText from "./whatsapp-message-text";

export interface SendTemplateData {
  template: MessageTemplate;
  templateVariables: TemplateVariables;
  components: string[];
}

interface TemplateRecipient {
  contact?: Pick<WppContact, "name"> | null;
  customer?: Customer | null;
}

interface Props extends TemplateRecipient {
  onClose?: () => void;
  onSendTemplate?: (data: SendTemplateData) => void;
  onSendBatch?: (data: SendTemplateData[]) => void;
  recipients?: TemplateRecipient[];
  transferCount?: number;
  sending?: boolean;
  destinationLabel?: string;
  progressLabel?: string;
}

type AutomaticVariables = Record<InpulseMessageVariableKey, string>;

interface VariableOverride {
  source?: TemplateVariableSource;
  manualValue?: string;
}
const wabaPlaceholder = /{{([1-9]\d*)}}/g;
const gupshupPlaceholder = /{{(\d+)}}/g;

function positions(text: string, pattern: RegExp) {
  const keys = Array.from(text.matchAll(pattern), (match) => Number(match[1]));
  return [...new Set(keys)].sort((first, second) => first - second);
}

function wabaBodyFields(template: MessageTemplate | null) {
  if (template?.source !== "waba") return [];
  const components: unknown = template.raw?.components;
  const body = Array.isArray(components) ? components.find((component) => component?.type === "BODY") : undefined;
  const bodyText = typeof body?.text === "string" ? body.text : template.text;
  const exampleRows: unknown = body?.example?.body_text;
  const examples = Array.isArray(exampleRows) && Array.isArray(exampleRows[0]) ? exampleRows[0] : [];
  return positions(bodyText, wabaPlaceholder).map((position) => {
    const sample: unknown = examples[position - 1];
    const example = typeof sample === "string" ? sample : "";
    const legacySource = legacyTemplateVariableSource(example);
    const source = templateVariableOptions.find((option) =>
      option.source === template.variableSources?.[position - 1],
    )?.source ?? legacySource ?? "manual";
    return { position, source, example: legacySource ? "" : example };
  });
}

function templateLabel(template: MessageTemplate) {
  const name = String(template.name || template.id || "");
  return template.source === "waba" && template.language ? `${name} · ${template.language}` : name;
}

function templateKey(template: MessageTemplate) {
  return JSON.stringify([template.source, template.id, template.language]);
}

function getAutomaticValues(user: User | null, { contact, customer }: TemplateRecipient): AutomaticVariables {
  const contactName = contact?.name?.trim();
  return {
    atendente_nome: user?.NOME?.trim() || "",
    atendente_nome_exibição: user?.NOME_EXIBICAO?.trim() || user?.NOME?.trim() || "",
    cliente_cnpj: customer?.CPF_CNPJ?.trim() || "",
    cliente_razao: customer?.RAZAO?.trim() || "",
    contato_nome_completo: contactName ? getFullName(contactName) : "",
    contato_primeiro_nome: contactName ? getFirstName(contactName) : "",
    saudação_tempo: messageGreeting(),
  };
}

export default function SendTemplateModal({
  onClose, onSendTemplate, onSendBatch, recipients, transferCount = 0, sending = false, destinationLabel, progressLabel, customer, contact,
}: Props) {
  const { templates } = useWhatsappContext();
  const [selectedTemplate, setSelectedTemplate] = useState<MessageTemplate | null>(null);
  const [overrides, setOverrides] = useState<Record<number, VariableOverride>>({});
  const { user } = useAuthContext();
  const isWaba = selectedTemplate?.source === "waba";
  const wabaFields = wabaBodyFields(selectedTemplate);
  const positionalFields = positions(selectedTemplate?.text ?? "", gupshupPlaceholder).map((position) => ({
    position, example: "", source: undefined, value: overrides[position]?.manualValue ?? "",
  }));
  const prepared = (recipients ?? [{ contact, customer }]).map((recipient) => {
    const automaticValues = getAutomaticValues(user, recipient);
    const fields = isWaba ? wabaFields.map((field) => {
        const override = overrides[field.position];
        const source = override?.source ?? field.source;
        const value = source === "manual" ? override?.manualValue ?? "" : automaticValues[source];
        return { ...field, source, value };
      }) : positionalFields;
    return { ...recipient, fields };
  });
  const fieldValues = prepared[0]?.fields ?? [];
  const valuesByPosition = new Map(fieldValues.map(({ position, value }) => [position, value]));
  const templateText = selectedTemplate?.text.replace(isWaba ? wabaPlaceholder : gupshupPlaceholder, (match, key: string) =>
    valuesByPosition.get(Number(key)) || match,
  );
  const invalidPositions = isWaba && wabaFields.some((field, index) => field.position !== index + 1);
  const missing = prepared.find(({ fields }) => fields.some(({ value }) => isWaba ? !value.trim() : !value));
  const disabled = sending || !selectedTemplate || !templateText || invalidPositions || !prepared.length || Boolean(missing);

  const handleSend = () => {
    if (disabled || !selectedTemplate) return;
    const payloads = prepared.map(({ contact, customer, fields }) => {
      const values = fields.map(({ value }) => value);
      return {
        template: selectedTemplate,
        components: isWaba ? [] : values,
        templateVariables: {
          atendente_nome: user?.NOME || "atendente",
          atendente_nome_exibição: user?.NOME_EXIBICAO || "vendedor",
          cliente_cnpj: customer?.CPF_CNPJ || "000.000.000-00",
          cliente_razao: customer?.RAZAO || "CLIENTE NÃO CADASTRADO",
          contato_nome_completo: getFullName(contact?.name) || "Contato Nome Completo",
          contato_primeiro_nome: getFirstName(contact?.name) || "Contato",
          saudação_tempo: "Saudação Tempo",
          ...(isWaba && values.length ? { bodyValues: values } : {}),
        },
      };
    });
    if (recipients) onSendBatch?.(payloads);
    else if (payloads[0]) onSendTemplate?.(payloads[0]);
  };

  return (
    <div
      className="max-h-[95dvh] w-[40rem] max-w-[95vw] overflow-y-auto rounded-md bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200"
      onKeyDown={(event) => { if (sending && event.key === "Escape") event.stopPropagation(); }}
    >
      <header className="flex w-full items-center justify-between p-2">
        <h1>Enviar Template</h1>
        <IconButton onClick={onClose} disabled={sending}>
          <CloseIcon />
        </IconButton>
      </header>
      <div className="p-2">
        {destinationLabel && <p className="mb-2 text-sm">Destino do atendimento · {destinationLabel}</p>}
        {recipients && <p className="mb-2 text-sm">O template será enviado para {recipients.length} {recipients.length === 1 ? "contato" : "contatos"}. Os valores de cadastro são preenchidos para cada contato. Os valores manuais são iguais para todos.</p>}
        {transferCount > 0 && <p className="mb-2 text-sm">{transferCount} {transferCount === 1 ? "atendimento em andamento também será transferido" : "atendimentos em andamento também serão transferidos"}.</p>}
        {progressLabel && <p role="status">{progressLabel}</p>}
        <Autocomplete
          disabled={sending}
          options={templates}
          value={selectedTemplate}
          onChange={(_, value) => {
            setSelectedTemplate(value);
            setOverrides({});
          }}
          renderInput={(p) => <TextField label="Template" {...p} />}
          getOptionLabel={templateLabel}
          getOptionKey={templateKey}
          isOptionEqualToValue={(option, value) => templateKey(option) === templateKey(value)}
        />
      </div>
      <div className="p-2">
        {selectedTemplate && (
          <>
            <div className="mb-2 bg-slate-300 p-2 dark:bg-slate-700">
              {recipients && <p className="mb-1 text-sm font-medium">Prévia para {prepared[0]?.contact?.name}</p>}
              {templateText && <WhatsAppMessageText text={templateText} />}
            </div>
            {invalidPositions && <p role="alert">As variáveis do template precisam estar numeradas em sequência.</p>}
            {recipients && missing?.contact?.name && isWaba && missing.fields.some(field => field.source !== "manual" && !field.value.trim()) && (
              <p role="alert">Faltam dados no cadastro de {missing.contact.name}. Escolha outra origem para a variável ou informe um valor manual.</p>
            )}
            {fieldValues.length > 0 && (
              <div className="flex flex-col gap-2">
                {fieldValues.map(({ position, value, example, source }) => (
                  <div key={position} className={source ? "grid gap-2 sm:grid-cols-2" : undefined}>
                    {source && (
                      <TextField
                        size="small"
                        select
                        label={`Origem da variável ${position}`}
                        disabled={sending}
                        value={source}
                        onChange={(event) => {
                          const selected = templateVariableOptions.find((option) => option.source === event.target.value);
                          if (!selected) return;
                          setOverrides((current) => ({
                            ...current,
                            [position]: { ...current[position], source: selected.source },
                          }));
                        }}
                      >
                        {templateVariableOptions.map((option) => (
                          <MenuItem value={option.source} key={option.source}>{option.label}</MenuItem>
                        ))}
                      </TextField>
                    )}
                    <TextField
                      size="small"
                      disabled={sending}
                      value={value}
                      placeholder={source === "manual" ? example || undefined : undefined}
                      helperText={source && source !== "manual" && !value ? "Sem valor no cadastro. Você pode digitar na hora." : undefined}
                      onChange={(event) => {
                        const manualValue = event.target.value;
                        setOverrides((current) => ({ ...current, [position]: { source: "manual", manualValue } }));
                      }}
                      label={`Variável ${position}`}
                      required={isWaba}
                      fullWidth
                    />
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <div className="flex items-center justify-end gap-2 p-2">
        <Button variant="outlined" color="error" onClick={onClose} disabled={sending}>
          Cancelar
        </Button>
        <Button variant="outlined" color="success" onClick={handleSend} disabled={disabled}>
          Enviar
        </Button>
      </div>
    </div>
  );
}
