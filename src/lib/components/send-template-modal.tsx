import { MessageTemplate, useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { useAuthContext } from "@/app/auth-context";
import { Customer, WppContact } from "@/lib/sdk-local";
import CloseIcon from "@mui/icons-material/Close";
import { Autocomplete, Button, IconButton, TextField } from "@mui/material";
import { useMemo, useState } from "react";
import { TemplateVariables } from "../types/chats.types";
import { getFirstName, getFullName } from "../utils/name";

export interface SendTemplateData {
  template: MessageTemplate;
  templateVariables: TemplateVariables;
  components: string[];
}

interface Props {
  onClose?: () => void;
  onSendTemplate?: (data: SendTemplateData) => void;
  contact?: WppContact | null;
  customer?: Customer | null;
}

type AutomaticVariables = Omit<TemplateVariables, "bodyValues">;
const wabaPlaceholder = /{{([1-9]\d*)}}/g;
const gupshupPlaceholder = /{{(\d+)}}/g;

function positions(text: string, pattern: RegExp) {
  const keys = Array.from(text.matchAll(pattern), (match) => Number(match[1]));
  return [...new Set(keys)].sort((first, second) => first - second);
}

function wabaBodyFields(template: MessageTemplate | null, automatic: AutomaticVariables) {
  if (template?.source !== "waba") return [];
  const components: unknown = template.raw?.components;
  if (!Array.isArray(components)) return [];
  const body = components.find((component) => component?.type === "BODY");
  if (typeof body?.text !== "string") return [];

  const exampleRows: unknown = body.example?.body_text;
  const exampleRow = Array.isArray(exampleRows) && Array.isArray(exampleRows[0]) ? exampleRows[0] : [];
  return positions(body.text, wabaPlaceholder).map((position) => {
    const sample: unknown = exampleRow[position - 1];
    const example = typeof sample === "string" ? sample : "";
    const defaultValue = Object.hasOwn(automatic, example) ? automatic[example as keyof AutomaticVariables] : "";
    return { position, example, defaultValue };
  });
}

function templateLabel(template: MessageTemplate) {
  const name = String(template.name || template.id || "");
  return template.source === "waba" && template.language ? `${name} · ${template.language}` : name;
}

function templateKey(template: MessageTemplate) {
  return JSON.stringify([template.source, template.id, template.language]);
}

export default function SendTemplateModal({ onClose, onSendTemplate, customer, contact }: Props) {
  const { templates } = useWhatsappContext();
  const [selectedTemplate, setSelectedTemplate] = useState<MessageTemplate | null>(null);
  const [variables, setVariables] = useState<Record<number, string>>({});
  const { user } = useAuthContext();

  const templateVariablesValues: AutomaticVariables = useMemo(
    () => ({
      atendente_nome: user?.NOME || "atendente",
      atendente_nome_exibição: user?.NOME_EXIBICAO || "vendedor",
      cliente_cnpj: customer?.CPF_CNPJ || "000.000.000-00",
      cliente_razao: customer?.RAZAO || "CLIENTE NÃO CADASTRADO",
      contato_nome_completo: getFullName(contact?.name) || "Contato Nome Completo",
      contato_primeiro_nome: getFirstName(contact?.name) || "Contato",
      saudação_tempo: "Saudação Tempo",
    }),
    [user?.NOME, user?.NOME_EXIBICAO, customer?.CPF_CNPJ, customer?.RAZAO, contact?.name],
  );

  const isWaba = selectedTemplate?.source === "waba";
  const wabaFields = wabaBodyFields(selectedTemplate, templateVariablesValues);
  const fieldValues = isWaba
    ? wabaFields.map((field) => ({ ...field, value: variables[field.position] ?? field.defaultValue }))
    : positions(selectedTemplate?.text ?? "", gupshupPlaceholder).map((position) => ({
        position, example: "", value: variables[position] ?? "",
      }));
  const valuesByPosition = new Map(fieldValues.map(({ position, value }) => [position, value]));
  const templateText = selectedTemplate?.text.replace(isWaba ? wabaPlaceholder : gupshupPlaceholder, (match, key: string) =>
    valuesByPosition.get(Number(key)) || match,
  );
  const invalidPositions = isWaba && wabaFields.some((field, index) => field.position !== index + 1);
  const disabled = !selectedTemplate || !templateText || invalidPositions ||
    fieldValues.some(({ value }) => isWaba ? !value.trim() : !value);

  const handleSend = () => {
    if (disabled || !onSendTemplate || !selectedTemplate) return;
    const values = fieldValues.map(({ value }) => value);
    onSendTemplate({
      template: selectedTemplate,
      components: isWaba ? [] : values,
      templateVariables: {
        ...templateVariablesValues,
        ...(isWaba && values.length ? { bodyValues: values } : {}),
      },
    });
  };

  return (
    <div className="max-h-[95dvh] w-[40rem] max-w-[95vw] overflow-y-auto rounded-md bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
      <header className="flex w-full items-center justify-between p-2">
        <h1>Enviar Template</h1>
        <IconButton onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </header>
      <div className="p-2">
        <Autocomplete
          options={templates}
          value={selectedTemplate}
          onChange={(_, value) => {
            setSelectedTemplate(value);
            setVariables({});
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
              {templateText?.split("\n").map((line, index) => <p key={index}>{line}</p>)}
            </div>
            {invalidPositions && <p role="alert">As variáveis do template precisam estar numeradas em sequência.</p>}
            {fieldValues.length > 0 && (
              <div className="flex flex-col gap-2">
                {fieldValues.map(({ position, value, example }) => (
                  <TextField
                    size="small"
                    key={position}
                    value={value}
                    placeholder={example || undefined}
                    onChange={(event) => setVariables((current) => ({ ...current, [position]: event.target.value }))}
                    label={`Variável ${position}`}
                    required={isWaba}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <div className="flex items-center justify-end gap-2 p-2">
        <Button variant="outlined" color="error" onClick={onClose}>
          Cancelar
        </Button>
        <Button variant="outlined" color="success" onClick={handleSend} disabled={disabled}>
          Enviar
        </Button>
      </div>
    </div>
  );
}
