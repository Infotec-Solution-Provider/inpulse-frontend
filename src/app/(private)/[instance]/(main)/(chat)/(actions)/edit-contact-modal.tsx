import { useAuthContext } from "@/app/auth-context";
import ContactCustomerPicker from "@/lib/components/contact-customer-picker";
import type { Customer, DataResponse, WppContact } from "@/lib/sdk-local";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import CloseIcon from "@mui/icons-material/Close";
import { Alert, Button, CircularProgress, Dialog, IconButton, TextField } from "@mui/material";
import { Building2, UserRound } from "lucide-react";
import { type FormEvent, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { toast } from "react-toastify";
import { AppContext } from "../../../app-context";
import { WhatsappContext } from "../../../whatsapp-context";
import useChatActionScope from "./use-chat-action-scope";

type ContactEditorProps = {
  customer?: Customer | null;
  readOnly?: boolean;
  onClose: () => void;
  onSaved: (contact: WppContact, linkedCustomer?: Customer) => void;
} & (
  | { contact: WppContact; dialog?: boolean; contactId?: never }
  | { contactId: number; dialog: true; contact?: never }
);

export function ContactEditor({ contact, contactId: requestedId, customer, dialog = false, readOnly = false, onClose, onSaved }: ContactEditorProps) {
  const { wppApi } = useContext(WhatsappContext);
  const { instance, user } = useAuthContext();
  const scope = useChatActionScope();
  const headingId = useId();
  const [verifiedContact, setVerifiedContact] = useState<WppContact>();
  const [name, setName] = useState(contact?.name ?? "");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [registeringCustomer, setRegisteringCustomer] = useState(false);
  const customerRegistrationOpened = useRef(false);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const contactId = requestedId ?? contact.id;
  const editingContact = dialog ? verifiedContact : contact;
  const customerId = editingContact?.customerId;
  const linkedCustomerId = customerId && customerId > 0 ? customerId : undefined;

  useEffect(() => {
    if (!dialog) return;
    const controller = new AbortController();
    wppApi.current.ax.get<DataResponse<WppContact>>(`/api/whatsapp/contacts/${contactId}`, {
      signal: controller.signal,
    }).then(({ data: { data } }) => {
      if (controller.signal.aborted) return;
      if (data?.id !== contactId || data.instance !== instance || data.isDeleted ||
          data.whatsappId?.endsWith("@g.us") || (data.isOnlyAdmin && user?.NIVEL !== "ADMIN")) {
        setLoadError("Contato indisponível para este perfil ou empresa.");
        return;
      }
      setName(data.name);
      setVerifiedContact(data);
    }).catch((error) => {
      if (!controller.signal.aborted) {
        setLoadError(sanitizeErrorMessage(error) ?? "Não foi possível abrir este contato para edição.");
      }
    });
    return () => controller.abort();
  }, [contactId, dialog, instance, user?.NIVEL, wppApi]);

  const handleClose = () => {
    if (!pending.current && !registeringCustomer) onClose();
  };

  const handleRegistrationChange = useCallback((open: boolean) => {
    if (open) customerRegistrationOpened.current = true;
    setRegisteringCustomer(open);
  }, []);

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextName = name.trim();
    if (readOnly || !scope.isActive() || !editingContact || pending.current || registeringCustomer || !nextName) return;
    pending.current = true;
    setSaving(true);
    setSaveError("");
    try {
      const newCustomer = linkedCustomerId ? undefined : selectedCustomer ?? undefined;
      const updated = await wppApi.current.updateContact(contactId, nextName, newCustomer?.CODIGO);
      if (!scope.isActive()) return;
      if (updated?.id !== contactId || updated.instance !== instance) {
        setSaveError("Não foi possível confirmar a atualização do contato.");
        return;
      }
      onSaved(updated, newCustomer?.CODIGO === updated.customerId ? newCustomer : undefined);
      toast.success("Contato atualizado com sucesso!");
    } catch (error) {
      if (scope.isActive()) {
        setSaveError(sanitizeErrorMessage(error) ?? "Não foi possível salvar o contato.");
      }
    } finally {
      pending.current = false;
      if (scope.isActive()) setSaving(false);
    }
  };

  const form = (
    <div
      role={dialog ? undefined : "dialog"}
      aria-modal={dialog ? undefined : true}
      aria-labelledby={dialog ? undefined : headingId}
      className="flex max-h-[calc(100dvh-1.5rem)] w-[min(720px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl bg-[var(--ip-surface,white)] text-[var(--ip-text,#172033)] shadow-xl dark:bg-[var(--ip-surface,#232329)] dark:text-[var(--ip-text,#f3eff9)]"
      onKeyDown={(event) => {
        if (event.key === "Escape" && (registeringCustomer || pending.current)) {
          event.stopPropagation();
        }
      }}
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-[var(--ip-border,#dbe1e8)] px-4 py-3 sm:px-6 sm:py-4">
        <span
          className="flex size-11 shrink-0 items-center justify-center rounded-xl"
          style={{
            background: "var(--ip-accent-soft, #e8f5ee)",
            color: "var(--ip-accent, #176748)",
          }}
        >
          {registeringCustomer ? <Building2 size={21} aria-hidden /> : <UserRound size={21} aria-hidden />}
        </span>
        <h1 id={headingId} className="flex-1 text-xl font-semibold">
          {registeringCustomer ? "Novo cliente" : readOnly ? "Consultar contato" : "Editar contato"}
        </h1>
        {!registeringCustomer && (
          <IconButton aria-label={readOnly ? "Fechar consulta do contato" : "Fechar edição do contato"} onClick={handleClose} disabled={saving}>
            <CloseIcon />
          </IconButton>
        )}
      </header>
      {loadError ? <Alert className="m-4" severity="error">{loadError}</Alert> : editingContact ? (
        <form className="flex min-h-0 flex-col" onSubmit={handleSave}>
          <div className="min-h-0 space-y-4 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
            {!registeringCustomer && (
              <div className="grid items-start gap-4 border-b border-[var(--ip-border,#dbe1e8)] pb-4 sm:grid-cols-2">
                <TextField
                  label="Nome"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  disabled={saving}
                  autoFocus={!readOnly && !customerRegistrationOpened.current}
                  slotProps={{ htmlInput: { readOnly } }}
                  required={!readOnly}
                />
                <TextField
                  label="WhatsApp"
                  value={editingContact.phone}
                  helperText="Somente leitura"
                  disabled
                />
              </div>
            )}
            {(!readOnly || linkedCustomerId) && <ContactCustomerPicker
              value={selectedCustomer}
              onChange={setSelectedCustomer}
              contactPhone={editingContact.phone}
              linkedCustomerId={linkedCustomerId}
              linkedCustomer={customer?.CODIGO === linkedCustomerId ? customer : null}
              disabled={readOnly || saving}
              onRegistrationChange={handleRegistrationChange}
            />}
            {saveError && !registeringCustomer && <Alert severity="error">{saveError}</Alert>}
          </div>
          {!registeringCustomer && (
            <footer className="grid shrink-0 grid-cols-2 gap-3 border-t border-[var(--ip-border,#dbe1e8)] px-4 py-3 sm:flex sm:justify-end sm:px-6">
              <Button
                type="button"
                variant="outlined"
                color="inherit"
                onClick={handleClose}
                disabled={saving}
              >
                {readOnly ? "Fechar" : "Cancelar"}
              </Button>
              {!readOnly && <Button
                type="submit"
                variant="contained"
                className="ip-action-solid"
                data-action-tone="edit"
                startIcon={<ActionIcon name="check-circle" />}
                loading={saving}
                disabled={!name.trim()}
              >
                Salvar
              </Button>}
            </footer>
          )}
        </form>
      ) : (
        <CircularProgress className="m-4" size={24} aria-label="Carregando contato" />
      )}
    </div>
  );

  return dialog ? (
    <Dialog open onClose={handleClose} aria-labelledby={headingId} maxWidth={false} slotProps={{ paper: { sx: { m: 1.5 } } }}>
      {form}
    </Dialog>
  ) : form;
}

export default function EditContactModal() {
  const { closeModal } = useContext(AppContext);
  const { currentChat, updateChatContact } = useContext(WhatsappContext);
  const [chatId] = useState(currentChat?.chatType === "wpp" ? currentChat.id : null);
  const chat = currentChat?.chatType === "wpp" && currentChat.id === chatId ? currentChat : null;
  const contact = chat?.contact;

  useEffect(() => {
    if (!contact) closeModal();
  }, [closeModal, contact]);

  if (!chat || !contact) return null;

  return (
    <ContactEditor
      contact={contact}
      customer={chat.customer}
      onClose={closeModal}
      onSaved={(updated, newCustomer) => {
        updateChatContact(updated.id, updated.name, newCustomer);
        closeModal();
      }}
    />
  );
}
