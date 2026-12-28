import FormData from "form-data";
import ApiClient from "./api-client";
import type { SendTemplateData } from "../components/send-template-modal";
import { authSession, type AuthRequestConfig } from "@/lib/auth-session";
import { RequestFilters } from "./types";
import { contactCriteria, type ContactCriteria } from "../types/customer-business-filters";
import { DataResponse, MessageResponse } from "./types/response.types";
import type { RepurchaseConfirmation } from "@/lib/components/repurchase-dialog";
import {
  AppNotification,
  AutomaticResponseRule,
  AutomaticResponseRuleDTO,
  ChatAvatarRefresh,
  ChatTransferTarget,
  ContactActionOutcome,
  ContactActionRequestStatus,
  ContactActionRequestType,
  CustomerProfileManualOverrides,
  CustomerProfileSummaryBatchRequest,
  CustomerProfileSummaryFilters,
  CustomerProfileSummaryPayload,
  CreateScheduleDTO,
  ForwardMessagesData,
  PaginatedContactsResponse,
  PaginatedNotificationsResponse,
  SendFileMessageData,
  SendMessageData,
  StartChatDestination,
  UnifiedScheduleFilters,
  MyScheduleFilters,
  UnifiedSchedulesResponse,
  WhatsappGroup,
  WppChatsAndMessages,
  WppChatPriority,
  WppChatWithDetailsAndMessages,
  WppContact,
  WppMessage,
  MessageReactionSnapshot,
  WppSchedule,
  UpdateCustomerProfileManualOverridesInput,
  WppWallet,
} from "./types/whatsapp.types";

type GetChatsResponse = DataResponse<WppChatsAndMessages>;
type GetChatResponse = DataResponse<WppChatWithDetailsAndMessages>;
type GetMessageResponse = DataResponse<WppMessage>;
type MarkChatAsReadResponse = DataResponse<WppMessage[]>;

type GetNotificationsResponse = DataResponse<PaginatedNotificationsResponse>;

interface FetchMessagesFilters {
  minDate: string;
  maxDate: string;
  userId?: number | null;
}

export default class WhatsappClient extends ApiClient {
  public async updateChatPriority(chatId: number, priority: WppChatPriority, signal?: AbortSignal) {
    const { data: response } = await this.ax.patch<DataResponse<{ id: number; priority: WppChatPriority }>>(
      `/api/whatsapp/chats/${chatId}/priority`,
      { priority },
      { signal },
    );
    if (response?.data?.id !== chatId || response.data.priority !== priority) {
      throw new Error("O servidor não confirmou a urgência desta conversa.");
    }
    return response.data.priority;
  }

  public async updateChatPreference(
    type: "wpp" | "internal",
    chatId: number,
    action: "pin" | "unpin" | "read" | "unread",
  ) {
    const { data: response } = await this.ax.patch<
      DataResponse<{ isPinned: boolean; isMarkedUnread: boolean }>
    >(`/api/whatsapp/chat-preferences/${type}/${chatId}`, { action });
    return response.data;
  }
  private normalizeChatsPayload(
    response: GetChatsResponse | WppChatsAndMessages | null | undefined,
  ): WppChatsAndMessages {
    const payload =
      Array.isArray((response as GetChatsResponse | undefined)?.data?.chats) ||
      Array.isArray((response as GetChatsResponse | undefined)?.data?.messages)
        ? (response as GetChatsResponse).data
        : (response as WppChatsAndMessages | null | undefined);

    return {
      chats: Array.isArray(payload?.chats) ? payload.chats : [],
      messages: Array.isArray(payload?.messages) ? payload.messages : [],
    };
  }

  private normalizeNotificationsPayload(
    response: GetNotificationsResponse | PaginatedNotificationsResponse | null | undefined,
  ): PaginatedNotificationsResponse {
    const payload = Array.isArray(
      (response as GetNotificationsResponse | undefined)?.data?.notifications,
    )
      ? (response as GetNotificationsResponse).data
      : (response as PaginatedNotificationsResponse | null | undefined);

    return {
      notifications: Array.isArray(payload?.notifications) ? payload.notifications : [],
      totalCount: typeof payload?.totalCount === "number" ? payload.totalCount : 0,
    };
  }

