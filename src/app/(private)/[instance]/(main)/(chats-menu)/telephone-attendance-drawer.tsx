"use client";
import RecordLink from "@/lib/components/record-link";

import { useAppContext } from "@/app/(private)/[instance]/app-context";
import { createPortal } from "react-dom";
import { useAuthContext } from "@/app/auth-context";
import { useContactsContext } from "@/app/(private)/[instance]/(cruds)/contacts/contacts-context";
import { type DetailedChat, useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import SendTemplateModal, { type SendTemplateData } from "@/lib/components/send-template-modal";
import customersService from "@/lib/services/customers.service";
import type { WppContact, WppMessage } from "@/lib/sdk-local";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import AddIcCallIcon from "@mui/icons-material/AddIcCall";
import CloseIcon from "@mui/icons-material/Close";
import LaunchIcon from "@mui/icons-material/Launch";
import ScheduleIcon from "@mui/icons-material/Schedule";
import ShoppingCartCheckoutIcon from "@mui/icons-material/ShoppingCartCheckout";
import TimelineIcon from "@mui/icons-material/Timeline";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import {
  Button,
  Chip,
  CircularProgress,
  Divider,
  Drawer,
  IconButton,
} from "@mui/material";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "react-toastify";
import CustomerCrmDetailModal from "./(start-chat-modal)/customer-crm-detail-modal";
import {
  CustomerCallHistoryDetail,
  CustomerFullDetail,
  CustomerPurchaseDetail,
} from "./(start-chat-modal)/customer-crm-detail-modal.types";
import { TelephoneQueueItem } from "./telephone-dialer.types";
import TelephoneAttendancePanel from "./telephone-attendance-panel";
import TelephoneAttendanceWhatsapp from "./telephone-attendance-whatsapp-pane";
import {
  formatCurrency,
  formatDateTime,
  formatPhone,
  getHistoryResultLabel,
  normalizePhone,
  normalizeWhatsappPhone,
} from "./telephone-attendance-format";

export interface TelephoneAttendanceWhatsappPane {
  host: HTMLElement | null;
  canOpenChat: () => boolean;
  onOpenChat: (chat: DetailedChat, messages?: WppMessage[]) => void;
}

interface TelephoneAttendanceDrawerProps {
  open: boolean;
  inlineHost?: HTMLDivElement | null;
  whatsappPane?: TelephoneAttendanceWhatsappPane;
  appointment: TelephoneQueueItem | null;
  isDialing: boolean;
  callStatusLabel: string;
  canStartCall: boolean;
  callUnavailableReason?: string | null;
  classicCallControls?: ReactNode;
  canFinish: boolean;
  dialedPhone: string;
  onClose: () => void;
  onSelectPhone: (phone: string) => void;
  onStartDial: () => void;
  onOpenFinishModal: () => void;
}

const emptyContacts: WppContact[] = [];

export default function TelephoneAttendanceDrawer({
  open,
  inlineHost,
  whatsappPane,
  appointment,
  isDialing,
  callStatusLabel,
  canStartCall,
  callUnavailableReason = null,
  classicCallControls,
  canFinish,
  dialedPhone,
  onClose,
  onSelectPhone,
  onStartDial,
  onOpenFinishModal,
}: TelephoneAttendanceDrawerProps) {
  const titleId = useId();
  const { instance, token, user } = useAuthContext();
  const { chats, parameters, startChatByContactId, whatsappSectorId, wppApi } = useWhatsappContext();
  const { createContact } = useContactsContext();
  const { openModal, closeModal } = useAppContext();
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [registeringWhatsappContact, setRegisteringWhatsappContact] = useState(false);
  const [startingContactId, setStartingContactId] = useState<number | null>(null);
  const [contactsResult, setContactsResult] = useState<{
    scope: string;
    contacts: WppContact[];
    error: string | null;
  } | null>(null);
  const [detail, setDetail] = useState<CustomerFullDetail | null>(null);

  const isIntegrated = whatsappPane !== undefined;
  const customerId = appointment?.customerId;
  const lookupPhone = customerId ? "" : isIntegrated
    ? normalizeWhatsappPhone(dialedPhone)
    : normalizePhone(dialedPhone);
  const contactScope = open && appointment
    ? JSON.stringify([
      instance, user?.CODIGO, user?.NIVEL, whatsappSectorId, !!token,
      appointment.id, customerId, lookupPhone, isIntegrated,
    ])
    : null;
  const liveContactScope = useRef(contactScope);
  liveContactScope.current = contactScope;
  useEffect(() => {
    liveContactScope.current = contactScope;
    return () => { liveContactScope.current = null; };
  }, [contactScope]);

  const [openingContact, setOpeningContact] = useState<{ scope: string; id: number } | null>(null);
  const pendingOpening = useRef<typeof openingContact>(null);
  const activeSessionChats = useMemo(() => {
    const byContact = new Map<number, DetailedChat>();
    if (!isIntegrated || user?.CODIGO == null) return byContact;
    for (const chat of chats) {
      if (!chat.isFinished && chat.instance === instance && chat.contactId != null) {
        byContact.set(chat.contactId, chat);
      }
    }
    return byContact;
  }, [chats, instance, isIntegrated, user?.CODIGO]);
  const liveActiveSessionChats = useRef(activeSessionChats);
  liveActiveSessionChats.current = activeSessionChats;

  useEffect(() => {
    let cancelled = false;

    async function loadDetail() {
      if (!open || !appointment?.customerId || !token) {
        setDetail(null);
        return;
      }

      setLoadingDetail(true);

      try {
        customersService.setAuth(token);
        const response = await customersService.ax.get<{ message: string; data: CustomerFullDetail }>(
          `/api/customers/${appointment.customerId}/full`,
        );

        if (!cancelled) {
          setDetail(response.data.data);
        }
      } catch (err) {
        if (!cancelled) {
          setDetail(null);
          toast.error(`Falha ao carregar dados do cliente: ${sanitizeErrorMessage(err)}`);
        }
      } finally {
        if (!cancelled) {
          setLoadingDetail(false);
        }
      }
    }

    void loadDetail();

    return () => {
      cancelled = true;
    };
  }, [appointment?.customerId, open, token]);

  useEffect(() => {
    let cancelled = false;

    async function loadWhatsappContacts() {
      if (contactScope === null) {
        setContactsResult(null);
        return;
      }

      setContactsResult(null);

      try {
        if (token) {
          wppApi.current.setAuth(token);
        }

        let contacts: WppContact[] = [];

        if (customerId) {
          contacts = await wppApi.current.getCustomerContacts(customerId);
        } else if (lookupPhone) {
          const response = await wppApi.current.getContactsWithCustomer({
            phone: lookupPhone,
            page: 1,
            perPage: 20,
          });
          contacts = response.data.map((contact) => ({
            id: contact.id,
            name: contact.name,
            phone: contact.phone,
            customerId: contact.customerId ?? undefined,
            avatarUrl: contact.avatarUrl ?? undefined,
            instance: contact.instance,
            isBlocked: contact.isBlocked,
            isOnlyAdmin: contact.isOnlyAdmin,
            lastOutOfHoursReplySentAt: contact.lastOutOfHoursReplySentAt ?? undefined,
            sectorIds: contact.sectorIds,
          }));
        }

        if (!cancelled) {
          const matching = new Map<number, WppContact>();
          for (const contact of contacts) {
            const matchesCustomer = customerId != null
              ? contact.customerId === customerId
              : normalizeWhatsappPhone(contact.phone) === lookupPhone;
            if (isIntegrated && (contact.instance !== instance || !matchesCustomer)) continue;
            matching.set(contact.id, contact);
          }
          setContactsResult({ scope: contactScope, contacts: [...matching.values()], error: null });
        }
      } catch (err) {
        if (!cancelled) {
          setContactsResult({ scope: contactScope, contacts: [], error: sanitizeErrorMessage(err) });
        }
      }
    }

    void loadWhatsappContacts();

    return () => {
      cancelled = true;
    };
  }, [contactScope, customerId, instance, isIntegrated, lookupPhone, token, wppApi]);

  const appointmentDetail = isIntegrated && detail?.customer.CODIGO !== customerId ? null : detail;
  const recentPurchases = useMemo(() => appointmentDetail?.purchases.slice(0, 3) ?? [], [appointmentDetail]);
  const recentHistory = useMemo(() => appointmentDetail?.callHistory.slice(0, 5) ?? [], [appointmentDetail]);
  const latestPurchaseAt = useMemo(() => {
    return detail?.purchases[0]?.DATA ?? null;
  }, [detail]);
  const currentContacts = contactsResult?.scope === contactScope ? contactsResult : null;
  const whatsappContacts = currentContacts?.contacts ?? emptyContacts;
  const loadingWhatsappContacts = contactScope !== null && !currentContacts;
  const whatsappContactsError = currentContacts?.error ?? null;
  const selectedPhoneNormalized = normalizePhone(dialedPhone);
  const samePhone = isIntegrated ? normalizeWhatsappPhone : normalizePhone;
  const hasMatchingWhatsappContact = useMemo(() => {
    const selectedPhone = samePhone(dialedPhone);
    return !!selectedPhone && whatsappContacts.some((contact) => samePhone(contact.phone) === selectedPhone);
  }, [dialedPhone, samePhone, whatsappContacts]);

  const handleStartWhatsappConversation = async (contact: WppContact) => {
    setStartingContactId(contact.id);

    try {
      await startChatByContactId(contact.id);
      if (inlineHost === undefined) onClose();
    } catch (err) {
      toast.error(`Falha ao iniciar conversa no WhatsApp: ${sanitizeErrorMessage(err)}`);
    } finally {
      setStartingContactId(null);
    }
  };

  const handleOpenIntegratedConversation = (contact: WppContact) => {
    if (!whatsappPane || !contactScope || !token || user?.CODIGO == null) return;
    const canOpen = () => liveContactScope.current === contactScope && whatsappPane.canOpenChat();
    const openExisting = () => {
      const existing = liveActiveSessionChats.current.get(contact.id);
      if (existing) whatsappPane.onOpenChat(existing);
      return !!existing;
    };
    if (!canOpen() || pendingOpening.current?.scope === contactScope || openExisting()) return;

    const startConversation = async (template?: SendTemplateData, wait = false) => {
      if (!canOpen() || pendingOpening.current?.scope === contactScope || (!wait && openExisting())) return;
      const operation = { scope: contactScope, id: contact.id };
      pendingOpening.current = operation;
      setOpeningContact(operation);

      try {
        const api = wppApi.current;
        api.setAuth(token);
        if (wait && template) {
          await api.sendTemplateAndWait(contact.id, template);
          if (canOpen()) toast.success("Template enviado. Aguardando resposta do cliente.");
          return;
        }
        const { id } = await api.startChatByContactId(contact.id, template);
        if (!canOpen()) return;
        const { messages, ...chat } = await api.getChatById(id);
        if (!canOpen()) return;
        const isSectorAdminChat = parameters["start_chats_as_admin"] === "true" &&
          user.NIVEL === "ADMIN" && chat.userId === -1 && whatsappSectorId != null && chat.sectorId === whatsappSectorId;
        if (chat.instance !== instance || chat.contactId !== contact.id || chat.isFinished ||
          (chat.userId !== user.CODIGO && !isSectorAdminChat)) {
          throw new Error("A conversa não está disponível para este operador.");
        }
        const lastMessage = messages?.reduce<WppMessage | null>((latest, message) =>
          Number(message.timestamp) >= Number(latest?.timestamp ?? 0) ? message : latest, null) ?? null;
        whatsappPane.onOpenChat({ ...chat, isUnread: false, lastMessage, chatType: "wpp" }, messages);
      } catch (err) {
        if (canOpen()) toast.error(`Falha ao abrir conversa no WhatsApp: ${sanitizeErrorMessage(err)}`);
      } finally {
        if (pendingOpening.current === operation) {
          pendingOpening.current = null;
          setOpeningContact(null);
        }
      }
    };

    if (parameters["is_official"] === "true") {
      openModal(
        <SendTemplateModal
          allowWait
          contact={contact}
          customer={appointmentDetail?.customer ?? null}
          onClose={closeModal}
          onSendTemplate={(data, wait) => {
            closeModal();
            return startConversation(data, wait);
          }}
        />,
      );
    } else {
      void startConversation();
    }
  };

  const handleRegisterWhatsappContact = async () => {
    if (!appointment || !selectedPhoneNormalized) {
      toast.info("Selecione um telefone valido para cadastrar no WhatsApp.");
      return;
    }

    setRegisteringWhatsappContact(true);

    try {
      const createdContact = await createContact(
        appointment.contactName,
        selectedPhoneNormalized,
        undefined,
        appointment.customerId ?? undefined,
      );

      if (!createdContact?.id) {
        throw new Error("Nao foi possivel cadastrar o contato de WhatsApp.");
      }

      setContactsResult((result) => result && result.scope === contactScope
        ? { ...result, contacts: [...result.contacts, createdContact] }
        : result);
      toast.success("Contato do WhatsApp cadastrado com sucesso.");
    } catch (err) {
      toast.error(`Falha ao cadastrar contato do WhatsApp: ${sanitizeErrorMessage(err)}`);
    } finally {
      setRegisteringWhatsappContact(false);
    }
  };

  const handleOpenCustomerDetail = () => {
    if (!appointment?.customerId) {
      toast.info("Este atendimento nao possui cliente vinculado.");
      return;
    }

    openModal(
      <CustomerCrmDetailModal
        customerId={appointment.customerId}
        onClose={closeModal}
        canEdit={parameters["customer_detail_edit_enabled"] === "true"}
      />,
    );
  };

  if (inlineHost !== undefined) {
    if (!open || !inlineHost || !appointment) return null;
    const whatsapp = {
      contacts: whatsappContacts,
      loading: loadingWhatsappContacts,
      error: whatsappContactsError,
      startingContactId: isIntegrated
        ? (openingContact && openingContact.scope === contactScope ? openingContact.id : null)
        : startingContactId,
      registering: registeringWhatsappContact,
      canRegister: !!selectedPhoneNormalized && !hasMatchingWhatsappContact,
      onOpen: isIntegrated ? handleOpenIntegratedConversation
        : (contact: WppContact) => void handleStartWhatsappConversation(contact),
      onRegister: () => void handleRegisterWhatsappContact(),
    };
    const centerHost = whatsappPane?.host;
    return (
      <>
        {createPortal(
          <TelephoneAttendancePanel
            appointment={appointment}
            onClose={onClose}
            call={{
              phone: dialedPhone,
              status: callStatusLabel,
              dialing: isDialing,
              canStart: canStartCall,
              canFinish,
              unavailableReason: callUnavailableReason,
              onSelectPhone,
              onStart: onStartDial,
              onFinish: onOpenFinishModal,
            }}
            customer={{
              data: appointmentDetail?.customer ?? null,
              loading: loadingDetail,
              purchases: recentPurchases,
              history: recentHistory,
              onOpen: handleOpenCustomerDetail,
            }}
            whatsapp={centerHost ? undefined : whatsapp}
          />,
          inlineHost,
        )}
        {centerHost && createPortal(
          <TelephoneAttendanceWhatsapp
            key={appointment.id}
            {...whatsapp}
            activeContactIds={new Set(whatsappContacts.filter((contact) => activeSessionChats.has(contact.id)).map((contact) => contact.id))}
          />,
          centerHost,
        )}
      </>
    );
  }

  const content = (
      <div className="flex h-full flex-col">
        <header className="border-b border-slate-200 bg-white/80 px-5 py-4 backdrop-blur dark:border-slate-700 dark:bg-slate-800/90">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-300">
                  Atendimento telefonico
                </p>
                <Chip
                  size="small"
                  color={isDialing ? "success" : "warning"}
                  label={callStatusLabel}
                />
              </div>
              <h2 id={titleId} className="mt-2 truncate text-lg font-semibold">
                {appointment?.contactName || "Atendimento sem cliente"}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {appointment?.campaignName || "Sem campanha"}
              </p>
            </div>
            <IconButton aria-label="Fechar atendimento telefônico" onClick={onClose}>
              <CloseIcon />
            </IconButton>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-700/70">
              <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-300">
                Agendado para
              </p>
              <p className="mt-1 font-medium">{formatDateTime(appointment?.scheduledAt)}</p>
            </div>
            <div className="rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-700/70">
              <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-300">
                Telefone atual
              </p>
              <p className="mt-1 font-medium">{formatPhone(dialedPhone)}</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="contained"
              color="success"
              className="ip-action-solid"
              data-action-tone="success"
              startIcon={<ActionIcon name="phone-outgoing" />}
              onClick={onStartDial}
              disabled={!canStartCall}
            >
              {isDialing ? "Ligacao em andamento" : "Iniciar ligacao"}
            </Button>
            <Button
              variant="contained"
              color="success"
              className="ip-action-solid"
              data-action-tone="success"
              startIcon={<ActionIcon name="check-circle" />}
              onClick={onOpenFinishModal}
              disabled={!canFinish}
            >
              Finalizar atendimento
            </Button>
            <Button
              variant="outlined"
              startIcon={<LaunchIcon />}
              onClick={handleOpenCustomerDetail}
              disabled={!appointment?.customerId}
              sx={{
                color: "rgb(51 65 85)",
                borderColor: "rgb(148 163 184)",
                backgroundColor: "rgba(255,255,255,0.72)",
                "&:hover": {
                  borderColor: "rgb(100 116 139)",
                  backgroundColor: "rgba(248,250,252,0.95)",
                },
                ".dark &": {
                  color: "rgb(226 232 240)",
                },
              }}
              className="dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:border-slate-500 dark:hover:bg-slate-700"
            >
              Detalhes do cliente
            </Button>
          </div>
          {!canStartCall && !isDialing && callUnavailableReason && (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-300">{callUnavailableReason}</p>
          )}
          {classicCallControls && <div className="mt-2">{classicCallControls}</div>}
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          {!appointment ? null : (
            <div className="space-y-5">
              <section className="rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <ScheduleIcon fontSize="small" />
                  <span>Telefones do cliente</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {appointment.phoneOptions.map((phoneOption) => (
                    <button
                      key={`${appointment.id}-${phoneOption.phone}`}
                      type="button"
                      disabled={isDialing}
                      aria-pressed={dialedPhone === phoneOption.phone}
                      onClick={() => onSelectPhone(phoneOption.phone)}
                      className={`rounded-full border px-3 py-2 text-left text-sm transition ${
                        dialedPhone === phoneOption.phone
                          ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "border-slate-300 bg-transparent text-slate-700 hover:border-slate-400 dark:border-slate-600 dark:text-slate-200"
                      }`}
                    >
                      <span className="block font-medium">{formatPhone(phoneOption.phone)}</span>
                      <span className="block text-xs opacity-80">
                        {phoneOption.description || "Sem descricao"}
                      </span>
                    </button>
                  ))}
                </div>
                {appointment.notes ? (
                  <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                    {appointment.notes}
                  </p>
                ) : null}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <WhatsAppIcon fontSize="small" />
                    <span>Contatos do WhatsApp</span>
                  </div>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<AddIcCallIcon />}
                    onClick={() => void handleRegisterWhatsappContact()}
                    disabled={
                      registeringWhatsappContact ||
                      !selectedPhoneNormalized ||
                      hasMatchingWhatsappContact
                    }
                  >
                    {registeringWhatsappContact ? "Cadastrando..." : "Cadastro rapido"}
                  </Button>
                </div>

                <div className="mt-3 space-y-3">
                  {loadingWhatsappContacts ? (
                    <div className="flex items-center justify-center py-6">
                      <CircularProgress size={22} />
                    </div>
                  ) : whatsappContactsError ? (
                    <p className="text-sm text-red-600 dark:text-red-300">{whatsappContactsError}</p>
                  ) : whatsappContacts.length ? (
                    whatsappContacts.map((contact) => {
                      const isSelectedPhone = normalizePhone(contact.phone) === selectedPhoneNormalized;

                      return (
                        <div
                          key={contact.id}
                          className="relative flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-3 text-left transition hover:border-emerald-400 hover:bg-emerald-50 dark:border-slate-700 dark:hover:bg-emerald-950/20"
                        >
                          <button
                            type="button"
                            className="absolute inset-0 rounded-xl"
                            aria-label={`${contact.name} ${formatPhone(contact.phone)} Conversar`}
                            onClick={() => void handleStartWhatsappConversation(contact)}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate font-medium"><RecordLink reference={{ kind: "whatsapp-contact", id: contact.id }}>{contact.name}</RecordLink></p>
                              {isSelectedPhone ? (
                                <Chip size="small" color="success" label="Telefone atual" />
                              ) : null}
                            </div>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {formatPhone(contact.phone)}
                            </p>
                          </div>
                          <Chip
                            size="small"
                            variant="outlined"
                            label={startingContactId === contact.id ? "Abrindo..." : "Conversar"}
                          />
                        </div>
                      );
                    })
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 px-3 py-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      Nenhum contato de WhatsApp encontrado para este cliente/telefone.
                    </div>
                  )}

                  {!hasMatchingWhatsappContact && selectedPhoneNormalized ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      O cadastro rapido usa o telefone atualmente selecionado no atendimento.
                    </p>
                  ) : null}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <TimelineIcon fontSize="small" />
                  <span>Resumo do cliente</span>
                </div>

                {loadingDetail ? (
                  <div className="flex items-center justify-center py-8">
                    <CircularProgress size={26} />
                  </div>
                ) : detail ? (
                  <div className="mt-3 space-y-3 text-sm">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-700/70">
                        <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-300">
                          Razao social
                        </p>
                        <p className="mt-1 font-medium"><RecordLink reference={{ kind: "customer", id: detail.customer.CODIGO }}>{detail.customer.RAZAO || "-"}</RecordLink></p>
                      </div>
                      <div className="rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-700/70">
                        <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-300">
                          Fantasia
                        </p>
                        <p className="mt-1 font-medium">{detail.customer.FANTASIA || "-"}</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-300">
                          CNPJ/CPF
                        </p>
                        <p className="mt-1 font-medium">{detail.customer.CPF_CNPJ || "-"}</p>
                      </div>
                      <div>
                        <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-300">
                          Ultima compra
                        </p>
                        <p className="mt-1 font-medium">{formatDateTime(latestPurchaseAt)}</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-slate-300">
                        Observacoes do operador
                      </p>
                      <p className="mt-1 rounded-xl bg-slate-50 px-3 py-2 leading-6 text-slate-700 dark:bg-slate-900/60 dark:text-slate-200">
                        {detail.customer.OBS_OPERADOR || detail.customer.OBS_ADMIN || "Sem observacoes registradas."}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                    Nao foi possivel carregar o detalhe do cliente para este atendimento.
                  </p>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <ShoppingCartCheckoutIcon fontSize="small" />
                  <span>Ultimas compras</span>
                </div>
                <div className="mt-3 space-y-3">
                  {loadingDetail ? (
                    <div className="flex items-center justify-center py-6">
                      <CircularProgress size={22} />
                    </div>
                  ) : recentPurchases.length ? (
                    recentPurchases.map((purchase: CustomerPurchaseDetail) => (
                      <div
                        key={purchase.CODIGO}
                        className="rounded-xl border border-slate-200 px-3 py-3 dark:border-slate-700"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="font-medium">{purchase.DESCRICAO || `Compra #${purchase.CODIGO}`}</p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {formatDateTime(purchase.DATA)} • {purchase.FORMA_PGTO || "Forma nao informada"}
                            </p>
                          </div>
                          <Chip size="small" label={formatCurrency(purchase.VALOR)} />
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Nenhuma compra encontrada para este cliente.
                    </p>
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <TimelineIcon fontSize="small" />
                  <span>Historico recente</span>
                </div>
                <div className="mt-3 space-y-3">
                  {loadingDetail ? (
                    <div className="flex items-center justify-center py-6">
                      <CircularProgress size={22} />
                    </div>
                  ) : recentHistory.length ? (
                    recentHistory.map((historyItem: CustomerCallHistoryDetail) => (
                      <div
                        key={historyItem.CODIGO}
                        className="rounded-xl border border-slate-200 px-3 py-3 dark:border-slate-700"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-medium">{getHistoryResultLabel(historyItem)}</p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {historyItem.CANAL_ATENDIMENTO || historyItem.TIPO_ACAO || "Ligacao"}
                              {" • "}
                              {formatPhone(historyItem.FONE_RECEPTIVO)}
                            </p>
                          </div>
                          <Chip
                            size="small"
                            label={formatDateTime(historyItem.LIGACAO_FINALIZADA || historyItem.LIGACAO_RECEBIDA)}
                          />
                        </div>
                        {historyItem.OBS ? (
                          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                            {historyItem.OBS}
                          </p>
                        ) : null}
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Nenhum historico encontrado para este cliente.
                    </p>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>

        <Divider />

        <footer className="bg-white/80 px-5 py-4 dark:bg-slate-800/90">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>Somente um atendimento telefonico pode ficar ativo por vez.</span>
            <span>{appointment ? `#${appointment.campaignClientId}` : "Sem item selecionado"}</span>
          </div>
        </footer>
      </div>
  );
  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        role: "dialog",
        "aria-modal": true,
        "aria-labelledby": titleId,
        className:
          "w-full max-w-[32rem] bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-100",
      }}
    >
      {content}
    </Drawer>
  );
}
