"use client";

import { Alert, Box, Button, IconButton, MenuItem, Stack, Tab, Tabs, TextField, Typography } from "@mui/material";
import { toast } from "react-toastify";
import type { CreateCustomerDTO } from "@/lib/sdk-local";
import { useEffect, useRef, useState } from "react";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { useAppContext } from "@/app/(private)/[instance]/app-context";
import CloseIcon from "@mui/icons-material/Close";
import CustomerAddressLocality from "@/lib/components/customer-address-locality";
import CustomerDocumentInput from "@/lib/components/customer-document-input";
import CustomerPhoneFields from "@/lib/components/customer-phone-fields";
import { crmPhonePayload, operationalCustomerPhoneFields } from "@/lib/crm-phone-form";
import type { CustomerCrmDraft } from "@/lib/crm-customer-form";
import type { CustomerCrmRecord } from "@/lib/sdk-local/types/customer-crm.types";
import { useCustomersContext } from "../../customers-context";
import { useAuthContext } from "@/app/auth-context";
import { CustomerCrmEditor } from "@/lib/components/crm-customer-management";
import { validateCustomerLocality } from "@/lib/customer-locality-validation";

const phoneFields = operationalCustomerPhoneFields.filter(({ name }) => !name.startsWith("OBS_"));

// Ao desabilitar o campo focado, o Modal devolve o foco ao contêiner externo.
// Nesse caso, Escape também precisa passar pela proteção do cadastro.
function useDialogHostClose(close: () => void) {
  const dialog = useRef<HTMLElement>(null);
  useEffect(() => {
    const host = dialog.current?.parentElement;
    if (!host) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target !== host || event.key !== "Escape" || event.defaultPrevented) return;
      event.stopPropagation();
      close();
    };
    host.addEventListener("keydown", onKeyDown);
    return () => host.removeEventListener("keydown", onKeyDown);
  }, [close]);
  return dialog;
}

export default function CreateCustomerModal() {
  const { token, user, instance } = useAuthContext();
  const { closeModal } = useAppContext();
  const { loadCustomers } = useCustomersContext();
  const { parameters } = useWhatsappContext();
  const fullRegistration = user?.NIVEL === "ADMIN" && isFeatureEnabled(parameters, FEATURE_FLAGS.crmCustomers);
  const scope = JSON.stringify([instance, user?.CODIGO, fullRegistration]);
  const openedFor = useRef(scope);
  const expired = !token || !user || openedFor.current !== scope;
  const closeRequest = useRef<(() => void) | null>(null);
  const close = () => closeRequest.current ? closeRequest.current() : closeModal();
  const dialog = useDialogHostClose(close);
  useEffect(() => {
    if (expired) closeModal();
  }, [expired, closeModal]);
  if (expired || !token || !user) return null;
  if (!fullRegistration) return <OperationalCreateCustomerModal token={token} />;
  return (
    <Box ref={dialog} component="aside" role="dialog" aria-modal="true" aria-label="Novo cliente"
      onKeyDown={event => { if (event.key === "Escape" && !event.defaultPrevented) { event.stopPropagation(); close(); } }}
      className="ip-customer-detail-modal flex min-h-0 flex-col overflow-hidden rounded-2xl shadow-xl"
      sx={{ width: "min(calc(100vw - 24px), 70rem)", height: "min(90dvh, 54rem)", bgcolor: "background.paper", color: "text.primary" }}>
      <Box component="header" className="flex items-center justify-between px-5 py-4" sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Typography component="h2" variant="h6" fontWeight={700}>Novo cliente</Typography>
        <IconButton onClick={close} aria-label="Fechar cadastro"><CloseIcon /></IconButton>
      </Box>
      <Box className="min-h-0 flex-1 overflow-y-auto p-5">
        <CustomerCrmEditor instance={instance} userId={user.CODIGO} token={token} embedded={{
          active: true, canEdit: true, refreshVersion: 0, closeRequestRef: closeRequest,
          onClose: closeModal, onChange: () => { void loadCustomers(); }, onCreated: closeModal,
        }} />
      </Box>
    </Box>
  );
}

