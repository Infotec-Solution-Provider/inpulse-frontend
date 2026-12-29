"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  Alert,
  Button,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { createCacheScope } from "@/lib/cache/cache-scope";
import { hybridCache } from "@/lib/cache/hybrid-cache";
import { crmErrorDetails } from "@/lib/crm-customer-form";
import {
  customerAddresses,
  recipientVariables,
  saveDestinations,
  validRecipientEmail,
  type AddressDestination,
  type EmailCustomerDetail,
} from "@/lib/email-recipients";
import { crmMutationConfig } from "@/lib/sdk-local/crm-request-context";
import customersService from "@/lib/services/customers.service";
import { EmailAttendanceDialog } from "./crm-email/attendance";
import {
  EmailCustomerSearch,
  readEmailCustomer,
  RecipientChoice,
  useEmailCustomer,
} from "./email-recipient-picker";

const destinationLabels = {
  EMAIL: "E-mail principal",
  EMAIL2: "E-mail alternativo",
  CONTACT: "Novo contato",
};

function SaveAddress({
  detail,
  email,
  contact,
  reload,
}: {
  detail: EmailCustomerDetail;
  email: string;
  contact: string;
  reload: () => void;
}) {
  const { instance, token, user } = useAuthContext();
  const [destination, setDestination] = useState<AddressDestination | "">("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const pending = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const { customer } = detail;
  const options = saveDestinations(detail);
  const selected = destination && options.includes(destination) ? destination : options[0];
  if (!options.length || !user || !token) return null;
  const id = customer.CODIGO;
  async function save() {
    if (pending.current || !selected || !token || !user || uncertain || !validRecipientEmail(email))
      return;
    if (selected === "CONTACT" && !contact) return;
    pending.current = true;
    setSaving(true);
    setError("");
    let submitted = false;
    try {
      const context = { instance, token };
      const fresh = await readEmailCustomer(id, context);
      if (!active.current) return;
      if (
        !saveDestinations(fresh).includes(selected) ||
        customerAddresses(fresh).some((row) => row.email === email.toLowerCase())
      ) {
        setError("O cadastro mudou. Atualize a ficha antes de salvar.");
        setUncertain(true);
        return;
      }
      const config = crmMutationConfig(context);
      submitted = true;
      if (selected === "CONTACT") {
        await customersService.ax.post(
          `/api/customers/${id}/contacts`,
          { NOME: contact, EMAIL: email },
          config,
        );
      } else {
        await customersService.ax.patch(`/api/customers/${id}`, { [selected]: email }, config);
      }
      void hybridCache.invalidateResource(createCacheScope(instance, user.CODIGO), "customer-page");
      if (active.current) {
        toast.success("Endereço salvo na ficha do cliente.");
        reload();
      }
    } catch (failure) {
      if (!active.current) return;
      const info = crmErrorDetails(failure);
      const unknown =
        submitted && (!info.status || info.status >= 500 || info.outcome === "UNKNOWN");
      setUncertain(unknown);
      setError(
        unknown
          ? "Não foi possível confirmar a alteração. Confira a ficha antes de repetir."
          : info.message,
      );
    } finally {
      pending.current = false;
      if (active.current) setSaving(false);
    }
  }
  return (
    <Stack gap={1}>
      <Stack gap={1} direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }}>
        <TextField
          size="small"
          select
          label="Salvar em"
          value={selected}
          disabled={saving || uncertain}
          sx={{ minWidth: 190 }}
          onChange={(event) => setDestination(event.target.value as AddressDestination)}
        >
          {options.map((option) => (
            <MenuItem value={option} key={option}>
              {destinationLabels[option]}
            </MenuItem>
          ))}
        </TextField>
        <Button
          size="small"
          variant="outlined"
          onClick={() => void save()}
          disabled={saving || uncertain || (selected === "CONTACT" && !contact)}
        >
          {saving ? "Salvando…" : "Salvar na ficha"}
        </Button>
        <Typography variant="caption" color="text.secondary">
          {selected === "CONTACT" && !contact
            ? "Informe o nome para criar o contato."
            : "O envio do e-mail não altera a ficha."}
        </Typography>
      </Stack>
      {error && (
        <Alert
          severity="warning"
          action={uncertain && <Button onClick={reload}>Atualizar ficha</Button>}
        >
          {error}
        </Alert>
      )}
    </Stack>
  );
}

