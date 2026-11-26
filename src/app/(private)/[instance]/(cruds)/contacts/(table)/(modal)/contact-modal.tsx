"use client";

import { useAppContext } from "@/app/(private)/[instance]/app-context";
import { WhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import SelectCustomerInput from "@/lib/components/select-customer-input";
import { Customer, WppContact } from "@/lib/sdk-local";
import { CheckCircleOutline, Close } from "@/lib/ui-system/crm-icons";
import { Autocomplete, Button, Chip, IconButton, InputAdornment, TextField } from "@mui/material";
import { UserRound, UserRoundPlus } from "lucide-react";
import { ChangeEvent, FormEvent, useContext, useEffect, useId, useState } from "react";
import { useContactsContext } from "../../contacts-context";

interface ContactModalProps {
  contact?: WppContact & { customerId?: number; customer?: Customer };
}

function formatNationalPhone(digits: string) {
  if (digits.length < 3) return digits;

  const number = digits.slice(2);
  const split = digits.length > 10 ? 5 : 4;
  const prefix = number.slice(0, split);
  const suffix = number.slice(split);
  return "(" + digits.slice(0, 2) + ") " + prefix + (suffix ? "-" + suffix : "");
}

export default function ContactModal({ contact }: ContactModalProps) {
  const { createContact, updateContact, customerObjectMap } = useContactsContext();
  const { closeModal } = useAppContext();
  const { sectors } = useContext(WhatsappContext);
  const headingId = useId();
  const isEditMode = !!contact;
  const hasLinkedCustomer = !!contact?.customerId && contact.customerId > 0;

  const [name, setName] = useState(contact?.name || "");
  const [phone, setPhone] = useState("");
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedSectors, setSelectedSectors] = useState<Array<{ id: number; name: string }>>([]);
  const defaultCustomer =
    contact?.customer || (contact?.customerId ? customerObjectMap.get(contact.customerId) : null);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    defaultCustomer || null,
  );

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
    if (!name.trim() || saving || (!isEditMode && !phoneValid)) return;

    const sectorIds = selectedSectors.map((sector) => sector.id);
    setSaving(true);
    try {
      if (contact) {
        await updateContact(
          contact.id,
          name,
          sectorIds,
          hasLinkedCustomer ? contact.customerId : selectedCustomer?.CODIGO,
        );
      } else {
        await createContact(name, "55" + phoneDigits, sectorIds, selectedCustomer?.CODIGO);
      }
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (contact?.sectors) {
      setSelectedSectors(
        contact.sectors.map((sector) => ({
          id: sector.sectorId,
          name: sectors?.find((option) => option.id === sector.sectorId)?.name || "",
        })),
      );
    }
  }, [contact, sectors]);

  return (
    <form
      aria-labelledby={headingId}
      aria-modal="true"
      className="flex max-h-[calc(100dvh-24px)] w-[min(720px,calc(100vw-24px))] flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-slate-800"
      onSubmit={handleSubmit}
      role="dialog"
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-4 py-4 dark:border-slate-700 sm:gap-4 sm:px-7 sm:py-5">
        <span
          className="flex size-11 shrink-0 items-center justify-center rounded-xl"
          style={{
            background: "var(--ip-accent-soft, #e8f5ee)",
            color: "var(--ip-accent, #176748)",
          }}
        >
          {isEditMode ? (
            <UserRound size={21} aria-hidden />
          ) : (
            <UserRoundPlus size={21} aria-hidden />
          )}
        </span>
        <h1
          id={headingId}
          className="flex-1 text-xl font-semibold text-slate-900 dark:text-slate-100"
        >
          {isEditMode ? "Editar Contato" : "Cadastrar Contato"}
        </h1>
        <IconButton aria-label="Fechar" onClick={closeModal} disabled={saving}>
          <Close />
        </IconButton>
      </header>

      <div className="min-h-0 overflow-y-auto px-4 sm:px-7">
        <div
          className={
            isEditMode
              ? "py-5 sm:py-6"
              : "grid items-start gap-4 py-5 sm:grid-cols-[1fr_1.1fr] sm:gap-5 sm:py-6"
          }
        >
          <TextField
            label="Nome"
            placeholder="João Silva"
            value={name}
            onChange={(event) => setName(event.target.value)}
            fullWidth
            autoFocus
            required
            autoComplete="name"
          />

          {!isEditMode && (
            <TextField
              label="WhatsApp"
              placeholder="(51) 98765-4321"
              value={phone}
              onChange={handlePhoneChange}
              onBlur={() => setPhoneTouched(true)}
              fullWidth
              required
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
                  sx: { mx: 0, color: phoneValid ? "success.dark" : undefined },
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
          aria-label="Vínculos do contato"
          className="grid items-start gap-4 border-t border-slate-200 pb-5 pt-5 dark:border-slate-700 sm:grid-cols-[1.45fr_1fr] sm:gap-5 sm:pb-7 sm:pt-6"
        >
          <div className="min-w-0">
            <SelectCustomerInput
              defaultValue={selectedCustomer}
              onChange={setSelectedCustomer}
              disabled={hasLinkedCustomer}
            />
            {hasLinkedCustomer && (
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                O cliente vinculado não pode ser trocado nesta edição.
              </p>
            )}
          </div>
          <Autocomplete
            multiple
            options={sectors || []}
            getOptionLabel={(option) => option.name}
            isOptionEqualToValue={(option, value) => option.id === value.id}
            value={selectedSectors}
            onChange={(_, newValue) => setSelectedSectors(newValue)}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Setores"
                placeholder={selectedSectors.length ? "" : "Selecione os setores"}
              />
            )}
            renderTags={(value, getTagProps) =>
              value.map((option, index) => {
                const { key, ...tagProps } = getTagProps({ index });
                return (
                  <Chip
                    key={key}
                    {...tagProps}
                    label={option.name}
                    variant="outlined"
                    size="small"
                  />
                );
              })
            }
          />
        </section>
      </div>

      <footer className="grid shrink-0 grid-cols-2 gap-3 border-t border-slate-200 px-4 py-4 dark:border-slate-700 sm:flex sm:justify-end sm:px-7">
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
          {isEditMode ? "Salvar" : "Cadastrar"}
        </Button>
      </footer>
    </form>
  );
}
