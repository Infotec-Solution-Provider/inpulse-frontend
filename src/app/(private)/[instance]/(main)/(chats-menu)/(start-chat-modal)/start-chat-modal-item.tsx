import { useAuthContext } from "@/app/auth-context";
import RecordLink from "@/lib/components/record-link";
import SendTemplateModal from "@/lib/components/send-template-modal";
import { Customer, WppChatPriority, WppChatType, WppContact, WppMessage } from "@/lib/sdk-local";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon } from "@/lib/ui-system/icons";
import formatCpfCnpj from "@/lib/utils/format-cnpj";
import { getShortenedName } from "@/lib/utils/shorten-name";
import { Formatter } from "@in.pulse-crm/utils";
import { Avatar, Box, Button, Chip, CircularProgress, Typography } from "@mui/material";
import { useCallback, useContext } from "react";
import { toast } from "react-toastify";
import { useAppContext } from "../../../app-context";
import { DetailedChat, WhatsappContext } from "../../../whatsapp-context";
import CustomerCrmDetailModal from "./customer-crm-detail-modal";

interface StartChatModalItemProps {
  contact: WppContact;
  customer?: Customer | null;
  chatingWith?: string | null;
  transferChatId?: number | null;
  transferringChatId: number | null;
  onTransfer: (chatId: number) => void;
  onSelect: () => void;
}

export default function StartChatModalItem({
  contact,
  customer = null,
  chatingWith = null,
  transferChatId = null,
  transferringChatId,
  onTransfer,
  onSelect,
}: StartChatModalItemProps) {
  const {
    startChatByContactId,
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

  const handleClickStart = useCallback(() => {
    prepareReadOnlyOpen(false);

    if (parameters["is_official"] === "true") {
      setTimeout(() => {
        openModal(
          <SendTemplateModal
            onClose={closeModal}
            onSendTemplate={(data) => {
              prepareReadOnlyOpen(false);
              startChatByContactId(contact.id, data);
              closeModal();
            }}
            contact={contact}
            customer={customer}
          />,
        );
      }, 1000); // delay de 1000 ms (1 segundo)
    } else {
      startChatByContactId(contact.id);
      onSelect();
    }
  }, [
    contact.id,
    customer,
    onSelect,
    parameters,
    prepareReadOnlyOpen,
    startChatByContactId,
    openModal,
    closeModal,
  ]);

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
      <Avatar
        src={contact.avatarUrl}
        alt=""
        sx={{ width: 38, height: 38, bgcolor: "var(--ip-accent-soft)", color: "primary.main" }}
      >
        <UiIcon name="operator" />
      </Avatar>

      <Box sx={{ minWidth: 0 }}>
        <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.75 }}>
          <Typography variant="body2" fontWeight={600} sx={{ overflowWrap: "anywhere" }}>
            <RecordLink
              reference={{ kind: "whatsapp-contact", id: contact.id }}
              adminOnly={contact.isOnlyAdmin}
              unavailable={Boolean(contact.isDeleted || contact.whatsappId?.endsWith("@g.us"))}
            >
              {contact.name}
            </RecordLink>
          </Typography>
          {(chatingWith || transferChatId) && (
            <Chip
              label={chatingWith ? getShortenedName(chatingWith) : "Em andamento"}
              title={chatingWith ? `Em conversa com ${chatingWith}` : "Atendimento em andamento"}
              size="small"
              variant="outlined"
            />
          )}
        </Box>
        <Typography variant="body2" color="text.secondary">
          {formatPhoneSafe(contact.phone)}
        </Typography>
        {customer ? (
          <>
            <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
              <RecordLink reference={{ kind: "customer", id: customer.CODIGO }}>{customer.RAZAO}</RecordLink>
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
              {[formatCpfCnpj(customer.CPF_CNPJ), customer.COD_ERP && `Código ERP ${customer.COD_ERP}`]
                .filter(Boolean)
                .join(" · ")}
            </Typography>
          </>
        ) : (
          <Typography variant="caption" color="text.secondary">
            Sem cliente vinculado
          </Typography>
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
        {customer && (
          <OperationalIconButton
            label={`Detalhes do cliente de ${contact.name}`}
            tooltip="Detalhes do cliente"
            onClick={handleOpenCustomerDetail}
          >
            <UiIcon name="info" />
          </OperationalIconButton>
        )}
        {shouldShowViewOnly && (
          <OperationalIconButton
            label={`Visualizar conversa com ${contact.name}`}
            tooltip="Visualizar conversa"
            onClick={handleClickViewOnly}
          >
            <UiIcon name="view" />
          </OperationalIconButton>
        )}
        {!!transferChatId && (
          <OperationalIconButton
            label={`Transferir para mim o atendimento de ${contact.name}`}
            tooltip="Transferir para mim"
            disabled={transferringChatId !== null}
            aria-busy={transferringChatId === transferChatId}
            onClick={() => onTransfer(transferChatId)}
          >
            {transferringChatId === transferChatId
              ? <CircularProgress size={18} />
              : <UiIcon name="transfer" />}
          </OperationalIconButton>
        )}
        {!chatingWith && !transferChatId && (
          <Button
            variant="outlined"
            size="small"
            aria-label={`Iniciar conversa com ${contact.name}`}
            startIcon={<UiIcon name="conversations" />}
            onClick={handleClickStart}
          >
            Iniciar conversa
          </Button>
        )}
      </Box>
    </Box>
  );
}
