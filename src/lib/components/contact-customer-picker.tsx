"use client";

import {
  type ContactCustomerSearchField,
  useCustomersContext,
} from "@/app/(private)/[instance]/(cruds)/customers/customers-context";
import { formatContactPhoneInput, parseCustomerPrimaryPhone } from "@/lib/crm-contact-phone";
import { formatCustomerDocument } from "@/lib/customer-document";
import type { Customer } from "@/lib/sdk-local";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { Alert, Button, IconButton, MenuItem, TextField } from "@mui/material";
import { isAxiosError } from "axios";
import {
  ArrowLeft,
  Building2,
  Check,
  ChevronRight,
  LockKeyhole,
  Plus,
  Search,
  X,
} from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import CustomerDocumentInput from "./customer-document-input";

interface Props {
  value: Customer | null;
  onChange: (customer: Customer | null) => void;
  contactPhone?: string;
  linkedCustomerId?: number;
  linkedCustomer?: Customer | null;
  disabled?: boolean;
  onRegistrationChange?: (open: boolean) => void;
}

const searchFields = {
  RAZAO: { label: "Razão", placeholder: "Digite a razão social" },
  FANTASIA: { label: "Fantasia", placeholder: "Digite o nome fantasia" },
  CPF_CNPJ: { label: "CPF/CNPJ", placeholder: "Digite o CPF ou CNPJ" },
  CODIGO: { label: "Código Inpulse", placeholder: "Digite o Código Inpulse" },
  COD_ERP: { label: "Código ERP", placeholder: "Digite o Código ERP" },
} satisfies Record<ContactCustomerSearchField, { label: string; placeholder: string }>;

const emptyDraft = { name: "", fantasy: "", document: "", phone: "" };
const inset =
  "rounded-lg border border-[var(--ip-border,#dbe1e8)] bg-[var(--ip-surface-muted,#f5f7fa)]";
const muted = "text-[var(--ip-muted,#526273)]";

