"use client";
import Chat from "./(chat)/chat";
import ChatsMenu from "./(chats-menu)/chats-menu";
import React, { useContext } from "react";
import { toast } from "react-toastify";
import { getPushChatId } from "@/lib/utils/push-notifications";
import { Dialog, DialogContent, DialogTitle, useMediaQuery } from "@mui/material";
import { WhatsappContext, type DetailedChat } from "../whatsapp-context";
import type { WppMessage } from "@/lib/sdk-local";
import { AuthContext } from "@/app/auth-context";
import { useThemeContext } from "@/app/theme-context";
import { AttendanceReadingPosition } from "./attendance-reading-position";
import filesService from "@/lib/services/files.service";
import { TelephonyPanel, TelephonyPanelSlot } from "@/lib/telephony/telephony-panel";
import { AttendanceCallBar } from "@/lib/telephony/attendance-call-bar";
import { useTelephony } from "@/lib/telephony/telephony-provider";
import { UiIcon } from "@/lib/ui-system/icons";
import { useAttendanceView } from "./attendance-view";
import { AttendanceViewMenu } from "./attendance-view-menu";
import { AttendancePanelDivider } from "./attendance-panel-divider";
import { useAttendancePanelWidths } from "./attendance-panel-widths";
import { useIntegratedCallHistory } from "./integrated-call-history";
import { IntegratedCustomer } from "./integrated-customer";
import IntegratedCallContact, { hasWhatsappLookup } from "./integrated-call-contact";
import type { TelephoneQueueItem } from "./(chats-menu)/telephone-dialer.types";
import { normalizeWhatsappPhone } from "./(chats-menu)/telephone-attendance-format";
import "./attendance.css";

interface AppointmentSelection {
  key: symbol;
  appointment: TelephoneQueueItem;
  scope: string;
  contactId?: number;
}

function isAppointmentChat(
  chat: React.ContextType<typeof WhatsappContext>["currentChat"],
  selection: AppointmentSelection,
) {
  if (chat?.chatType !== "wpp" || chat.isFinished || chat.contactId == null) {
    return false;
  }
  if (chat.contactId === selection.contactId) return true;
  const { customerId, phoneOptions } = selection.appointment;
  if (customerId != null) return (chat.customer?.CODIGO ?? chat.contact?.customerId) === customerId;

  const chatNumber = normalizeWhatsappPhone(chat.contact?.phone);
  return !!chatNumber && phoneOptions.some(({ phone }) => (
    normalizeWhatsappPhone(phone) === chatNumber
  ));
}

