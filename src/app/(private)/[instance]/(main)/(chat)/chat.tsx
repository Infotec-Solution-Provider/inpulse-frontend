"use client";
import { useContext, useEffect, useRef, type ReactNode } from "react";
import { useAppContext } from "../../app-context";
import { LockKeyhole } from "lucide-react";
import { UiIcon } from "@/lib/ui-system/icons";
import ChatAttachmentPreview from "./chat-attachment-preview";
import { ChatContext } from "./chat-context";
import ChatHeader, { ChatContactInfoProps } from "./chat-header";
import ChatMessagesList from "./chat-messages-list";
import ChatSendMessageArea from "./chat-send-message-area";
import type { AttendanceHistory } from "../integrated-call-history";

export default function Chat({
  avatarUrl,
  name,
  customerName,
  phone,
  codErp,
  customerId,
  startDate,
  onClose,
  attendanceHistory,
  callBar,
  viewOptions,
  onOpenDialer,
  customerPanel,
}: ChatContactInfoProps & { attendanceHistory?: AttendanceHistory; callBar?: ReactNode }) {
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
    <section
      aria-label={`Conversa com ${name}`}
      className="ip-attendance-chat relative flex h-full min-h-0 flex-col overflow-hidden"
    >
      <div className="shrink-0">
        <div className="relative">
          <ChatHeader
            avatarUrl={avatarUrl}
            name={name}
            customerName={customerName}
            phone={phone}
            codErp={codErp}
            customerId={customerId}
            startDate={startDate}
            onClose={onClose}
            viewOptions={viewOptions}
            onOpenDialer={onOpenDialer}
            customerPanel={customerPanel}
          />
          {isReadOnlyMode && (
            <div className="ip-attendance-readonly" role="status">
              <UiIcon icon={LockKeyhole} scale="metadata" />
              Somente leitura. Esta conversa está aberta para consulta.
            </div>
          )}
        </div>
        {callBar}
      </div>

      <div
        className="min-h-0 flex-1 overflow-hidden"
        ref={messagesRef}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
      >
        <ChatMessagesList attendanceHistory={attendanceHistory} />
      </div>
      {!isReadOnlyMode && state?.file && !state.sendAsAudio && (
        <div className="ip-attendance-attachment-slot">
          <ChatAttachmentPreview file={state.file} />
        </div>
      )}
      {!isReadOnlyMode && (!state?.file || state.sendAsAudio) && (
        <div className="ip-attendance-composer-slot shrink-0">
          <ChatSendMessageArea />
        </div>
      )}
    </section>
  );
}