function CustomerIdentity({ customer }: { customer: Customer }) {
  const primary = customer.RAZAO || customer.FANTASIA || `Cliente ${customer.CODIGO}`;
  const document = customer.CPF_CNPJ?.trim();
  const details = [
    customer.FANTASIA && customer.FANTASIA !== primary ? customer.FANTASIA : "",
    document &&
      (/^[\d./-]+$/.test(document) ? formatCustomerDocument(document, "CPF_CNPJ") : document),
    `Código Inpulse ${customer.CODIGO}`,
    customer.COD_ERP && `ERP ${customer.COD_ERP}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <span className="grid min-w-0 flex-1 gap-0.5 break-words text-left">
      <strong className="text-sm font-semibold">{primary}</strong>
      <span className={`text-xs ${muted}`}>{details}</span>
    </span>
  );
}

export default function ContactCustomerPicker({
  value,
  onChange,
  contactPhone = "",
  linkedCustomerId,
  linkedCustomer,
  disabled,
  onRegistrationChange,
}: Props) {
  const { canCreateCustomer, searchContactCustomers, createCustomerForContact } =
    useCustomersContext();
  const titleId = useId();
  const resultsId = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const changeButton = useRef<HTMLButtonElement>(null);
  const resultList = useRef<HTMLUListElement>(null);
  const registrationPanel = useRef<HTMLDivElement>(null);
  const pending = useRef(false);
  const [field, setField] = useState<ContactCustomerSearchField>("RAZAO");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ key: string; customers: Customer[]; failed?: boolean }>();
  const [registration, setRegistration] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [error, setError] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [existingCustomer, setExistingCustomer] = useState<Customer>();
  const [saving, setSaving] = useState(false);
  const term = query.trim();
  const documentTerm = term.replace(/[.\/\-\s]/g, "");
  const searchHint =
    term && field === "CPF_CNPJ" && !/^\d{11}(?:\d{3})?$/.test(documentTerm)
      ? "Digite um CPF ou CNPJ completo."
      : term && field === "CODIGO" && !/^\d+$/.test(term)
        ? "O Código Inpulse deve conter apenas números."
        : "";
  const searchKey = `${field}:${term}`;
  const activeSearch = !registration && !value && !linkedCustomerId && Boolean(term) && !searchHint;
  const currentResult = result?.key === searchKey ? result : undefined;

  useEffect(() => {
    if (!activeSearch) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const customers = await searchContactCustomers(term, field, controller.signal);
        if (!controller.signal.aborted) setResult({ key: searchKey, customers });
      } catch {
        if (!controller.signal.aborted) setResult({ key: searchKey, customers: [], failed: true });
      }
    }, 300);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [activeSearch, field, searchContactCustomers, searchKey, term]);

  useEffect(() => {
    if (registration && saving) registrationPanel.current?.focus();
  }, [registration, saving]);

  function showRegistration() {
    if (!canCreateCustomer || disabled) return;
    const withoutResults =
      currentResult && !currentResult.failed && !currentResult.customers.length;
    const lettersOnly = /^[\p{L}\p{M}][\p{L}\p{M}\s.'-]+$/u.test(term);
    const document = /^[\d./\s-]+$/.test(term) ? term.replace(/\D/g, "") : "";
    // Providers can return an international phone without "+". Prefill only a recognizable Brazilian number.
    const brazilianContactPhone =
      /^55\d{10,11}$/.test(contactPhone.replace(/\D/g, "")) || /^\s*\(\d{2}\)/.test(contactPhone);
    setDraft({
      name: withoutResults && lettersOnly && field === "RAZAO" ? term : "",
      fantasy: withoutResults && lettersOnly && field === "FANTASIA" ? term : "",
      document:
        withoutResults && field === "CPF_CNPJ" && [11, 14].includes(document.length)
          ? document
          : "",
      phone:
        brazilianContactPhone && parseCustomerPrimaryPhone(contactPhone)
          ? formatContactPhoneInput(contactPhone)
          : "",
    });
    setError("");
    setPhoneError("");
    setExistingCustomer(undefined);
    setRegistration(true);
    onRegistrationChange?.(true);
  }

  function returnToContact(customer?: Customer) {
    if (pending.current) return;
    if (customer) onChange(customer);
    setRegistration(false);
    onRegistrationChange?.(false);
    requestAnimationFrame(() => {
      (customer ? changeButton : addButton).current?.focus();
    });
  }

  function updateDraft(values: Partial<typeof emptyDraft>) {
    setDraft((previous) => ({ ...previous, ...values }));
    setError("");
    if (values.phone !== undefined) setPhoneError("");
    setExistingCustomer(undefined);
  }

  async function createAndSelect() {
    if (pending.current || disabled || !canCreateCustomer) return;
    const name = draft.name.trim();
    if (!name) {
      setError("Informe a razão social ou o nome.");
      nameInput.current?.focus();
      return;
    }
    if (draft.document && ![11, 14].includes(draft.document.length)) {
      setError("Informe um CPF ou CNPJ completo.");
      return;
    }
    const phone = parseCustomerPrimaryPhone(draft.phone);
    if (!phone) {
      setPhoneError("Informe um telefone brasileiro completo com DDD.");
      phoneInput.current?.focus();
      return;
    }
    pending.current = true;
    setSaving(true);
    setError("");
    setExistingCustomer(undefined);
    let created: Customer | undefined;
    try {
      created = await createCustomerForContact({
        RAZAO: name,
        ATIVO: "SIM",
        ...phone,
        ...(draft.fantasy.trim() ? { FANTASIA: draft.fantasy.trim() } : {}),
        ...(draft.document ? { CPF_CNPJ: draft.document } : {}),
      });
    } catch (cause) {
      setError(sanitizeErrorMessage(cause) || "Não foi possível cadastrar o cliente.");
      const httpError = isAxiosError(cause)
        ? cause
        : cause instanceof Error
          ? cause.cause
          : undefined;
      if (isAxiosError(httpError) && httpError.response?.status === 409 && draft.document) {
        try {
          const [first, ...others] = await searchContactCustomers(draft.document, "CPF_CNPJ");
          if (first && !others.length && first.CPF_CNPJ?.replace(/\D/g, "") === draft.document) {
            setExistingCustomer(first);
          }
        } catch {
          // Keep the original registration error visible.
        }
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
    if (created) returnToContact(created);
  }

  function handleRegistrationKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      returnToContact();
    }
    if (
      event.key === "Enter" &&
      !event.nativeEvent.isComposing &&
      event.target instanceof HTMLInputElement
    ) {
      event.preventDefault();
      void createAndSelect();
    }
  }

  function handleSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "ArrowDown"))
      return;
    event.preventDefault();
    resultList.current?.querySelector("button")?.focus();
  }

  function handleResultKey(event: KeyboardEvent<HTMLUListElement>) {
    const row = (event.target as HTMLElement).closest("li");
    if (!row) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      searchInput.current?.focus();
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      row.nextElementSibling?.querySelector("button")?.focus();
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      (row.previousElementSibling?.querySelector("button") ?? searchInput.current)?.focus();
    }
  }

  if (registration) {
    return (
      <div
        className="grid gap-4"
        ref={registrationPanel}
        tabIndex={-1}
        onKeyDown={handleRegistrationKey}
      >
        <p className={`text-sm ${muted}`}>
          Ao concluir, o cliente ficará selecionado no formulário do contato.
        </p>
        <TextField
          size="small"
          label="Razão social ou nome"
          autoFocus
          inputRef={nameInput}
          value={draft.name}
          disabled={saving}
          onChange={(event) => updateDraft({ name: event.target.value })}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <CustomerDocumentInput
            kind="CPF_CNPJ"
            value={draft.document}
            disabled={saving}
            onChange={(document) => updateDraft({ document })}
          />
          <TextField
            size="small"
            label="Nome fantasia"
            value={draft.fantasy}
            disabled={saving}
            onChange={(event) => updateDraft({ fantasy: event.target.value })}
          />
        </div>
        <TextField
          size="small"
          type="tel"
          label="Telefone com DDD"
          placeholder="(51) 98765-4321"
          autoComplete="tel-national"
          required
          inputRef={phoneInput}
          value={draft.phone}
          disabled={saving}
          error={Boolean(phoneError)}
          helperText={phoneError || undefined}
          onChange={(event) => updateDraft({ phone: event.target.value })}
        />
        {error && <Alert severity="error">{error}</Alert>}
        {existingCustomer && (
          <div className={`grid gap-2 p-2.5 ${inset}`}>
            <CustomerIdentity customer={existingCustomer} />
            <Button
              type="button"
              className="justify-self-start"
              onClick={() => returnToContact(existingCustomer)}
            >
              Selecionar cliente existente
            </Button>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outlined"
            color="inherit"
            disabled={saving}
            startIcon={<ArrowLeft size={16} />}
            onClick={() => returnToContact()}
          >
            Voltar
          </Button>
          <Button
            type="button"
            variant="contained"
            loading={saving}
            disabled={disabled || !canCreateCustomer}
            onClick={() => void createAndSelect()}
          >
            Cadastrar e selecionar
          </Button>
        </div>
      </div>
    );
  }

  if (linkedCustomerId) {
    return (
      <div className={`flex min-w-0 items-center gap-3 px-3 py-2.5 ${inset}`}>
        <Building2 size={19} className={`shrink-0 ${muted}`} aria-hidden />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <p className={`text-xs ${muted}`}>Cliente vinculado</p>
          {linkedCustomer ? (
            <CustomerIdentity customer={linkedCustomer} />
          ) : (
            <p className="text-sm font-medium">Cliente {linkedCustomerId}</p>
          )}
        </div>
        <LockKeyhole
          size={16}
          className={`shrink-0 ${muted}`}
          aria-label="Vínculo somente leitura"
          role="img"
        />
      </div>
    );
  }

  const customers = currentResult?.customers ?? [];
  return (
    <section className="grid min-w-0 gap-2" aria-labelledby={titleId}>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-1">
        <h3 id={titleId} className="text-sm font-semibold">
          Cliente <span className={`text-xs font-normal ${muted}`}>Opcional</span>
        </h3>
        {!value && canCreateCustomer && (
          <Button
            type="button"
            ref={addButton}
            variant="outlined"
            size="small"
            disabled={disabled}
            startIcon={<Plus size={16} />}
            onClick={showRegistration}
          >
            Novo cliente
          </Button>
        )}
      </div>
      {value ? (
        <div className={`flex flex-wrap items-center gap-2 p-2.5 ${inset}`}>
          <Check size={17} aria-hidden />
          <CustomerIdentity customer={value} />
          <Button
            type="button"
            ref={changeButton}
            size="small"
            disabled={disabled}
            onClick={() => {
              onChange(null);
              requestAnimationFrame(() => searchInput.current?.focus());
            }}
          >
            Alterar
          </Button>
          <IconButton
            type="button"
            aria-label="Remover seleção de cliente"
            disabled={disabled}
            size="small"
            onClick={() => {
              setQuery("");
              onChange(null);
              requestAnimationFrame(() => searchInput.current?.focus());
            }}
          >
            <X size={16} />
          </IconButton>
        </div>
      ) : (
        <>
          <div className={`grid min-w-0 sm:grid-cols-[9.5rem_minmax(0,1fr)] ${inset}`}>
            <TextField
              select
              label="Buscar por"
              size="small"
              variant="standard"
              value={field}
              disabled={disabled}
              sx={{
                minWidth: 0,
                px: 1.5,
                pt: 0.5,
                pb: 0.75,
                borderBottom: { xs: 1, sm: 0 },
                borderRight: { sm: 1 },
                borderColor: "divider",
              }}
              slotProps={{
                inputLabel: { sx: { ml: 1.5, mt: 0.5 } },
                input: { disableUnderline: true },
              }}
              onChange={(event) => {
                setField(event.target.value as ContactCustomerSearchField);
              }}
            >
              {Object.entries(searchFields).map(([key, { label }]) => (
                <MenuItem key={key} value={key}>
                  {label}
                </MenuItem>
              ))}
            </TextField>
            <div className="flex min-w-0 items-center gap-2 rounded-b-lg bg-[var(--ip-surface,white)] px-3 focus-within:ring-1 focus-within:ring-[var(--ip-accent)] sm:rounded-r-lg sm:rounded-bl-none">
              <Search size={17} className={muted} aria-hidden />
              <input
                type="search"
                className="min-h-11 min-w-0 flex-1 bg-transparent text-base focus-visible:!outline-none sm:text-sm"
                ref={searchInput}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                }}
                onKeyDown={handleSearchKey}
                disabled={disabled}
                autoComplete="off"
                inputMode={field === "CPF_CNPJ" || field === "CODIGO" ? "numeric" : "search"}
                placeholder={searchFields[field].placeholder}
                aria-label={`Buscar cliente por ${searchFields[field].label}`}
                aria-controls={resultsId}
              />
            </div>
          </div>
          <div className={inset} id={resultsId} hidden={!term}>
            <p role="status" className={`px-3 py-2 text-xs ${muted}`}>
              {searchHint ||
                (!currentResult
                  ? "Buscando clientes…"
                  : currentResult.failed
                    ? "Busca indisponível. Altere o termo para tentar novamente."
                    : customers.length === 0
                      ? "Nenhum cliente encontrado."
                      : customers.length === 1
                        ? "1 cliente encontrado"
                        : customers.length < 20
                          ? `${customers.length} clientes encontrados`
                          : "Primeiros 20 clientes encontrados")}
            </p>
            {customers.length > 0 && (
              <ul
                ref={resultList}
                className="max-h-52 overflow-y-auto"
                aria-label="Clientes encontrados"
                onKeyDown={handleResultKey}
              >
                {customers.map((customer) => (
                  <li key={customer.CODIGO} className="border-t border-[var(--ip-border,#dbe1e8)]">
                    <button
                      type="button"
                      className="flex min-h-12 w-full items-center gap-2 px-3 py-2 hover:bg-[var(--ip-accent-soft)] focus-visible:bg-[var(--ip-accent-soft)]"
                      disabled={disabled}
                      onClick={() => {
                        onChange(customer);
                        requestAnimationFrame(() => changeButton.current?.focus());
                      }}
                    >
                      <Building2 size={17} className={`shrink-0 ${muted}`} aria-hidden />
                      <CustomerIdentity customer={customer} />
                      <span className="flex shrink-0 items-center gap-1 text-xs text-[var(--ip-accent)]">
                        <span className="hidden sm:inline">Selecionar</span>
                        <ChevronRight size={15} aria-hidden />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