function OperationalCreateCustomerModal({ token }: { token: string }) {
  const { closeModal } = useAppContext();
  const { createCustomer, loadCustomers } = useCustomersContext();
  const [draft, setDraft] = useState<CreateCustomerDTO>({ ATIVO: "SIM", RAZAO: "" });
  const [phones, setPhones] = useState<CustomerCrmDraft>({});
  const [phoneErrors, setPhoneErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const [tab, setTab] = useState("main");
  const pending = useRef(false);
  const activeToken = useRef<string | null>(token);
  useEffect(() => {
    activeToken.current = token;
    return () => { activeToken.current = null; };
  }, [token]);
  const close = () => { if (!pending.current) closeModal(); };
  const dialog = useDialogHostClose(close);

  const handleSubmit = async () => {
    if (pending.current || token !== activeToken.current) return;
    if (!draft.RAZAO.trim()) {
      toast.error("Informe a razão social ou o nome.");
      setTab("main");
      return;
    }
    const validation = crmPhonePayload(phoneFields, phones as CustomerCrmRecord, undefined, false);
    setPhoneErrors(validation.errors);
    if (Object.keys(validation.errors).length) {
      toast.error(Object.values(validation.errors)[0]);
      setTab("phones");
      return;
    }
    pending.current = true;
    setSaving(true);
    setProblem("");
    try {
      const localityError = await validateCustomerLocality(draft.ESTADO, draft.CIDADE);
      if (token !== activeToken.current) return;
      if (localityError) { setProblem(localityError); setTab("address"); return; }
      const enteredPhones = Object.fromEntries(Object.entries(phones).filter(([, value]) => value != null && value !== ""));
      if (await createCustomer({ ...draft, ...enteredPhones }) && token === activeToken.current) {
        closeModal();
        void loadCustomers();
      }
    } finally {
      pending.current = false;
      if (activeToken.current) setSaving(false);
    }
  };

  return (
    <Box ref={dialog} component="aside" role="dialog" aria-modal="true" aria-label="Novo cliente"
      onKeyDown={event => { if (event.key === "Escape" && !event.defaultPrevented) { event.stopPropagation(); close(); } }}
      className="flex min-h-0 flex-col overflow-hidden rounded-2xl shadow-xl"
      sx={{ width: "min(calc(100vw - 24px), 70rem)", height: "min(90dvh, 54rem)", bgcolor: "background.paper", color: "text.primary" }}>
      <Box component="header" className="flex items-center justify-between px-5 py-4"
        sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Typography component="h2" variant="h6" fontWeight={700}>Novo cliente</Typography>
        <IconButton onClick={close} disabled={saving} aria-label="Fechar cadastro"><CloseIcon /></IconButton>
      </Box>
      <Tabs value={tab} onChange={(_, value: string) => setTab(value)} variant="scrollable" scrollButtons="auto" aria-label="Seções do novo cliente">
        <Tab value="main" label="Cliente" /><Tab value="address" label="Endereço" /><Tab value="phones" label="Telefones" />
      </Tabs>
      <Stack spacing={2.5} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <section hidden={tab !== "main"} aria-label="Cliente" className={tab === "main" ? "grid grid-cols-1 gap-3 sm:grid-cols-2" : "hidden"}>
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
        <section hidden={tab !== "address"} aria-label="Endereço" className={tab === "address" ? "grid grid-cols-1 gap-3 sm:grid-cols-2" : "hidden"}>
          <CustomerAddressLocality state={draft.ESTADO ?? ""} city={draft.CIDADE ?? ""} cityMaxLength={60} disabled={saving}
            onChange={({ state, city }) => {
              setDraft({ ...draft, ESTADO: state || null, CIDADE: city || null });
              setProblem("");
            }} />
          {problem && <Alert severity="error">{problem}</Alert>}
        </section>
        <Box hidden={tab !== "phones"}><CustomerPhoneFields fields={phoneFields} draft={phones} errors={phoneErrors} disabled={saving}
          onChange={(patch) => { setPhones((previous) => ({ ...previous, ...patch })); setPhoneErrors({}); }} /></Box>
      </Stack>
      <Box component="footer" className="flex justify-end gap-2 px-5 py-4"
        sx={{ borderTop: 1, borderColor: "divider" }}>
        <Button onClick={close} disabled={saving}>Cancelar</Button>
        <Button variant="contained" onClick={() => void handleSubmit()} disabled={saving}>Cadastrar</Button>
      </Box>
    </Box>
  );
}
