"use client";

import { useAppContext } from "@/app/(private)/[instance]/app-context";
import { WhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import ContactCustomerPicker from "@/lib/components/contact-customer-picker";
import { Customer, WppContact } from "@/lib/sdk-local";
import { CheckCircleOutline, Close } from "@/lib/ui-system/crm-icons";
import { Autocomplete, Button, Chip, IconButton, InputAdornment, TextField } from "@mui/material";
import { Building2, LockKeyhole, UserRound, UserRoundPlus } from "lucide-react";
import { ChangeEvent, FormEvent, useContext, useId, useState } from "react";
import { useContactsContext } from "../../contacts-context";

interface ContactModalProps {
  contact?: WppContact & { CLIENTE_ID?: number; customer?: Customer | null };
}

function formatNationalPhone(digits: string) {
  if (digits.length < 3) return digits;

  const number = digits.slice(2);
  const split = digits.length > 10 ? 5 : 4;
  const prefix = number.slice(0, split);
  const suffix = number.slice(split);
  return "(" + digits.slice(0, 2) + ") " + prefix + (suffix ? "-" + suffix : "");
}

function formatRegisteredPhone(phone: string) {
  if (!phone) return "Não informado";
  if (!/^\+?[\d\s().-]+$/.test(phone)) return phone;
  const digits = phone.replace(/\D/g, "");
  if (/^55\d{10,11}$/.test(digits)) return "+55 " + formatNationalPhone(digits.slice(2));
  if (!phone.startsWith("+") && /^\d{10,11}$/.test(digits)) return formatNationalPhone(digits);
  return phone;
}

export default function ContactModal({ contact }: ContactModalProps) {
  const { createContact, updateContact, customerObjectMap } = useContactsContext();
  const { closeModal } = useAppContext();
  const { sectors } = useContext(WhatsappContext);
  const headingId = useId();
  const isEditMode = !!contact;
  const linkedCustomerId = [
    contact?.customerId,
    contact?.CLIENTE_ID,
    contact?.customer?.CODIGO,
  ].find((id): id is number => id != null && id > 0);
  const linkedCustomer =
    contact?.customer ?? (linkedCustomerId ? customerObjectMap.get(linkedCustomerId) : null);

  const [name, setName] = useState(contact?.name || "");
  const [phone, setPhone] = useState("");
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [registeringCustomer, setRegisteringCustomer] = useState(false);
  const [sectorIds, setSectorIds] = useState<number[]>(
    () => contact?.sectors?.map(({ sectorId }) => sectorId) ?? contact?.sectorIds ?? [],
  );
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const sectorNames = new Map(sectors?.map((sector) => [sector.id, sector.name]));
  const sectorLabel = (id: number) => sectorNames.get(id) || `Setor ${id}`;

  const phoneDigits = phone.replace(/\D/g, "");
  const hasInternationalPrefix = phone.startsWith("+");
  const phoneValid = !hasInternationalPrefix && /^[1-9]\d{9,10}$/.test(phoneDigits);
  const phoneError =
    hasInternationalPrefix && phoneDigits.length >= 2 && !phoneDigits.startsWith("55")
      ? "Use um telefone do Brasil (+55)."
      : phoneDigits.length > 11
        ? "O telefone com DDD deve ter 10 ou 11 dígitos."
        : phoneTouched && !phoneValid
          ? phoneDigits
            ? "Confira o DDD e complete o número."
            : "Informe o WhatsApp com DDD."
          : "";

  const handlePhoneChange = ({ target }: ChangeEvent<HTMLInputElement>) => {
    const input = target.value.trimStart();
    const digits = input.replace(/\D/g, "");
    const explicitPrefix = input.startsWith("+");
    const pastedCountryCode = /^55[\d\s().-]+$/.test(input) && digits.length >= 12;
    const stripCountryCode =
      digits.startsWith("55") && ((explicitPrefix && digits.length > 2) || pastedCountryCode);
    const nextDigits = stripCountryCode ? digits.slice(2) : digits;
    const formatted =
      explicitPrefix && !stripCountryCode ? "+" + digits : formatNationalPhone(nextDigits);
    setPhone(formatted);

    const cursor = target.selectionStart;
    if (cursor === null || cursor === target.value.length || formatted === target.value) return;
    let digitsBeforeCursor = target.value.slice(0, cursor).replace(/\D/g, "").length;
    if (stripCountryCode) digitsBeforeCursor = Math.max(0, digitsBeforeCursor - 2);
    let position = 0;
    while (position < formatted.length && digitsBeforeCursor > 0) {
      if (/\d/.test(formatted[position])) digitsBeforeCursor--;
      position++;
    }
    requestAnimationFrame(() => {
      if (document.activeElement === target && target.value === formatted) {
        target.setSelectionRange(position, position);
      }
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (registeringCustomer || !name.trim() || saving || (!isEditMode && !phoneValid)) return;

    setSaving(true);
    try {
      if (contact) {
        await updateContact(contact.id, name, sectorIds, selectedCustomer?.CODIGO);
      } else {
        await createContact(name, "55" + phoneDigits, sectorIds, selectedCustomer?.CODIGO);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      aria-labelledby={headingId}
      aria-modal="true"
      className="flex max-h-[calc(100dvh-24px)] w-[min(720px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl bg-[var(--ip-surface,white)] text-[var(--ip-text,#172033)] shadow-xl"
      onSubmit={handleSubmit}
      role="dialog"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-[var(--ip-border,#dbe1e8)] px-4 py-3 sm:px-6 sm:py-4">
        <span
          className="flex size-11 shrink-0 items-center justify-center rounded-xl"
          style={{
            background: "var(--ip-accent-soft, #e8f5ee)",
            color: "var(--ip-accent, #176748)",
          }}
        >
          {registeringCustomer ? (
            <Building2 size={21} aria-hidden />
          ) : isEditMode ? (
            <UserRound size={21} aria-hidden />
          ) : (
            <UserRoundPlus size={21} aria-hidden />
          )}
        </span>
        <h1 id={headingId} className="flex-1 text-xl font-semibold">
          {registeringCustomer ? "Novo cliente" : isEditMode ? "Editar contato" : "Novo contato"}
        </h1>
        {!registeringCustomer && (
          <IconButton aria-label="Fechar" onClick={closeModal} disabled={saving}>
            <Close />
          </IconButton>
        )}
      </header>

      <div className="min-h-0 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
        <div className={registeringCustomer ? "hidden" : "grid items-start gap-4 sm:grid-cols-2"}>
          <TextField
            label="Nome"
            placeholder="João Silva"
            value={name}
            onChange={(event) => setName(event.target.value)}
            fullWidth
            autoFocus
            required={!registeringCustomer}
            disabled={saving}
            autoComplete="name"
          />

          {contact ? (
            <TextField
              label="WhatsApp"
              value={formatRegisteredPhone(contact.phone)}
              helperText="Somente leitura"
              fullWidth
              slotProps={{
                inputLabel: { shrink: true },
                input: {
                  readOnly: true,
                  endAdornment: (
                    <InputAdornment position="end">
                      <LockKeyhole size={16} aria-hidden />
                    </InputAdornment>
                  ),
                  sx: {
                    bgcolor: "var(--ip-surface-muted, #f5f7fa)",
                    fontVariantNumeric: "tabular-nums",
                  },
                },
              }}
            />
          ) : (
            <TextField
              label="WhatsApp"
              placeholder="(51) 98765-4321"
              value={phone}
              onChange={handlePhoneChange}
              onBlur={() => setPhoneTouched(true)}
              fullWidth
              required={!registeringCustomer}
              disabled={saving}
              type="tel"
              autoComplete="tel-national"
              error={!!phoneError}
              helperText={
                phoneError || (phoneValid ? "Formato válido" : "Digite ou cole o número com DDD.")
              }
              slotProps={{
                inputLabel: { shrink: true },
                htmlInput: { inputMode: "tel" },
                formHelperText: {
                  "aria-live": "polite",
                  sx: { mx: 0 },
                },
                input: {
                  startAdornment: (
                    <InputAdornment
                      position="start"
                      sx={{ borderRight: 1, borderColor: "divider", pr: 1.25, mr: 1.25 }}
                    >
                      <span
                        aria-label="Código do Brasil, mais cinquenta e cinco"
                        className="whitespace-nowrap font-semibold tabular-nums"
                      >
                        BR +55
                      </span>
                    </InputAdornment>
                  ),
                  endAdornment: phoneValid && (
                    <InputAdornment position="end">
                      <CheckCircleOutline fontSize="small" color="success" />
                    </InputAdornment>
                  ),
                  sx: { "& input": { fontVariantNumeric: "tabular-nums" } },
                },
              }}
            />
          )}
        </div>

        <section
          aria-label={registeringCustomer ? undefined : "Vínculos do contato"}
          className={
            registeringCustomer
              ? "grid gap-4"
              : "mt-5 grid gap-4 border-t border-[var(--ip-border,#dbe1e8)] pt-4"
          }
        >
          <ContactCustomerPicker
            value={selectedCustomer}
            onChange={setSelectedCustomer}
            contactPhone={contact?.phone || (phoneValid ? `55${phoneDigits}` : undefined)}
            linkedCustomerId={linkedCustomerId}
            linkedCustomer={linkedCustomer}
            disabled={saving}
            onRegistrationChange={setRegisteringCustomer}
          />
          <Autocomplete
            className={registeringCustomer ? "hidden" : undefined}
            multiple
            size="small"
            filterSelectedOptions
            disabled={saving}
            options={Array.from(sectorNames.keys())}
            noOptionsText="Nenhum setor disponível"
            getOptionLabel={sectorLabel}
            value={sectorIds}
            onChange={(_, ids) => setSectorIds(ids)}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Setores"
                placeholder={sectorIds.length ? "" : "Selecione os setores"}
              />
            )}
            renderTags={(value, getTagProps) =>
              value.map((option, index) => {
                const { key, ...tagProps } = getTagProps({ index });
                return (
                  <Chip
                    key={key}
                    {...tagProps}
                    label={sectorLabel(option)}
                    variant="outlined"
                    size="small"
                  />
                );
              })
            }
          />
        </section>
      </div>

      {!registeringCustomer && (
        <footer className="grid shrink-0 grid-cols-2 gap-3 border-t border-[var(--ip-border,#dbe1e8)] px-4 py-3 sm:flex sm:justify-end sm:px-6">
          <Button
            type="button"
            onClick={closeModal}
            variant="outlined"
            color="inherit"
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="contained"
            loading={saving}
            disabled={!name.trim() || (!isEditMode && !phoneValid)}
          >
            {isEditMode ? "Salvar alterações" : "Cadastrar"}
          </Button>
        </footer>
      )}
    </form>
  );
}
