import { Button, IconButton, TextField } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useContext, useEffect, useState } from "react";
import { AppContext } from "../../../app-context";
import { WhatsappContext } from "../../../whatsapp-context";
import { toast } from "react-toastify";
import SelectCustomerInput from "@/lib/components/select-customer-input";
import { Customer } from "@/lib/sdk-local";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";

export default function EditContactModal() {
  const { closeModal } = useContext(AppContext);
  const { wppApi, currentChat, updateChatContact } = useContext(WhatsappContext);
  const [chatId] = useState(currentChat?.chatType === "wpp" ? currentChat.id : null);
  const chat = currentChat?.chatType === "wpp" && currentChat.id === chatId ? currentChat : null;
  const contact = chat?.contact;
  const [name, setName] = useState(contact?.name ?? "");
  const [customer, setCustomer] = useState<Customer | null>(chat?.customer ?? null);

  useEffect(() => {
    if (!contact) closeModal();
  }, [closeModal, contact]);

  if (!chat || !contact) return null;

  const handleEditContact = async () => {
    if (!wppApi.current) return;
    try {
      await wppApi.current.updateContact(contact.id, name, contact.customerId && contact.customerId > 0 ? contact.customerId : customer?.CODIGO || null);

      toast.success("Contato atualizado com sucesso!");
      updateChatContact(contact.id, name, customer);
      closeModal();
    } catch (err) {
      toast.error(sanitizeErrorMessage(err));
      console.error(err);
    }
  };

  return (
    <div className="max-h-[calc(100dvh-1.5rem)] w-[26rem] max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-md bg-white px-4 py-4 text-gray-800 dark:bg-slate-800 dark:text-white">
      <header className="flex items-center justify-between gap-2 pb-4 sm:pb-8">
        <h1 className="text-xl">Editar contato</h1>
        <IconButton aria-label="Fechar edição do contato" onClick={closeModal}>
          <CloseIcon />
        </IconButton>
      </header>
      <form className="flex flex-col gap-6">
        <TextField label="Nome" value={name} onChange={(e) => setName(e.target.value)} />
        <TextField label="Whatsapp" defaultValue={contact.phone} disabled />
        <SelectCustomerInput defaultValue={chat.customer} onChange={(c) => setCustomer(c)} disabled={Number(contact.customerId) > 0} />
        {Number(contact.customerId) > 0 && <p className="text-sm text-slate-500">O cliente vinculado não pode ser trocado nesta edição.</p>}
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="contained"
            color="secondary"
            className="flex-1 sm:flex-none sm:w-32"
            onClick={closeModal}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="contained"
            color="primary"
            className="flex-1 sm:flex-none sm:w-32"
            onClick={handleEditContact}
          >
            SALVAR
          </Button>
        </div>
      </form>
    </div>
  );
}
