import type { MessageTemplate } from "@/app/(private)/[instance]/whatsapp-context";
import { useSendableTemplates } from "@/lib/hooks/use-sendable-templates";
import { useAuthContext } from "@/app/auth-context";
import { Customer, User, WppContact } from "@/lib/sdk-local";
import CloseIcon from "@mui/icons-material/Close";
import { Autocomplete, Button, FormControlLabel, IconButton, MenuItem, Radio, RadioGroup, TextField } from "@mui/material";
import { useRef, useState } from "react";
import { cardSendValues, completeCards, previewButtonDestination, templateButtons, templateCards } from "../utils/template-buttons";
import TemplateInteractions from "./template-interactions";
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
  expectedClientId?: number;
  template: MessageTemplate;
  templateVariables: TemplateVariables;
  components: string[];
}

interface TemplateRecipient {
  contact?: Pick<WppContact, "name"> | null;
  customer?: Customer | null;
}

interface Props extends TemplateRecipient {
  channelId?: number;
  onClose?: () => void;
  allowWait?: boolean;
  onSendTemplate?: (data: SendTemplateData, wait: boolean) => void | Promise<void>;
  onSendBatch?: (data: SendTemplateData[], wait: boolean) => void | Promise<void>;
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
  channelId, allowWait, onClose, onSendTemplate, onSendBatch, recipients, transferCount = 0, sending: externalSending = false, destinationLabel, progressLabel, customer, contact,
}: Props) {
  const { templates, loading, error, reload, uploadMedia, clientId } = useSendableTemplates(channelId);
  const [selection, setSelectedTemplate] = useState<MessageTemplate | null>(null);
  const selectedTemplate = selection && templates.includes(selection) ? selection : null;
  const [overrides, setOverrides] = useState<Record<number, VariableOverride>>({});
  const [links, setLinks] = useState<Record<number, VariableOverride>>({});
  const [cardFields, setCardFields] = useState<Record<string, string>>({});
  const [wait, setWait] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState("");
  const submittingRef = useRef(false);
  const sending = submitting || externalSending || uploading !== null;
  const { user } = useAuthContext();
  const isWaba = selectedTemplate?.source === "waba";
  const waiting = !!allowWait && isWaba && wait;
  const buttons = templateButtons(selectedTemplate);
  const cards = templateCards(selectedTemplate);
  const dynamicLinks = buttons.filter((button) => button.dynamic);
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
    const urlValues: Record<string, string> = {};
    for (const { index } of dynamicLinks) {
      const source = links[index]?.source ?? "manual";
      urlValues[index] = (source === "manual" ? links[index]?.manualValue ?? "" : automaticValues[source]).trim();
    }
    return { ...recipient, fields, urlValues };
  });
  const fieldValues = prepared[0]?.fields ?? [];
  const valuesByPosition = new Map(fieldValues.map(({ position, value }) => [position, value]));
  const templateText = selectedTemplate?.text.replace(isWaba ? wabaPlaceholder : gupshupPlaceholder, (match, key: string) =>
    valuesByPosition.get(Number(key)) || match,
  );
  const invalidPositions = isWaba && wabaFields.some((field, index) => field.position !== index + 1);
  const missing = prepared.find(({ fields }) => fields.some(({ value }) => isWaba ? !value.trim() : !value));
  const invalidLink = prepared.find(({ urlValues }) => dynamicLinks.some((button) => !previewButtonDestination(button, urlValues[button.index])));
  const disabled = sending || !selectedTemplate || !templateText || invalidPositions || !prepared.length ||
    Boolean(missing || invalidLink) || !completeCards(cards, cardFields);

  const handleUpload = async (index: number, file: File) => {
    if (sending || submittingRef.current || !uploadMedia || !cards[index]) return;
    const isVideo = cards[index].format === "VIDEO";
    if (!file.size || file.size > (isVideo ? 16 : 5) * 1024 * 1024 ||
      (isVideo ? file.type !== "video/mp4" : !["image/png", "image/jpeg"].includes(file.type))) {
      setUploadError(`Cartão ${index + 1} · ${isVideo ? "Escolha um MP4 de até 16 MB." : "Escolha um JPEG ou PNG de até 5 MB."}`);
      return;
    }
    submittingRef.current = true;
    setUploading(index);
    setUploadError("");
    try {
      const mediaId = await uploadMedia(file);
      setCardFields((current) => ({ ...current, [`card:${index}:media`]: mediaId }));
    } catch {
      setUploadError(`Não foi possível enviar o arquivo do cartão ${index + 1} à Meta. Verifique o arquivo e o canal.`);
    } finally {
      submittingRef.current = false;
      setUploading(null);
    }
  };

  const handleSend = async () => {
    if (disabled || !selectedTemplate || submittingRef.current) return;
    const payloads = prepared.map(({ contact, customer, fields, urlValues }) => {
      const values = fields.map(({ value }) => value);
      return {
        expectedClientId: clientId,
        template: selectedTemplate,
        components: isWaba ? [] : values,
        templateVariables: {
          ...getAutomaticValues(user, { contact, customer }),
          ...(isWaba && values.length ? { bodyValues: values } : {}),
          ...(dynamicLinks.length ? { urlValues } : {}),
          ...(cards.length ? { cards: cardSendValues(cards, cardFields) } : {}),
        },
      };
    });
    submittingRef.current = true;
    setSubmitting(true);
    try {
      if (recipients) await onSendBatch?.(payloads, waiting);
      else if (payloads[0]) await onSendTemplate?.(payloads[0], waiting);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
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
        {allowWait && isWaba && (
          <RadioGroup row aria-label="Abertura do atendimento" value={waiting ? "wait" : "now"}
            onChange={(_, mode) => setWait(mode === "wait")}>
            <FormControlLabel value="now" control={<Radio size="small" />} label="Abrir atendimento agora" disabled={sending} />
            <FormControlLabel value="wait" control={<Radio size="small" />} label="Aguardar resposta" disabled={sending} />
          </RadioGroup>
        )}
        {waiting ? <p className="mb-2 text-sm">O envio não abre atendimento. Quando o cliente responder, o CRM seguirá a regra do template.</p>
          : destinationLabel && <p className="mb-2 text-sm">Destino do atendimento · {destinationLabel}</p>}
        {recipients && <p className="mb-2 text-sm">O template será enviado para {recipients.length} {recipients.length === 1 ? "contato" : "contatos"}. Os valores de cadastro são preenchidos para cada contato. Os valores manuais são iguais para todos.</p>}
        {transferCount > 0 && <p className="mb-2 text-sm">{transferCount} {waiting
          ? transferCount === 1 ? "atendimento em andamento ficará sem alterações" : "atendimentos em andamento ficarão sem alterações"
          : transferCount === 1 ? "atendimento em andamento também será transferido" : "atendimentos em andamento também serão transferidos"}.</p>}
        {progressLabel && <p role="status">{progressLabel}</p>}
        {error && (
          <div role="alert" className="mb-2 text-sm">
            {error} <Button size="small" onClick={reload}>Tentar novamente</Button>
          </div>
        )}
        {!error && !loading && selection && !selectedTemplate && (
          <p role="status" className="mb-2 text-sm">O catálogo mudou. Selecione o template novamente.</p>
        )}
        <Autocomplete
          disabled={sending || !!error}
          loading={loading}
          loadingText="Consultando templates…"
          noOptionsText="Nenhum template disponível"
          options={templates}
          value={selectedTemplate}
          onChange={(_, value) => {
            setSelectedTemplate(value);
            setOverrides({});
            setLinks({});
            setCardFields({});
            setUploadError("");
            if (value && value.source !== "waba") setWait(false);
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
              {buttons.map((button) => (
                <div key={button.index} className="mt-2 border-t border-current/20 pt-1 text-center text-sm">
                  <strong>{button.label}</strong>
                  {button.destination && <span className="block break-all">{previewButtonDestination(button, prepared[0]?.urlValues[button.index]) || button.destination}</span>}
                </div>
              ))}
            </div>
            {uploading !== null && <p role="status" className="text-sm">Enviando mídia do cartão {uploading + 1} à Meta…</p>}
            {uploadError && <p role="alert" className="text-sm">{uploadError}</p>}
            <TemplateInteractions template={selectedTemplate} values={cardFields} onChange={setCardFields} disabled={sending}
              upload={uploadMedia ? handleUpload : undefined} />
            {dynamicLinks.map(({ label, index }) => {
              const source = links[index]?.source ?? "manual";
              return (
                <div key={index} className="my-3 grid gap-2 sm:grid-cols-2">
                  <TextField size="small" select label={`Origem do link “${label}”`} value={source} disabled={sending}
                    onChange={(event) => setLinks((current) => ({ ...current, [index]: { source: event.target.value as TemplateVariableSource } }))}>
                    {templateVariableOptions.map((option) => <MenuItem key={option.source} value={option.source}>{option.label}</MenuItem>)}
                  </TextField>
                  <TextField size="small" label={`Valor do link “${label}”`}
                    value={source === "manual" ? links[index]?.manualValue ?? "" : prepared[0]?.urlValues[index] ?? ""}
                    disabled={sending || source !== "manual"} required
                    onChange={(event) => setLinks((current) => ({ ...current, [index]: { source: "manual", manualValue: event.target.value } }))} />
                </div>
              );
            })}
            {invalidLink && <p role="alert" className="mb-2 text-sm">Confira os valores dos links{recipients && invalidLink.contact?.name ? ` para ${invalidLink.contact.name}` : ""}.</p>}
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
          {waiting ? "Enviar e aguardar resposta" : "Enviar"}
        </Button>
      </div>
    </div>
  );
}
