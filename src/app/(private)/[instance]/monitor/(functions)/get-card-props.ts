import type { User } from "@/lib/sdk-local";
import filesService from "@/lib/services/files.service";
import toDateString from "@/lib/utils/date-string";
import { Formatter } from "@in.pulse-crm/utils";
import type { DetailedInternalChat } from "../../internal-context";
import type { MonitorItem } from "../types";

export function getMonitorParticipants(chat: DetailedInternalChat, users: User[]): User[] {
  if (chat.users?.length) return chat.users;
  const ids = new Set((chat.participants ?? []).map((participant) => participant.userId));
  return users.filter((user) => ids.has(user.CODIGO));
}

export default function getMonitorCardProps(
  chat: MonitorItem,
  users: User[],
  sectors: { id: number; name: string }[],
) {
  const isSchedule = !("chatType" in chat);
  const internal = !isSchedule && chat.chatType === "internal" ? chat : null;
  const external = isSchedule || chat.chatType === "wpp" ? chat : null;
  const participants = internal ? getMonitorParticipants(internal, users) : [];
  const ownerId = isSchedule
    ? chat.scheduledFor
    : chat.chatType === "internal"
      ? chat.creatorId
      : chat.userId;
  const owner = users.find((user) => user.CODIGO === ownerId);
  const ownerLabel = isSchedule || internal || ownerId === -1
    ? "Supervisão"
    : ownerId
      ? `Atendente #${ownerId}`
      : "Sem atendente";
  const sector = sectors.find(({ id }) => id === chat.sectorId);
  const title = internal
    ? internal.isGroup
      ? internal.groupName || "Grupo interno"
      : participants.map((user) => user.NOME).join(" e ") || "Conversa interna"
    : external?.contact?.name || "Contato excluído";
  const type = isSchedule
    ? "schedule"
    : internal
      ? internal.isGroup
        ? "internal-group"
        : "internal-chat"
      : chat.isFinished
        ? "finished-chat"
        : "external-chat";
  const schedule = isSchedule ? chat : chat.chatType === "wpp" ? chat.schedule : null;
  let contactNumber = external?.contact?.phone || null;
  if (contactNumber) {
    try {
      contactNumber = Formatter.phone(contactNumber);
    } catch {
      /* Preserve unformatted value. */
    }
  }
  const avatarId = internal?.isGroup ? internal.groupImageFileId : participants[0]?.AVATAR_ID;
  const whatsappMessagePreview =
    !isSchedule &&
    (chat.chatType === "wpp" || Boolean(internal?.wppGroupId)) &&
    Boolean(chat.lastMessage?.type && chat.lastMessage.type !== "vcard");
  return {
    type,
    chatTitle: title,
    contactId: external?.contact?.isDeleted || external?.contact?.whatsappId?.endsWith("@g.us") ? null : external?.contact?.id,
    contactAdminOnly: external?.contact?.isOnlyAdmin,
    customerId: external?.customer?.CODIGO,
    operatorId: owner?.CODIGO,
    participantRecords: participants.map(({ CODIGO, NOME }) => ({ id: CODIGO, name: NOME })),
    userName: owner?.NOME || ownerLabel,
    sectorName: chat.sectorId ? sector?.name || `Setor #${chat.sectorId}` : null,
    startDate: isSchedule ? "Não iniciado" : toDateString(chat.startedAt),
    endDate: isSchedule ? null : chat.finishedAt ? toDateString(chat.finishedAt) : null,
    imageUrl:
      !isSchedule && chat.chatType === "wpp"
        ? chat.avatarUrl
        : avatarId
          ? filesService.getFileDownloadUrl(avatarId)
          : "",
    customerName: external ? external.customer?.RAZAO || "Sem cliente associado" : null,
    customerTradeName: external?.customer?.FANTASIA,
    customerErp: external?.customer?.COD_ERP,
    customerDocument: external?.customer
      ? external.customer.CPF_CNPJ || "Documento não informado"
      : null,
    contactNumber,
    participants: participants.map((user) => user.NOME),
    groupName: internal?.groupName,
    groupDescription: internal?.groupDescription,
    isScheduled: Boolean(schedule),
    scheduledAt: schedule ? toDateString(schedule.scheduledAt) : null,
    scheduledFor: schedule ? toDateString(schedule.scheduleDate) : null,
    operational: chat.operational,
    whatsappMessagePreview,
    searchMatches: chat.searchMatches,
  } as const;
}
