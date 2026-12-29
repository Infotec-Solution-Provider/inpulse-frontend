"use client";

import {
  Alert,
  Autocomplete,
  Button,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { useAuthContext } from "@/app/auth-context";
import type { ContactCustomerSearchField } from "@/app/(private)/[instance]/(cruds)/customers/customers-context";
import {
  customerAddresses,
  type AddressChoice,
  type EmailCustomerDetail,
} from "@/lib/email-recipients";
import { crmMutationConfig, type CrmRequestContext } from "@/lib/sdk-local/crm-request-context";
import type { Customer } from "@/lib/sdk-local";
import customersService from "@/lib/services/customers.service";
import type { EmailRecipient } from "./crm-email/types";

const searchFields = {
  RAZAO: "Razão social",
  FANTASIA: "Nome fantasia",
  CODIGO: "Código do cliente",
  COD_ERP: "Código ERP",
  CPF_CNPJ: "CPF ou CNPJ",
} satisfies Record<ContactCustomerSearchField, string>;

export function EmailCustomerSearch({
  onSelect,
  disabled,
}: {
  onSelect: (customerId: number) => void;
  disabled?: boolean;
}) {
  const { instance, user, token } = useAuthContext();
  const [field, setField] = useState<ContactCustomerSearchField>("RAZAO");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{
    scope: string;
    customers: Customer[];
    failed?: boolean;
  }>();
  const term = field === "CPF_CNPJ" ? query.replace(/[.\/\-\s]/g, "") : query.trim();
  const hint =
    term && field === "CPF_CNPJ" && !/^\d{11}(?:\d{3})?$/.test(term)
      ? "Digite um CPF ou CNPJ completo."
      : term && field === "CODIGO" && !/^\d+$/.test(term)
        ? "O código do cliente deve conter apenas números."
        : "";
  const scope = user && instance ? [instance, user.CODIGO, field, term].join(":") : "";
  const current = result?.scope === scope ? result : undefined;
  useEffect(() => {
    if (!term || hint || disabled || !token || !scope) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await customersService.getCustomers(
          { page: "1", perPage: "20", [field]: term },
          { context: { instance, token }, signal: controller.signal },
        );
        const customers = result.data.filter(
          (customer) => Number.isSafeInteger(customer.CODIGO) && customer.CODIGO > 0,
        );
        if (!controller.signal.aborted) setResult({ scope, customers });
      } catch {
        if (!controller.signal.aborted) setResult({ scope, customers: [], failed: true });
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, field, scope, disabled, token, instance, hint]);

  return (
    <Stack direction={{ xs: "column", sm: "row" }} gap={1}>
      <TextField
        size="small"
        select
        label="Pesquisar por"
        value={field}
        disabled={disabled}
        sx={{ minWidth: 170 }}
        onChange={(event) => {
          setField(event.target.value as ContactCustomerSearchField);
          setQuery("");
        }}
      >
        {Object.entries(searchFields).map(([id, label]) => (
          <MenuItem key={id} value={id}>
            {label}
          </MenuItem>
        ))}
      </TextField>
      <Autocomplete<Customer>
        size="small"
        fullWidth
        disabled={disabled}
        value={null}
        options={current?.customers ?? []}
        inputValue={query}
        onInputChange={(_, value) => setQuery(value)}
        onChange={(_, customer) => {
          if (customer) onSelect(customer.CODIGO);
        }}
        loading={Boolean(term && !hint && !current)}
        loadingText="Buscando clientes…"
        noOptionsText={
          hint ||
          (current?.failed
            ? "Não foi possível buscar os clientes."
            : term
              ? "Nenhum cliente encontrado."
              : "Digite para buscar.")
        }
        getOptionKey={(customer) => customer.CODIGO}
        getOptionLabel={(customer) =>
          [
            customer.RAZAO || customer.FANTASIA,
            `#${customer.CODIGO}`,
            customer.COD_ERP && `ERP ${customer.COD_ERP}`,
          ]
            .filter(Boolean)
            .join(" · ")
        }
        filterOptions={(options) => options}
        renderInput={(params) => (
          <TextField {...params} label="Buscar cliente no CRM" placeholder={searchFields[field]} />
        )}
      />
    </Stack>
  );
}

export async function readEmailCustomer(
  id: number,
  context: CrmRequestContext,
  signal?: AbortSignal,
) {
  const {
    data: { data },
  } = await customersService.ax.get<{ data: EmailCustomerDetail }>(`/api/customers/${id}/full`, {
    ...crmMutationConfig(context),
    signal,
  });
  if (data?.customer?.CODIGO !== id || !Array.isArray(data.contacts))
    throw new Error("Ficha indisponível.");
  // Keep only the fields needed to compose the message, never the history or private notes.
  const { CODIGO, RAZAO, FANTASIA, COD_ERP, CONTATO_MAIL, EMAIL, EMAIL2 } = data.customer;
  return {
    customer: { CODIGO, RAZAO, FANTASIA, COD_ERP, CONTATO_MAIL, EMAIL, EMAIL2 },
    contacts: data.contacts.map(({ CODIGO, CLIENTE, NOME, EMAIL }) => ({
      CODIGO,
      CLIENTE,
      NOME,
      EMAIL,
    })),
    registrationAccess: data.registrationAccess,
  };
}

export function useEmailCustomer(id: number | null) {
  const { instance, user, token } = useAuthContext();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ scope: string; detail?: EmailCustomerDetail }>();
  const scope = id && id > 0 && user && token ? `${instance}:${user.CODIGO}:${id}:${revision}` : "";
  useEffect(() => {
    if (!scope || !id || !token) return;
    const controller = new AbortController();
    void readEmailCustomer(id, { instance, token }, controller.signal).then(
      (detail) => {
        if (!controller.signal.aborted) setResult({ scope, detail });
      },
      () => {
        if (!controller.signal.aborted) setResult({ scope });
      },
    );
    return () => controller.abort();
  }, [scope, id, token, instance]);
  const ready = Boolean(scope && result?.scope === scope);
  const detail = ready ? result?.detail : undefined;
  const choices = useMemo(() => (detail ? customerAddresses(detail) : []), [detail]);
  return {
    detail,
    choices,
    loading: Boolean(scope && !ready),
    failed: ready && !detail,
    reload: () => setRevision((v) => v + 1),
  };
}

