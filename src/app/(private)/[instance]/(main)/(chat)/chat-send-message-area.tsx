import SendTemplateModal from "@/lib/components/send-template-modal";
import { WppMessage } from "@/lib/sdk-local";
import { Logger } from "@in.pulse-crm/utils";
import { Close } from "@mui/icons-material";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import ChatBubbleIcon from "@mui/icons-material/ChatBubble";
import EmojiEmotionsOutlinedIcon from "@mui/icons-material/EmojiEmotionsOutlined";
import SendIcon from "@mui/icons-material/Send";
import TryIcon from "@mui/icons-material/Try";
import { IconButton, Modal, TextField } from "@mui/material";
import EmojiPicker, { EmojiClickData, EmojiStyle, SuggestionMode, Theme } from "emoji-picker-react";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { useContactsContext } from "../../(cruds)/contacts/contacts-context";
import { QuickMessage } from "../../(cruds)/ready-messages/QuickMessage";
import { useAppContext } from "../../app-context";
import useInternalChatContext from "../../internal-context";
import MessageMentionText from "@/lib/components/message-mention-text";
import { useWhatsappContext, WppClient } from "../../whatsapp-context";
import AudioRecorder from "./audio-recorder";
import ChannelSelect from "./channels-select";
import { ChatContext } from "./chat-context";
import { useMentions } from "./mentions/useMentions";

function getDefaultSelectedChannel(currentChatMessages: WppMessage[], channels: WppClient[]) {
  const lastMessage = currentChatMessages.reduce<WppMessage | null>(
    (last, message) => (message.clientId && (!last || message.id > last.id) ? message : last),
    null,
  );

  if (lastMessage?.clientId) {
    return channels.find((ch) => ch.id === lastMessage.clientId) || null;
  }

  return null;
}

