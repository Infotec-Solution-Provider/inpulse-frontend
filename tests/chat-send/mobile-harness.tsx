import { Modal } from "@mui/material";
import { useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import AppProvider, { useAppContext } from "../../src/app/(private)/[instance]/app-context";
import EditContactModal from "../../src/app/(private)/[instance]/(main)/(chat)/(actions)/edit-contact-modal";
import ChatAttachmentPreview from "../../src/app/(private)/[instance]/(main)/(chat)/chat-attachment-preview";
import ChatProvider, { ChatContext } from "../../src/app/(private)/[instance]/(main)/(chat)/chat-context";
import ChatSendMessageArea from "../../src/app/(private)/[instance]/(main)/(chat)/chat-send-message-area";
import MessageReactions from "../../src/app/(private)/[instance]/(main)/(chat)/message-reactions";
import MessageFile from "../../src/app/(private)/[instance]/(main)/(chat)/message-file";
import { useAttendanceBackNavigation } from "../../src/app/(private)/[instance]/(main)/attendance-back-navigation";
import StartChatModal from "../../src/app/(private)/[instance]/(main)/(chats-menu)/(start-chat-modal)/start-chat-modal";
import StartInternalChatModal from "../../src/app/(private)/[instance]/(main)/(chats-menu)/(start-internal-chat-modal)/start-internal-chat-modal";
import type { SendTemplateData } from "../../src/lib/components/send-template-modal";
import { UserRole, type ChatTransferTarget, type Customer, type StartChatDestination, type WppContact } from "../../src/lib/sdk-local";
import "../../src/app/(private)/[instance]/(main)/attendance.css";
import "./mobile-harness.css";
import {
  AuthContext, InternalChatContext, WhatsappContext, internal, state, switchChat,
  useEnvironment, whatsapp,
} from "./doubles";

const channels = [{ id: 23, name: "Canal de atendimento", type: "WABA" }];
const users = Array.from({ length: 25 }, (_, index) => ({
  CODIGO: index + 2, NOME: `Pessoa da equipe ${index + 1}`, SETOR: 1,
}));
const media = [
  { fileId: 1, fileType: "image/svg+xml", fileName: "foto.svg" },
  { fileId: 2, fileType: "video/mp4", fileName: "video.mp4" },
  { fileId: 3, fileType: "audio/ogg", fileName: "audio.ogg" },
  { fileId: 4, fileType: "application/pdf", fileName: "documento-com-nome-extenso.pdf" },
];
const recorded = {
  get sentTexts() { return state.sends.map(({ data }) => data.text); },
  selectedUsers: [] as number[],
  contactQueries: [] as Record<string, string | number | boolean>[],
  contactDetails: [] as number[],
  customerQueries: state.customerQueries,
  customerCreations: state.customerCreations,
  customerContactAdds: [] as Array<{ customerId: number; name: string; phone: string; monitor?: boolean }>,
  startedFromTarget: [] as number[],
  contactUpdates: [] as Array<{ contactId: number; name: string; customerId?: number | null }>,
  chatContactUpdates: [] as Array<{ contactId: number; name: string; customerId?: number }>,
  chatStarts: [] as {
    contactId: number;
    templateId?: string;
    bodyValues?: string[];
    destination?: StartChatDestination;
    openOnStart?: boolean;
    monitor?: boolean;
  }[],
  transfers: [] as { chatId: number; target: ChatTransferTarget; reason?: string }[],
};
declare global {
  interface Window { mobileChatHarness: typeof recorded }
}
window.mobileChatHarness = recorded;

function Workspace({ close, showContactEdit }: { close: () => void; showContactEdit: boolean }) {
  const { state } = useContext(ChatContext);
  const { openModal } = useAppContext();
  return (
    <section aria-label="Conversa" className="ip-attendance-chat flex min-h-0 flex-col">
      <button type="button" onClick={close}>Voltar para conversas</button>
      {showContactEdit && (
        <button type="button" onClick={() => openModal(<EditContactModal />)}>Editar contato da conversa</button>
      )}
      <div className="ip-message-history min-h-0 flex-1 overflow-auto" aria-label="Histórico">
        {media.map((item) => (
          <div key={item.fileId} className="ip-message-bubble mb-2 flex w-max flex-col items-center" data-testid="media-bubble">
            <MessageFile {...item} fileSize="100" />
          </div>
        ))}
      </div>
      <MessageReactions identity="wpp:23:1" onChange={async () => {}} />
      {state.file && !state.sendAsAudio
        ? <ChatAttachmentPreview file={state.file} />
        : <ChatSendMessageArea />}
    </section>
  );
}

function Application() {
  const environment = useEnvironment();
  const query = new URLSearchParams(window.location.search);
  const auth = query.get("perfil") === "admin"
    ? { ...environment.auth, user: { ...environment.auth.user, NIVEL: UserRole.ADMIN } }
    : environment.auth;
  const [open, setOpen] = useState(false);
  const [modal, setModal] = useState<ReactNode>(null);
  const close = useCallback(() => setOpen(false), []);
  const globalChannel = useRef(channels[0]);
  const chatsChannels = useRef(new Map<number, number>());
  const contactNames = useRef(new Map<number, string>());
  const contactCustomerIds = useRef(new Map<number, number>());
  const linkedContact = useRef<WppContact | null>(null);
  const detachedContact = query.has("contato-avulso");
  const contactPhone = detachedContact ? "554733314300" : "5551999999999";
  const editableContact = (id: number): WppContact => ({
    id,
    instance: auth.instance,
    name: contactNames.current.get(id) ?? `Contato de teste ${id}`,
    phone: contactPhone,
    whatsappId: `${contactPhone}@c.us`,
    customerId: contactCustomerIds.current.get(id) ?? (detachedContact ? undefined : 24),
    isDeleted: false,
    isBlocked: false,
    isOnlyAdmin: false,
    sectors: [{ contactId: id, sectorId: 1 }],
  });
  useAttendanceBackNavigation(open, close);
  const wppApi = useRef({
    ax: {
      get: async (url: string) => {
        const contactId = Number(/^\/api\/whatsapp\/contacts\/(\d+)$/.exec(url)?.[1]);
        if (!Number.isSafeInteger(contactId)) throw new Error("Consulta de contato inesperada.");
        recorded.contactDetails.push(contactId);
        return { data: { data: editableContact(contactId) } };
      },
    },
    updateContact: async (contactId: number, name: string, customerId?: number | null) => {
      recorded.contactUpdates.push({ contactId, name, ...(customerId === undefined ? {} : { customerId }) });
      if (query.get("falhar-edicao-contato") === "1" && recorded.contactUpdates.length === 1) {
        throw new Error("Falha simulada ao editar o contato.");
      }
      contactNames.current.set(contactId, name);
      if (customerId != null) contactCustomerIds.current.set(contactId, customerId);
      return editableContact(contactId);
    },
    getContactsWithCustomer: async (filters: { page: number } & Record<string, string | number | boolean>) => {
      recorded.contactQueries.push(filters);
      if (typeof filters.id === "number") {
        const contact = editableContact(filters.id);
        const active = query.get("em-andamento") === "1";
        return {
          canTransfer: true,
          data: [
            { ...contact, hasActiveChat: active },
            editableContact(99),
          ],
          pagination: { total: 1, totalPages: 1 },
        };
      }
      if (query.get("alvo") === "cliente" && filters.customerId === 24) {
        return {
          data: linkedContact.current ? [linkedContact.current] : [],
          pagination: { total: linkedContact.current ? 1 : 0, totalPages: 1 },
        };
      }
      if (query.get("falhar-recompra") === "1" && filters.salesStage === "repurchase" &&
        recorded.contactQueries.filter(item => item.salesStage === "repurchase").length === 1) throw new Error("Falha simulada");
      const { page } = filters;
      const canTransfer = query.get("transferir") === "1";
      const extraTransfer = canTransfer && query.get("duas-transferencias") === "1";
      if (query.get("editar-contato") === "1") {
        return { canTransfer, data: [{
          ...editableContact(page),
          customer: { CODIGO: 24, RAZAO: "Comércio de teste", CPF_CNPJ: "12345678000190", COD_ERP: "ERP-24" },
        }], pagination: { total: 2, totalPages: 2 } };
      }
      if (query.get("clientes-vinculados") === "1") {
        const contact = { phone: "5551999999999" };
        return { canTransfer, data: [
          {
            ...contact, id: 1, name: "Contato com cadastro", customerId: 24,
            customer: { CODIGO: 24, RAZAO: "", FANTASIA: "Comércio de teste", CPF_CNPJ: "12345678000190", COD_ERP: "ERP-24" },
          },
          { ...contact, id: 2, name: "Contato com cadastro indisponível", customerId: 25, customer: null },
          { ...contact, id: 3, name: "Contato avulso", customerId: null, customer: null },
        ], pagination: { total: 3, totalPages: 1 } };
      }
      return { canTransfer, data: [
        { id: page, name: `Contato de teste ${page}`, phone: "5551999999999", hasActiveChat: query.get("em-andamento") === "1" },
        ...(page === 1 ? [{
          id: 3, name: "Contato em atendimento", phone: "5551988888888", chatingWith: "Ana Costa",
          activeChatId: canTransfer ? 30 : null,
        }] : []),
        ...(extraTransfer && page === 2 ? [{
          id: 4, name: "Outro atendimento", phone: "5551977777777", chatingWith: "João Dias", activeChatId: 40,
        }] : []),
      ],
      pagination: { total: extraTransfer ? 4 : 3, totalPages: 2 } };
    },
    getCustomerProfileContacts: async () => ({ data: [], canManage: true }),
    createCustomerContact: async (customerId: number, name: string, phone: string, _signal?: AbortSignal, monitor?: boolean) => {
      recorded.customerContactAdds.push({ customerId, name, phone, monitor });
      const contact = { ...editableContact(42), customerId, name, phone };
      linkedContact.current = contact;
      return contact;
    },
  });
  const wpp = {
    ...whatsapp, ...environment, channels, globalChannel, chatsChannels, wppApi, loaded: true,
    ...(query.get("editar-contato-conversa") === "1" && {
      currentChat: { ...environment.currentChat, contact: editableContact(environment.currentChat.contactId) },
    }),
    setSelectedChannel: () => {},
    parameters: {
      is_official: String(query.get("canal") !== "livre"),
      whatsapp_transfer_reason: query.get("motivo") ?? "disabled",
      disable_contacts_crud: String(query.get("bloquear-cadastro-contatos") === "1"),
    },
    sectors: [],
    updateChatContact: (contactId: number, name: string, customer?: Customer | null) => {
      recorded.chatContactUpdates.push({ contactId, name, ...(customer && { customerId: customer.CODIGO }) });
    },
    templates: [
      { id: "welcome", name: "Boas-vindas", source: "waba", text: "Olá!", language: "pt_BR" },
      { id: "personal", name: "Saudação individual", source: "waba", text: "Olá, {{1}}!", language: "pt_BR",
        variableSources: ["contato_nome_completo"] },
    ],
    getChats: () => {},
    startChatByContactId: async (
      contactId: number, template?: SendTemplateData, destination?: StartChatDestination, openOnStart?: boolean, monitor?: boolean,
    ) => {
      recorded.chatStarts.push({
        contactId, ...(template && { templateId: template.template.id, bodyValues: template.templateVariables.bodyValues }),
        destination, ...(openOnStart === false && { openOnStart }),
        ...(monitor && { monitor }),
      });
      if (contactId === 2 && query.get("falhar-lote") === "1") throw new Error("Falha simulada ao iniciar.");
      return { id: 20 };
    },
    transferAttendance: async (chatId: number, target: ChatTransferTarget, _signal?: AbortSignal, reason?: string) => {
      recorded.transfers.push({ chatId, target, ...(reason !== undefined && { reason }) });
    },
  };
  const openChat = (type: "wpp" | "internal") => {
    switchChat(1, type);
    setOpen(true);
  };
  const chat = {
    ...internal, users, internalChats: [],
    startDirectChat: (id: number) => {
      recorded.selectedUsers.push(id);
      openChat("internal");
    },
  };
  return (
    <AuthContext.Provider value={auth}>
      <WhatsappContext.Provider value={wpp}>
        <InternalChatContext.Provider value={chat}>
          <AppProvider modal={modal} setModal={setModal}>
            <ChatProvider>
              <div className="ip-ui h-dvh">
                <main className="ip-attendance">
                  {open ? <Workspace close={close} showContactEdit={query.get("editar-contato-conversa") === "1"} />
                    : <Queue openChat={openChat} />}
                </main>
                <Modal open={!!modal} className="flex items-center justify-center">
                  <div>{modal}</div>
                </Modal>
              </div>
            </ChatProvider>
          </AppProvider>
        </InternalChatContext.Provider>
      </WhatsappContext.Provider>
    </AuthContext.Provider>
  );
}

function Queue({ openChat }: { openChat: (type: "wpp" | "internal") => void }) {
  const { openModal, closeModal } = useAppContext();
  const target = new URLSearchParams(window.location.search).get("alvo");
  return (
    <section aria-label="Fila de conversas">
      <button type="button" onClick={() => openChat("wpp")}>Abrir WhatsApp</button>
      <button type="button" onClick={() => openModal(<StartChatModal onClose={closeModal} />)}>
        Nova conversa com cliente
      </button>
      {target && (
        <button type="button" onClick={() => openModal(<StartChatModal
          target={target === "cliente"
            ? { customerId: 24, name: "Cliente de teste", phone: "(51) 99999-9999" }
            : { contactId: 27, name: "Contato selecionado" }}
          onClose={closeModal}
          onStarted={(id) => recorded.startedFromTarget.push(id)}
        />)}>
          Iniciar com alvo
        </button>
      )}
      <button type="button" onClick={() => openModal(<StartInternalChatModal onClose={closeModal} />)}>
        Iniciar conversa interna
      </button>
    </section>
  );
}

createRoot(document.getElementById("root")!).render(<Application />);