  public async getGroups(clientId: number) {
    const { data: res } = await this.ax.get<DataResponse<WhatsappGroup[]>>(
      `/api/whatsapp/${clientId}/groups`,
    );
    return Array.isArray(res.data) ? res.data : [];
  }

  public async getChatsBySession(messages = false, contact = false, token: string | null = null) {
    const headers = token ? { Authorization: `Bearer ${token}` } : undefined;
    const url = `/api/whatsapp/session/chats?messages=${messages}&contact=${contact}`;
    const { data: response } = await this.ax.get<GetChatsResponse | WppChatsAndMessages>(url, {
      headers,
    });
    return this.normalizeChatsPayload(response);
  }

  public async getChatById(id: number) {
    const { data: res } = await this.ax.get<GetChatResponse>(`/api/whatsapp/chats/${id}`);
    return res.data;
  }

  public async refreshChatAvatar(id: number, signal: AbortSignal) {
    const { data: res } = await this.ax.post<DataResponse<ChatAvatarRefresh>>(
      `/api/whatsapp/chats/${id}/avatar/refresh`,
      undefined,
      { signal, timeout: 5_000 },
    );
    return res.data;
  }

  public async getChatAvatarOriginal(id: number, signal: AbortSignal): Promise<Blob | null> {
    const { data, status } = await this.ax.get<Blob>(`/api/whatsapp/chats/${id}/avatar/original`, {
      headers: { Accept: "image/jpeg,image/png,image/webp" },
      responseType: "blob",
      signal,
      timeout: 0,
      validateStatus: (status) => status === 200 || status === 404,
    });
    return status === 200 && data instanceof Blob && data.size > 0 &&
      ["image/jpeg", "image/png", "image/webp"].includes(data.type) ? data : null;
  }

  public async getMessageById(id: string) {
    const { data: res } = await this.ax.get<GetMessageResponse>(`/api/whatsapp/messages/${id}`);
    return res.data;
  }

  public async getUserWallets(instance: string, userId: number) {
    const { data: res } = await this.ax.get<DataResponse<WppWallet[]>>(
      `/api/wallets?instance=${instance}&userId=${userId}`,
    );
    return res.data;
  }

  public async markContactMessagesAsRead(contactId: number) {
    const url = `/api/whatsapp/messages/mark-as-read`;
    const body = { contactId };
    const { data: res } = await this.ax.patch<MarkChatAsReadResponse>(url, body);
    return res.data;
  }

  public async sendMessage(
    clientId: string,
    to: string,
    data: SendMessageData | SendFileMessageData,
    signal?: AbortSignal,
  ) {
    const url = `/api/whatsapp/${clientId}/messages`;
    const formData = new FormData();
    formData.append("to", to);
    formData.append("text", data.text);
    formData.append("contactId", String(data.contactId));
    data.idempotencyKey && formData.append("idempotencyKey", data.idempotencyKey);

    "quotedId" in data && data.quotedId && formData.append("quotedId", String(data.quotedId));
    "chatId" in data && data.chatId && formData.append("chatId", String(data.chatId));
    "fileId" in data && data.fileId && formData.append("fileId", String(data.fileId));
    "sendAsAudio" in data && data.sendAsAudio && formData.append("sendAsAudio", "true");
    "sendAsDocument" in data && data.sendAsDocument && formData.append("sendAsDocument", "true");
    "sendAsChatOwner" in data &&
      data.sendAsChatOwner &&
      formData.append("sendAsChatOwner", String(data.sendAsChatOwner));
    "traceId" in data && data.traceId && formData.append("traceId", data.traceId);
    "readyMessageId" in data &&
      data.readyMessageId &&
      formData.append("readyMessageId", String(data.readyMessageId));

    const { data: res } = await this.ax.post<DataResponse<WppMessage>>(url, formData, {
      signal,
      headers: {
        "Content-Type": "multipart/form-data",
        ...(data.idempotencyKey ? { "Idempotency-Key": data.idempotencyKey } : {}),
        ...("traceId" in data && data.traceId ? { "x-upload-trace-id": data.traceId } : {}),
      },
      timeout:
        "fileId" in data && data.fileId
          ? ApiClient.UPLOAD_TIMEOUT_MS
          : ApiClient.DEFAULT_TIMEOUT_MS,
    });
    return res.data;
  }

