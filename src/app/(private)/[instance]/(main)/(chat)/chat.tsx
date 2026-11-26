"use client";
import { useContext, useEffect, useRef } from "react";
import { useAppContext } from "../../app-context";
import ChatAttachmentPreview from "./chat-attachment-preview";
import { ChatContext } from "./chat-context";
import ChatHeader, { ChatContactInfoProps } from "./chat-header";
import ChatMessagesList from "./chat-messages-list";
import ChatSendMessageArea from "./chat-send-message-area";

export default function Chat({
  avatarUrl,
  name,
  customerName,
  phone,
  codErp,
  cpfCnpj,
  customerId,
  startDate,
  onClose,
}: ChatContactInfoProps & { onClose?: () => void }) {
  const { state, dispatch, isReadOnlyMode } = useContext(ChatContext);
  const { modal } = useAppContext();
  const messagesRef = useRef<HTMLDivElement>(null);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (isReadOnlyMode) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      dispatch({ type: "attach-file", file });
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  useEffect(() => {
    if (isReadOnlyMode || modal) return;

    const handlePaste = (event: ClipboardEvent) => {
      const target = event.target;
      if (event.defaultPrevented || !(target instanceof HTMLElement)) return;
      if (document.querySelector('[aria-modal="true"], dialog[open]')) return;

      const inComposer = target.closest("[data-chat-composer]") !== null;
      if (!inComposer && (target.isContentEditable || target.closest("input, textarea, select"))) {
        return;
      }

      const acceptsFiles = inComposer || messagesRef.current?.contains(target);
      const file = Array.from(event.clipboardData?.files ?? []).findLast(
        (candidate) => acceptsFiles || candidate.type.startsWith("image/"),
      );
      if (!file) return;

      event.preventDefault();
      dispatch({ type: "attach-file", file });
    };

    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [dispatch, isReadOnlyMode, modal]);

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-white text-black shadow-md dark:bg-slate-900 dark:text-white md:rounded-md">
      <div className="sticky top-0 z-30">
        <div className="relative">
          <ChatHeader
            avatarUrl={avatarUrl}
            name={name}
            customerName={customerName}
            phone={phone}
            codErp={codErp}
            cpfCnpj={cpfCnpj}
            customerId={customerId}
            startDate={startDate}
            onClose={onClose}
          />
          {isReadOnlyMode && (
            <div className="border-y border-sky-200 bg-sky-50 px-4 py-2 text-sm font-medium text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-300">
              Modo somente leitura: esta conversa foi aberta apenas para visualizacao.
            </div>
          )}
        </div>
      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto"
        ref={messagesRef}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
      >
        <ChatMessagesList />
        {!isReadOnlyMode && state?.file && !state.sendAsAudio && (
          <ChatAttachmentPreview file={state.file} />
        )}
      </div>
      {!isReadOnlyMode && (!state?.file || state.sendAsAudio) && (
        <div className="sticky bottom-0 z-30 border-t border-slate-300/70 bg-slate-200/95 backdrop-blur dark:border-slate-700/70 dark:bg-slate-800/95 md:static">
          <ChatSendMessageArea />
        </div>
      )}
    </div>
  );
}