export function RecipientChoice({ choice }: { choice: AddressChoice }) {
  return (
    <Stack minWidth={0} sx={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>
      <Typography variant="body2">
        {[choice.variables.CONTATO_MAIL, choice.email].filter(Boolean).join(" · ")}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {choice.origin}
      </Typography>
    </Stack>
  );
}

export function EmailCustomerLookup({
  onSelect,
  disabled,
}: {
  onSelect: (recipient: EmailRecipient) => void;
  disabled?: boolean;
}) {
  const [customerId, setCustomerId] = useState<number | null>(null);
  const { detail, choices, loading, failed, reload } = useEmailCustomer(customerId);
  if (!customerId) return <EmailCustomerSearch onSelect={setCustomerId} disabled={disabled} />;
  return (
    <Stack gap={1}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
        <Typography variant="body2" fontWeight={600}>
          {detail?.customer.RAZAO || detail?.customer.FANTASIA} · #{customerId}
        </Typography>
        <Button size="small" disabled={disabled} onClick={() => setCustomerId(null)}>
          Trocar cliente
        </Button>
      </Stack>
      {loading && <LinearProgress aria-label="Carregando destinatários" />}
      {failed && (
        <Alert severity="warning" action={<Button onClick={reload}>Tentar novamente</Button>}>
          Não foi possível consultar a ficha.
        </Alert>
      )}
      {detail &&
        (choices.length ? (
          <TextField
            select
            size="small"
            label="Escolher destinatário do CRM"
            value=""
            disabled={disabled}
            onChange={(event) => {
              const choice = choices.find((option) => option.key === event.target.value);
              if (!choice) return;
              onSelect(choice);
              setCustomerId(null);
            }}
          >
            {choices.map((choice) => (
              <MenuItem key={choice.key} value={choice.key}>
                <RecipientChoice choice={choice} />
              </MenuItem>
            ))}
          </TextField>
        ) : (
          <Alert severity="info">
            Nenhum e-mail válido na ficha. Você pode digitar o endereço na mensagem.
          </Alert>
        ))}
    </Stack>
  );
}