  public async getMessageAttempt(
    clientId: string,
    idempotencyKey: string,
    signal?: AbortSignal,
  ): Promise<WppMessage | null> {
    try {
      const { data: res } = await this.ax.get<DataResponse<WppMessage>>(
        `/api/whatsapp/${encodeURIComponent(clientId)}/message-attempts/${encodeURIComponent(idempotencyKey)}`,
        { signal },
      );
      return res.data;
    } catch (error) {
      // ApiClient wraps HTTP errors while retaining the Axios response in cause.
      const visited = new Set<unknown>();
      let current = error;
      while (current && typeof current === "object" && !visited.has(current)) {
        visited.add(current);
        const candidate = current as {
          response?: { status?: number; data?: { message?: unknown } };
          cause?: unknown;
        };
        // Only the application's explicit absence response enables manual
        // continuation. A proxy/missing-route 404 does not prove this backend
        // implements the idempotent message contract.
        if (
          candidate.response?.status === 404 &&
          candidate.response.data?.message === "Send attempt not found."
        )
          return null;
        current = candidate.cause;
      }
      throw error;
    }
  }

  public async editMessage(
    clientId: string,
    messageId: string,
    newText: string,
    isInternal = false,
  ) {
    const url = isInternal
      ? `/api/internal/messages/${messageId}`
      : `/api/whatsapp/${clientId}/messages/${messageId}`;
    const body = { newText };
    await this.ax.put(url, body);
  }

  public async setMessageReaction(
    clientId: number,
    messageId: number,
    emoji: string,
    signal?: AbortSignal,
  ) {
    const { data: response } = await this.ax.post<DataResponse<MessageReactionSnapshot>>(
      `/api/whatsapp/${clientId}/messages/${messageId}/reaction`,
      { emoji },
      { signal },
    );
    return response.data;
  }

  public async finishChatById(
    id: number, resultId: number, scheduleDate?: Date | null, signal?: AbortSignal,
    repurchase?: RepurchaseConfirmation,
  ) {
    const url = `/api/whatsapp/chats/${id}/finish`;
    const body = { resultId, scheduleDate, ...(repurchase && { repurchase }) };
    const response = await this.ax.post<MessageResponse & { repurchasePending?: boolean }>(url, body, { signal });
    return response.data?.repurchasePending === true;
  }

  public async startChatByContactId(contactId: number, template?: any, destination?: StartChatDestination, monitor = false) {
    const url = `/api/whatsapp/chats`;
    const body = { contactId, template, destination, ...(monitor ? { monitor: true } : {}) };
    const { data: response } = await this.ax.post<DataResponse<{ id: number }>>(url, body);
    return response.data;
  }