interface AttendanceWindowProps {
  open: boolean;
  instance: string;
  token: string;
  contextKey: string;
  location: "CALL" | "WHATSAPP";
  customerId: number | null;
  title: string;
  observation?: string;
  canSave: boolean;
  onClose: () => void;
  onSent: () => void;
}

export default function AttendanceEmailWindow({
  customerId,
  canSave,
  ...dialog
}: AttendanceWindowProps) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [choiceKey, setChoiceKey] = useState<string | null>(null);
  const [manualAddress, setAddress] = useState("");
  const [manualName, setName] = useState("");
  const id = customerId ?? selectedId;
  const { detail, choices, loading, failed, reload } = useEmailCustomer(id);
  const selected = choiceKey ?? (choices.length === 1 ? choices[0].key : "");
  const manual = selected === "manual" || (!loading && !choices.length);
  const email = manualAddress.trim();
  const contact = manualName.trim();
  const duplicate = choices.some((choice) => choice.email === email.toLowerCase());
  const invalid = Boolean(email && !validRecipientEmail(email));
  const recipient = useMemo(() => {
    if (loading) return null;
    if (!manual) return choices.find((choice) => choice.key === selected) ?? null;
    if (!email || invalid) return null;
    return {
      email,
      variables: recipientVariables(detail?.customer, contact),
      label: [contact, detail?.customer.RAZAO].filter(Boolean).join(" · "),
      key: `manual:${id ?? ""}:${email.toLowerCase()}`,
    };
  }, [email, contact, id, manual, invalid, selected, choices, detail, loading]);
  const chooseCustomer = (next: number | null) => {
    setSelectedId(next);
    setChoiceKey(email ? "manual" : null);
  };
  const picker = (
    <Stack gap={1}>
      {!customerId && !id && <EmailCustomerSearch onSelect={chooseCustomer} />}
      {id && (
        <Stack direction="row" gap={1} alignItems="center" justifyContent="space-between">
          <Typography variant="body2" fontWeight={600}>
            {detail ? detail.customer.RAZAO || detail.customer.FANTASIA : "Cliente"} · #{id}
          </Typography>
          {!customerId && (
            <Button size="small" onClick={() => chooseCustomer(null)}>
              Trocar cliente
            </Button>
          )}
        </Stack>
      )}
      {loading && <LinearProgress aria-label="Carregando dados do cliente" />}
      {failed && (
        <Alert severity="warning" action={<Button onClick={reload}>Tentar novamente</Button>}>
          Não foi possível consultar a ficha. Informe o e-mail para este envio.
        </Alert>
      )}
      {choices.length > 0 && (
        <TextField
          select
          size="small"
          label="Para"
          value={selected}
          onChange={(event) => setChoiceKey(event.target.value)}
          helperText={!selected ? "Escolha o destinatário ou informe outro e-mail." : undefined}
        >
          {choices.map((choice) => (
            <MenuItem key={choice.key} value={choice.key}>
              <RecipientChoice choice={choice} />
            </MenuItem>
          ))}
          <MenuItem value="manual">Informar outro e-mail</MenuItem>
        </TextField>
      )}
      {manual && (
        <Stack gap={1}>
          <Stack gap={1} direction={{ xs: "column", sm: "row" }}>
            <TextField
              fullWidth
              type="email"
              label="E-mail do destinatário"
              size="small"
              required
              autoComplete="off"
              value={manualAddress}
              onChange={(event) => {
                setChoiceKey("manual");
                setAddress(event.target.value);
              }}
              error={invalid}
              helperText={invalid ? "Informe um único e-mail válido." : undefined}
            />
            <TextField
              fullWidth
              label="Nome do contato"
              size="small"
              autoComplete="off"
              value={manualName}
              onChange={(event) => setName(event.target.value)}
            />
          </Stack>
          {duplicate && (
            <Typography color="text.secondary" variant="caption">
              Este e-mail já está na ficha.
            </Typography>
          )}
          {!id && (
            <Typography color="text.secondary" variant="caption">
              Você pode enviar sem cadastro ou buscar um cliente para usar seus dados neste e-mail.
            </Typography>
          )}
          {canSave && detail && email && !invalid && !duplicate && (
            <SaveAddress
              key={`${id}:${email}`}
              detail={detail}
              email={email}
              contact={contact}
              reload={reload}
            />
          )}
        </Stack>
      )}
    </Stack>
  );
  return <EmailAttendanceDialog {...dialog} recipient={recipient} recipientPicker={picker} />;
}