export default function ChatSendMessageArea() {
  const {
    currentChat,
    wppApi,
    parameters,
    globalChannel,
    channels,
    loaded,
    currentChatMessages,
    selectedChannel,
    setSelectedChannel,
    chatsChannels,
  } = useWhatsappContext();

  const {
    sendMessage: sendMessageContext,
    state,
    dispatch,
    quotedMessage,
    handleQuoteMessageRemove,
    handleStopEditMessage,
    editingMessage,
    isReadOnlyMode,
    isSending,
  } = useContext(ChatContext);

  const { users } = useInternalChatContext();
  const { state: contactsState } = useContactsContext();
  const { openModal, closeModal } = useAppContext();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isDisabled = !currentChat || isReadOnlyMode;

  const [quickMessageOpen, setQuickMessageOpen] = useState(false);
  const [quickTemplateOpen, setQuickTemplateOpen] = useState(false);

  useEffect(() => {
    if (!currentChat || currentChat.chatType !== "wpp") return;

    const storedChannelId = chatsChannels.current.get(currentChat.id);
    const stored = channels.find((channel) => channel.id === storedChannelId);
    const history = currentChatMessages.filter(
      (message) => message.contactId === currentChat.contactId,
    );
    if (currentChat.lastMessage) history.push(currentChat.lastMessage);
    const historyChannel = getDefaultSelectedChannel(history, channels);
    const defaultChannel = channels.find((channel) => channel.id === globalChannel.current?.id);
    const channel = stored ?? historyChannel ?? defaultChannel ?? channels[0] ?? null;

    // History can arrive after opening, or expand beyond the cached messages.
    // Only explicit choices and incoming-channel updates belong in chatsChannels;
    // caching an automatic fallback would prevent the full history from correcting it.
    setSelectedChannel((current) => (current === channel ? current : channel));
  }, [
    currentChat,
    currentChatMessages,
    channels,
    loaded,
    chatsChannels,
    globalChannel,
    setSelectedChannel,
  ]);

  const {
    textWithNames,
    setTextWithNames,
    handleTextChange,
    selectMention,
    mentionCandidates,
    showMentionList,
  } = useMentions({
    stateText: state.text,
    mentions: state.mentions || [],
    participants: (currentChat as any)?.participants || [],
    users,
    contacts: contactsState.contacts,
    dispatch,
  });

  const onChangeChannel = useCallback(
    (s: WppClient) => {
      setSelectedChannel(s);
      if (currentChat) {
        chatsChannels.current.set(currentChat.id, s.id);
      }
    },
    [currentChat, chatsChannels],
  );

  const openAttachFile = () => {
    if (isDisabled) return;
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === "file") {
          const file = item.getAsFile();
          if (file && !isDisabled) dispatch({ type: "attach-file", file });
        }
      }
    };

    textarea.addEventListener("paste", handlePaste);
    return () => textarea.removeEventListener("paste", handlePaste);
  }, [isDisabled]);

  useEffect(() => {
    const handleFocusComposer = () => {
      const textarea = textareaRef.current;
      if (!textarea) {
        return;
      }

      requestAnimationFrame(() => {
        textarea.focus();
        const nextLength = textarea.value.length;
        textarea.setSelectionRange(nextLength, nextLength);
      });
    };

    window.addEventListener("chat:focus-composer", handleFocusComposer);

    return () => {
      window.removeEventListener("chat:focus-composer", handleFocusComposer);
    };
  }, []);

  const openQuickMessages = () => setQuickMessageOpen(true);
  const openQuickTemplate = () => {
    if (isDisabled) return;
    if (currentChat && currentChat.chatType === "wpp") {
      openModal(
        <SendTemplateModal
          onClose={closeModal}
          onSendTemplate={async (data) => {
            const channelId = selectedChannel?.id ?? globalChannel.current?.id;

            if (!channelId) {
              toast.error("Nenhum canal WhatsApp disponível para enviar template.");
              return;
            }

            await wppApi.current.ax.post(`/api/whatsapp/${channelId}/templates/send`, {
              to: currentChat.contact?.phone,
              chatId: currentChat.id,
              contactId: currentChat.contactId,
              data,
            });
            closeModal();
          }}
          contact={currentChat.contact}
          customer={(currentChat as any)?.customer || null}
        />,
      );
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isDisabled) return;
    const file = e.target.files?.[0];
    if (file) dispatch({ type: "attach-file", file });
  };

  const handleEmojiClick = useCallback(
    (data: EmojiClickData) => dispatch({ type: "add-emoji", emoji: data.emoji }),
    [dispatch],
  );

  const handleAudioRecord = (file: File) => {
    if (isDisabled) return;
    dispatch({ type: "set-audio", file });
  };

  const toggleEmojiPicker = () => {
    if (isDisabled) return;
    dispatch({ type: "toggle-emoji-menu" });
  };

  async function sendMessages() {
    if (isDisabled || isSending) return;

    const hasFile = !!state.file || !!state.fileId;
    const hasText = !!state.text?.trim();

    if (!hasText && !hasFile) return;

    if (await sendMessageContext()) document.dispatchEvent(new Event("scroll-to-bottom"));
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isAuxKeyPressed = e.shiftKey || e.altKey || e.ctrlKey;
      if (e.key !== "Enter") return;

      if (isAuxKeyPressed) {
        dispatch({ type: "change-text", text: state?.text + "\n" });
        return;
      }

      e.preventDefault();
      if (!isDisabled) sendMessages();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isDisabled, isSending, state.text, state.file, state.fileId, sendMessageContext]);

  const refMessage = isReadOnlyMode ? null : quotedMessage || editingMessage || null;
  const mentionCount = state.mentions?.length || 0;

  useEffect(() => {
    if (editingMessage) {
      dispatch({ type: "change-text", text: editingMessage.body || "" });
      setTextWithNames(editingMessage.body || "");
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(state.text.length, state.text.length);
    }
  }, [editingMessage]);

  return (
    <div
      className="flex w-full flex-col gap-2 bg-slate-200 px-2 py-2 text-indigo-300 dark:bg-slate-800 dark:text-indigo-400"
      style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.5rem)" }}
    >
      <input type="file" className="hidden" ref={fileInputRef} onChange={handleFileChange} />

      {refMessage && (
        <div className="flex w-full items-center justify-between gap-2 rounded-md bg-indigo-500/10 p-2 dark:bg-indigo-600/20">
          <div className="min-w-0 text-sm text-black dark:text-slate-300">
            <MessageMentionText
              text={refMessage.body}
              mentionEntities={refMessage.mentionEntities}
            />
            {refMessage.fileId && (
              <span className="text-xs text-slate-400 dark:text-slate-500">
                {refMessage.fileName || "Arquivo anexado"}
              </span>
            )}
          </div>
          {quotedMessage && (
            <IconButton
              size="small"
              className="bg-white/20 dark:text-indigo-400"
              onClick={handleQuoteMessageRemove}
            >
              <Close />
            </IconButton>
          )}
        </div>
      )}

      {currentChat?.chatType === "internal" && mentionCount > 0 && (
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Menções ativas: {mentionCount}. Usuários mencionados receberão notificação via WhatsApp.
        </div>
      )}

      <div className="flex w-full items-end gap-1">
        <div className="flex shrink-0 items-center">
          {parameters["is_official"] === "true" && (
            <IconButton
              size="small"
              onClick={openQuickTemplate}
              color="success"
              title="Enviar template"
              disabled={isDisabled}
            >
              <TryIcon />
            </IconButton>
          )}
          <IconButton
            size="small"
            onClick={openQuickMessages}
            color="info"
            title="Enviar mensagem rápida"
            disabled={isDisabled}
          >
            <ChatBubbleIcon />
          </IconButton>
          <IconButton
            size="small"
            onClick={openAttachFile}
            color="secondary"
            title="Anexar arquivo"
            disabled={isDisabled}
          >
            <AttachFileIcon />
          </IconButton>
          {currentChat && currentChat.chatType === "wpp" && channels.length > 0 && (
            <ChannelSelect
              channels={channels}
              selectedChannel={selectedChannel!}
              onChange={onChangeChannel}
            />
          )}
        </div>

        <div className="relative min-w-0 flex-1">
          {state.sendAsAudio && state.file ? (
            <div className="flex w-full items-center gap-2">
              <audio
                controls
                src={URL.createObjectURL(state.file)}
                className="h-8 min-w-0 flex-grow"
              />
              <IconButton color="inherit" onClick={() => dispatch({ type: "remove-file" })}>
                <Close />
              </IconButton>
            </div>
          ) : (
            <>
              <TextField
                multiline
                fullWidth
                maxRows={5}
                size="small"
                placeholder="Mensagem"
                value={textWithNames}
                onChange={(e) => handleTextChange(e.target.value)}
                disabled={isDisabled}
                inputRef={(ref) => {
                  textareaRef.current = ref;
                }}
              />

              {showMentionList && (
                <div className="absolute bottom-full left-0 z-50 mb-2 max-h-40 w-full max-w-[20rem] overflow-auto rounded-md bg-white shadow-md">
                  {mentionCandidates.length === 0 ? (
                    <div className="p-2 text-sm text-gray-500">Nenhum contato</div>
                  ) : (
                    mentionCandidates.map((user: any) => (
                      <div
                        key={user.userId}
                        className="flex cursor-pointer items-center gap-2 px-3 py-2 hover:bg-blue-100"
                        onClick={() => {
                          const result = selectMention(
                            user,
                            textWithNames,
                            textareaRef.current?.selectionStart || 0,
                          );
                          setTimeout(() => {
                            textareaRef.current?.setSelectionRange(
                              result.cursorPosition,
                              result.cursorPosition,
                            );
                            textareaRef.current?.focus();
                          }, 0);
                        }}
                      >
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-300 text-xs font-semibold text-white">
                          {user.name[0]}
                        </div>
                        <span className="text-sm text-gray-800">{user.name}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center">
          <div className="relative">
            <IconButton
              size="small"
              className="bg-white/20 dark:text-indigo-400"
              onClick={toggleEmojiPicker}
              disabled={isDisabled}
              title="Emojis"
            >
              <EmojiEmotionsOutlinedIcon />
            </IconButton>
            <div className="fixed bottom-20 right-2 z-[9999] sm:absolute sm:bottom-full sm:right-0 sm:z-50">
              <EmojiPicker
                onEmojiClick={handleEmojiClick}
                theme={Theme.AUTO}
                emojiStyle={EmojiStyle.FACEBOOK}
                lazyLoadEmojis
                suggestedEmojisMode={SuggestionMode.FREQUENT}
                open={state.isEmojiMenuOpen}
                reactionsDefaultOpen={false}
              />
            </div>
          </div>
          {editingMessage && (
            <IconButton
              size="small"
              className="bg-white/20 dark:text-indigo-400"
              onClick={handleStopEditMessage}
              title="Cancelar edição"
            >
              <Close />
            </IconButton>
          )}

          <IconButton
            size="small"
            aria-hidden={textWithNames.length === 0 && !state.file && !state.fileId}
            className="bg-white/20 aria-hidden:hidden dark:text-indigo-400"
            disabled={isDisabled || isSending}
            aria-label={isSending ? "Registrando mensagem" : "Enviar mensagem"}
            onClick={sendMessages}
          >
            <SendIcon />
          </IconButton>

          <div
            className="aria-hidden:hidden"
            aria-hidden={
              isDisabled || textWithNames.length > 0 || state.sendAsAudio || !!editingMessage
            }
          >
            <AudioRecorder
              key={`${currentChat?.chatType}:${currentChat?.id}`}
              onAudioRecorded={handleAudioRecord}
            />
          </div>
        </div>
      </div>

      {quickMessageOpen && !isDisabled && (
        <Modal open onClose={() => setQuickMessageOpen(false)}>
          <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50">
            {currentChat && (
              <QuickMessage chat={currentChat} onClose={() => setQuickMessageOpen(false)} />
            )}
          </div>
        </Modal>
      )}
      {quickTemplateOpen && !isDisabled && (
        <Modal open onClose={() => setQuickTemplateOpen(false)}>
          <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50" />
        </Modal>
      )}
    </div>
  );
}
