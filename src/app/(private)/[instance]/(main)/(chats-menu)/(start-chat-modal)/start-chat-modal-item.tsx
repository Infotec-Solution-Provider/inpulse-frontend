import { useAuthContext } from "@/app/auth-context";
import RecordLink from "@/lib/components/record-link";
import { Customer, WppChatPriority, WppChatType, WppContact, WppMessage } from "@/lib/sdk-local";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon } from "@/lib/ui-system/icons";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import formatCpfCnpj from "@/lib/utils/format-cnpj";
import { getShortenedName } from "@/lib/utils/shorten-name";
import { Formatter } from "@in.pulse-crm/utils";
import { Avatar, Box, Checkbox, Chip, CircularProgress, Typography } from "@mui/material";
import { useCallback, useContext } from "react";
import { toast } from "react-toastify";
import { useAppContext } from "../../../app-context";
import { DetailedChat, WhatsappContext } from "../../../whatsapp-context";
import CustomerCrmDetailModal from "./customer-crm-detail-modal";

interface StartChatModalItemProps {
  contact: WppContact;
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
  contact,
  customer = null,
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
  const hasCustomerLink = (contact.customerId ?? 0) > 0;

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
        toast.info("Nao existe historico de conversa para este contato.");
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
      toast.error("Nao foi possivel abrir a conversa para visualizacao.");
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

  const formatPhoneSafe = (phone: string) => {
    const digits = phone?.replace(/\D/g, "") ?? "";
    if (!digits) return phone;
    if (digits.length < 10 || digits.length > 13) return phone;

    try {
      return Formatter.phone(phone);
    } catch (error) {
      return phone;
    }
  };

  return (
    <Box
      component="li"
      sx={{
        display: "grid",
        alignItems: "center",
        gridTemplateColumns: "auto minmax(0, 1fr)",
        "@media (min-width: 520px)": { gridTemplateColumns: "auto minmax(0, 1fr) auto" },
        gap: 1.5,
        p: 1.5,
        bgcolor: "background.paper",
        border: "1px solid",
        borderColor: "divider",
        borderRadius: "var(--ip-control-radius)",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
        {showContextActions && <Checkbox
          size="small"
          checked={selected}
          disabled={batchBusy || (!selectable && !selected)}
          onChange={onToggleSelected}
          slotProps={{ input: { "aria-label": `Selecionar ${contact.name}` } }}
        />}
        <Avatar
          src={contact.avatarUrl}
          alt=""
          sx={{ width: 38, height: 38, bgcolor: "var(--ip-accent-soft)", color: "primary.main" }}
        >
          <UiIcon name="operator" />
        </Avatar>
      </Box>

      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" fontWeight={600} sx={{ overflowWrap: "anywhere" }}>
          <RecordLink
            reference={{ kind: "whatsapp-contact", id: contact.id }}
            adminOnly={contact.isOnlyAdmin}
            unavailable={Boolean(contact.isDeleted || contact.whatsappId?.endsWith("@g.us"))}
          >
            {contact.name}
          </RecordLink>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {formatPhoneSafe(contact.phone)}
        </Typography>
        {customer ? (
          <>
            <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
              <RecordLink reference={{ kind: "customer", id: customer.CODIGO }}>
                {customer.RAZAO?.trim() || customer.FANTASIA?.trim() || `Cliente ${customer.CODIGO}`}
              </RecordLink>
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
              {[formatCpfCnpj(customer.CPF_CNPJ), customer.COD_ERP && `Código ERP ${customer.COD_ERP}`]
                .filter(Boolean)
                .join(" · ")}
            </Typography>
          </>
        ) : (
          <Typography variant="caption" color="text.secondary">
            {hasCustomerLink ? "Dados do cliente indisponíveis" : "Sem cliente vinculado"}
          </Typography>
        )}
        {(chatingWith || hasActiveChat) && (
          <Box sx={{ display: "flex", mt: 0.75 }}>
            <Chip
              label={chatingWith ? `Em atendimento com ${getShortenedName(chatingWith)}` : "Em atendimento"}
              title={chatingWith ? `Em atendimento com ${chatingWith}` : undefined}
              size="small"
              color="warning"
              sx={{ minWidth: 0, maxWidth: "100%", fontWeight: 600 }}
            />
          </Box>
        )}
      </Box>

      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: 0.5,
          gridColumn: "1 / -1",
          "@media (min-width: 520px)": { gridColumn: "auto" },
          "&:empty": { display: "none" },
        }}
      >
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
            {transferringChatId === transferChatId
              ? <CircularProgress size={18} />
              : <ActionIcon name="arrows-left-right" />}
          </OperationalIconButton>
        )}
        {!chatingWith && !hasActiveChat && (
          <OperationalIconButton
            label={`Iniciar conversa com ${contact.name}`}
            tone="success"
            tooltip="Iniciar conversa"
            disabled={batchBusy || startingContactId !== null || transferringChatId !== null}
            aria-busy={startingContactId === contact.id}
            onClick={onStart}
          >
            {startingContactId === contact.id ? <CircularProgress size={16} /> : <ActionIcon name="chat-circle-dots" />}
          </OperationalIconButton>
        )}
      </Box>
    </Box>
  );
}
