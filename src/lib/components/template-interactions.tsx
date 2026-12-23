import { Button, MenuItem, TextField } from "@mui/material";
import type { MessageTemplate } from "@/app/(private)/[instance]/whatsapp-context";
import { templateButtons, templateCards } from "../utils/template-buttons";
import { inpulseMessageVariables } from "../utils/message-variables";

type Props = {
  template: MessageTemplate;
  values: Record<string, string>;
  onChange: (values: Record<string, string>) => void;
  agent?: boolean;
  disabled?: boolean;
  upload?: (index: number, file: File) => void;
};

/** Operator-entered values are per submission. Only CRM sources and verified media IDs may be saved on an agent. */
export default function TemplateInteractions({ template, values, onChange, agent, disabled, upload }: Props) {
  const cards = templateCards(template);
  const fields = (id: string, label: string, media = false) => {
    const choose = !!agent && !media;
    return (
      <TextField key={id} label={label} select={choose} required size="small" fullWidth disabled={disabled}
        value={values[id] ?? ""} onChange={(event) => onChange({ ...values, [id]: event.target.value })}
        inputProps={media ? { inputMode: "numeric", maxLength: 32 } : undefined}
        helperText={media ? "Use o ID da mídia enviada para este número. A amostra de aprovação é diferente." : undefined}>
        {choose && inpulseMessageVariables.map(({ source, label }) => (
          <MenuItem key={source} value={source}>{label}</MenuItem>
        ))}
      </TextField>
    );
  };
  const buttons = templateButtons(template);
  if (!cards.length && !(agent && buttons.length)) return null;
  return (
    <div className="my-3 grid gap-3">
      {agent && buttons.map((button) => button.dynamic
        ? fields(`url:${button.index}`, `Origem do link “${button.label}”`)
        : <span className="break-all text-sm" key={button.index}>{button.label} {button.destination}</span>)}
      {cards.map(({ index, body, format, positions, buttons }) => (
        <fieldset key={index} className="grid min-w-0 gap-3 rounded-md border border-current/25 p-3">
          <legend className="px-1 text-sm font-semibold">Cartão {index + 1} · {format === "VIDEO" ? "Vídeo" : "Imagem"}</legend>
          {body && <p className="break-words text-sm">{body}</p>}
          {!agent && upload && (
            <div className="flex flex-wrap items-center gap-2">
              <Button component="label" variant="outlined" size="small" disabled={disabled}>
                {format === "VIDEO" ? "Enviar vídeo à Meta" : "Enviar imagem à Meta"}
                <input type="file" hidden disabled={disabled} accept={format === "VIDEO" ? "video/mp4" : "image/jpeg,image/png"}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) upload(index, file);
                  }} />
              </Button>
              <span className="text-xs">{format === "VIDEO" ? "MP4 de até 16 MB" : "JPEG ou PNG de até 5 MB"} ou informe o ID abaixo.</span>
            </div>
          )}
          {fields(`card:${index}:media`, `ID da mídia de envio · cartão ${index + 1}`, true)}
          {positions.map((position) => fields(`card:${index}:body:${position}`, `Variável ${position} do cartão ${index + 1}`))}
          {buttons.map((button) => button.dynamic
            ? fields(`card:${index}:url:${button.index}`, `${agent ? "Origem" : "Valor"} do link “${button.label}”`)
            : <span className="break-all text-sm" key={button.index}>{button.label} {button.destination}</span>)}
        </fieldset>
      ))}
    </div>
  );
}
