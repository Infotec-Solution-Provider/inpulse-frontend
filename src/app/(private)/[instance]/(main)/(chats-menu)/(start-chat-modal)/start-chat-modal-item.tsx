import { useAuthContext } from "@/app/auth-context";
import RecordLink from "@/lib/components/record-link";
import { Customer, WppChatPriority, WppChatType, WppContact, WppMessage } from "@/lib/sdk-local";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon } from "@/lib/ui-system/icons";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import formatCpfCnpj from "@/lib/utils/format-cnpj";
import { Avatar, Checkbox, CircularProgress } from "@mui/material";
import { useCallback, useContext } from "react";
import { toast } from "react-toastify";
import { useAppContext } from "../../../app-context";
import { DetailedChat, WhatsappContext } from "../../../whatsapp-context";
import CustomerCrmDetailModal from "./customer-crm-detail-modal";
import formatStartChatPhone from "./format-start-chat-phone";
import { ChatStatus, StartChatCardContent } from "./start-chat-card-content";
import type { StartChatCardModel, StartChatCardSummary } from "./start-chat-card.types";
import styles from "./start-chat-card.module.css";

interface StartChatModalItemProps {
  cardModel: StartChatCardModel;
  summary?: StartChatCardSummary;
  summaryLoading?: boolean;
  contact: WppContact & { createdAt?: Date };
  customer?: Customer | null;
  chatingWith?: string | null;
  hasActiveChat: boolean;
  transferChatId?: number | null;
  transferringChatId: number | null;
  startingContactId: number | null;
  transferAction: string;
  batchBusy: boolean;
  showContextActions?: boolean;
  selected: boolean;
  selectable: boolean;
  onToggleSelected: () => void;
  onTransfer: (chatId: number) => void;
  onStart: () => void;
  onEdit?: () => void;
  onSelect: () => void;
}

