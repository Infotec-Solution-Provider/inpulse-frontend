import RecordLink from "@/lib/components/record-link";
import AIPrototypeModal, { AIPrototypeMode } from "@/lib/components/ai-prototype-modal";
import { AI_PRESENTATION_MODE } from "@/lib/ai-prototype/config";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { Formatter, sanitizeErrorMessage } from "@in.pulse-crm/utils";
import reportsService from "@/lib/services/reports.service";
import { UserRole } from "@/lib/sdk-local";
import { useOptionalTelephony } from "@/lib/telephony/telephony-provider";
import { useGlobalIncomingCalls } from "@/lib/whatsapp-calling/incoming-calls";
import { Divider, Menu, MenuItem } from "@mui/material";
import { ActionIcon, type ActionIconName } from "@/lib/ui-system/action-icons";
import { OperationalIconButton, type ActionTone } from "@/lib/ui-system/actions";
import { UiIcon } from "@/lib/ui-system/icons";
import { useContext, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { AppContext } from "../../app-context";
import { useWhatsappContext, type DetailedChat } from "../../whatsapp-context";
import { ChatContext } from "./chat-context";
import ChatAvatar from "./chat-avatar";
import EditContactModal from "./(actions)/edit-contact-modal";
import FinishChatModal from "./(actions)/finish-chat-modal";
import FinishInternalChatModal from "./(actions)/finish-internal-chat-modal";
import ScheduleChatModal from "./(actions)/schedule-chat-modal";
import TransferChatModal from "./(actions)/transfer-chat-modal";
import CustomerCrmDetailModal from "../(chats-menu)/(start-chat-modal)/customer-crm-detail-modal";
import LegacyChatHistoryModal from "@/lib/components/legacy-chat-history-modal";
import AgentAuditDrawer from "./(actions)/agent-audit-drawer";
import { incomingChannel } from "./(actions)/incoming-channel";
import { useManualBot } from "./(actions)/manual-bot";
import WhatsAppCallPanel from "./whatsapp-call-panel";
import { useAuthContext } from "@/app/auth-context";
import { chatHasAgentMessages } from "@/lib/utils/ai-agent-labels";
import { supervisorAssistantHref } from "@/lib/utils/supervisor-actions";
import { attendanceViewItems, type AttendanceViewOptions } from "../attendance-view-menu";
import { ChatPriorityButton, chatPriorityHighlight } from "@/lib/components/chat-priority";
import { useAttendanceEmail } from "@/lib/components/use-attendance-email";
import "./attendance-composer.css";

const safeFormatPhone = (phone: string | null): string => {
  try {
    if (!phone) return "";
    return Formatter.phone(phone);
  } catch {
    return phone || "";
  }
};

function callRestriction(chat: DetailedChat, readOnly: boolean) {
  if (chat.isFinished) return "O atendimento foi encerrado.";
  if (readOnly || chat.id <= 0) return "Este atendimento está no modo de consulta.";
  if (chat.contact?.whatsappId?.endsWith("@g.us")) return "As chamadas estão disponíveis para conversas individuais.";
  if (!chat.contact || chat.contact.isDeleted || chat.contact.isBlocked) return "O contato está indisponível para chamadas.";
  return null;
}

export interface ChatContactInfoProps {
  name: string;
  customerName: string | null;
  codErp: string | null;
  customerId: number | null;
  startDate: string | null;
  phone: string | null;
  avatarUrl?: string | null;
  chatType?: string | null;
  onClose?: () => void;
  viewOptions?: AttendanceViewOptions;
  onOpenDialer?: () => void;
  customerPanel?: { expanded: boolean; toggle: () => void };
}

export default function ChatHeader({
  name,
  avatarUrl,
  customerName,
  phone,
  codErp,
  customerId,
  onClose,
  viewOptions,
  onOpenDialer,
  customerPanel,
}: ChatContactInfoProps) {
  const { instance, user, token } = useAuthContext();
  const telephony = useOptionalTelephony();
  const globalIncoming = useGlobalIncomingCalls();
  const router = useRouter();
  const { openModal, closeModal } = useContext(AppContext);
  const { currentChat, currentChatMessages, parameters, tenantPolicy, wppApi, updateChatPriority } = useWhatsappContext();
  const { applySuggestedText, isReadOnlyMode } = useContext(ChatContext);
  const canInteract = !isReadOnlyMode && currentChat?.isFinished === false;
  const whatsappCallChat = currentChat?.chatType === "wpp" ? currentChat : null;
  const email = useAttendanceEmail({
    location: "WHATSAPP",
    id: canInteract ? whatsappCallChat?.id ?? null : null,
    customerId: customerId ?? whatsappCallChat?.contact?.customerId ?? null,
    title: `${name} · WhatsApp`,
  });
  const userLevel = String(user?.NIVEL ?? "");
  const canExportChat =
    (userLevel === UserRole.ADMIN || userLevel === "SUPERVISOR") &&
    currentChat?.chatType === "wpp" &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.chatExport);
  const canOpenAIActions =
    AI_PRESENTATION_MODE &&
    currentChat?.chatType === "wpp" &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.ai) &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.aiSupervisor);
  const canOpenSupervisorAssistant =
    currentChat?.chatType === "wpp" &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.ai) &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.aiSupervisor);
  const canOpenCustomerDetail = currentChat?.chatType === "wpp" && !!customerId;
  const currentChatId = currentChat?.id;
  const avatarChat = currentChat?.chatType === "wpp" ? currentChat : null;
  const originalAvatarChatId = token && avatarChat?.instance === instance && avatarChat.id > 0 &&
    avatarChat.contact && !avatarChat.contact.isDeleted && !avatarChat.contact.whatsappId?.endsWith("@g.us")
    ? avatarChat.id : null;
  const loadOriginalAvatar = useMemo(() => {
    if (originalAvatarChatId === null) return undefined;
    return (signal: AbortSignal) => wppApi.current.getChatAvatarOriginal(originalAvatarChatId, signal);
  }, [originalAvatarChatId, wppApi]);
  const originalAvatarAvailable = Boolean(loadOriginalAvatar && avatarChat?.avatarOriginalAvailable);
  const avatarKey = [instance, user?.CODIGO, currentChat?.chatType, currentChatId, avatarChat?.contactId, Boolean(avatarUrl || originalAvatarAvailable)]
    .join(":");
  // O agente pode já ter saído do chat (transferência, pausa), mas as respostas dele ficam com agentId.
  // As mensagens abertas são as do contato inteiro: só contam as deste atendimento.
  const hasAgentMessages = useMemo(
    () => chatHasAgentMessages(currentChatMessages, currentChatId),
    [currentChatMessages, currentChatId],
  );
  const hasAiAgent =
    currentChat?.chatType === "wpp" &&
    (!!(currentChat as { agentId?: number | null }).agentId || hasAgentMessages) &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.ai) &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.aiAgents);
  const canOpenLegacyHistory = currentChat?.chatType === "wpp" && Boolean(currentChat.id) &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.legacyHistory);
  const [auditDrawerOpen, setAuditDrawerOpen] = useState(false);
  const [actionsAnchor, setActionsAnchor] = useState<HTMLElement | null>(null);
  const [inlineActionsHidden, setInlineActionsHidden] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const inlineActionsRef = useRef<HTMLDivElement>(null);
  const actionsMenuId = useId();

  useLayoutEffect(() => {
    const header = headerRef.current;
    const inlineActions = inlineActionsRef.current;
    if (!header || !inlineActions) return;

    // A conversa pode estreitar ao abrir ou redimensionar painéis no mesmo viewport.
    const isHidden = () => getComputedStyle(inlineActions).display === "none";
    let hidden = isHidden();
    setInlineActionsHidden(hidden);
    const observer = new ResizeObserver(() => {
      const next = isHidden();
      if (next === hidden) return;
      hidden = next;
      setInlineActionsHidden(next);
      setActionsAnchor(null);
    });
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  const activeWhatsapp = currentChat?.chatType === "wpp" && canInteract &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.triage) ? currentChat : null;
  const channelId = useMemo(
    () => activeWhatsapp ? incomingChannel(activeWhatsapp.id, currentChatMessages, activeWhatsapp.lastMessage) : null,
    [activeWhatsapp, currentChatMessages],
  );
  const manualBot = useManualBot(
    token, channelId, activeWhatsapp?.id,
    [activeWhatsapp?.sectorId, activeWhatsapp?.userId, activeWhatsapp?.botId, activeWhatsapp?.agentId].join("/"),
  );

  const openSupervisorAssistant = () => {
    router.push(supervisorAssistantHref(instance, { chatId: currentChat?.id, customerId: customerId ?? undefined }));
  };

  const lastMessageBody = useMemo(() => {
    const lastMessage = [...currentChatMessages].reverse().find((message) => message.body?.trim());
    return lastMessage?.body || null;
  }, [currentChatMessages]);

  const openFinishChatModal = () => {
    openModal(<FinishChatModal />);
  };

  const openFinishInternalChatModal = () => {
    openModal(<FinishInternalChatModal />);
  };

  const openTransferChatModal = () => {
    openModal(<TransferChatModal />);
  };

  const openScheduleChatModal = () => {
    openModal(<ScheduleChatModal />);
  };

  const openEditContactModal = () => {
    openModal(<EditContactModal />);
  };

  const exportChat = async () => {
    if (!currentChat?.id || !token) return;
    try {
      reportsService.setAuth(`Bearer ${token}`);
      await reportsService.generateChatsReport({ chatId: currentChat.id, format: "pdf" });
      toast.success("Exportação iniciada! Acompanhe em Relatórios > Conversas.");
    } catch (error) {
      toast.error("Falha ao exportar conversa!\n" + sanitizeErrorMessage(error));
    }
  };

  const openCustomerDetailModal = () => {
    if (!customerId) {
      toast.info("Este contato não possui cliente vinculado.");
      return;
    }

    openModal(
      <CustomerCrmDetailModal
        customerId={customerId}
        onClose={closeModal}
        canEdit={parameters["customer_detail_edit_enabled"] === "true"}
      />,
    );
  };

  const openAIPrototypeModal = (mode: AIPrototypeMode) => {
    openModal(
      <AIPrototypeModal
        mode={mode}
        onApplySuggestion={mode === "suggest-response" ? applySuggestedText : undefined}
        context={{
          chatId: currentChat?.id ?? null,
          contactName: name,
          customerName,
          customerId,
          phone,
          startedAt: currentChat?.startedAt ? String(currentChat.startedAt) : null,
          messageCount: currentChatMessages.length,
          lastMessage: lastMessageBody,
        }}
      />,
    );
  };

  type HeaderAction = {
    key: string;
    label: string;
    tone: ActionTone;
    run: () => void;
    icon: ActionIconName;
    expanded?: boolean;
  };
  const primaryActions: HeaderAction[] = [];
  const extraActions: HeaderAction[] = [];
  if (manualBot.available) extraActions.push({ key: "start-bot", label: "Iniciar bot", tone: "success", icon: "robot", run: manualBot.open });
  if (canOpenLegacyHistory && currentChat?.id) {
    const chatId = currentChat.id;
    extraActions.push({ key: "legacy-history", label: "Histórico do sistema antigo", tone: "info", icon: "clock-counter-clockwise", run: () => openModal(<LegacyChatHistoryModal chatId={chatId} onClose={closeModal} />) });
  }
  if (customerPanel)
    primaryActions.push({
      key: "customer-panel",
      label: customerPanel.expanded ? "Ocultar ficha do cliente" : "Mostrar ficha do cliente",
      tone: "info",
      icon: "sidebar-simple",
      expanded: customerPanel.expanded,
      run: customerPanel.toggle,
    });
  if (canOpenCustomerDetail)
    (customerPanel ? extraActions : primaryActions).push({
      key: "details",
      label: "Consultar cliente",
      tone: "info",
      icon: "info",
      run: openCustomerDetailModal,
    });
  if (currentChat?.chatType === "wpp" && canInteract) {
    if (email.enabled)
      extraActions.push({
        key: "compose-email",
        label: "Enviar e-mail",
        tone: "info",
        icon: "envelope-simple",
        run: email.open,
      });
    primaryActions.push({
      key: "edit",
      label: "Editar contato",
      tone: "edit",
      icon: "note-pencil",
      run: openEditContactModal,
    });
    primaryActions.push({
      key: "schedule",
      label: "Agendar retorno",
      tone: "schedule",
      icon: "calendar-plus",
      run: openScheduleChatModal,
    });
  }
  if (canOpenSupervisorAssistant)
    extraActions.push({
      key: "assistant",
      label: "Abrir no Assistente",
      tone: "info",
      icon: "robot",
      run: openSupervisorAssistant,
    });
  if (hasAiAgent)
    extraActions.push({
      key: "agent",
      label: "Logs do agente de IA",
      tone: "info",
      icon: "shield-check",
      run: () => setAuditDrawerOpen(true),
    });
  if (canOpenAIActions) {
    extraActions.push({
      key: "suggest",
      label: "Sugerir resposta",
      tone: "edit",
      icon: "sparkle",
      run: () => openAIPrototypeModal("suggest-response"),
    });
    extraActions.push({
      key: "summary",
      label: "Resumir conversa",
      tone: "info",
      icon: "file-text",
      run: () => openAIPrototypeModal("summarize-chat"),
    });
    extraActions.push({
      key: "analyze",
      label: "Analisar cliente",
      tone: "info",
      icon: "chart-bar",
      run: () => openAIPrototypeModal("analyze-customer"),
    });
  }
  if (canExportChat)
    extraActions.push({
      key: "export",
      label: "Exportar conversa",
      tone: "info",
      icon: "download-simple",
      run: () => void exportChat(),
    });
  if (onOpenDialer)
    extraActions.push({ key: "dialer", label: "Discador telefônico", tone: "info", icon: "phone-keypad", run: onOpenDialer });
  const canTransfer = currentChat?.chatType === "wpp" && canInteract && tenantPolicy?.canTransferAttendance !== false;
  const canFinish =
    canInteract &&
    (currentChat?.chatType === "wpp" ||
      (currentChat?.chatType === "internal" && !currentChat.isGroup));
  if (canTransfer)
    primaryActions.push({
      key: "transfer",
      label: "Transferir conversa",
      tone: "transfer",
      icon: "arrows-left-right",
      run: openTransferChatModal,
    });
  if (canFinish)
    primaryActions.push({
      key: "finish",
      label: "Finalizar conversa",
      tone: "success",
      icon: "check-circle",
      run: currentChat?.chatType === "internal" ? openFinishInternalChatModal : openFinishChatModal,
    });
  const menuActions = inlineActionsHidden ? [...primaryActions, ...extraActions] : extraActions;
  const hasMenuActions = menuActions.length > 0 || Boolean(viewOptions);
  const distinctCustomerName =
    customerName?.trim() &&
    (customerId || customerName.trim().toLocaleLowerCase() !== name.trim().toLocaleLowerCase());
  const customerErp = customerId ? codErp : null;
  const priorityColor = currentChat?.chatType === "wpp" ? chatPriorityHighlight(currentChat.priority) : undefined;
  const priorityControl = currentChat?.chatType === "wpp" ? (
    <ChatPriorityButton
      key={`priority-${currentChat.id}`}
      value={currentChat.priority}
      onChange={canInteract ? (priority) => updateChatPriority(currentChat.id, priority) : undefined}
    />
  ) : null;
  const actionIcon = (action: HeaderAction) => <ActionIcon name={action.icon} scale="toolbar" />;

  return (
    <>
      <header ref={headerRef} className="ip-attendance-header" aria-label="Conversa em atendimento">
        <div className="ip-attendance-header-row">
          {onClose && (
            <span className="ip-attendance-header-back">
              <OperationalIconButton label="Voltar para conversas" onClick={onClose}>
                <UiIcon name="back" scale="toolbar" />
              </OperationalIconButton>
            </span>
          )}
          <ChatAvatar
            key={avatarKey}
            name={name}
            url={avatarUrl}
            loadOriginal={loadOriginalAvatar}
            originalAvailable={originalAvatarAvailable}
          />
          <div className="ip-attendance-identity">
            <h2 title={name} style={{ color: priorityColor }}>{currentChat?.chatType === "wpp" ? (
              <RecordLink readOnly={!canInteract} reference={{ kind: "whatsapp-contact", id: currentChat.contact?.id }} adminOnly={currentChat.contact?.isOnlyAdmin} unavailable={Boolean(currentChat.contact?.isDeleted || currentChat.contact?.whatsappId?.endsWith("@g.us"))}>{name}</RecordLink>
            ) : name}</h2>
            {distinctCustomerName && (
              <p className="ip-attendance-customer" title={customerName || undefined} style={{ color: priorityColor }}>
                <RecordLink readOnly={!canInteract} reference={{ kind: "customer", id: customerId }}>{customerName}</RecordLink>
              </p>
            )}
            {(phone || customerErp) && (
              <div className="ip-attendance-contact-meta">
                {phone && <span>{safeFormatPhone(phone)}</span>}
                {customerErp && <span className="ip-attendance-customer-codes">ERP {customerErp}</span>}
              </div>
            )}
          </div>
          {whatsappCallChat && (
            <WhatsAppCallPanel
              key={`whatsapp-call-${instance}-${user?.CODIGO}-${whatsappCallChat.id}`}
              api={wppApi.current.ax}
              token={token}
              chatId={whatsappCallChat.id}
              name={name}
              audioPreferences={telephony?.audioPreferences}
              globalIncoming={globalIncoming}
              restrictedReason={callRestriction(whatsappCallChat, isReadOnlyMode)}
            />
          )}
          <div ref={inlineActionsRef} className="ip-attendance-header-actions">
            {primaryActions.map((action) => (
              <OperationalIconButton
                key={action.key}
                label={`${action.label}: ${name}`}
                tooltip={action.label}
                tone={action.tone}
                aria-expanded={action.expanded}
                aria-controls={action.expanded === undefined ? undefined : "attendance-customer-summary"}
                onClick={action.run}
              >
                {actionIcon(action)}
              </OperationalIconButton>
            ))}
          </div>
          {priorityControl}
          {hasMenuActions && (
            <div>
              <OperationalIconButton
                label={`Ações da conversa com ${name}`}
                tooltip="Ações da conversa"
                aria-haspopup="menu"
                aria-expanded={Boolean(actionsAnchor)}
                aria-controls={actionsAnchor ? actionsMenuId : undefined}
                onClick={(event) => setActionsAnchor(event.currentTarget)}
              >
                <UiIcon name="more" scale="toolbar" />
              </OperationalIconButton>
              <Menu
                id={actionsMenuId}
                anchorEl={actionsAnchor}
                open={Boolean(actionsAnchor)}
                onClose={() => setActionsAnchor(null)}
                anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                transformOrigin={{ vertical: "top", horizontal: "right" }}
                slotProps={{ list: { "aria-label": "Ações da conversa" } }}
              >
                {menuActions.map((action) => (
                  <MenuItem
                    key={action.key}
                    className="ip-attendance-menu-item ip-action-menu-item"
                    data-action-tone={action.tone}
                    aria-expanded={action.expanded}
                    aria-controls={action.expanded === undefined ? undefined : "attendance-customer-summary"}
                    onClick={() => {
                      setActionsAnchor(null);
                      action.run();
                    }}
                  >
                    {actionIcon(action)}
                    <span>{action.label}</span>
                  </MenuItem>
                ))}
                {viewOptions && menuActions.length > 0 && <Divider />}
                {viewOptions && attendanceViewItems(viewOptions, () => setActionsAnchor(null))}
              </Menu>
            </div>
          )}
          {onClose && (
            <span className="ip-attendance-header-close">
              <OperationalIconButton label="Fechar conversa" onClick={onClose}>
                <UiIcon name="close" scale="toolbar" />
              </OperationalIconButton>
            </span>
          )}
        </div>
      </header>
      {auditDrawerOpen && currentChat?.id && (
        <AgentAuditDrawer chatId={currentChat.id} onClose={() => setAuditDrawerOpen(false)} />
      )}
      {manualBot.dialog}
      {email.dialog}
    </>
  );
}
