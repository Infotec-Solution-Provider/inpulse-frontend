"use client";

import { Box, Button, IconButton, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { toast } from "react-toastify";
import type { CreateCustomerDTO } from "@/lib/sdk-local";
import { useState } from "react";
import { useAppContext } from "@/app/(private)/[instance]/app-context";
import CloseIcon from "@mui/icons-material/Close";
import CustomerAddressLocality from "@/lib/components/customer-address-locality";
import CustomerDocumentInput from "@/lib/components/customer-document-input";
import CustomerPhoneFields from "@/lib/components/customer-phone-fields";
import { crmPhonePayload, operationalCustomerPhoneFields } from "@/lib/crm-phone-form";
import type { CustomerCrmDraft } from "@/lib/crm-customer-form";
import type { CustomerCrmRecord } from "@/lib/sdk-local/types/customer-crm.types";
import { useCustomersContext } from "../../customers-context";

const phoneFields = operationalCustomerPhoneFields.filter(({ name }) => !name.startsWith("OBS_"));

export default function CreateCustomerModal() {
  const { closeModal } = useAppContext();
  const { createCustomer } = useCustomersContext();
  const [draft, setDraft] = useState<CreateCustomerDTO>({ ATIVO: "SIM", RAZAO: "" });
  const [phones, setPhones] = useState<CustomerCrmDraft>({});
  const [phoneErrors, setPhoneErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (saving) return;
    if (!draft.RAZAO.trim()) {
      toast.error("Informe a razão social ou o nome.");
      return;
    }
    const validation = crmPhonePayload(phoneFields, phones as CustomerCrmRecord, undefined, false);
    setPhoneErrors(validation.errors);
    if (Object.keys(validation.errors).length) {
      toast.error(Object.values(validation.errors)[0]);
      return;
    }
    setSaving(true);
    try {
      const enteredPhones = Object.fromEntries(Object.entries(phones).filter(([, value]) => value != null && value !== ""));
      if (await createCustomer({ ...draft, ...enteredPhones })) closeModal();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box component="aside" role="dialog" aria-modal="true" aria-label="Novo cliente"
      className="flex max-h-[90dvh] w-[min(96vw,48rem)] flex-col overflow-hidden rounded-2xl shadow-xl"
      sx={{ bgcolor: "background.paper", color: "text.primary" }}>
      <Box component="header" className="flex items-center justify-between px-5 py-4"
        sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Typography component="h2" variant="h6" fontWeight={700}>Novo cliente</Typography>
        <IconButton onClick={closeModal} disabled={saving} aria-label="Fechar cadastro"><CloseIcon /></IconButton>
      </Box>
      <Stack spacing={2.5} className="min-h-0 overflow-y-auto px-5 py-4">
        <section aria-label="Identificação" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField size="small" label="Razão social ou nome" required autoFocus value={draft.RAZAO} disabled={saving}
            onChange={(event) => setDraft({ ...draft, RAZAO: event.target.value })} />
          <TextField size="small" label="Nome fantasia" disabled={saving}
            onChange={(event) => setDraft({ ...draft, FANTASIA: event.target.value })} />
          <CustomerDocumentInput kind="CPF_CNPJ" value={draft.CPF_CNPJ} disabled={saving}
            onChange={(CPF_CNPJ) => setDraft({ ...draft, CPF_CNPJ })} />
          <CustomerDocumentInput kind="IE_RG" value={draft.IE_RG} person={draft.PESSOA} state={draft.ESTADO} disabled={saving}
            onChange={(IE_RG) => setDraft({ ...draft, IE_RG })} />
          <TextField select size="small" label="Tipo de pessoa" value={draft.PESSOA ?? ""} disabled={saving}
            onChange={(event) => setDraft({ ...draft, PESSOA: event.target.value as "FIS" | "JUR" })}>
            <MenuItem value="">Selecione</MenuItem>
            <MenuItem value="FIS">Pessoa física</MenuItem>
            <MenuItem value="JUR">Pessoa jurídica</MenuItem>
          </TextField>
          <TextField select size="small" label="Ativo" value={draft.ATIVO} disabled={saving}
            onChange={(event) => setDraft({ ...draft, ATIVO: event.target.value as "SIM" | "NAO" })}>
            <MenuItem value="SIM">Sim</MenuItem>
            <MenuItem value="NAO">Não</MenuItem>
          </TextField>
          {draft.ATIVO === "NAO" && <TextField size="small" label="Motivo da inativação" multiline disabled={saving}
            slotProps={{ htmlInput: { maxLength: 4000 } }}
            onChange={(event) => setDraft({ ...draft, deactivationReason: event.target.value })} />}
          <TextField size="small" label="Código ERP" disabled={saving}
            onChange={(event) => setDraft({ ...draft, COD_ERP: event.target.value })} />
        </section>
        <section aria-label="Endereço" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CustomerAddressLocality state={draft.ESTADO ?? ""} city={draft.CIDADE ?? ""} cityMaxLength={60} disabled={saving}
            onChange={({ state, city }) => setDraft({ ...draft, ESTADO: state || null, CIDADE: city || null })} />
        </section>
        <CustomerPhoneFields fields={phoneFields} draft={phones} errors={phoneErrors} disabled={saving}
          onChange={(patch) => { setPhones((previous) => ({ ...previous, ...patch })); setPhoneErrors({}); }} />
      </Stack>
      <Box component="footer" className="flex justify-end gap-2 px-5 py-4"
        sx={{ borderTop: 1, borderColor: "divider" }}>
        <Button onClick={closeModal} disabled={saving}>Cancelar</Button>
        <Button variant="contained" onClick={() => void handleSubmit()} disabled={saving}>Cadastrar</Button>
      </Box>
    </Box>
  );
}