export default function StartChatModalItem({
  cardModel,
  summary,
  summaryLoading,
  contact,
  customer: linkedCustomer = null,
  chatingWith = null,
  hasActiveChat,
  transferChatId = null,
  transferringChatId,
  startingContactId,
  transferAction,
  batchBusy,
  showContextActions = true,
  selected,
  selectable,
  onToggleSelected,
  onTransfer,
  onStart,
  onEdit,
  onSelect,
}: StartChatModalItemProps) {
  const {
    parameters,
    chats,
    monitorChats,
    openChat,
    loadChatMessages,
    prepareReadOnlyOpen,
    wppApi,
  } = useContext(WhatsappContext);
  const { openModal, closeModal } = useAppContext();
  const { instance, user } = useAuthContext();

  const shouldShowViewOnly = instance === "karsten" || user?.LOGIN === "infotec";
  const customerId = contact.customerId ?? linkedCustomer?.CODIGO;
  const current = summary?.contactId === contact.id ? summary : undefined;
  const matchesCustomer = current?.status === "ok" && current.customerId === customerId;
  const matchesContact =
    current?.status === "unlinked" && current.customerId === null && customerId == null;
  // The general contact directory can return a customer before the card checks its sector.
  // Keep its fallback only for explicitly unrestricted contacts outside a scoped directory.
  const allowDirectoryFallback =
    !summaryLoading &&
    user?.NIVEL !== "EXTERNO" &&
    (instance !== "nunes" || user?.SETOR === 3) &&
    (contact.isOnlyAdmin === false || user?.NIVEL === "ADMIN") &&
    contact.isBlocked === false &&
    !contact.isDeleted &&
    !contact.whatsappId?.endsWith("@g.us");
  const showCustomer =
    matchesCustomer || (allowDirectoryFallback && (!current || current.status === "unavailable"));
  const customer = showCustomer && linkedCustomer?.CODIGO === customerId ? linkedCustomer : null;
  const data = !summaryLoading && (matchesCustomer || matchesContact) ? current : undefined;
  const active = !!chatingWith || hasActiveChat || !!transferChatId;
  const showStatus = data && !["team", "compact", "profile", "timeline"].includes(cardModel);
  const compact = cardModel === "compact";
  const identifiers =
    customer && !(data && cardModel === "profile")
      ? [formatCpfCnpj(customer.CPF_CNPJ), customer.COD_ERP && `Código ERP ${customer.COD_ERP}`]
          .filter(Boolean)
          .join(" · ")
      : "";

  const handleClickViewOnly = async () => {
    const normalizedPhone = contact.phone?.replace(/\D/g, "") || "";
    const allChats = [...chats, ...monitorChats];
    const targetChat =
      allChats.find((chat) => chat.contactId === contact.id) ||
      allChats.find((chat) => {
        if (!normalizedPhone || !chat.contact?.phone) return false;
        return chat.contact.phone.replace(/\D/g, "") === normalizedPhone;
      });

    try {
      prepareReadOnlyOpen(true);
      if (targetChat) {
        const loadedMessages = await loadChatMessages(targetChat);
        openChat(targetChat, loadedMessages);
        onSelect();
        return;
      }

      const response = await wppApi.current.ax.get("/api/whatsapp/messages", {
        params: {
          contactId: contact.id,
        },
      });

      const loadedMessages = (response.data?.data || []) as WppMessage[];

      if (!loadedMessages.length) {
        prepareReadOnlyOpen(false);
        toast.info("Não existe histórico de conversa para este contato.");
        return;
      }

      const sortedMessages = [...loadedMessages].sort((a, b) => {
        const first = new Date(a.sentAt || a.timestamp || 0).getTime();
        const second = new Date(b.sentAt || b.timestamp || 0).getTime();
        return first - second;
      });

      const readOnlyChat: DetailedChat = {
        id: -contact.id,
        instance: contact.instance,
        contactId: contact.id,
        userId: undefined,
        walletId: undefined,
        botId: undefined,
        resultId: undefined,
        sectorId: undefined,
        type: WppChatType.ACTIVE,
        priority: WppChatPriority.NORMAL,
        avatarUrl: contact.avatarUrl,
        isFinished: true,
        startedAt: new Date(sortedMessages[0]?.sentAt || Date.now()),
        finishedAt: null,
        finishedBy: null,
        isSchedule: false,
        contact,
        customer,
        schedule: null,
        isUnread: false,
        lastMessage: sortedMessages[sortedMessages.length - 1] || null,
        chatType: "wpp",
      };

      openChat(readOnlyChat, sortedMessages);
      onSelect();
    } catch (error) {
      prepareReadOnlyOpen(false);
      toast.error("Não foi possível abrir a conversa para visualização.");
      console.error("Erro ao abrir conversa em modo somente leitura", error);
    }
  };

  const handleOpenCustomerDetail = useCallback(() => {
    if (!customer?.CODIGO) {
      toast.info("Este contato não possui cliente vinculado.");
      return;
    }

    const canEditCustomerDetail = parameters["customer_detail_edit_enabled"] === "true";

    openModal(
      <CustomerCrmDetailModal
        customerId={customer.CODIGO}
        onClose={closeModal}
        canEdit={canEditCustomerDetail}
      />,
    );
  }, [customer, openModal, closeModal, parameters]);

  return (
    <li className={styles.card} data-selected={selected} data-model={cardModel}>
      <div className={styles.header}>
        {showContextActions && (
          <Checkbox
            size="small"
            checked={selected}
            disabled={batchBusy || (!selectable && !selected)}
            onChange={onToggleSelected}
            slotProps={{ input: { "aria-label": `Selecionar ${contact.name}` } }}
            sx={{ p: 0.5, "@media (pointer: coarse)": { width: 44, height: 44 } }}
          />
        )}
        {!compact && (
          <Avatar
            src={contact.avatarUrl}
            alt=""
            sx={{
              width: 38,
              height: 38,
              bgcolor: "var(--ip-accent-soft)",
              color: "var(--ip-accent)",
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            {contact.name
              ?.trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0])
              .join("")
              .toLocaleUpperCase() || <UiIcon name="operator" />}
          </Avatar>
        )}
        <div className={styles.identity}>
          <div className={styles.name}>
            <RecordLink
              reference={{ kind: "whatsapp-contact", id: contact.id }}
              onOpen={onEdit}
              readOnly={!onEdit}
              adminOnly={contact.isOnlyAdmin}
              unavailable={Boolean(batchBusy || startingContactId !== null || transferringChatId !== null ||
                contact.isDeleted || contact.whatsappId?.endsWith("@g.us"))}
            >
              {contact.name}
            </RecordLink>
            {showStatus && <ChatStatus active={active} agent={chatingWith} />}
          </div>
          <div className={styles.company}>
            <span>
              {customer ? (
                <RecordLink reference={{ kind: "customer", id: customer.CODIGO }} unavailable={batchBusy} readOnly={!showContextActions}>
                  {customer.RAZAO?.trim() ||
                    customer.FANTASIA?.trim() ||
                    `Cliente ${customer.CODIGO}`}
                </RecordLink>
              ) : summaryLoading && customerId != null ? (
                "Carregando dados do cliente…"
              ) : customerId != null && current?.status !== "unlinked" ? (
                "Dados do cliente indisponíveis"
              ) : (
                "Sem cliente vinculado"
              )}
            </span>
            <span>{formatStartChatPhone(contact.phone)}</span>
            {identifiers && <span>{identifiers}</span>}
          </div>
        </div>
        <div className={styles.actions} role="group" aria-label={`Ações de ${contact.name}`}>
          {onEdit && (
            <OperationalIconButton
              label={`Editar contato ${contact.name}`}
              tooltip="Editar contato"
              tone="edit"
              disabled={batchBusy || startingContactId !== null || transferringChatId !== null}
              onClick={onEdit}
            >
              <ActionIcon name="note-pencil" />
            </OperationalIconButton>
          )}
          {showContextActions && customer && (
            <OperationalIconButton
              label={`Detalhes do cliente de ${contact.name}`}
              tone="info"
              tooltip="Detalhes do cliente"
              disabled={batchBusy}
              onClick={handleOpenCustomerDetail}
            >
              <ActionIcon name="info" />
            </OperationalIconButton>
          )}
          {showContextActions && shouldShowViewOnly && (
            <OperationalIconButton
              label={`Visualizar conversa com ${contact.name}`}
              tone="info"
              tooltip="Visualizar conversa"
              disabled={batchBusy}
              onClick={handleClickViewOnly}
            >
              <ActionIcon name="eye" />
            </OperationalIconButton>
          )}
          {!!transferChatId && (
            <OperationalIconButton
              label={`${transferAction} o atendimento de ${contact.name}`}
              tone="transfer"
              tooltip={transferAction}
              disabled={batchBusy || transferringChatId !== null || startingContactId !== null}
              aria-busy={transferringChatId === transferChatId}
              onClick={() => onTransfer(transferChatId)}
            >
              {transferringChatId === transferChatId ? (
                <CircularProgress size={18} />
              ) : (
                <ActionIcon name="arrows-left-right" />
              )}
            </OperationalIconButton>
          )}
          {!active && (
            <OperationalIconButton
              label={`Iniciar conversa com ${contact.name}`}
              tone="success"
              tooltip="Iniciar conversa"
              disabled={batchBusy || startingContactId !== null || transferringChatId !== null}
              aria-busy={startingContactId === contact.id}
              onClick={onStart}
            >
              {startingContactId === contact.id ? (
                <CircularProgress size={16} />
              ) : (
                <ActionIcon name="chat-circle-dots" />
              )}
            </OperationalIconButton>
          )}
        </div>
      </div>
      {data ? (
        <StartChatCardContent
          model={cardModel}
          summary={data}
          contactCreatedAt={contact.createdAt}
          customer={customer}
          active={active}
          agent={chatingWith}
        />
      ) : (
        <div className={styles.fallback}>
          <ChatStatus active={active} agent={chatingWith} />
          {customer && (
            <span>{summaryLoading ? "Carregando dados do cliente…" : "Resumo indisponível"}</span>
          )}
        </div>
      )}
    </li>
  );
}
