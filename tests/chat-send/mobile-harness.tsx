import { Modal } from "@mui/material";
import { useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import AppProvider, { useAppContext } from "../../src/app/(private)/[instance]/app-context";
import ChatAttachmentPreview from "../../src/app/(private)/[instance]/(main)/(chat)/chat-attachment-preview";
import ChatProvider, { ChatContext } from "../../src/app/(private)/[instance]/(main)/(chat)/chat-context";
import ChatSendMessageArea from "../../src/app/(private)/[instance]/(main)/(chat)/chat-send-message-area";
import MessageReactions from "../../src/app/(private)/[instance]/(main)/(chat)/message-reactions";
import MessageFile from "../../src/app/(private)/[instance]/(main)/(chat)/message-file";
import { useAttendanceBackNavigation } from "../../src/app/(private)/[instance]/(main)/attendance-back-navigation";
import StartChatModal from "../../src/app/(private)/[instance]/(main)/(chats-menu)/(start-chat-modal)/start-chat-modal";
import StartInternalChatModal from "../../src/app/(private)/[instance]/(main)/(chats-menu)/(start-internal-chat-modal)/start-internal-chat-modal";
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
};
declare global {
  interface Window { mobileChatHarness: typeof recorded }
}
window.mobileChatHarness = recorded;

function Workspace({ close }: { close: () => void }) {
  const { state } = useContext(ChatContext);
  return (
    <section aria-label="Conversa" className="ip-attendance-chat flex min-h-0 flex-col">
      <button type="button" onClick={close}>Voltar para conversas</button>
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
  const [open, setOpen] = useState(false);
  const [modal, setModal] = useState<ReactNode>(null);
  const close = useCallback(() => setOpen(false), []);
  const globalChannel = useRef(channels[0]);
  const chatsChannels = useRef(new Map<number, number>());
  useAttendanceBackNavigation(open, close);
  const wppApi = useRef({
    getContactsWithCustomer: async ({ page }: { page: number }) => ({
      data: [{ id: page, name: `Contato de teste ${page}`, phone: "5551999999999" }],
      pagination: { total: 2, totalPages: 2 },
    }),
  });
  const wpp = {
    ...whatsapp, ...environment, channels, globalChannel, chatsChannels, wppApi, loaded: true,
    setSelectedChannel: () => {}, parameters: { is_official: "true" }, sectors: [],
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
    <AuthContext.Provider value={environment.auth}>
      <WhatsappContext.Provider value={wpp}>
        <InternalChatContext.Provider value={chat}>
          <AppProvider modal={modal} setModal={setModal}>
            <ChatProvider>
              <div className="ip-ui h-dvh">
                <main className="ip-attendance">
                  {open ? <Workspace close={close} /> : <Queue openChat={openChat} />}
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
  return (
    <section aria-label="Fila de conversas">
      <button type="button" onClick={() => openChat("wpp")}>Abrir WhatsApp</button>
      <button type="button" onClick={() => openModal(<StartChatModal onClose={closeModal} />)}>
        Nova conversa com cliente
      </button>
      <button type="button" onClick={() => openModal(<StartInternalChatModal onClose={closeModal} />)}>
        Iniciar conversa interna
      </button>
    </section>
  );
}

createRoot(document.getElementById("root")!).render(<Application />);