export default function Home() {
  const {
    chats, currentChat, currentChatRef, isReadOnlyMode, openChat, prepareReadOnlyOpen, setCurrentChat, loaded, messageSync,
  } = useContext(WhatsappContext);
  const { user, instance, impersonating, token } = useContext(AuthContext);
  const { density } = useThemeContext();
  const phone = useTelephony();
  const [view, selectView] = useAttendanceView(instance, user?.CODIGO);
  const integrated = phone.enabled && view === "integrated";
  const mobile = useMediaQuery("(max-width: 767px)");
  const wide = useMediaQuery("(min-width: 1140px)");
  const [appointmentHost, setAppointmentHost] = React.useState<HTMLDivElement | null>(null);
  const [whatsappHost, setWhatsappHost] = React.useState<HTMLDivElement | null>(null);
  const [appointmentSelection, setAppointmentSelection] = React.useState<AppointmentSelection | null>(null);
  const liveSelection = React.useRef<AppointmentSelection | null>(null);
  const scope = JSON.stringify([instance, user?.CODIGO, impersonating, !!token, integrated]);
  const liveScope = React.useRef(scope);
  liveScope.current = scope;
  const selectAppointment = React.useCallback((selection: AppointmentSelection | null) => {
    liveSelection.current = selection;
    setAppointmentSelection(selection);
  }, []);
  const viewOptions = phone.enabled ? {
    view,
    selectView: (next: typeof view) => {
      if (next !== view) selectAppointment(null);
      selectView(next);
    },
  } : undefined;
  const [customerPreference, setCustomerPreference] = React.useState<boolean | null>(null);
  const customerOpen = customerPreference ?? wide;
  const [dialerOpen, setDialerOpen] = React.useState(false);
  const [historyVersion, refreshHistory] = React.useReducer((version: number) => version + 1, 0);
  const activeAppointment =
    integrated && appointmentSelection?.scope === scope &&
    (!currentChat || isAppointmentChat(currentChat, appointmentSelection))
      ? appointmentSelection
      : null;
  const showAppointment = activeAppointment !== null;
  const showWorkspace = !!currentChat || showAppointment;
  const whatsappChat = currentChat?.chatType === "wpp" ? currentChat : null;
  const detailsVisible = integrated && (showAppointment || (!!whatsappChat && customerOpen));
  const { areaRef, navigation, details, previewWidth, saveWidth, cancelResize } =
    useAttendancePanelWidths({
      instance,
      userId: user?.CODIGO,
      integrated,
      detailsVisible,
      appointment: showAppointment,
    });
  const dockCall = integrated && phone.busy;
  const dockInQueue = mobile && !showWorkspace;
  const canOpenDialer = integrated && mobile && !dockCall;
  const openDialer = canOpenDialer ? () => setDialerOpen(true) : undefined;
  const closeDialer = () => setDialerOpen(false);
  const callBar = dockCall ? (
    <AttendanceCallBar
      key={phone.state.callId ?? phone.state.number}
      callContext={
        hasWhatsappLookup(phone.state.number) ? (
          <IntegratedCallContact number={phone.state.number} />
        ) : undefined
      }
    />
  ) : null;
  React.useEffect(() => {
    if (!canOpenDialer) setDialerOpen(false);
  }, [canOpenDialer]);
  React.useEffect(() => {
    if (appointmentSelection && !activeAppointment && liveSelection.current === appointmentSelection) {
      selectAppointment(null);
    }
  }, [activeAppointment, appointmentSelection, selectAppointment]);

  React.useEffect(() => {
    if (!loaded || !messageSync.lastSuccessAt || !user || !token || impersonating) return;
    const url = new URL(window.location.href);
    const chatId = getPushChatId(url.search);
    if (chatId === null) return;

    url.searchParams.delete("pushChat");
    window.history.replaceState(window.history.state, "", url);
    const chat = chats.find((item) => item.id === chatId && item.instance === instance &&
      item.userId === user.CODIGO && !item.walletId && !item.isFinished);
    if (!chat) {
      toast.info("A conversa não está mais na sua fila de atendimento.");
      return;
    }
    selectAppointment(null);
    prepareReadOnlyOpen(false);
    openChat(chat);
  }, [chats, impersonating, instance, loaded, messageSync.lastSuccessAt, openChat, prepareReadOnlyOpen, selectAppointment, token, user]);

  const handleOpenAppointment = (appointment: TelephoneQueueItem) => {
    if (activeAppointment?.appointment.id === appointment.id) return;
    const selection = { key: Symbol(), appointment, scope };
    selectAppointment(selection);
    if (!isReadOnlyMode && isAppointmentChat(currentChat, selection)) return;

    const linkedChats = chats.filter((chat) => (
      chat.instance === instance && isAppointmentChat(chat, selection)
    ));
    if (linkedChats.length === 1) {
      prepareReadOnlyOpen(false);
      openChat(linkedChats[0]);
    } else {
      currentChatRef.current = null;
      setCurrentChat(null);
    }
  };

  const canOpenAppointmentChat = () => {
    if (!activeAppointment || liveSelection.current !== activeAppointment ||
      activeAppointment.scope !== liveScope.current) return false;
    // openChat updates this ref before rendering the requested conversation.
    const latestChat = currentChatRef.current;
    return !latestChat || isAppointmentChat(latestChat, activeAppointment);
  };

  const handleOpenAppointmentChat = (chat: DetailedChat, messages?: WppMessage[]) => {
    if (!activeAppointment || !canOpenAppointmentChat()) return;
    if (currentChatRef.current?.id === chat.id && currentChatRef.current.chatType === "wpp") return;
    selectAppointment({ ...activeAppointment, contactId: chat.contactId ?? undefined });
    prepareReadOnlyOpen(false);
    openChat(chat, messages);
  };

  const handleCloseChat = React.useCallback(() => {
    selectAppointment(null);
    currentChatRef.current = null;
    setCurrentChat(null);
  }, [currentChatRef, selectAppointment, setCurrentChat]);

  const attendanceHistory = useIntegratedCallHistory(
    integrated && !!whatsappChat,
    whatsappChat?.customer?.CODIGO ?? whatsappChat?.contact?.customerId ?? null,
    `${historyVersion}:${phone.state.endedAt ?? ""}`,
  );

  // Opening the WhatsApp conversation within a phone attendance keeps the same back target.
  React.useEffect(() => {
    if (showWorkspace) {
      window.history.pushState({ chatOpen: true }, "");
      window.addEventListener("popstate", handleCloseChat);
      return () => window.removeEventListener("popstate", handleCloseChat);
    }
  }, [showWorkspace, handleCloseChat]);

  return (
    <section
      ref={areaRef}
      aria-label="Área de atendimento"
      className={`ip-attendance ${showWorkspace ? "chat-open" : ""}`}
      data-attendance-view={integrated ? "integrated" : "classic"}
      style={{
        "--attendance-navigation-width": navigation && `${navigation.width}px`,
        "--attendance-details-width": details && `${details.width}px`,
      } as React.CSSProperties}
    >
      <AttendanceReadingPosition areaRef={areaRef} density={density} />
      <div id="attendance-navigation" className={`chats-menu min-h-0 min-w-0 ${showWorkspace ? "hidden" : "block"} md:block`}>
        <div className="attendance-queue-stack">
          {dockInQueue && callBar}
          <ChatsMenu
            integrated={integrated}
            dockCall={dockCall}
            viewOptions={viewOptions}
            appointmentWorkspace={integrated ? {
              appointment: activeAppointment?.appointment ?? null,
              host: appointmentHost,
              whatsappPane: activeAppointment ? {
                host: currentChat ? null : whatsappHost,
                canOpenChat: canOpenAppointmentChat,
                onOpenChat: handleOpenAppointmentChat,
              } : undefined,
              onOpen: handleOpenAppointment,
              onClose: () => {
                if (activeAppointment && liveSelection.current?.key === activeAppointment.key) {
                  selectAppointment(null);
                }
              },
            } : undefined}
            onAppointmentFinished={refreshHistory}
          />
        </div>
        {navigation && (
          <AttendancePanelDivider
            {...navigation}
            label="Redimensionar navegação"
            controls="attendance-navigation"
            edge="right"
            onPreview={(width) => previewWidth("navigation", width)}
            onSave={(width) => saveWidth("navigation", width)}
            onCancel={cancelResize}
          />
        )}
      </div>
      <div
        className={`chat-panel-container min-h-0 min-w-0 overflow-hidden ${showWorkspace ? "flex" : "hidden"} h-full flex-col md:flex`}
      >
        {currentChat && !integrated && (
          <TelephonyPanelSlot className="max-h-[40%] shrink-0 overflow-y-auto p-2 md:hidden" />
        )}
        {!currentChat && !dockInQueue && callBar}
        <div className="attendance-workspace" data-has-chat={!!currentChat}>
          <div
            className="min-h-0 min-w-0 flex-1 overflow-hidden"
            data-appointment-whatsapp={showAppointment && !currentChat}
          >
            {showAppointment && !currentChat && (
              <div ref={setWhatsappHost} className="attendance-appointment-whatsapp-host" />
            )}
            {!currentChat && !showAppointment && (
              <div className="ip-attendance-welcome">
                <span className="ip-attendance-welcome-icon">
                  <UiIcon name="conversations" scale="empty" />
                </span>
                <h1>Selecione uma conversa</h1>
                <p>Abra um contato da fila para acompanhar o histórico e responder.</p>
              </div>
            )}
            {currentChat?.chatType === "internal" && (
              <Chat
                name={
                  currentChat.groupName ||
                  currentChat.users.find((u) => u.CODIGO !== user?.CODIGO)?.NOME ||
                  user?.NOME ||
                  "Grupo excluído"
                }
                phone={null}
                avatarUrl={(() => {
                  let avatar: string | undefined = undefined;

                  if (currentChat.isGroup && currentChat.groupImageFileId) {
                    avatar = filesService.getFileDownloadUrl(currentChat.groupImageFileId);
                  }

                  if (!currentChat.isGroup) {
                    const otherUser = currentChat.users.find((u) => u.CODIGO !== user?.CODIGO);
                    const avatarUrl =
                      otherUser?.AVATAR_ID && filesService.getFileDownloadUrl(otherUser.AVATAR_ID);
                    avatar = avatarUrl || undefined;
                  }

                  return avatar;
                })()}
                customerName={instance[0].toUpperCase() + instance.slice(1)}
                chatType={"internal"}
                codErp={null}
                cpfCnpj={null}
                customerId={null}
                startDate={
                  currentChat.startedAt ? new Date(currentChat.startedAt).toDateString() : null
                }
                onClose={handleCloseChat}
                callBar={callBar}
                viewOptions={mobile ? viewOptions : undefined}
                onOpenDialer={openDialer}
              />
            )}
            {currentChat?.chatType === "wpp" && (
              <Chat
                name={currentChat.contact?.name || "Contato excluído"}
                phone={currentChat.contact?.phone ?? null}
                avatarUrl={currentChat.avatarUrl}
                customerName={currentChat?.customer?.RAZAO || null}
                chatType={currentChat?.chatType}
                codErp={currentChat?.customer?.COD_ERP || null}
                cpfCnpj={currentChat?.customer?.CPF_CNPJ || null}
                customerId={currentChat?.customer?.CODIGO || null}
                startDate={new Date(currentChat?.startedAt).toDateString() || null}
                onClose={handleCloseChat}
                attendanceHistory={attendanceHistory}
                callBar={callBar}
                viewOptions={mobile ? viewOptions : undefined}
                onOpenDialer={openDialer}
                customerPanel={
                  integrated && !showAppointment
                    ? {
                        expanded: customerOpen,
                        toggle: () => setCustomerPreference(!customerOpen),
                      }
                    : undefined
                }
              />
            )}
          </div>
          {details && (
            <AttendancePanelDivider
              {...details}
              label="Redimensionar ligação e cliente"
              controls="attendance-details"
              edge="left"
              onPreview={(width) => previewWidth("details", width)}
              onSave={(width) => saveWidth("details", width)}
              onCancel={cancelResize}
            />
          )}
          <aside
            id="attendance-details"
            className="attendance-integrated-details"
            aria-label="Dados do atendimento"
            hidden={!detailsVisible}
            data-appointment-open={showAppointment}
          >
            {mobile && !currentChat && showAppointment && viewOptions && (
              <div className="attendance-appointment-options">
                {openDialer && (
                  <button type="button" onClick={openDialer}>
                    Discador
                  </button>
                )}
                <AttendanceViewMenu options={viewOptions} />
              </div>
            )}
            <div
              id="attendance-customer-summary"
              hidden={showAppointment || !whatsappChat || !customerOpen}
            >
              {integrated && !showAppointment && whatsappChat && customerOpen && (
                <IntegratedCustomer
                  key={whatsappChat.id}
                  details={attendanceHistory}
                  onClose={() => setCustomerPreference(false)}
                />
              )}
            </div>
            <div
              ref={setAppointmentHost}
              className="attendance-inline-appointment"
              hidden={!showAppointment}
            />
          </aside>
        </div>
      </div>
      <Dialog
        open={dialerOpen && Boolean(openDialer)}
        onClose={closeDialer}
        fullWidth
        maxWidth="xs"
        aria-labelledby="attendance-dialer-heading"
      >
        <DialogTitle id="attendance-dialer-heading">Discador</DialogTitle>
        <DialogContent>
          <TelephonyPanel />
        </DialogContent>
      </Dialog>
    </section>
  );
}
