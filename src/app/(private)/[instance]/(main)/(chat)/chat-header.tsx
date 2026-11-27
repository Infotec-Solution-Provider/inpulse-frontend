import RecordLink from "@/lib/components/record-link";
import AIPrototypeModal, { AIPrototypeMode } from "@/lib/components/ai-prototype-modal";
import { AI_PRESENTATION_MODE } from "@/lib/ai-prototype/config";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { Formatter, sanitizeErrorMessage } from "@in.pulse-crm/utils";
import reportsService from "@/lib/services/reports.service";
import { UserRole } from "@/lib/sdk-local";
import { Avatar, Divider, Menu, MenuItem } from "@mui/material";
import {
  Bot,
  ChartNoAxesCombined,
  Download,
  FileText,
  PanelRight,
  Phone,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon, type UiIconName } from "@/lib/ui-system/icons";
import { useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { AppContext } from "../../app-context";
import { useWhatsappContext } from "../../whatsapp-context";
import { ChatContext } from "./chat-context";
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
import { attendanceViewItems, type AttendanceViewOptions } from "../attendance-view-menu";
import "./attendance-composer.css";

const safeFormatPhone = (phone: string | null): string => {
  try {
    if (!phone) return "";
    return Formatter.phone(phone);
  } catch {
    return phone || "";
  }
};

export interface ChatContactInfoProps {
  name: string;
  customerName: string | null;
  cpfCnpj: string | null;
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
  cpfCnpj,
  customerId,
  onClose,
  viewOptions,
  onOpenDialer,
  customerPanel,
}: ChatContactInfoProps) {
  const { instance, user, token } = useAuthContext();
  const router = useRouter();
  const { openModal, closeModal } = useContext(AppContext);
  const { currentChat, currentChatMessages, parameters, tenantPolicy, wppApi } = useWhatsappContext();
  const { applySuggestedText, isReadOnlyMode } = useContext(ChatContext);
  const canInteract = !isReadOnlyMode && currentChat?.isFinished === false;
  const whatsappCallChat = currentChat?.chatType === "wpp" && canInteract && token && user &&
    currentChat.userId === user.CODIGO && currentChat.contact &&
    !currentChat.contact.isBlocked && !currentChat.contact.whatsappId?.endsWith("@g.us") ? currentChat : null;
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
  // O agente pode já ter saído do chat (transferência, pausa), mas as respostas dele ficam com agentId.
  // As mensagens abertas são as do contato inteiro: só contam as deste atendimento.
  const currentChatId = currentChat?.id;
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
  const [mobileActionsAnchor, setMobileActionsAnchor] = useState<null | HTMLElement>(null);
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
    const query = new URLSearchParams();
    if (currentChat?.id) query.set("chatId", String(currentChat.id));
    if (customerId) query.set("customerId", String(customerId));
    const suffix = query.toString();
    router.push(`/${instance}/ai-supervisor${suffix ? `?${suffix}` : ""}`);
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
    run: () => void;
    name?: UiIconName;
    icon?: LucideIcon;
    expanded?: boolean;
  };
  const primaryActions: HeaderAction[] = [];
  const extraActions: HeaderAction[] = [];
  if (manualBot.available) extraActions.push({ key: "start-bot", label: "Iniciar bot", icon: Bot, run: manualBot.open });
  if (canOpenLegacyHistory && currentChat?.id) {
    const chatId = currentChat.id;
    extraActions.push({ key: "legacy-history", label: "Histórico do sistema antigo", icon: FileText, run: () => openModal(<LegacyChatHistoryModal chatId={chatId} onClose={closeModal} />) });
  }
  if (customerPanel)
    primaryActions.push({
      key: "customer-panel",
      label: customerPanel.expanded ? "Ocultar ficha do cliente" : "Mostrar ficha do cliente",
      icon: PanelRight,
      expanded: customerPanel.expanded,
      run: customerPanel.toggle,
    });
  if (canOpenCustomerDetail)
    (customerPanel ? extraActions : primaryActions).push({
      key: "details",
      label: "Consultar cliente",
      name: "info",
      run: openCustomerDetailModal,
    });
  if (currentChat?.chatType === "wpp" && canInteract) {
    primaryActions.push({
      key: "edit",
      label: "Editar contato",
      name: "edit",
      run: openEditContactModal,
    });
    primaryActions.push({
      key: "schedule",
      label: "Agendar retorno",
      name: "calendar",
      run: openScheduleChatModal,
    });
  }
  if (canOpenSupervisorAssistant)
    extraActions.push({
      key: "assistant",
      label: "Abrir no Assistente",
      icon: Bot,
      run: openSupervisorAssistant,
    });
  if (hasAiAgent)
    extraActions.push({
      key: "agent",
      label: "Logs do agente de IA",
      icon: ShieldCheck,
      run: () => setAuditDrawerOpen(true),
    });
  if (canOpenAIActions) {
    extraActions.push({
      key: "suggest",
      label: "Sugerir resposta",
      icon: Sparkles,
      run: () => openAIPrototypeModal("suggest-response"),
    });
    extraActions.push({
      key: "summary",
      label: "Resumir conversa",
      icon: FileText,
      run: () => openAIPrototypeModal("summarize-chat"),
    });
    extraActions.push({
      key: "analyze",
      label: "Analisar cliente",
      icon: ChartNoAxesCombined,
      run: () => openAIPrototypeModal("analyze-customer"),
    });
  }
  if (canExportChat)
    extraActions.push({
      key: "export",
      label: "Exportar conversa",
      icon: Download,
      run: () => void exportChat(),
    });
  if (onOpenDialer)
    extraActions.push({ key: "dialer", label: "Discador", icon: Phone, run: onOpenDialer });
  const canTransfer = currentChat?.chatType === "wpp" && canInteract && tenantPolicy?.canTransferAttendance !== false;
  const canFinish =
    canInteract &&
    (currentChat?.chatType === "wpp" ||
      (currentChat?.chatType === "internal" && !currentChat.isGroup));
  if (canTransfer)
    primaryActions.push({
      key: "transfer",
      label: "Transferir conversa",
      name: "transfer",
      run: openTransferChatModal,
    });
  if (canFinish)
    primaryActions.push({
      key: "finish",
      label: "Finalizar conversa",
      name: "finish",
      run: currentChat?.chatType === "internal" ? openFinishInternalChatModal : openFinishChatModal,
    });
  const menuActions = [...primaryActions, ...extraActions];
  const hasMobileActions = menuActions.length > 0 || Boolean(viewOptions);
  const distinctCustomerName =
    customerName?.trim() &&
    (customerId || customerName.trim().toLocaleLowerCase() !== name.trim().toLocaleLowerCase());
  const actionIcon = (action: HeaderAction) =>
    action.icon ? (
      <UiIcon icon={action.icon} scale="toolbar" />
    ) : (
      <UiIcon name={action.name!} scale="toolbar" />
    );

  return (
    <>
      <header className="ip-attendance-header" aria-label="Conversa em atendimento">
        <div className="ip-attendance-header-row">
          {onClose && (
            <span className="ip-attendance-header-back">
              <OperationalIconButton label="Voltar para conversas" onClick={onClose}>
                <UiIcon name="back" scale="toolbar" />
              </OperationalIconButton>
            </span>
          )}
          <Avatar variant="rounded" alt="" src={avatarUrl || ""} className="ip-attendance-avatar">
            {name.trim().charAt(0).toLocaleUpperCase()}
          </Avatar>
          <div className="ip-attendance-identity">
            <h2 title={name}>{currentChat?.chatType === "wpp" ? (
              <RecordLink reference={{ kind: "whatsapp-contact", id: currentChat.contact?.id }} adminOnly={currentChat.contact?.isOnlyAdmin} unavailable={Boolean(currentChat.contact?.isDeleted || currentChat.contact?.whatsappId?.endsWith("@g.us"))}>{name}</RecordLink>
            ) : name}</h2>
            {distinctCustomerName && (
              <p className="ip-attendance-customer" title={customerName || undefined}>
                <RecordLink reference={{ kind: "customer", id: customerId }}>{customerName}</RecordLink>
              </p>
            )}
            <div className="ip-attendance-contact-meta">
              {phone && <span>{safeFormatPhone(phone)}</span>}
              {cpfCnpj && <span>CPF/CNPJ: {cpfCnpj}</span>}
              {customerId && (
                <span className="ip-attendance-customer-codes">
                  Cliente {customerId}
                  {codErp ? ` · ERP ${codErp}` : ""}
                </span>
              )}
            </div>
          </div>
          {whatsappCallChat && token && (
            <WhatsAppCallPanel key={whatsappCallChat.id} api={wppApi.current.ax} token={token} chatId={whatsappCallChat.id} name={name} />
          )}
          <div className="ip-attendance-header-actions">
            {primaryActions.map((action) => (
              <OperationalIconButton
                key={action.key}
                label={`${action.label}: ${name}`}
                tooltip={action.label}
                aria-expanded={action.expanded}
                aria-controls={action.expanded === undefined ? undefined : "attendance-customer-summary"}
                onClick={action.run}
              >
                {actionIcon(action)}
              </OperationalIconButton>
            ))}
          </div>
          {hasMobileActions && (
            <div
              className={`ip-attendance-header-menu ${extraActions.length === 0 ? "ip-attendance-header-menu-compact" : ""}`}
            >
              <OperationalIconButton
                label={`Ações da conversa com ${name}`}
                tooltip="Ações da conversa"
                aria-haspopup="menu"
                aria-expanded={Boolean(mobileActionsAnchor)}
                onClick={(event) => setMobileActionsAnchor(event.currentTarget)}
              >
                <UiIcon name="more" scale="toolbar" />
              </OperationalIconButton>
              <Menu
                anchorEl={mobileActionsAnchor}
                open={Boolean(mobileActionsAnchor)}
                onClose={() => setMobileActionsAnchor(null)}
                anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                transformOrigin={{ vertical: "top", horizontal: "right" }}
                slotProps={{ list: { "aria-label": "Ações da conversa" } }}
              >
                {menuActions.map((action) => (
                  <MenuItem
                    key={action.key}
                    className="ip-attendance-menu-item"
                    aria-expanded={action.expanded}
                    aria-controls={action.expanded === undefined ? undefined : "attendance-customer-summary"}
                    onClick={() => {
                      setMobileActionsAnchor(null);
                      action.run();
                    }}
                  >
                    {actionIcon(action)}
                    <span>{action.label}</span>
                  </MenuItem>
                ))}
                {viewOptions && menuActions.length > 0 && <Divider />}
                {viewOptions && attendanceViewItems(viewOptions, () => setMobileActionsAnchor(null))}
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
    </>
  );
}
