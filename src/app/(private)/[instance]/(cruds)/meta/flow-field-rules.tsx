import { Alert, Button, Checkbox, FormControlLabel, MenuItem, Stack, TextField, Typography } from "@mui/material";
import type { MetaFlowField, MetaReplyOptions } from "@/lib/services/meta-management.service";

import { customerFields } from "@/lib/flow-customer-fields";

export function validFieldRules(fields: MetaFlowField[]) {
  const used = fields.map(f => f.crm).filter(Boolean);
  return new Set(used).size === used.length && new Set(fields.map(f => f.key)).size === fields.length &&
    fields.every(field => /^[a-zA-Z][a-zA-Z0-9_.-]{0,79}$/.test(field.key) &&
      !["flow_token", "prototype", "constructor"].includes(field.key) && field.label.trim() &&
      (!field.bot || /^[a-zA-Z][a-zA-Z0-9_-]{0,58}$/.test(field.key)) &&
      (!field.sectorId || field.equals?.trim()));
}

export function FlowFieldRules({ fields, onChange, sectors, disabled }: {
  fields: MetaFlowField[]; onChange: (fields: MetaFlowField[]) => void;
  sectors: MetaReplyOptions["sectors"]; disabled: boolean;
}) {
  const update = (index: number, value: Partial<MetaFlowField>) =>
    onChange(fields.map((field, i) => i === index ? { ...field, ...value } : field));
  return (
    <Stack spacing={1.5}>
      <Typography variant="subtitle2">Dados do formulário</Typography>
      <Typography variant="body2" color="text.secondary">
        Use as chaves devolvidas pelo formulário. Os campos não configurados ficam fora do atendimento.
        O operador revisa cada sugestão antes de alterar o cadastro.
      </Typography>
      {fields.map((field, index) => (
        <Stack key={index} spacing={1.5} sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1.5 }}>
          <Stack direction={{ xs: "column", sm: "row" }} gap={1}>
            <TextField size="small" label="Chave do campo" required disabled={disabled} value={field.key}
              onChange={e => update(index, { key: e.target.value.trim() })} />
            <TextField size="small" label="Rótulo" required disabled={disabled} value={field.label}
              onChange={e => update(index, { label: e.target.value.slice(0, 80) })} />
          </Stack>
          <Stack direction="row" flexWrap="wrap">
            {(["operator", "bot", "ai"] as const).map(role => (
              <FormControlLabel key={role} label={role === "operator" ? "Operador" : role === "bot" ? "Bot" : "Agente de IA"}
                control={<Checkbox size="small" checked={field[role]} disabled={disabled}
                  onChange={(_, checked) => update(index, { [role]: checked, ...(role === "operator" && !checked ? { crm: "" } : {}) })} />} />
            ))}
          </Stack>
          {field.bot && <Typography variant="caption">O bot usa a chave flow_{field.key}.</Typography>}
          {field.ai && <Alert severity="warning">Esse valor será enviado ao agente de IA durante o atendimento. Evite dados sensíveis.</Alert>}
          {field.operator && (
            <TextField select size="small" label="Sugestão para o cadastro" value={field.crm || "none"} disabled={disabled}
              onChange={e => update(index, { crm: e.target.value === "none" ? "" : e.target.value })}>
              <MenuItem value="none">Apenas exibir</MenuItem>
              {Object.entries(customerFields).map(([key, label]) => <MenuItem key={key} value={key}>{label}</MenuItem>)}
            </TextField>
          )}
          <TextField select size="small" label="Encaminhar por valor" value={field.sectorId || 0} disabled={disabled}
            onChange={e => update(index, { sectorId: Number(e.target.value) || undefined })}>
            <MenuItem value={0}>Usar destino padrão</MenuItem>
            {sectors.map(sector => <MenuItem key={sector.id} value={sector.id}>{sector.name}</MenuItem>)}
          </TextField>
          {field.sectorId && <TextField size="small" label="Quando a resposta for igual a" required value={field.equals ?? ""}
            disabled={disabled} onChange={e => update(index, { equals: e.target.value.slice(0, 250) })} />}
          <Button size="small" sx={{ alignSelf: "flex-end" }} disabled={disabled} color="error"
            onClick={() => onChange(fields.filter((_, i) => i !== index))}>Remover campo</Button>
        </Stack>
      ))}
      {!validFieldRules(fields) && <Alert severity="warning">Confira as chaves, os rótulos e os valores. Cada campo e cada destino de cadastro devem ser únicos.</Alert>}
      <Button variant="outlined" disabled={disabled || fields.length >= 48}
        onClick={() => onChange([...fields, { key: "", label: "", operator: false, bot: false, ai: false }])}>
        Configurar campo
      </Button>
    </Stack>
  );
}
