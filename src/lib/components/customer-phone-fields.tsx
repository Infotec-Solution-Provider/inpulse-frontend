"use client";

import { Add, Close, PhoneOutlined } from "@mui/icons-material";
import { Box, Button, Stack, TextField, Typography } from "@mui/material";
import { useState } from "react";
import { OperationalIconButton } from "@/lib/ui-system";
import { crmPhoneSlots } from "@/lib/crm-phone-form";
import type { CustomerCrmDraft } from "@/lib/crm-customer-form";
import type { CustomerCrmField } from "@/lib/sdk-local/types/customer-crm.types";

export const customerPhoneKeys: ReadonlySet<string> = new Set(crmPhoneSlots.flat());

export default function CustomerPhoneFields({
  fields,
  draft,
  onChange,
  errors = {},
  disabled,
  readOnly,
  locked,
}: {
  fields: CustomerCrmField[];
  draft: CustomerCrmDraft;
  onChange: (patch: CustomerCrmDraft) => void;
  errors?: Record<string, string>;
  disabled?: boolean;
  readOnly?: boolean;
  locked?: (name: string) => boolean;
}) {
  const [added, setAdded] = useState<string[]>([]);
  const available = crmPhoneSlots.filter(([area, number]) =>
    fields.some((field) => field.name === area) && fields.some((field) => field.name === number)
  );
  const visible = available.filter((slot) => added.includes(slot[1]) || slot.some((name) => Boolean(draft[name])));
  const next = available.find((slot) => !visible.includes(slot));
  const busy = Boolean(disabled || readOnly);

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
        <Typography variant="subtitle2" fontWeight={700}>Telefones</Typography>
        {!readOnly && (
          <Button size="small" startIcon={<Add fontSize="small" />} disabled={busy || !next}
            onClick={() => { if (next) setAdded((current) => [...current, next[1]]); }}>
            Adicionar telefone
          </Button>
        )}
      </Stack>
      {!visible.length && (
        <Typography variant="body2" color={errors.FONE1 ? "error.main" : "text.secondary"} role={errors.FONE1 ? "alert" : undefined}>
          {errors.FONE1 ?? "Nenhum telefone cadastrado"}
        </Typography>
      )}
      {visible.map((slot) => {
        const index = crmPhoneSlots.indexOf(slot) + 1;
        const renderInput = (name: string, label: string, part: number) => {
          const field = fields.find((item) => item.name === name);
          if (!field) return null;
          const entered = draft[name];
          return (
            <TextField
              key={name}
              size="small"
              fullWidth
              label={["DDD", "Número", "Descrição", "Observações"][part]}
              value={part === 0 && entered === 0 ? "" : entered ?? ""}
              disabled={disabled}
              error={Boolean(errors[name])}
              helperText={errors[name]}
              multiline={part === 3}
              autoFocus={part === 0 && added.includes(slot[1])}
              onChange={(event) => {
                const raw = event.target.value;
                const value = part < 2 ? raw.replace(/\D/g, "").slice(0, part === 0 ? 2 : 9) : raw;
                onChange({ [name]: value ? (part === 0 ? Number(value) : value) : field.nullable ? null : part === 0 ? 0 : "" });
              }}
              slotProps={{
                input: { readOnly: readOnly || locked?.(name) },
                htmlInput: {
                  "aria-label": label,
                  inputMode: part < 2 ? "tel" : undefined,
                  maxLength: part >= 2 ? field.maxLength : undefined,
                },
              }}
            />
          );
        };

        return (
          <Box key={slot[1]} component="section" aria-label={`Dados do telefone ${index}`}
            sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: { xs: 1.5, sm: 2 }, minWidth: 0 }}>
            <Stack direction="row" alignItems="center" gap={1} mb={1.25}>
              <PhoneOutlined color="primary" fontSize="small" />
              <Typography variant="body2" fontWeight={700} sx={{ flex: 1 }}>Telefone {index}</Typography>
              {!readOnly && !slot.some(name => locked?.(name)) && (
                <OperationalIconButton label={`Remover telefone ${index}`} disabled={busy}
                  onClick={() => {
                    setAdded((current) => current.filter((name) => name !== slot[1]));
                    const cleared: CustomerCrmDraft = {};
                    for (const name of slot) {
                      const field = fields.find((item) => item.name === name);
                      if (field && draft[name] != null && draft[name] !== "" && draft[name] !== 0) {
                        cleared[name] = field.nullable ? null : field.type === "integer" ? 0 : "";
                      }
                    }
                    if (Object.keys(cleared).length) onChange(cleared);
                  }}>
                  <Close fontSize="small" />
                </OperationalIconButton>
              )}
            </Stack>
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(70px, 1fr) minmax(0, 2fr)", sm: "minmax(80px, 0.6fr) minmax(0, 1.4fr) minmax(0, 2fr)" }, gap: 1.25 }}>
              {renderInput(slot[0], `DDD do telefone ${index}`, 0)}
              {renderInput(slot[1], `Telefone ${index}`, 1)}
              <Box sx={{ gridColumn: { xs: "1 / -1", sm: "auto" } }}>
                {renderInput(slot[2], `Descrição do telefone ${index}`, 2)}
              </Box>
              {fields.some((field) => field.name === slot[3]) && (
                <Box sx={{ gridColumn: "1 / -1" }}>
                  {renderInput(slot[3], `Observações do telefone ${index}`, 3)}
                </Box>
              )}
            </Box>
          </Box>
        );
      })}
    </Stack>
  );
}