  public async uploadTemplateMedia(clientId: number, file: File) {
    const form = new FormData();
    form.append("media", file);
    const { data } = await this.ax.post<{ mediaId: string }>(`/api/whatsapp/${clientId}/templates/media`, form, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: ApiClient.UPLOAD_TIMEOUT_MS,
    });
    if (typeof data?.mediaId !== "string" || !/^[1-9]\d{0,31}$/.test(data.mediaId)) {
      throw new Error("A Meta não confirmou o ID da mídia para este número.");
    }
    return data.mediaId;
  }

  public async sendTemplateAndWait(contactId: number, template: SendTemplateData, monitor = false): Promise<void> {
    const body = { contactId, template, ...(monitor && { monitor: true }) };
    try {
      const { data } = await this.ax.post<{ accepted: boolean }>("/api/whatsapp/chats/templates/wait", body);
      if (data?.accepted === true) return;
    } catch (error) {
      const failure = (error instanceof Error && error.cause ? error.cause : error) as { response?: { data?: { message?: string }; status?: number } };
      if (typeof failure?.response?.data?.message === "string") throw new Error(failure.response.data.message);
      if (error instanceof Error && failure?.response?.status && failure.response.status < 500) throw error;
    }
    throw new Error("Não foi possível confirmar o envio. Confira o histórico antes de tentar novamente.");
  }

  public async getResults(signal?: AbortSignal) {
    const url = `/api/whatsapp/results`;
    const { data: res } = await this.ax.get<DataResponse<{ id: number; name: string; COD_ACAO?: number }[]>>(url, { signal });
    return res.data;
  }

  public async getCustomerContacts(customerId: number, signal?: AbortSignal) {
    const url = `/api/whatsapp/customer/${customerId}/contacts`;
    const { data: res } = await this.ax.get<DataResponse<WppContact[]>>(url, { signal });
    return res.data;
  }

  public async getCustomerProfileContacts(customerId: number, signal?: AbortSignal, monitor = false) {
    const { data } = await this.ax.get<DataResponse<WppContact[]> & { canManage: boolean }>(
      `/api/whatsapp/customer/${customerId}/contacts`,
      { params: { profile: true, ...(monitor ? { monitor: true } : {}) }, signal },
    );
    return data;
  }

  public async createCustomerContact(
    customerId: number,
    name: string,
    phone: string,
    signal?: AbortSignal,
    monitor = false,
  ) {
    const config = { signal, skipAuthRefresh: true };
    const { data } = await this.ax.post<DataResponse<WppContact>>(
      `/api/whatsapp/customer/${customerId}/contacts`,
      { name, phone, ...(monitor ? { monitor: true } : {}) },
      config,
    );
    return data.data;
  }

  public async updateCustomerContact(
    customerId: number,
    contactId: number,
    name: string,
    signal?: AbortSignal,
  ) {
    const config = { signal, skipAuthRefresh: true };
    const { data } = await this.ax.put<DataResponse<WppContact>>(
      `/api/whatsapp/customer/${customerId}/contacts/${contactId}`,
      { name },
      config,
    );
    return data.data;
  }

  public async removeCustomerContact(customerId: number, contactId: number, signal?: AbortSignal) {
    const config = { signal, skipAuthRefresh: true };
    await this.ax.delete(`/api/whatsapp/customer/${customerId}/contacts/${contactId}`, config);
  }

  public async getCustomerProfileSummary(customerId: number) {
    const { data: res } = await this.ax.get<DataResponse<CustomerProfileSummaryPayload>>(
      `/api/whatsapp/customers/${customerId}/profile-tags/summary`,
    );
    return res.data;
  }

  public async getCustomerProfileManualOverrides(customerId: number) {
    const { data: res } = await this.ax.get<DataResponse<CustomerProfileManualOverrides | null>>(
      `/api/whatsapp/customers/${customerId}/profile-tags/manual-overrides`,
    );
    return res.data;
  }

  public async updateCustomerProfileManualOverrides(
    customerId: number,
    data: UpdateCustomerProfileManualOverridesInput,
  ) {
    const { data: res } = await this.ax.put<DataResponse<CustomerProfileSummaryPayload>>(
      `/api/whatsapp/customers/${customerId}/profile-tags/manual-overrides`,
      data,
    );
    return res.data;
  }

  public async getCustomerProfileSummaries(data: CustomerProfileSummaryBatchRequest) {
    const { data: res } = await this.ax.post<DataResponse<CustomerProfileSummaryPayload[]>>(
      `/api/whatsapp/customers/profile-tags/summary/batch`,
      data,
    );
    return res.data;
  }

  public async findCustomerIdsByProfileFilters(filters: CustomerProfileSummaryFilters) {
    const params = new URLSearchParams();

    if (filters.profileLevel) params.append("profileLevel", filters.profileLevel);
    if (filters.interactionLevel) params.append("interactionLevel", filters.interactionLevel);
    if (filters.purchaseLevel) params.append("purchaseLevel", filters.purchaseLevel);
    if (filters.ageLevel) params.append("ageLevel", filters.ageLevel);
    if (filters.purchaseInterestLevel)
      params.append("purchaseInterestLevel", filters.purchaseInterestLevel);

    const queryString = params.toString();
    const url = queryString
      ? `/api/whatsapp/customers/profile-tags/customer-ids?${queryString}`
      : `/api/whatsapp/customers/profile-tags/customer-ids`;

    const { data: res } = await this.ax.get<DataResponse<number[]>>(url);
    return res.data;
  }

  public async getContactsWithCustomer(filters?: ContactCriteria & {
    id?: number;
    monitor?: boolean;
    name?: string;
    phone?: string;
    customerId?: number;
    customerErp?: string;
    customerCnpj?: string;
    customerName?: string;
    mineOnly?: boolean;
    salesStage?: "repurchase" | "inactive_90d" | "first_purchase";
    purchaseStatus?: "with_purchases" | "without_purchases";
    purchaseFrom?: string;
    purchaseTo?: string;
    campaignIds?: number[];
    segmentIds?: number[];
    registeredFrom?: string;
    registeredTo?: string;
    loyaltyOperatorIds?: number[];
    groupIds?: number[];
    originIds?: number[];
    mediaIds?: number[];
    unitIds?: number[];
    brandIds?: number[];
    positionIds?: number[];
    states?: string[];
    cityPairs?: string[];
    customerPhone?: string;
    customerEmail?: string;
    page?: number;
    perPage?: number;
  }, signal?: AbortSignal) {
    let url = `/api/whatsapp/contacts/customer`;
    if (filters) {
      const params = new URLSearchParams();
      if (filters.id !== undefined) params.append("id", String(filters.id));
      if (filters.monitor) params.append("monitor", "true");
      if (filters.name) params.append("name", filters.name);
      if (filters.phone) params.append("phone", filters.phone);
      if (filters.customerId !== undefined) params.append("customerId", String(filters.customerId));
      if (filters.customerErp) params.append("customerErp", filters.customerErp);
      if (filters.customerCnpj) params.append("customerCnpj", filters.customerCnpj);
      if (filters.customerName) params.append("customerName", filters.customerName);
      if (filters.hasCustomer !== undefined)
        params.append("hasCustomer", String(filters.hasCustomer));
      for (const key of contactCriteria) {
        const value = filters[key]?.trim();
        if (value) params.append(key, value);
      }
      if (filters.lastResultIds?.length) params.append("lastResultIds", filters.lastResultIds.join(","));
      if (filters.mineOnly) params.append("mineOnly", "true");
      if (filters.salesStage) params.append("salesStage", filters.salesStage);
      if (filters.purchaseStatus) params.append("purchaseStatus", filters.purchaseStatus);
      if (filters.purchaseFrom) params.append("purchaseFrom", filters.purchaseFrom);
      if (filters.purchaseTo) params.append("purchaseTo", filters.purchaseTo);
      if (filters.campaignIds?.length) params.append("campaignIds", filters.campaignIds.join(","));
      if (filters.segmentIds?.length) params.append("segmentIds", filters.segmentIds.join(","));
      if (filters.registeredFrom) params.append("registeredFrom", filters.registeredFrom);
      if (filters.registeredTo) params.append("registeredTo", filters.registeredTo);
      if (filters.loyaltyOperatorIds?.length)
        params.append("loyaltyOperatorIds", filters.loyaltyOperatorIds.join(","));
      for (const key of ["groupIds", "originIds", "mediaIds", "unitIds", "brandIds", "positionIds", "states"] as const) {
        if (filters[key]?.length) params.append(key, filters[key].join(","));
      }
      if (filters.cityPairs?.length) params.append("cityPairs", filters.cityPairs.join("|"));
      if (filters.customerPhone) params.append("customerPhone", filters.customerPhone);
      if (filters.customerEmail) params.append("customerEmail", filters.customerEmail);
      if (filters.page !== undefined) params.append("page", String(filters.page));
      if (filters.perPage !== undefined) params.append("perPage", String(filters.perPage));
      const queryString = params.toString();
      if (queryString) url += `?${queryString}`;
    }
    const res = await this.ax.get<PaginatedContactsResponse>(url, { signal });
    return res.data;
  }

  public async getContacts(signal?: AbortSignal) {
    const url = `/api/whatsapp/contacts`;
    const { data: res } = await this.ax.get<DataResponse<WppContact[]>>(url, { signal });
    return res.data;
  }

  public async createContact(
    name: string,
    phone: string,
    customerId?: number,
    sectorIds?: number[],
    overwriteExisting = false,
  ) {
    const baseUrl = `/api/whatsapp`;
    const url = customerId ? `${baseUrl}/customers/${customerId}/contacts` : `${baseUrl}/contacts`;
    const body: Record<string, any> = { name, phone };
    if (sectorIds !== undefined) body["sectorIds"] = sectorIds;
    if (overwriteExisting) body["overwriteExisting"] = true;
    const { data: res } = await this.ax.post<DataResponse<WppContact>>(url, body);
    return res.data;
  }

  public async getDeletedContacts(page = 1, perPage = 20) {
    const { data: res } = await this.ax.get(`/api/whatsapp/contacts/deleted`, {
      params: { page, perPage },
    });
    return res;
  }

  public async reactivateContact(
    contactId: number,
    data?: { name?: string; customerId?: number | null; sectorIds?: number[] },
  ) {
    const { data: res } = await this.ax.post<DataResponse<ContactActionOutcome>>(
      `/api/whatsapp/contacts/${contactId}/reactivate`,
      data,
    );
    return res.data;
  }

  public async getContactActionRequests(filters?: {
    status?: ContactActionRequestStatus;
    action?: ContactActionRequestType;
  }) {
    const { data: res } = await this.ax.get(`/api/whatsapp/contact-action-requests`, {
      params: filters,
    });
    return res.data;
  }

  public async decideContactActionRequest(
    requestId: number,
    decision: "APPROVE" | "REJECT",
    reviewNote?: string,
  ) {
    const { data: res } = await this.ax.patch(
      `/api/whatsapp/contact-action-requests/${requestId}/decision`,
      { decision, reviewNote },
    );
    return res.data;
  }

  public async forwardMessages(clientId: string, data: ForwardMessagesData) {
    const url = `/api/whatsapp/${clientId}/messages/forward`;
    const body = data;
    await this.ax.post<MessageResponse>(url, body);
  }

  public async updateContact(
    contactId: number,
    name?: string,
    customerId?: number | null,
    sectorIds?: number[] | null,
  ) {
    const url = `/api/whatsapp/contacts/${contactId}`;
    // Pin the same identity across the link command and the ordinary edit; never replay writes.
    const token = await authSession.tokenForRequest();
    const config = {
      headers: { Authorization: token ? `Bearer ${token}` : String(this.ax.defaults.headers.common["Authorization"] || "") },
      skipAuthInjection: true,
      skipAuthRefresh: true,
    };
    if (customerId != null) {
      await this.ax.post(`/api/whatsapp/contacts/${contactId}/customer`, { customerId }, config);
    }
    const body: Record<string, any> = {};
    if (name !== undefined) body["name"] = name;
    if (customerId !== undefined) body["customerId"] = customerId;
    if (sectorIds !== undefined) body["sectorIds"] = sectorIds;
    try {
      const { data: res } = await this.ax.put<DataResponse<WppContact>>(url, body, config);
      return res.data;
    } catch (cause) {
      if (customerId != null) throw new Error("O vínculo foi confirmado, mas não foi possível confirmar a edição. Recarregue o contato antes de tentar novamente.", { cause });
      throw cause;
    }
  }

  public async addSectorToContact(contactId: number, sectorId: number) {
    const url = `/api/whatsapp/contacts/${contactId}/sectors`;
    const body = { sectorId };
    const { data: res } = await this.ax.post<DataResponse<WppContact>>(url, body);
    return res.data;
  }

  public async deleteContact(contactId: number) {
    const url = `/api/whatsapp/contacts/${contactId}`;
    const { data: res } = await this.ax.delete<DataResponse<ContactActionOutcome>>(url);
    return res.data;
  }

  public async getSectors() {
    const url = `/api/whatsapp/sectors`;
    const { data: res } = await this.ax.get<DataResponse<{ id: number; name: string }[]>>(url);
    return res.data;
  }

  public setAuth(token: string) {
    this.ax.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  }

  public async getChatsMonitor() {
    const url = `/api/whatsapp/session/monitor`;
    const { data: response } = await this.ax.get<GetChatsResponse | WppChatsAndMessages>(url);
    return this.normalizeChatsPayload(response);
  }

  public async transferAttendance(id: number, target: ChatTransferTarget, signal?: AbortSignal, reason?: string) {
    const url = `/api/whatsapp/chats/${id}/transfer`;
    const body = typeof target === "number" ? { userId: target } : target;
    await this.ax.post<MessageResponse>(url, { ...body, ...(reason !== undefined ? { reason } : {}) }, { signal });
  }
  public async transferSectors(id: number, signal: AbortSignal) {
    const { data } = await this.ax.get<{ data: { id: number; name: string }[] }>(
      `/api/whatsapp/chats/${id}/transfer-sectors`, { signal },
    );
    return data.data;
  }
  public async transferToSector(id: number, sectorId: number, reason?: string) {
    await this.ax.post(`/api/whatsapp/chats/${id}/transfer-sector`, { sectorId, ...(reason !== undefined ? { reason } : {}) });
  }
  /**
   * Busca as notificações do usuário de forma paginada.
   */
  public async getNotifications(params: { page: number; pageSize: number }) {
    const searchParams = new URLSearchParams({
      page: String(params.page),
      pageSize: String(params.pageSize),
    });
    const url = `/api/whatsapp/notifications?${searchParams.toString()}`;
    const { data: response } = await this.ax.get<
      GetNotificationsResponse | PaginatedNotificationsResponse
    >(url);

    const normalized = this.normalizeNotificationsPayload(response);
    return {
      data: normalized,
    } as GetNotificationsResponse;
  }

  /**
   * Marca todas as notificações do usuário como lidas.
   */
  public async markAllAsReadNotification() {
    const url = `/api/whatsapp/notifications/mark-all-read`;
    const { data: res } = await this.ax.patch<MessageResponse>(url);
    return res;
  }

  /**
   * Marca uma notificação específica como lida.
   * @param notificationId - O ID (numérico) da notificação a ser marcada.
   */
  public async markOneAsReadNotification(notificationId: number) {
    const url = `/api/whatsapp/notifications/${notificationId}/read`;
    const { data: res } = await this.ax.patch<DataResponse<AppNotification>>(url);
    return res;
  }

  /**
   * Obtém os detalhes de um agendamento.
   * @param filters - keys de WppSchedule.
   * @param userId/sectorId filtrar por usúario/setor
   * @returns Uma Promise que resolve para um array de objetos wppSchedule.
   */
  public async getSchedules(
    userId?: string,
    sectorId?: string,
    filters?: RequestFilters<WppSchedule>,
    signal?: AbortSignal,
  ) {
    let baseUrl = `/api/whatsapp/schedules`;
    const params = new URLSearchParams(filters);
    if (params.toString()) {
      if (userId && sectorId) {
        baseUrl += `?userId=${userId}&sectorId=${sectorId}&${params.toString()}`;
      } else if (userId) {
        baseUrl += `?userId=${userId}&${params.toString()}`;
      } else if (sectorId) {
        baseUrl += `?sectorId=${sectorId}&${params.toString()}`;
      } else {
        baseUrl += `?${params.toString()}`;
      }
    } else if (userId || sectorId) {
      if (userId && sectorId) {
        baseUrl += `?userId=${userId}&sectorId=${sectorId}`;
      } else if (userId) {
        baseUrl += `?userId=${userId}`;
      } else if (sectorId) {
        baseUrl += `?sectorId=${sectorId}`;
      }
    }
    const response = await this.ax.get<{ data: WppSchedule[]; message: string }>(baseUrl, { signal });
    return response.data;
  }

  public async getUnifiedSchedules(filters?: UnifiedScheduleFilters, signal?: AbortSignal) {
    return this.listUnifiedSchedules("/api/whatsapp/schedules/unified", filters, signal);
  }

  public async getMySchedules(filters?: MyScheduleFilters, signal?: AbortSignal) {
    return this.listUnifiedSchedules("/api/whatsapp/schedules/mine", filters, signal);
  }

  private async listUnifiedSchedules(baseUrl: string, filters?: UnifiedScheduleFilters, signal?: AbortSignal) {
    const params = new URLSearchParams(
      Object.entries(filters ?? {}).reduce<Record<string, string>>((acc, [key, value]) => {
        if (value !== undefined && value !== null) {
          acc[key] = String(value);
        }

        return acc;
      }, {}),
    );

    if (params.toString()) {
      baseUrl += `?${params.toString()}`;
    }

    const response = await this.ax.get<UnifiedSchedulesResponse>(baseUrl, { signal });
    return response.data;
  }

  /**
   * Cria um novo agendamento.
   * @param scheduleData - Os dados do agendamento, keys de wppSchedule.
   * @returns Uma Promise que resolve para um objeto wppSchedule.
   */
  public async createSchedule(data: CreateScheduleDTO) {
    const response = await this.ax.post(`/api/whatsapp/schedules`, data);
    return response.data;
  }

  /**
   * Edita um agendamento existente.
   * @param scheduleId - O ID do agendamento a ser editado.
   * @param updatedData - Os dados atualizados do agendamento.
   * @returns Uma Promise que resolve para um objeto wppSchedule.
   */
  public async updateSchedule(scheduleId: number, updatedData: Record<string, WppSchedule>) {
    const response = await this.ax.patch(`/api/whatsapp/schedules/${scheduleId}`, updatedData);
    return response.data;
  }

  public async reschedule(scheduleId: number, scheduleDate: string, signal: AbortSignal) {
    const config: Partial<AuthRequestConfig> = { signal, skipAuthRefresh: true };
    const { data } = await this.ax.patch<{ data: WppSchedule }>(
      `/api/whatsapp/schedules/${scheduleId}`, { scheduleDate }, config,
    );
    if (data.data?.id !== scheduleId || Date.parse(data.data.scheduleDate) !== Date.parse(scheduleDate))
      throw new Error("Não foi possível confirmar o reagendamento.");
  }

  /**
   * Exclui um agendamento.
   * @param scheduleId - O ID do agendamento a ser excluído.
   * @returns Uma Promise que resolve para um objeto wppSchedule.
   */
  public async deleteSchedule(scheduleId: number) {
    const response = await this.ax.delete(`/api/whatsapp/schedules/${scheduleId}`);
    return response.data;
  }

  public async getMessages(token: string, filters: FetchMessagesFilters) {
    const params = new URLSearchParams(
      Object.entries(filters)
        .filter(([, v]) => v !== undefined && v !== null)
        .reduce<Record<string, string>>((acc, [k, v]) => {
          acc[k] = String(v);
          return acc;
        }, {}),
    );
    const url = `/api/whatsapp/messages?${params.toString()}`;
    const { data: res } = await this.ax.get<
      DataResponse<(WppMessage & { WppContact: WppContact | null })[]>
    >(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    return res.data;
  }
  public async getAutoResponseRules() {
    const url = `/api/auto-response-rules`;
    const { data: res } = await this.ax.get<DataResponse<AutomaticResponseRule[]>>(url);
    return res.data;
  }

  public async createAutoResponseRule(ruleData: AutomaticResponseRuleDTO) {
    const url = `/api/auto-response-rules`;
    const { data: res } = await this.ax.post<DataResponse<AutomaticResponseRule>>(url, ruleData);
    return res.data;
  }

  public async updateAutoResponseRule(
    id: number,
    ruleData: Omit<AutomaticResponseRuleDTO, "instance">,
  ) {
    const url = `/api/auto-response-rules/${id}`;
    const { data: res } = await this.ax.put<DataResponse<AutomaticResponseRule>>(url, ruleData);
    return res.data;
  }

  public async deleteAutoResponseRule(id: number) {
    const url = `/api/auto-response-rules/${id}`;
    await this.ax.delete<MessageResponse>(url);
  }
}
