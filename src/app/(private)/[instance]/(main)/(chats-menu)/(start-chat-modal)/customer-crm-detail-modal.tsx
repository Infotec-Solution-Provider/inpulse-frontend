"use client";

import RecordLink from "@/lib/components/record-link";
import CustomerWhatsappContacts from "@/lib/components/customer-whatsapp-contacts";
import CustomerFinancialSummary from "@/lib/components/customer-financial-summary";
import { useWhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { crmPhonePayload, operationalCustomerPhoneFields } from "@/lib/crm-phone-form";
import CustomerRegistrationLocality from "@/lib/components/customer-registration-locality";
import { canFillCustomerField } from "@/lib/customer-edit-access";
import CustomerDocumentInput from "@/lib/components/customer-document-input";
import CustomerPhoneFields, { customerPhoneKeys } from "@/lib/components/customer-phone-fields";
import { formatCustomerDocument } from "@/lib/customer-document";
import { crmErrorDetails } from "@/lib/crm-customer-form";
import ResultCorrectionDialog from "@/lib/components/result-correction-dialog";
import ManualAttendanceDialog from "@/lib/components/manual-attendance-dialog";
import customersService from "@/lib/services/customers.service";
import { validateCustomerLocality } from "@/lib/customer-locality-validation";
import CustomerChangeHistoryAction from "../../../(cruds)/operational-log/customer-change-history-action";
import CustomerReleaseLink from "@/lib/components/customer-release-link";
import CustomerSegmentSelector from "@/lib/components/customer-segment-selector";
import { CrmLookup } from "@/lib/components/crm-customer-management";
import CustomerCrmClient from "@/lib/sdk-local/customer-crm.client";
import { hybridCache } from "@/lib/cache/hybrid-cache";
import { createCacheScope } from "@/lib/cache/cache-scope";
import { isSystemDefaultCustomer } from "@/lib/utils/customer-guards";
import { Customer } from "@/lib/sdk-local";
import AddIcon from "@mui/icons-material/Add";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import CloseIcon from "@mui/icons-material/Close";
import ContactsIcon from "@mui/icons-material/Contacts";
import DeleteIcon from "@mui/icons-material/Delete";
import DoneIcon from "@mui/icons-material/Done";
import EditIcon from "@mui/icons-material/Edit";
import FullscreenIcon from "@mui/icons-material/Fullscreen";
import FullscreenExitIcon from "@mui/icons-material/FullscreenExit";
import HeadsetMicIcon from "@mui/icons-material/HeadsetMic";
import HomeIcon from "@mui/icons-material/Home";
import MapIcon from "@mui/icons-material/Map";
import NoteAltIcon from "@mui/icons-material/NoteAlt";
import PersonIcon from "@mui/icons-material/Person";
import PhoneIcon from "@mui/icons-material/Phone";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import ReplayIcon from "@mui/icons-material/Replay";
import TravelExploreIcon from "@mui/icons-material/TravelExplore";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import {
  Alert,
  Avatar,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  MenuItem,
  Pagination,
  Stack,
  Tooltip,
  type SxProps,
  Tab,
  Tabs,
  TextField,
  type Theme,
  Typography,
} from "@mui/material";
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import { canSaveReview, customerFields, suggestionTab, type FlowReview, type FlowSuggestion } from "@/lib/flow-customer-fields";
import { useAuthContext } from "../../../../../auth-context";
import { CallRecordingAction, HistoryRecordingPlayer, useHistoryRecordings, useRecordingAdminSession } from "@/lib/telephony/call-recordings";
import {
  CustomerCallHistoryDetail,
  CustomerContactDetail,
  CustomerFullDetail,
  CustomerPurchaseDetail,
  CustomerScheduleDetail,
} from "./customer-crm-detail-modal.types";

const CustomerCrmEditor = lazy(() =>
  import("@/lib/components/crm-customer-management").then(({ CustomerCrmEditor }) => ({ default: CustomerCrmEditor }))
);

interface CustomerCrmDetailModalProps {
  flowReview?: FlowReview;
  customerId: number;
  onClose: () => void;
  canEdit: boolean;
  readOnly?: boolean;
  canEditRegistration?: boolean;
  canManageWhatsappContacts?: boolean;
  presentation?: "modal" | "panel";
  initialTab?: "main" | "observations" | "contacts" | "registration";
  onCustomerChange?: () => void;
  onRequestEdit?: () => void;
  canRemoveContacts?: boolean;
  canEditAdminObservation?: boolean;
  focusedContactId?: number;
}

function getWhatsappChatTypeLabel(chatType?: string | null) {
  switch (chatType) {
    case "ACTIVE":
      return "ATIVO";
    case "RECEPTIVE":
      return "RECEPTIVO";
    case null:
    case undefined:
    case "":
      return "WhatsApp";
    default:
      return chatType;
  }
}

type TabValue =
  | "main"
  | "address"
  | "origin"
  | "contacts"
  | "observations"
  | "calls"
  | "phones"
  | "purchases"
  | "agenda";

function formatDate(dateString?: string | null) {
  if (!dateString) return "-";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("pt-BR");
}

function formatCurrency(value?: number | null) {
  if (value == null) return "-";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

const CAMPAIGN_TYPE_LABELS: Record<string, string> = {
  INAT_A: "Inativos Antigos",
  INAT_R: "Inativos Recentes",
  PROSPE: "Prospecção",
  ATIVOS: "Ativos",
};

function customerPhones(customer?: Customer) {
  return Object.fromEntries(Object.entries(customer ?? {}).filter(([name]) => customerPhoneKeys.has(name))) as Partial<Customer>;
}

function changedFields<T extends object>(draft: Partial<T>, previous: Partial<T>): Partial<T> {
  return Object.fromEntries(
    Object.entries(draft).filter(([field, value]) => value !== undefined && value !== previous[field as keyof T])
  ) as Partial<T>;
}

function mergeCustomerDraft(
  draft: Partial<Customer>,
  previous: Partial<Customer>,
  fresh: Partial<Customer>,
  savedFields: Partial<Customer>
) {
  return { ...fresh, ...changedFields(draft, { ...previous, ...savedFields }) };
}

function parseCampaignName(name?: string | null): { base: string; type: string } {
  if (!name) {
    return { base: "", type: "" };
  }

  const [baseRaw, typeRaw] = name.split(" - ").map((part) => part.trim());
  return {
    base: baseRaw ?? "",
    type: typeRaw ?? "",
  };
}

function getUniqueOptions(values: Array<string | null | undefined>) {
  return Array.from(
    new Set(values.map((value) => String(value ?? "").trim()).filter(Boolean))
  ).sort((left, right) => left.localeCompare(right, "pt-BR"));
}

export default function CustomerCrmDetailModal({
  customerId, onClose, canEdit, readOnly = false, canEditRegistration = true, canManageWhatsappContacts = canEdit,
  presentation = "modal", initialTab = "main", focusedContactId, onCustomerChange, flowReview,
  onRequestEdit, canRemoveContacts = canEdit, canEditAdminObservation = canEdit,
}: CustomerCrmDetailModalProps) {
  const { token, user, instance } = useAuthContext();
  const lookupApi = useMemo(() => {
    const api = new CustomerCrmClient(process.env.NEXT_PUBLIC_CUSTOMERS_URL || "http://localhost:8002");
    if (token && instance) api.setRegistrationContext(instance, token);
    return api;
  }, [instance, token]);
  const canRegisterManualAttendance = !readOnly &&
    process.env.NEXT_PUBLIC_HOMOLOG_LEGACY_FEATURE_ACCESS === "true" &&
    ["homolog", "suprimaxxi", "infotec"].includes(instance) && user?.NIVEL === "ADMIN";
  const { parameters, wppApi } = useWhatsappContext();
  const tabId = useId();
  const recordingSession = useRecordingAdminSession();
  const segmentContext = useRef({ instance, customerId, token });
  segmentContext.current = { instance, customerId, token };
  const [correctResultId, setCorrectResultId] = useState<number | null>(null);
  const [manualAttendanceOpen, setManualAttendanceOpen] = useState(false);
  const [tab, setTab] = useState<TabValue>(initialTab === "registration" ? "main" : initialTab);
  const [expanded, setExpanded] = useState(false);
  const [registrationVisited, setRegistrationVisited] = useState(false);
  const [registrationRefresh, setRegistrationRefresh] = useState(0);
  const requestRegistrationClose = useRef<(() => void) | null>(null);
  const detailRequest = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cepLoading, setCepLoading] = useState(false);
  const cepRequest = useRef(0);
  useEffect(() => { setCepLoading(false); return () => { cepRequest.current += 1; }; }, [customerId, instance, token]);
  const [deactivationReason, setDeactivationReason] = useState("");
  useEffect(() => { setDeactivationReason(""); }, [customerId, instance]);
  const [detail, setDetail] = useState<CustomerFullDetail | null>(null);
  const [segmentReloadRequired, setSegmentReloadRequired] = useState(false);
  useEffect(() => { if (tab === "purchases" && !detail?.metadata.financialAccess?.canViewPurchases) setTab("main"); }, [detail, tab]);

  const [mainDraft, setMainDraft] = useState<Partial<Customer>>({});
  const [addressDraft, setAddressDraft] = useState<Partial<Customer>>({});
  const [observationsDraft, setObservationsDraft] = useState<Partial<Customer>>({});
  const [phonesDraft, setPhonesDraft] = useState<Partial<Customer>>({});
  const [originDraft, setOriginDraft] = useState<Partial<Customer>>({});
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [contactEditDraft, setContactEditDraft] = useState<Partial<CustomerContactDetail>>({});
  const [showNewContact, setShowNewContact] = useState(false);
  const [newContactDraft, setNewContactDraft] = useState<Partial<CustomerContactDetail>>({});
  const [savingContact, setSavingContact] = useState(false);
  const [callsChannelFilter, setCallsChannelFilter] = useState<"all" | "call" | "whatsapp">("all");
  const [callsResultFilter, setCallsResultFilter] = useState("");
  const [callsOperatorFilter, setCallsOperatorFilter] = useState("");
  const [callsPhoneFilter, setCallsPhoneFilter] = useState("");
  const [callsObservationFilter, setCallsObservationFilter] = useState("");
  const [callsChatFilter, setCallsChatFilter] = useState("");
  const [callsPage, setCallsPage] = useState(1);
  const [callsPerPage, setCallsPerPage] = useState(10);
  const [agendaCampaignFilter, setAgendaCampaignFilter] = useState("");
  const [agendaOperatorFilter, setAgendaOperatorFilter] = useState("");
  const [agendaLinkedOperatorFilter, setAgendaLinkedOperatorFilter] = useState("");
  const [agendaPhoneFilter, setAgendaPhoneFilter] = useState("");
  const [agendaConcludedFilter, setAgendaConcludedFilter] = useState<"all" | "SIM" | "NAO">("all");
  const [agendaPage, setAgendaPage] = useState(1);
  const [agendaPerPage, setAgendaPerPage] = useState(10);
  const [purchaseTypeFilter, setPurchaseTypeFilter] = useState("");
  const [purchasePaymentFilter, setPurchasePaymentFilter] = useState("");
  const [purchaseSituationFilter, setPurchaseSituationFilter] = useState<"all" | "F" | "C">("all");
  const [purchaseDescriptionFilter, setPurchaseDescriptionFilter] = useState("");
  const [purchaseItemsFilter, setPurchaseItemsFilter] = useState<"all" | "with-items" | "without-items">("all");
  const [purchasePage, setPurchasePage] = useState(1);
  const [purchasePerPage, setPurchasePerPage] = useState(10);

  const isCurrentCustomerSession = () => segmentContext.current.instance === instance &&
    segmentContext.current.customerId === customerId && segmentContext.current.token === token;

  const loadDetail = async (preserveDrafts = false, savedFields: Partial<Customer> = {}) => {
    if (!token || !isCurrentCustomerSession()) return;
    detailRequest.current?.abort();
    const request = new AbortController();
    detailRequest.current = request;
    const currentContext = () => !request.signal.aborted && isCurrentCustomerSession();

    if (!preserveDrafts) setLoading(true);
    try {
      customersService.setAuth(token);
      const response = await customersService.ax.get<{ message: string; data: CustomerFullDetail }>(
        `/api/customers/${customerId}/full`, { signal: request.signal }
      );
      const payload = response.data.data;
      if (!currentContext()) return;
      if (payload.customer.CODIGO !== customerId) throw new Error("Resposta de outro cliente.");

      setDetail(payload);
      setSegmentReloadRequired(false);
      const main = {
        RAZAO: payload.customer.RAZAO,
        FANTASIA: payload.customer.FANTASIA,
        COD_CAMPANHA: payload.customer.COD_CAMPANHA,
        PESSOA: payload.customer.PESSOA,
        ATIVO: payload.customer.ATIVO,
        COD_ERP: payload.customer.COD_ERP,
        CPF_CNPJ: payload.customer.CPF_CNPJ,
        IE_RG: payload.customer.IE_RG,
      };
      const address = {
        END_RUA: payload.customer.END_RUA,
        CIDADE: payload.customer.CIDADE,
        BAIRRO: payload.customer.BAIRRO,
        ESTADO: payload.customer.ESTADO,
        CEP: payload.customer.CEP,
        COMPLEMENTO: payload.customer.COMPLEMENTO,
      };
      const observations = {
        OBS_ADMIN: payload.customer.OBS_ADMIN,
        OBS_OPERADOR: payload.customer.OBS_OPERADOR,
      };
      const phones = customerPhones(payload.customer);
      const origin = {
        EMAIL: payload.customer.EMAIL,
        EMAIL2: payload.customer.EMAIL2,
        CONTATO_MAIL: payload.customer.CONTATO_MAIL,
        WEBSITE: payload.customer.WEBSITE,
        NR_FUNCIONARIOS: payload.customer.NR_FUNCIONARIOS,
        OBS_CLIENTES: payload.customer.OBS_CLIENTES,
      };
      setMainDraft(draft => preserveDrafts ? mergeCustomerDraft(draft, baseMainDraft, main, savedFields) : main);
      setAddressDraft(draft => preserveDrafts ? mergeCustomerDraft(draft, baseAddressDraft, address, savedFields) : address);
      setObservationsDraft(draft => preserveDrafts ? mergeCustomerDraft(draft, baseObservationsDraft, observations, savedFields) : observations);
      setPhonesDraft(draft => preserveDrafts ? mergeCustomerDraft(draft, basePhonesDraft, phones, savedFields) : phones);
      setOriginDraft(draft => preserveDrafts ? mergeCustomerDraft(draft, baseOriginDraft, origin, savedFields) : origin);
    } catch (error) {
      if (!currentContext()) return;
      if (!preserveDrafts) setDetail(null);
      toast.error("Não foi possível carregar os detalhes do cliente.");
      console.error(error);
    } finally {
      if (currentContext()) setLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail();
    return () => { detailRequest.current?.abort(); };
  }, [customerId, token, instance]);

  const isSystemCustomer = isSystemDefaultCustomer(customerId);
  const access = detail?.customer.CODIGO === customerId ? detail.registrationAccess : null;
  const canEditModal = !readOnly && canEdit && !isSystemCustomer && Boolean(access);
  const canEditContacts = canEditModal && access?.editContacts === true;
  const canDeleteContact = focusedContactId === undefined && canEditModal && canRemoveContacts && access?.deleteContacts === true;
  const locked = (name: string) => !canEditModal || !canFillCustomerField(access, detail?.customer[name as keyof Customer]);

  const canEditMain = canEditModal;
  const canEditAddress = canEditModal;
  const canEditObservations = canEditModal;
  const canEditPhones = canEditModal;

  const resetMainDraft = () => {
    if (!detail) return;
    setMainDraft({
      RAZAO: detail.customer.RAZAO,
      FANTASIA: detail.customer.FANTASIA,
      COD_CAMPANHA: detail.customer.COD_CAMPANHA,
      PESSOA: detail.customer.PESSOA,
      ATIVO: detail.customer.ATIVO,
      COD_ERP: detail.customer.COD_ERP,
      CPF_CNPJ: detail.customer.CPF_CNPJ,
      IE_RG: detail.customer.IE_RG,
    });
  };

  const resetAddressDraft = () => {
    if (!detail) return;
    setAddressDraft({
      END_RUA: detail.customer.END_RUA,
      CIDADE: detail.customer.CIDADE,
      BAIRRO: detail.customer.BAIRRO,
      ESTADO: detail.customer.ESTADO,
      CEP: detail.customer.CEP,
      COMPLEMENTO: detail.customer.COMPLEMENTO,
    });
  };

  const resetObservationsDraft = () => {
    if (!detail) return;
    setObservationsDraft({
      OBS_ADMIN: detail.customer.OBS_ADMIN,
      OBS_OPERADOR: detail.customer.OBS_OPERADOR,
    });
  };

  const resetPhonesDraft = () => {
    if (!detail) return;
    setPhonesDraft(customerPhones(detail.customer));
  };

  const resetOriginDraft = () => {
    if (!detail) return;
    setOriginDraft({
      EMAIL: detail.customer.EMAIL,
      EMAIL2: detail.customer.EMAIL2,
      CONTATO_MAIL: detail.customer.CONTATO_MAIL,
      WEBSITE: detail.customer.WEBSITE,
      NR_FUNCIONARIOS: detail.customer.NR_FUNCIONARIOS,
      OBS_CLIENTES: detail.customer.OBS_CLIENTES,
    });
  };

  const hasDraftChanges = <T extends Partial<Customer>>(draft: T, base: T) =>
    Object.keys({ ...draft, ...base }).some((key) => draft[key as keyof T] !== base[key as keyof T]);

  const baseMainDraft = useMemo(
    () => ({
      RAZAO: detail?.customer.RAZAO,
      FANTASIA: detail?.customer.FANTASIA,
      COD_CAMPANHA: detail?.customer.COD_CAMPANHA,
      PESSOA: detail?.customer.PESSOA,
      ATIVO: detail?.customer.ATIVO,
      COD_ERP: detail?.customer.COD_ERP,
      CPF_CNPJ: detail?.customer.CPF_CNPJ,
      IE_RG: detail?.customer.IE_RG,
    }),
    [detail]
  );

  const baseAddressDraft = useMemo(
    () => ({
      END_RUA: detail?.customer.END_RUA,
      CIDADE: detail?.customer.CIDADE,
      BAIRRO: detail?.customer.BAIRRO,
      ESTADO: detail?.customer.ESTADO,
      CEP: detail?.customer.CEP,
      COMPLEMENTO: detail?.customer.COMPLEMENTO,
    }),
    [detail]
  );

  const baseObservationsDraft = useMemo(
    () => ({
      OBS_ADMIN: detail?.customer.OBS_ADMIN,
      OBS_OPERADOR: detail?.customer.OBS_OPERADOR,
    }),
    [detail]
  );

  const basePhonesDraft = useMemo(() => customerPhones(detail?.customer), [detail]);

  const baseOriginDraft = useMemo(
    () => ({
      EMAIL: detail?.customer.EMAIL,
      EMAIL2: detail?.customer.EMAIL2,
      CONTATO_MAIL: detail?.customer.CONTATO_MAIL,
      WEBSITE: detail?.customer.WEBSITE,
      NR_FUNCIONARIOS: detail?.customer.NR_FUNCIONARIOS,
      OBS_CLIENTES: detail?.customer.OBS_CLIENTES,
    }),
    [detail]
  );

  const hasMainChanges = useMemo(
    () => hasDraftChanges(mainDraft, baseMainDraft),
    [mainDraft, baseMainDraft]
  );
  const hasAddressChanges = useMemo(
    () => hasDraftChanges(addressDraft, baseAddressDraft),
    [addressDraft, baseAddressDraft]
  );
  const hasObservationsChanges = useMemo(
    () => hasDraftChanges(observationsDraft, baseObservationsDraft),
    [observationsDraft, baseObservationsDraft]
  );
  const hasPhonesChanges = useMemo(
    () => hasDraftChanges(phonesDraft, basePhonesDraft),
    [phonesDraft, basePhonesDraft]
  );
  const hasOriginChanges = useMemo(
    () => hasDraftChanges(originDraft, baseOriginDraft),
    [originDraft, baseOriginDraft]
  );

  const renderEditActions = (
    canEditTab: boolean,
    hasChanges: boolean,
    onConfirm: () => void,
    onDiscard: () => void
  ) => {
    if (!canEditTab) {
      return null;
    }

    return (
      <Stack direction="row" justifyContent="flex-end" spacing={1}
        sx={{ gridColumn: "1 / -1", pt: 2, borderTop: "1px solid var(--ip-border, #d7dee8)" }}>
        <Button size="small" onClick={onDiscard} disabled={saving || savingContact || !hasChanges}>
          Descartar alterações
        </Button>
        <Button size="small" variant="contained" startIcon={<DoneIcon />} onClick={onConfirm} disabled={saving || savingContact || cepLoading || !hasChanges}>
          Salvar
        </Button>
      </Stack>
    );
  };

  const canEditOrigin = canEditModal;

  const refreshAfterSave = async (savedFields?: Partial<Customer>) => {
    if (!isCurrentCustomerSession()) return;
    setRegistrationRefresh(current => current + 1);
    if (user) void hybridCache.invalidateResource(createCacheScope(instance, user.CODIGO), "customer-page");
    onCustomerChange?.();
    await loadDetail(true, savedFields);
  };

  const savePatch = async (draft: Partial<Customer>, successMessage: string) => {
    if (!token || !canEditModal || saving || savingContact || cepLoading || detail?.customer.CODIGO !== customerId) return;
    const changes = changedFields(draft, detail.customer);
    if (!Object.keys(changes).length) return;

    if ("ESTADO" in changes || "CIDADE" in changes) {
      const localityError = await validateCustomerLocality(draft.ESTADO, draft.CIDADE);
      if (!isCurrentCustomerSession()) return;
      if (localityError) {
        toast.error(localityError);
        return;
      }
    }

    const phoneCheck = crmPhonePayload(operationalCustomerPhoneFields, changes, detail.customer as unknown as Record<string, string | number | null>, false);
    if (Object.keys(phoneCheck.errors).length) {
      toast.error(Object.values(phoneCheck.errors)[0]);
      return;
    }

    const deactivating = changes.ATIVO === "NAO";
    setSaving(true);
    try {
      customersService.setAuth(token);
      if (flowReview?.fields.some(f => f.crm && Object.prototype.hasOwnProperty.call(changes, f.crm))) {
        const [message, live] = await Promise.all([
          wppApi.current.ax.get<{ customerId: number | null; review: FlowSuggestion[] } | null>(
            `/api/whatsapp/messages/${flowReview.messageId}/template-details`, { headers: { Authorization: "Bearer " + token } }),
          customersService.ax.get<{ data: CustomerFullDetail }>(`/api/customers/${customerId}/full`),
        ]);
        if (!isCurrentCustomerSession()) return;
        const fresh = live.data.data.customer;
        if (fresh.CODIGO !== customerId || !canSaveReview(customerId, detail.customer, fresh, flowReview.fields, changes, message.data)) {
          toast.error("O cadastro ou o vínculo da resposta mudou. Reabra a ficha e confira os dados.");
          return;
        }
      }
      await customersService.updateCustomer(customerId, {
        ...changes,
        ...(deactivating ? { deactivationReason } : {}),
      });
      if (!isCurrentCustomerSession()) return;
      if (deactivating) setDeactivationReason("");
      toast.success(successMessage);
      await refreshAfterSave(changes);
    } catch (error) {
      toast.error(crmErrorDetails(error).message);
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  const saveEditContact = async () => {
    if (!token || !canEditContacts || saving || savingContact || !editingContactId || detail?.customer.CODIGO !== customerId) return;
    const original = detail.contacts.find(contact => contact.CODIGO === editingContactId);
    if (!original) return;
    const changes = changedFields(contactEditDraft, original);
    if (!Object.keys(changes).length) {
      setEditingContactId(null);
      return;
    }

    setSavingContact(true);
    try {
      customersService.setAuth(token);
      await customersService.ax.patch(
        `/api/customers/${customerId}/contacts/${editingContactId}`,
        changes,
      );
      if (!isCurrentCustomerSession()) return;
      toast.success("Contato atualizado com sucesso.");
      setEditingContactId(null);
      await refreshAfterSave();
    } catch (error) {
      toast.error(crmErrorDetails(error).message);
      console.error(error);
    } finally {
      setSavingContact(false);
    }
  };

  const saveNewContact = async () => {
    if (!token || !canEditContacts || saving || savingContact || detail?.customer.CODIGO !== customerId) return;
    if (!newContactDraft.NOME?.trim()) {
      toast.error("Nome do contato é obrigatório.");
      return;
    }
    setSavingContact(true);
    try {
      customersService.setAuth(token);
      await customersService.ax.post(`/api/customers/${customerId}/contacts`, newContactDraft);
      if (!isCurrentCustomerSession()) return;
      toast.success("Contato adicionado com sucesso.");
      setShowNewContact(false);
      setNewContactDraft({});
      await refreshAfterSave();
    } catch (error) {
      toast.error(crmErrorDetails(error).message);
      console.error(error);
    } finally {
      setSavingContact(false);
    }
  };

  const handleDeleteContact = async (contactId: string) => {
    if (!token || !canDeleteContact || saving || savingContact || detail?.customer.CODIGO !== customerId) return;
    setSavingContact(true);
    try {
      customersService.setAuth(token);
      await customersService.ax.delete(`/api/customers/${customerId}/contacts/${contactId}`);
      if (!isCurrentCustomerSession()) return;
      toast.success("Contato removido com sucesso.");
      await refreshAfterSave();
    } catch (error) {
      toast.error(crmErrorDetails(error).message);
      console.error(error);
    } finally {
      setSavingContact(false);
    }
  };

  const renderContactForm = (
    draft: Partial<CustomerContactDetail>,
    onChange: (patch: Partial<CustomerContactDetail>) => void,
    onSave: () => void,
    onCancel: () => void
  ) => (
    <div className="grid grid-cols-1 gap-3 p-3 md:grid-cols-2">
      <TextField
        label="Nome *"
        value={draft.NOME ?? ""}
        onChange={(e) => onChange({ NOME: e.target.value })}
      />
      <TextField
        label="Tratamento"
        value={draft.TRATAMENTO ?? ""}
        onChange={(e) => onChange({ TRATAMENTO: e.target.value })}
      />
      <TextField
        label="Aniversário"
        type="date"
        value={draft.ANIVERSARIO?.slice(0, 10) ?? ""}
        onChange={(e) => onChange({ ANIVERSARIO: e.target.value || null })}
        slotProps={{ inputLabel: { shrink: true } }}
      />
      <TextField
        label="Time de futebol"
        value={draft.TIME_FUTEBOL ?? ""}
        onChange={(e) => onChange({ TIME_FUTEBOL: e.target.value || null })}
      />
      <TextField
        label="Email"
        value={draft.EMAIL ?? ""}
        onChange={(e) => onChange({ EMAIL: e.target.value })}
      />
      <CrmLookup
        label="Cargo"
        api={lookupApi}
        kind="positions"
        namesOnly
        value={draft.CARGO}
        onChange={(value) => onChange({ CARGO: typeof value === "number" ? value : null })}
        disabled={savingContact}
      />
      <TextField
        label="Área (direto)"
        value={draft.AREA_DIRETO ?? ""}
        onChange={(e) => onChange({ AREA_DIRETO: e.target.value })}
      />
      <TextField
        label="Fone direto"
        value={draft.FONE_DIRETO ?? ""}
        onChange={(e) => onChange({ FONE_DIRETO: e.target.value })}
      />
      <TextField
        label="Área (cel)"
        value={draft.AREA_CEL ?? ""}
        onChange={(e) => onChange({ AREA_CEL: e.target.value })}
      />
      <TextField
        label="Celular"
        value={draft.CELULAR ?? ""}
        onChange={(e) => onChange({ CELULAR: e.target.value })}
      />
      <TextField
        label="Área (resi)"
        value={draft.AREA_RESI ?? ""}
        onChange={(e) => onChange({ AREA_RESI: e.target.value })}
      />
      <TextField
        label="Fone residencial"
        value={draft.FONE_RESIDENCIAL ?? ""}
        onChange={(e) => onChange({ FONE_RESIDENCIAL: e.target.value })}
      />
      <TextField
        select
        label="Sexo"
        value={draft.SEXO ?? ""}
        onChange={(e) =>
          onChange({ SEXO: (e.target.value as "M" | "F") || null })
        }
      >
        <MenuItem value="">-</MenuItem>
        <MenuItem value="M">Masculino</MenuItem>
        <MenuItem value="F">Feminino</MenuItem>
      </TextField>
      <TextField
        label="Filhos"
        type="number"
        value={draft.FILHOS ?? ""}
        onChange={(e) => onChange({ FILHOS: e.target.value === "" ? 0 : Number(e.target.value) })}
      />
      <Box className="md:col-span-2 flex justify-end gap-1">
        <Tooltip title="Cancelar">
          <span>
            <IconButton onClick={onCancel} aria-label="Cancelar edição do contato" disabled={savingContact} color="default">
              <ReplayIcon />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="Salvar">
          <span>
            <IconButton onClick={onSave} aria-label="Salvar contato" disabled={saving || savingContact} color="primary">
              <DoneIcon />
            </IconButton>
          </span>
        </Tooltip>
      </Box>
    </div>
  );

  const campaignLookupByCode = useMemo(() => {
    return new Map((detail?.campaigns ?? []).map((campaign) => [campaign.code, campaign]));
  }, [detail]);

  const groupedCampaigns = useMemo(() => {
    const grouped = new Map<string, Map<string, number>>();

    for (const campaign of detail?.campaigns ?? []) {
      const parsed = parseCampaignName(campaign.name);
      if (!parsed.base || !parsed.type) {
        continue;
      }

      if (!grouped.has(parsed.base)) {
        grouped.set(parsed.base, new Map<string, number>());
      }

      grouped.get(parsed.base)?.set(parsed.type, campaign.code);
    }

    return grouped;
  }, [detail]);

  const currentCampaign = useMemo(() => {
    if (typeof mainDraft.COD_CAMPANHA !== "number") {
      return undefined;
    }

    return campaignLookupByCode.get(mainDraft.COD_CAMPANHA);
  }, [campaignLookupByCode, mainDraft.COD_CAMPANHA]);

  const selectedCampaignParsed = useMemo(
    () => parseCampaignName(currentCampaign?.name),
    [currentCampaign]
  );

  const campaignBaseOptions = useMemo(() => {
    return Array.from(groupedCampaigns.keys()).sort((a, b) => a.localeCompare(b));
  }, [groupedCampaigns]);

  const campaignTypeOptions = useMemo(() => {
    if (!selectedCampaignParsed.base) {
      return [];
    }

    const typeMap = groupedCampaigns.get(selectedCampaignParsed.base);
    if (!typeMap) {
      return [];
    }

    return ["INAT_A", "INAT_R", "PROSPE", "ATIVOS"].filter((type) => typeMap.has(type));
  }, [groupedCampaigns, selectedCampaignParsed.base]);

  const callsResultOptions = useMemo(
    () => getUniqueOptions((detail?.callHistory ?? []).map((call) => call.RESULTADO_NOME ?? String(call.RESULTADO ?? ""))),
    [detail?.callHistory]
  );

  const callsOperatorOptions = useMemo(
    () => getUniqueOptions((detail?.callHistory ?? []).map((call) => String(call.OPERADOR ?? ""))),
    [detail?.callHistory]
  );

  const filteredCallHistory = useMemo(() => {
    const history = detail?.callHistory ?? [];
    const normalizedResult = callsResultFilter.trim().toLocaleLowerCase("pt-BR");
    const normalizedOperator = callsOperatorFilter.trim().toLocaleLowerCase("pt-BR");
    const normalizedPhone = callsPhoneFilter.trim().toLocaleLowerCase("pt-BR");
    const normalizedObservation = callsObservationFilter.trim().toLocaleLowerCase("pt-BR");
    const normalizedChat = callsChatFilter.trim().toLocaleLowerCase("pt-BR");

    return history.filter((call) => {
      const isWhatsapp = call.CANAL_ATENDIMENTO === "WhatsApp";

      if (callsChannelFilter === "whatsapp" && !isWhatsapp) {
        return false;
      }

      if (callsChannelFilter === "call" && isWhatsapp) {
        return false;
      }

      if (normalizedResult) {
        const resultField = `${call.RESULTADO_NOME ?? ""} ${String(call.RESULTADO ?? "")}`
          .toLocaleLowerCase("pt-BR");

        if (!resultField.includes(normalizedResult)) {
          return false;
        }
      }

      if (normalizedOperator) {
        const operatorField = String(call.OPERADOR ?? "").toLocaleLowerCase("pt-BR");

        if (!operatorField.includes(normalizedOperator)) {
          return false;
        }
      }

      if (normalizedPhone) {
        const phoneField = `${call.FONE_RECEPTIVO ?? ""} ${call.WHATSAPP_CONTATO_FONE ?? ""}`
          .toLocaleLowerCase("pt-BR");

        if (!phoneField.includes(normalizedPhone)) {
          return false;
        }
      }

      if (normalizedObservation) {
        const observationField = String(call.OBS ?? "").toLocaleLowerCase("pt-BR");

        if (!observationField.includes(normalizedObservation)) {
          return false;
        }
      }

      if (normalizedChat) {
        const chatField = `${String(call.WHATSAPP_CHAT_ID ?? "")} ${call.WHATSAPP_CONTATO_NOME ?? ""}`
          .toLocaleLowerCase("pt-BR");

        if (!chatField.includes(normalizedChat)) {
          return false;
        }
      }

      return true;
    });
  }, [
    callsChannelFilter,
    callsChatFilter,
    callsObservationFilter,
    callsOperatorFilter,
    callsPhoneFilter,
    callsResultFilter,
    detail?.callHistory,
  ]);

  const paginatedCallHistory = useMemo(() => {
    const startIndex = (callsPage - 1) * callsPerPage;
    return filteredCallHistory.slice(startIndex, startIndex + callsPerPage);
  }, [callsPage, callsPerPage, filteredCallHistory]);
  const historyRecordings = useHistoryRecordings(tab === "calls" ? recordingSession : null,
    paginatedCallHistory.flatMap(call => call.CANAL_ATENDIMENTO === "WhatsApp" ? [] : [call.CODIGO]));

  const callPageCount = useMemo(() => {
    return Math.max(1, Math.ceil(filteredCallHistory.length / callsPerPage));
  }, [callsPerPage, filteredCallHistory.length]);

  const agendaCampaignOptions = useMemo(
    () => getUniqueOptions((detail?.schedules ?? []).map((schedule) => schedule.CAMPANHA_NOME ?? String(schedule.CAMPANHA ?? ""))),
    [detail?.schedules]
  );

  const agendaOperatorOptions = useMemo(
    () => getUniqueOptions((detail?.schedules ?? []).map((schedule) => schedule.OPERADOR_NOME ?? String(schedule.OPERADOR ?? ""))),
    [detail?.schedules]
  );

  const agendaLinkedOperatorOptions = useMemo(
    () => getUniqueOptions((detail?.schedules ?? []).map((schedule) => schedule.OPERADOR_LIGACAO_NOME ?? String(schedule.OPERADOR_LIGACAO ?? ""))),
    [detail?.schedules]
  );

  const filteredAgenda = useMemo(() => {
    return (detail?.schedules ?? []).filter((schedule) => {
      const campaignField = `${schedule.CAMPANHA_NOME ?? ""} ${String(schedule.CAMPANHA ?? "")}`.toLocaleLowerCase("pt-BR");
      const operatorField = `${schedule.OPERADOR_NOME ?? ""} ${String(schedule.OPERADOR ?? "")}`.toLocaleLowerCase("pt-BR");
      const linkedOperatorField = `${schedule.OPERADOR_LIGACAO_NOME ?? ""} ${String(schedule.OPERADOR_LIGACAO ?? "")}`.toLocaleLowerCase("pt-BR");
      const phoneField = `${schedule.FONE1 ?? ""} ${schedule.FONE2 ?? ""} ${schedule.FONE3 ?? ""} ${schedule.TELEFONE_LIGADO ?? ""}`.toLocaleLowerCase("pt-BR");

      if (agendaCampaignFilter && !campaignField.includes(agendaCampaignFilter.trim().toLocaleLowerCase("pt-BR"))) {
        return false;
      }

      if (agendaOperatorFilter && !operatorField.includes(agendaOperatorFilter.trim().toLocaleLowerCase("pt-BR"))) {
        return false;
      }

      if (agendaLinkedOperatorFilter && !linkedOperatorField.includes(agendaLinkedOperatorFilter.trim().toLocaleLowerCase("pt-BR"))) {
        return false;
      }

      if (agendaPhoneFilter && !phoneField.includes(agendaPhoneFilter.trim().toLocaleLowerCase("pt-BR"))) {
        return false;
      }

      if (agendaConcludedFilter !== "all" && schedule.CONCLUIDO !== agendaConcludedFilter) {
        return false;
      }

      return true;
    });
  }, [
    agendaCampaignFilter,
    agendaConcludedFilter,
    agendaLinkedOperatorFilter,
    agendaOperatorFilter,
    agendaPhoneFilter,
    detail?.schedules,
  ]);

  const paginatedAgenda = useMemo(() => {
    const startIndex = (agendaPage - 1) * agendaPerPage;
    return filteredAgenda.slice(startIndex, startIndex + agendaPerPage);
  }, [agendaPage, agendaPerPage, filteredAgenda]);

  const agendaPageCount = useMemo(() => {
    return Math.max(1, Math.ceil(filteredAgenda.length / agendaPerPage));
  }, [agendaPerPage, filteredAgenda.length]);

  const purchaseTypeOptions = useMemo(
    () => getUniqueOptions((detail?.purchases ?? []).map((purchase) => purchase.TIPO)),
    [detail?.purchases]
  );

  const purchasePaymentOptions = useMemo(
    () => getUniqueOptions((detail?.purchases ?? []).map((purchase) => purchase.FORMA_PGTO)),
    [detail?.purchases]
  );

  const filteredPurchases = useMemo(() => {
    return (detail?.purchases ?? []).filter((purchase) => {
      const descriptionField = String(purchase.DESCRICAO ?? "").toLocaleLowerCase("pt-BR");

      if (purchaseTypeFilter && String(purchase.TIPO ?? "").toLocaleLowerCase("pt-BR") !== purchaseTypeFilter.trim().toLocaleLowerCase("pt-BR")) {
        return false;
      }

      if (purchasePaymentFilter && String(purchase.FORMA_PGTO ?? "").toLocaleLowerCase("pt-BR") !== purchasePaymentFilter.trim().toLocaleLowerCase("pt-BR")) {
        return false;
      }

      if (purchaseSituationFilter !== "all" && purchase.SITUACAO !== purchaseSituationFilter) {
        return false;
      }

      if (purchaseDescriptionFilter && !descriptionField.includes(purchaseDescriptionFilter.trim().toLocaleLowerCase("pt-BR"))) {
        return false;
      }

      if (purchaseItemsFilter === "with-items" && purchase.items.length === 0) {
        return false;
      }

      if (purchaseItemsFilter === "without-items" && purchase.items.length > 0) {
        return false;
      }

      return true;
    });
  }, [
    detail?.purchases,
    purchaseDescriptionFilter,
    purchaseItemsFilter,
    purchasePaymentFilter,
    purchaseSituationFilter,
    purchaseTypeFilter,
  ]);

  const paginatedPurchases = useMemo(() => {
    const startIndex = (purchasePage - 1) * purchasePerPage;
    return filteredPurchases.slice(startIndex, startIndex + purchasePerPage);
  }, [purchasePage, purchasePerPage, filteredPurchases]);

  const purchasePageCount = useMemo(() => {
    return Math.max(1, Math.ceil(filteredPurchases.length / purchasePerPage));
  }, [purchasePerPage, filteredPurchases.length]);

  useEffect(() => {
    setCallsPage(1);
  }, [
    callsChannelFilter,
    callsChatFilter,
    callsObservationFilter,
    callsOperatorFilter,
    callsPerPage,
    callsPhoneFilter,
    callsResultFilter,
  ]);

  useEffect(() => {
    setAgendaPage(1);
  }, [
    agendaCampaignFilter,
    agendaConcludedFilter,
    agendaLinkedOperatorFilter,
    agendaOperatorFilter,
    agendaPerPage,
    agendaPhoneFilter,
  ]);

  useEffect(() => {
    if (agendaPage > agendaPageCount) {
      setAgendaPage(agendaPageCount);
    }
  }, [agendaPage, agendaPageCount]);

  useEffect(() => {
    setPurchasePage(1);
  }, [
    purchaseDescriptionFilter,
    purchaseItemsFilter,
    purchasePaymentFilter,
    purchasePerPage,
    purchaseSituationFilter,
    purchaseTypeFilter,
  ]);

  useEffect(() => {
    if (purchasePage > purchasePageCount) {
      setPurchasePage(purchasePageCount);
    }
  }, [purchasePage, purchasePageCount]);

  useEffect(() => {
    if (callsPage > callPageCount) {
      setCallsPage(callPageCount);
    }
  }, [callPageCount, callsPage]);

  const handleCampaignBaseChange = (baseName: string) => {
    const typeMap = groupedCampaigns.get(baseName);
    if (!typeMap || typeMap.size === 0) {
      return;
    }

    const preservedType = selectedCampaignParsed.type;
    const nextCode =
      (preservedType ? typeMap.get(preservedType) : undefined) ?? Array.from(typeMap.values())[0];

    if (typeof nextCode !== "number") {
      return;
    }

    setMainDraft((prev) => ({ ...prev, COD_CAMPANHA: nextCode }));
  };

  const handleCampaignTypeChange = (type: string) => {
    const baseName = selectedCampaignParsed.base;
    const typeMap = groupedCampaigns.get(baseName);
    const nextCode = typeMap?.get(type);

    if (typeof nextCode !== "number") {
      return;
    }

    setMainDraft((prev) => ({ ...prev, COD_CAMPANHA: nextCode }));
  };

  const renderMain = () => {
    const customer = detail?.customer;
    if (!customer) return null;

    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {presentation === "panel" && <TextField label="Código" value={customer.CODIGO} InputProps={{ readOnly: true }} />}
        <TextField
          label="Razão Social"
          value={mainDraft.RAZAO ?? ""}
          onChange={(e) => setMainDraft((prev) => ({ ...prev, RAZAO: e.target.value }))}
          InputProps={{ readOnly: locked("RAZAO") }}
        />
        <TextField
          label="Nome Fantasia"
          value={mainDraft.FANTASIA ?? ""}
          onChange={(e) => setMainDraft((prev) => ({ ...prev, FANTASIA: e.target.value }))}
          InputProps={{ readOnly: locked("FANTASIA") }}
        />
        <TextField
          select
          label="Campanha"
          value={selectedCampaignParsed.base || ""}
          onChange={(e) => handleCampaignBaseChange(e.target.value)}
          InputProps={{ readOnly: locked("COD_CAMPANHA") }}
          disabled={locked("COD_CAMPANHA")}
        >
          {campaignBaseOptions.map((option) => (
            <MenuItem key={option} value={option}>
              {option}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Carteira"
          value={selectedCampaignParsed.type || ""}
          onChange={(e) => handleCampaignTypeChange(e.target.value)}
          InputProps={{ readOnly: locked("COD_CAMPANHA") }}
          disabled={locked("COD_CAMPANHA") || !selectedCampaignParsed.base}
        >
          {campaignTypeOptions.map((option) => (
            <MenuItem key={option} value={option}>
              {`${selectedCampaignParsed.base} - ${option}`}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Tipo Pessoa"
          value={mainDraft.PESSOA ?? ""}
          onChange={(e) => setMainDraft((prev) => ({ ...prev, PESSOA: e.target.value as Customer["PESSOA"] }))}
          disabled={locked("PESSOA")}
        >
          <MenuItem value="FIS">Pessoa física</MenuItem>
          <MenuItem value="JUR">Pessoa jurídica</MenuItem>
        </TextField>
        <TextField
          select
          label="Ativo"
          value={mainDraft.ATIVO ?? ""}
          onChange={(e) => setMainDraft((prev) => ({ ...prev, ATIVO: e.target.value as Customer["ATIVO"] }))}
          disabled={locked("ATIVO")}
        >
          <MenuItem value="SIM">Sim</MenuItem>
          <MenuItem value="NAO">Não</MenuItem>
        </TextField>
        {mainDraft.ATIVO === "NAO" && detail?.customer.ATIVO !== "NAO" && <TextField label="Motivo da inativação" multiline value={deactivationReason} onChange={event => setDeactivationReason(event.target.value)} disabled={!canEditMain} inputProps={{ maxLength: 4000 }} helperText="Necessário quando o cliente ainda não possui motivo no histórico." />}
        <TextField
          label="Código ERP"
          value={mainDraft.COD_ERP ?? ""}
          onChange={(e) => setMainDraft((prev) => ({ ...prev, COD_ERP: e.target.value }))}
          InputProps={{ readOnly: locked("COD_ERP") }}
        />
        <CustomerDocumentInput
          kind="CPF_CNPJ"
          value={mainDraft.CPF_CNPJ}
          onChange={(digits) => setMainDraft((prev) => ({ ...prev, CPF_CNPJ: digits }))}
          readOnly={locked("CPF_CNPJ")}
          disabled={saving}
        />
        <CustomerDocumentInput
          kind="IE_RG"
          value={mainDraft.IE_RG}
          person={mainDraft.PESSOA}
          state={addressDraft.ESTADO}
          onChange={(digits) => setMainDraft((prev) => ({ ...prev, IE_RG: digits }))}
          readOnly={locked("IE_RG")}
          disabled={saving}
        />

        {renderEditActions(
          canEditMain,
          hasMainChanges,
          () => savePatch(mainDraft, "Dados principais atualizados com sucesso."),
          resetMainDraft
        )}
      </div>
    );
  };

  const renderAddress = () => {
    const address = [
      addressDraft.END_RUA,
      addressDraft.COMPLEMENTO,
      addressDraft.BAIRRO,
      addressDraft.CIDADE,
      addressDraft.ESTADO,
      addressDraft.CEP,
    ]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(", ");
    const mapsUrl = `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: address })}`;

    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <TextField
          label="Rua"
          value={addressDraft.END_RUA ?? ""}
          onChange={(e) => setAddressDraft((prev) => ({ ...prev, END_RUA: e.target.value }))}
          slotProps={{ input: { readOnly: locked("END_RUA") } }}
        />
        <TextField
          label="Bairro"
          value={addressDraft.BAIRRO ?? ""}
          onChange={(e) => setAddressDraft((prev) => ({ ...prev, BAIRRO: e.target.value }))}
          slotProps={{ input: { readOnly: locked("BAIRRO") } }}
        />
        <CustomerRegistrationLocality
          state={addressDraft.ESTADO ?? ""}
          city={addressDraft.CIDADE ?? ""}
          cityMaxLength={60}
          lockState={locked("ESTADO")}
          lockCity={locked("CIDADE")}
          disabled={saving}
          onChange={({ state, city }) => setAddressDraft((prev) => ({
            ...prev,
            ...(state !== (prev.ESTADO ?? "") ? { ESTADO: state || null } : {}),
            ...(city !== (prev.CIDADE ?? "") ? { CIDADE: city || null } : {}),
          }))}
        />
        <TextField
          label="CEP"
          value={addressDraft.CEP ?? ""}
          onChange={(e) => setAddressDraft((prev) => ({ ...prev, CEP: e.target.value }))}
          onBlur={async () => {
            const cep = (addressDraft.CEP ?? "").replace(/\D/g, "");
            if (locked("CEP") || cep.length !== 8 || addressDraft.CEP === detail?.customer.CEP) return;
            const request = ++cepRequest.current;
            setCepLoading(true);
            try {
              const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(8000) });
              if (!response.ok) throw new Error("CEP indisponível");
              const result = await response.json() as { erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string };
              if (!isCurrentCustomerSession() || request !== cepRequest.current) return;
              if (result.erro) { toast.info("CEP não encontrado. Preencha o endereço manualmente."); return; }
              setAddressDraft(prev => {
                if ((prev.CEP ?? "").replace(/\D/g, "") !== cep) return prev;
                return { ...prev, ...(!locked("END_RUA") && result.logradouro && prev.END_RUA === addressDraft.END_RUA ? { END_RUA: result.logradouro } : {}),
                  ...(!locked("BAIRRO") && result.bairro && prev.BAIRRO === addressDraft.BAIRRO ? { BAIRRO: result.bairro } : {}),
                  ...(!locked("CIDADE") && result.localidade && prev.CIDADE === addressDraft.CIDADE && prev.ESTADO === addressDraft.ESTADO ? { CIDADE: result.localidade } : {}),
                  ...(!locked("ESTADO") && result.uf && prev.CIDADE === addressDraft.CIDADE && prev.ESTADO === addressDraft.ESTADO ? { ESTADO: result.uf } : {}) };
              });
            } catch {
              if (isCurrentCustomerSession() && request === cepRequest.current) toast.info("Não foi possível consultar o CEP. Preencha o endereço manualmente.");
            } finally {
              if (isCurrentCustomerSession() && request === cepRequest.current) setCepLoading(false);
            }
          }}
          slotProps={{ input: { readOnly: locked("CEP") } }}
        />
        <TextField
          label="Complemento"
          value={addressDraft.COMPLEMENTO ?? ""}
          onChange={(e) => setAddressDraft((prev) => ({ ...prev, COMPLEMENTO: e.target.value }))}
          slotProps={{ input: { readOnly: locked("COMPLEMENTO") } }}
        />

        <Box className="md:col-span-2">
          <Button
            variant="outlined"
            startIcon={<MapIcon />}
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            disabled={!address}
          >
            Abrir no Google Maps
          </Button>
        </Box>
        {renderEditActions(
          canEditAddress,
          hasAddressChanges,
          () => savePatch(addressDraft, "Endereço atualizado com sucesso."),
          resetAddressDraft
        )}
      </div>
    );
  };

  const renderOrigin = () => {
    if (!detail) return null;

    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {!showRegistration && <>
          <TextField label="Grupo" value={detail.group.description?.trim() || "Nenhum"} InputProps={{ readOnly: true }} />
          <TextField label="Origem" value={detail.origin.description?.trim() || "Nenhum"} InputProps={{ readOnly: true }} />
          <TextField label="Mídia" value={detail.media.name?.trim() || "Nenhum"} InputProps={{ readOnly: true }} />
          <TextField label="Operador" value={detail.operator.name?.trim() || "Nenhum"} InputProps={{ readOnly: true }} />
        </>}
        <CustomerSegmentSelector
          key={`${instance}:${customerId}`}
          customerId={customerId}
          segmentId={detail.customer.SEGMENTO ?? null}
          segmentName={detail.segment.name}
          namesOnly
          canEdit={!locked("SEGMENTO") && detail.customer.CODIGO === customerId}
          reloadRequired={segmentReloadRequired}
          onRequireReload={() => setSegmentReloadRequired(true)}
          onReload={async () => {
            if (!token) throw new Error("Sessão inválida.");
            customersService.setAuth(token);
            const response = await customersService.ax.get<{ data: CustomerFullDetail }>(`/api/customers/${customerId}/full`);
            if (segmentContext.current.instance !== instance || segmentContext.current.customerId !== customerId || segmentContext.current.token !== token)
              throw new Error("O contexto do cliente mudou.");
            const current = response.data.data;
            if (current.customer.CODIGO !== customerId) throw new Error("Resposta de outro cliente.");
            setDetail(previous => previous && previous.customer.CODIGO === customerId ? {
              ...previous,
              customer: { ...previous.customer, SEGMENTO: current.customer.SEGMENTO },
              segment: current.segment,
              registrationAccess: current.registrationAccess,
            } : previous);
            setSegmentReloadRequired(false);
          }}
          onSaved={(assignment) => {
            if (segmentContext.current.instance !== instance || segmentContext.current.customerId !== customerId || segmentContext.current.token !== token) return;
            setDetail(current => current && current.customer.CODIGO === assignment.CODIGO ? {
              ...current,
              customer: { ...current.customer, SEGMENTO: assignment.SEGMENTO },
              segment: { code: assignment.SEGMENTO, name: assignment.segment?.NOME ?? null },
            } : current);
            setRegistrationRefresh(current => current + 1);
            if (user) void hybridCache.invalidateResource(createCacheScope(instance, user.CODIGO), "customer-page");
            toast.success("Segmento do cliente atualizado.");
          }}
        />
        <TextField
          label="Funcionários"
          type="number"
          value={originDraft.NR_FUNCIONARIOS ?? ""}
          onChange={(e) =>
            setOriginDraft((prev) => ({
              ...prev,
              NR_FUNCIONARIOS: e.target.value === "" ? null : Number(e.target.value),
            }))
          }
          InputProps={{ readOnly: locked("NR_FUNCIONARIOS") }}
        />
        <TextField
          label="Email"
          value={originDraft.EMAIL ?? ""}
          onChange={(e) => setOriginDraft((prev) => ({ ...prev, EMAIL: e.target.value }))}
          InputProps={{ readOnly: locked("EMAIL") }}
        />
        <TextField
          label="Email 2"
          value={originDraft.EMAIL2 ?? ""}
          onChange={(e) => setOriginDraft((prev) => ({ ...prev, EMAIL2: e.target.value }))}
          InputProps={{ readOnly: locked("EMAIL2") }}
        />
        <TextField
          label="Contato E-mail"
          value={originDraft.CONTATO_MAIL ?? ""}
          onChange={(e) => setOriginDraft((prev) => ({ ...prev, CONTATO_MAIL: e.target.value }))}
          InputProps={{ readOnly: locked("CONTATO_MAIL") }}
        />
        <TextField
          label="Website"
          value={originDraft.WEBSITE ?? ""}
          onChange={(e) => setOriginDraft((prev) => ({ ...prev, WEBSITE: e.target.value }))}
          InputProps={{ readOnly: locked("WEBSITE") }}
        />
        <TextField
          label="Nome customizável (OBS_CLIENTES)"
          value={originDraft.OBS_CLIENTES ?? ""}
          onChange={(e) => setOriginDraft((prev) => ({ ...prev, OBS_CLIENTES: e.target.value || null }))}
          InputProps={{ readOnly: locked("OBS_CLIENTES") }}
        />

        {renderEditActions(
          canEditOrigin,
          hasOriginChanges,
          () => savePatch(originDraft, "Origem atualizada com sucesso."),
          resetOriginDraft
        )}
      </div>
    );
  };

  const renderContacts = () => {
    if (!detail) return null;

    const contacts = focusedContactId === undefined
      ? detail.contacts
      : detail.contacts.filter((contact) => String(contact.CODIGO) === String(focusedContactId) && Number(contact.CLIENTE) === customerId);
    if (focusedContactId !== undefined && contacts.length === 0) {
      return <Alert severity="info">Contato indisponível para este cliente.</Alert>;
    }

    return (
      <div className="space-y-3">
        {focusedContactId === undefined && customerId > 0 && detail.customer.CODIGO === customerId && (
          <>
            <CustomerWhatsappContacts
              key={`${instance}:${user?.CODIGO}:${customerId}`}
              customerId={customerId}
              customer={detail.customer}
              allowEdit={!readOnly && canManageWhatsappContacts}
            />
            <Typography component="h3" fontWeight={700}>Pessoas</Typography>
          </>
        )}
        {canEditContacts && focusedContactId === undefined && (
          <Box className="flex justify-end">
            <Button
              size="small"
              startIcon={<AddIcon />}
              onClick={() => {
                setShowNewContact(true);
                setNewContactDraft({});
              }}
              disabled={savingContact || showNewContact}
            >
              Adicionar pessoa
            </Button>
          </Box>
        )}

        {canEditContacts && showNewContact && (
          <Box className="rounded-lg border border-blue-300 dark:border-blue-700 overflow-hidden">
            <div className="flex items-center gap-2 bg-blue-50 px-4 py-2 dark:bg-blue-900/30">
              <AddIcon fontSize="small" className="text-blue-500" />
              <Typography fontWeight={700}>Novo contato</Typography>
            </div>
            <Divider />
            {renderContactForm(
              newContactDraft,
              (patch) => setNewContactDraft((prev) => ({ ...prev, ...patch })),
              saveNewContact,
              () => {
                setShowNewContact(false);
                setNewContactDraft({});
              }
            )}
          </Box>
        )}

        {!detail.contacts.length && !showNewContact && (
          <Alert severity="info">Nenhum contato encontrado para este cliente.</Alert>
        )}

        {contacts.map((contact) => {
          const isEditing = canEditContacts && editingContactId === contact.CODIGO;

          return (
            <Box
              key={contact.CODIGO}
              className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden"
            >
              <div className="flex items-center justify-between bg-slate-100 px-4 py-2 dark:bg-slate-800">
                <div className="flex items-center gap-2">
                  <ContactsIcon fontSize="small" className="text-slate-500" />
                  <Typography fontWeight={700} className="text-slate-900 dark:text-slate-100">{focusedContactId === undefined ? (
                    <RecordLink
                      reference={{ kind: "customer-contact", customerId, id: contact.CODIGO }}
                      readOnly={!canEditContacts || saving || savingContact || editingContactId !== null}
                      unavailable={Number(contact.CLIENTE) !== customerId}
                      onCustomerChange={() => void refreshAfterSave()}
                    >
                      {contact.NOME}
                    </RecordLink>
                  ) : contact.NOME}</Typography>
                  {contact.CARGO ? (
                    <Chip label={String(contact.CARGO)} size="small" variant="outlined" />
                  ) : null}
                </div>
                {(canEditContacts || canDeleteContact) && !isEditing && (
                  <Box className="flex gap-0.5">
                    {canEditContacts && <Tooltip title="Editar contato">
                      <span>
                        <IconButton
                          size="small"
                          aria-label={`Editar contato ${contact.NOME}`}
                          disabled={savingContact}
                          onClick={() => {
                            setEditingContactId(contact.CODIGO);
                            setContactEditDraft({
                              NOME: contact.NOME,
                              EMAIL: contact.EMAIL,
                              TRATAMENTO: contact.TRATAMENTO,
                              ANIVERSARIO: contact.ANIVERSARIO,
                              TIME_FUTEBOL: contact.TIME_FUTEBOL,
                              CARGO: contact.CARGO,
                              AREA_DIRETO: contact.AREA_DIRETO,
                              FONE_DIRETO: contact.FONE_DIRETO,
                              AREA_CEL: contact.AREA_CEL,
                              CELULAR: contact.CELULAR,
                              AREA_RESI: contact.AREA_RESI,
                              FONE_RESIDENCIAL: contact.FONE_RESIDENCIAL,
                              SEXO: contact.SEXO,
                              FILHOS: contact.FILHOS,
                            });
                          }}
                        >
                          <EditIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>}
                    {canDeleteContact && (
                      <Tooltip title="Remover contato">
                        <span>
                          <IconButton
                            size="small"
                            color="error"
                            disabled={savingContact}
                            onClick={() => handleDeleteContact(contact.CODIGO)}
                            aria-label={`Remover contato ${contact.NOME}`}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    )}
                  </Box>
                )}
              </div>
              <Divider />
              {isEditing ? (
                renderContactForm(
                  contactEditDraft,
                  (patch) => setContactEditDraft((prev) => ({ ...prev, ...patch })),
                  saveEditContact,
                  () => setEditingContactId(null)
                )
              ) : (
                <div className="grid grid-cols-1 gap-x-6 gap-y-1 p-3 md:grid-cols-2">
                  <Typography variant="body2" className="text-slate-800 dark:text-slate-200">
                    <span className="font-medium text-slate-600 dark:text-slate-400">Tratamento:</span>{" "}
                    {contact.TRATAMENTO ?? "-"}
                  </Typography>
                  <Typography variant="body2" className="text-slate-800 dark:text-slate-200">
                    <span className="font-medium text-slate-600 dark:text-slate-400">Email:</span>{" "}
                    {contact.EMAIL ?? "-"}
                  </Typography>
                  <Typography variant="body2" className="text-slate-800 dark:text-slate-200">
                    <span className="font-medium text-slate-600 dark:text-slate-400">Fone direto:</span> (
                    {contact.AREA_DIRETO ?? "-"}) {contact.FONE_DIRETO ?? "-"}
                  </Typography>
                  <Typography variant="body2" className="text-slate-800 dark:text-slate-200">
                    <span className="font-medium text-slate-600 dark:text-slate-400">Celular:</span> (
                    {contact.AREA_CEL ?? "-"}) {contact.CELULAR ?? "-"}
                  </Typography>
                  <Typography variant="body2" className="text-slate-800 dark:text-slate-200">
                    <span className="font-medium text-slate-600 dark:text-slate-400">Residencial:</span> (
                    {contact.AREA_RESI ?? "-"}) {contact.FONE_RESIDENCIAL ?? "-"}
                  </Typography>
                  <Typography variant="body2" className="text-slate-800 dark:text-slate-200">
                    <span className="font-medium text-slate-600 dark:text-slate-400">Aniversário:</span>{" "}
                    {formatDate(contact.ANIVERSARIO)}
                  </Typography>
                  <Typography variant="body2" className="text-slate-800 dark:text-slate-200">
                    <span className="font-medium text-slate-600 dark:text-slate-400">Sexo:</span>{" "}
                    {contact.SEXO ?? "-"}
                  </Typography>
                  <Typography variant="body2" className="text-slate-800 dark:text-slate-200">
                    <span className="font-medium text-slate-600 dark:text-slate-400">Filhos:</span>{" "}
                    {String(contact.FILHOS ?? 0)}
                  </Typography>
                </div>
              )}
            </Box>
          );
        })}
      </div>
    );
  };

  const renderObservations = () => {
    return (
      <div className="grid grid-cols-1 gap-4">
        <TextField
          label="Observação do Administrador/Supervisor"
          value={observationsDraft.OBS_ADMIN ?? ""}
          multiline
          minRows={4}
          onChange={(e) => setObservationsDraft((prev) => ({ ...prev, OBS_ADMIN: e.target.value }))}
          InputProps={{ readOnly: locked("OBS_ADMIN") || !access?.admin || !canEditAdminObservation }}
        />
        <TextField
          label="Observação do Operador"
          value={observationsDraft.OBS_OPERADOR ?? ""}
          multiline
          minRows={4}
          onChange={(e) =>
            setObservationsDraft((prev) => ({ ...prev, OBS_OPERADOR: e.target.value }))
          }
          InputProps={{ readOnly: locked("OBS_OPERADOR") }}
        />

        {renderEditActions(
          canEditObservations,
          hasObservationsChanges,
          () => savePatch(observationsDraft, "Observações atualizadas com sucesso."),
          resetObservationsDraft
        )}
      </div>
    );
  };

  const renderCalls = () => {
    if (!detail) return null;

    return (
      <div className="space-y-3">
        {canRegisterManualAttendance && token && <Button variant="outlined" onClick={() => setManualAttendanceOpen(true)}>Registrar atendimento</Button>}
        {canRegisterManualAttendance && manualAttendanceOpen && token && user && <ManualAttendanceDialog key={`${instance}:${customerId}:${user.CODIGO}:${token}`} instance={instance} token={token} actorId={user.CODIGO} customerId={customerId} campaignId={detail.customer.COD_CAMPANHA} onClose={() => setManualAttendanceOpen(false)} onSaved={() => void loadDetail(true)} />}
        {!detail.callHistory.length && <Alert severity="info">Nenhum histórico de ligações encontrado.</Alert>}
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
          <Autocomplete
            size="small"
            freeSolo
            options={callsResultOptions}
            value={callsResultFilter}
            onInputChange={(_, value) => setCallsResultFilter(value)}
            onChange={(_, value) => setCallsResultFilter(value ?? "")}
            renderInput={(params) => <TextField {...params} label="Resultado" />}
          />
          <TextField
            select
            size="small"
            label="Canal"
            value={callsChannelFilter}
            onChange={(e) => setCallsChannelFilter(e.target.value as "all" | "call" | "whatsapp")}
          >
            <MenuItem value="all">Todos</MenuItem>
            <MenuItem value="call">Ligação</MenuItem>
            <MenuItem value="whatsapp">WhatsApp</MenuItem>
          </TextField>
          <Autocomplete
            size="small"
            freeSolo
            options={callsOperatorOptions}
            value={callsOperatorFilter}
            onInputChange={(_, value) => setCallsOperatorFilter(value)}
            onChange={(_, value) => setCallsOperatorFilter(value ?? "")}
            renderInput={(params) => <TextField {...params} label="Operador" />}
          />
          <TextField size="small" label="Telefone" value={callsPhoneFilter} onChange={(e) => setCallsPhoneFilter(e.target.value)} />
          <TextField size="small" label="Observação" value={callsObservationFilter} onChange={(e) => setCallsObservationFilter(e.target.value)} />
          <TextField size="small" label="Chat/Contato Wpp" value={callsChatFilter} onChange={(e) => setCallsChatFilter(e.target.value)} />
          <TextField select size="small" label="Por página" value={String(callsPerPage)} onChange={(e) => setCallsPerPage(Number(e.target.value))}>
            <MenuItem value="10">10</MenuItem>
            <MenuItem value="20">20</MenuItem>
            <MenuItem value="50">50</MenuItem>
          </TextField>
        </div>

        <Box className="flex justify-end">
          <Tooltip title="Limpar filtros do histórico">
            <span>
              <IconButton
                size="small"
                onClick={() => {
                  setCallsChannelFilter("all");
                  setCallsResultFilter("");
                  setCallsOperatorFilter("");
                  setCallsPhoneFilter("");
                  setCallsObservationFilter("");
                  setCallsChatFilter("");
                  setCallsPerPage(10);
                }}
              >
                <ReplayIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Box>

        {!filteredCallHistory.length ? (
          <Alert severity="info">Nenhum registro encontrado com os filtros atuais.</Alert>
        ) : null}

        {!readOnly && correctResultId !== null && <ResultCorrectionDialog scheduleId={correctResultId} onClose={() => setCorrectResultId(null)} onSaved={() => { setCorrectResultId(null); void loadDetail(true); }} />}
        {paginatedCallHistory.map((call: CustomerCallHistoryDetail) => {
          const isWhatsapp = call.CANAL_ATENDIMENTO === "WhatsApp";
          const tracks = !isWhatsapp ? historyRecordings?.byHistoryId.get(call.CODIGO) : undefined;
          const startedAt = call.WHATSAPP_CHAT_INICIADO_EM ?? call.LIGACAO_RECEBIDA;
          const finishedAt = call.WHATSAPP_CHAT_FINALIZADO_EM ?? call.LIGACAO_FINALIZADA;
          const phone = call.WHATSAPP_CONTATO_FONE ?? call.FONE_RECEPTIVO;
          // @ts-ignore Residual diagnostic from previous dynamic index access in this block.
          const title = call.MANUAL_AVULSO ? "Atendimento avulso" : isWhatsapp ? getWhatsappChatTypeLabel(call.WHATSAPP_CHAT_TIPO) : call.TIPO_ACAO || "Ligação";

          return (
            <Box key={call.CODIGO} className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
              <div className="flex items-center gap-2 bg-slate-100 px-4 py-2 dark:bg-slate-800">
                <HeadsetMicIcon fontSize="small" className="text-slate-700 dark:text-slate-300" />
                <Typography fontWeight={600} sx={{ color: "rgb(15 23 42)" }} className="dark:!text-slate-100">{title}</Typography>
                <Tooltip title={call.MANUAL_AVULSO ? "Atendimento avulso" : isWhatsapp ? "WhatsApp" : "Ligação"}>
                  <span className="inline-flex items-center">
                    {isWhatsapp ? (
                      <WhatsAppIcon fontSize="small" className="text-green-600" />
                    ) : (
                      <PhoneIcon fontSize="small" className="text-slate-700 dark:text-slate-300" />
                    )}
                  </span>
                </Tooltip>
                {!readOnly && !isWhatsapp && user?.NIVEL === "ADMIN" && call.CC_CODIGO && detail.schedules.some(schedule => schedule.CODIGO === call.CC_CODIGO && schedule.CONCLUIDO === "SIM") ? <IconButton title="Alterar resultado da ficha vinculada" onClick={() => setCorrectResultId(call.CC_CODIGO!)}><EditIcon fontSize="small" /></IconButton> : null}
                {(call.RESULTADO_NOME || call.RESULTADO != null) ? (
                  <Chip
                    label={call.RESULTADO_NOME ?? String(call.RESULTADO)}
                    size="small"
                    color="default"
                    variant="outlined"
                  />
                ) : null}
              </div>
              <Divider />
              <div className="grid grid-cols-1 gap-x-6 gap-y-1 p-3 md:grid-cols-2">
                <Typography variant="body2" sx={{ color: "rgb(30 41 59)" }} className="dark:!text-slate-200"><span className="font-medium text-slate-700 dark:text-slate-400">Operador:</span> {String(call.OPERADOR ?? "-")}</Typography>
                <Typography variant="body2" sx={{ color: "rgb(30 41 59)" }} className="dark:!text-slate-200"><span className="font-medium text-slate-700 dark:text-slate-400">Telefone:</span> {phone || "-"}</Typography>
                <Typography variant="body2" sx={{ color: "rgb(30 41 59)" }} className="dark:!text-slate-200"><span className="font-medium text-slate-700 dark:text-slate-400">Início:</span> {formatDate(startedAt)}</Typography>
                <Typography variant="body2" sx={{ color: "rgb(30 41 59)" }} className="dark:!text-slate-200"><span className="font-medium text-slate-700 dark:text-slate-400">Fim:</span> {formatDate(finishedAt)}</Typography>
                {isWhatsapp ? (
                  <Typography variant="body2" sx={{ color: "rgb(30 41 59)" }} className="dark:!text-slate-200"><span className="font-medium text-slate-700 dark:text-slate-400">Contato WhatsApp:</span> {call.WHATSAPP_CONTATO_NOME ?? "-"}</Typography>
                ) : null}
                {isWhatsapp ? (
                  <Typography variant="body2" sx={{ color: "rgb(30 41 59)" }} className="dark:!text-slate-200"><span className="font-medium text-slate-700 dark:text-slate-400">Chat WhatsApp:</span> #{call.WHATSAPP_CHAT_ID ?? "-"}</Typography>
                ) : null}
                <Typography variant="body2" className="md:col-span-2 dark:!text-slate-200" sx={{ color: "rgb(30 41 59)" }}><span className="font-medium text-slate-700 dark:text-slate-400">Observação:</span> {call.OBS ?? "-"}</Typography>
                {call.MANUAL_AVULSO && <Typography variant="body2">Campanha: {call.CAMPANHA || "-"}</Typography>}
              </div>
              {tracks?.length && historyRecordings && (
                <div className="border-t border-[var(--ip-border-subtle)] bg-[var(--ip-surface-muted)] px-3 py-2">
                  <div className="max-w-sm">
                    <HistoryRecordingPlayer session={historyRecordings.session} recordings={tracks} />
                  </div>
                </div>
              )}
            </Box>
          );
        })}

        {filteredCallHistory.length > 0 ? (
          <Box className="flex flex-col items-center justify-between gap-3 pt-2 md:flex-row">
            <Typography variant="body2" sx={{ color: "rgb(71 85 105)" }} className="dark:!text-slate-400">
              Exibindo {paginatedCallHistory.length} de {filteredCallHistory.length} registro(s)
            </Typography>
            <Pagination
              page={callsPage}
              count={callPageCount}
              color="primary"
              onChange={(_, page) => setCallsPage(page)}
              showFirstButton
              showLastButton
            />
          </Box>
        ) : null}
      </div>
    );
  };

  const renderPhones = () => (
    <Stack spacing={2}>
      <CustomerPhoneFields
        fields={operationalCustomerPhoneFields.filter((field) =>
          !field.name.startsWith("OBS_") || Object.hasOwn(basePhonesDraft, field.name)
        )}
        draft={phonesDraft}
        onChange={(patch) => setPhonesDraft((previous) => ({ ...previous, ...patch }))}
        disabled={saving}
        readOnly={!canEditPhones}
        locked={locked}
      />
      {renderEditActions(
        canEditPhones,
        hasPhonesChanges,
        () => savePatch(phonesDraft, "Telefones atualizados com sucesso."),
        resetPhonesDraft
      )}
    </Stack>
  );

  const renderPurchases = () => {
    if (!detail) return null;

    if (!detail.metadata.financialAccess?.canViewPurchases) return <Alert severity="info">Seu perfil não permite visualizar compras e ficha financeira deste cliente.</Alert>;
    const summary = <CustomerFinancialSummary customer={detail.customer} access={detail.metadata.financialAccess} />;
    if (!detail.purchases.length) {
      return <>{summary}<Alert severity="info">Nenhuma compra encontrada.</Alert></>;
    }

    return (
      <div className="space-y-4">
        {summary}
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-6">
          <Autocomplete
            size="small"
            freeSolo
            options={purchaseTypeOptions}
            value={purchaseTypeFilter}
            onInputChange={(_, value) => setPurchaseTypeFilter(value)}
            onChange={(_, value) => setPurchaseTypeFilter(value ?? "")}
            renderInput={(params) => <TextField {...params} label="Tipo" />}
          />
          <Autocomplete
            size="small"
            freeSolo
            options={purchasePaymentOptions}
            value={purchasePaymentFilter}
            onInputChange={(_, value) => setPurchasePaymentFilter(value)}
            onChange={(_, value) => setPurchasePaymentFilter(value ?? "")}
            renderInput={(params) => <TextField {...params} label="Pagamento" />}
          />
          <TextField
            select
            size="small"
            label="Situação"
            value={purchaseSituationFilter}
            onChange={(e) => setPurchaseSituationFilter(e.target.value as "all" | "F" | "C")}
          >
            <MenuItem value="all">Todas</MenuItem>
            <MenuItem value="F">Fechada</MenuItem>
            <MenuItem value="C">Cancelada</MenuItem>
          </TextField>
          <TextField
            size="small"
            label="Descrição"
            value={purchaseDescriptionFilter}
            onChange={(e) => setPurchaseDescriptionFilter(e.target.value)}
          />
          <TextField
            select
            size="small"
            label="Itens"
            value={purchaseItemsFilter}
            onChange={(e) => setPurchaseItemsFilter(e.target.value as "all" | "with-items" | "without-items")}
          >
            <MenuItem value="all">Todos</MenuItem>
            <MenuItem value="with-items">Com itens</MenuItem>
            <MenuItem value="without-items">Sem itens</MenuItem>
          </TextField>
          <TextField
            select
            size="small"
            label="Por página"
            value={String(purchasePerPage)}
            onChange={(e) => setPurchasePerPage(Number(e.target.value))}
          >
            <MenuItem value="10">10</MenuItem>
            <MenuItem value="20">20</MenuItem>
            <MenuItem value="50">50</MenuItem>
          </TextField>
        </div>

        <Box className="flex justify-end">
          <Tooltip title="Limpar filtros de compras">
            <span>
              <IconButton
                size="small"
                onClick={() => {
                  setPurchaseTypeFilter("");
                  setPurchasePaymentFilter("");
                  setPurchaseSituationFilter("all");
                  setPurchaseDescriptionFilter("");
                  setPurchaseItemsFilter("all");
                  setPurchasePerPage(10);
                }}
              >
                <ReplayIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Box>

        {!filteredPurchases.length ? (
          <Alert severity="info">Nenhuma compra encontrada com os filtros atuais.</Alert>
        ) : null}

        {!detail.metadata.purchaseItems.mapped && (
          <Alert severity="warning">
            Itens de compra ainda não mapeados automaticamente no CRM desta instância.
          </Alert>
        )}

        {paginatedPurchases.map((purchase: CustomerPurchaseDetail) => (
          <Box key={purchase.CODIGO} className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="flex items-center justify-between bg-slate-100 px-4 py-2 dark:bg-slate-800">
              <div className="flex items-center gap-2">
                <ReceiptLongIcon fontSize="small" className="text-slate-700 dark:text-slate-300" />
                <Typography fontWeight={700} sx={{ color: "rgb(15 23 42)" }} className="dark:!text-slate-100">Compra #{purchase.CODIGO}</Typography>
                {purchase.TIPO ? <Chip label={purchase.TIPO} size="small" variant="outlined" /> : null}
              </div>
              <Typography fontWeight={600} color="success.main">{formatCurrency(purchase.VALOR)}</Typography>
            </div>
            <Divider />
            <div className="grid grid-cols-1 gap-x-6 gap-y-1 p-3 md:grid-cols-2">
              <Typography variant="body2" sx={{ color: "rgb(30 41 59)" }} className="dark:!text-slate-200"><span className="font-medium text-slate-700 dark:text-slate-400">Data:</span> {formatDate(purchase.DATA)}</Typography>
              <Typography variant="body2" sx={{ color: "rgb(30 41 59)" }} className="dark:!text-slate-200"><span className="font-medium text-slate-700 dark:text-slate-400">Pagamento:</span> {purchase.FORMA_PGTO ?? "-"}</Typography>
              <Typography variant="body2" className="md:col-span-2 dark:!text-slate-200" sx={{ color: "rgb(30 41 59)" }}><span className="font-medium text-slate-700 dark:text-slate-400">Descrição:</span> {purchase.DESCRICAO ?? "-"}</Typography>
            </div>

            {purchase.items.length > 0 ? (
              <>
                <Divider />
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {purchase.items.map((item, index) => (
                    <div key={`${purchase.CODIGO}-${index}`} className="grid grid-cols-2 gap-x-4 px-3 py-1.5 text-sm text-slate-800 dark:text-slate-200 md:grid-cols-4">
                      <span><span className="text-slate-700 dark:text-slate-400">Produto:</span> {item.productCode ?? "-"}</span>
                      <span className="md:col-span-2 truncate">{item.description ?? "-"}</span>
                      <span className="text-right">{String(item.quantity ?? "-")} {item.unit ?? ""} × {formatCurrency(item.unitValue)}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <Typography variant="body2" className="px-3 py-2 text-slate-600 dark:text-slate-400">
                Sem itens para esta compra.
              </Typography>
            )}
          </Box>
        ))}

        {filteredPurchases.length > 0 ? (
          <Box className="flex flex-col items-center justify-between gap-3 pt-2 md:flex-row">
            <Typography variant="body2" sx={{ color: "rgb(71 85 105)" }} className="dark:!text-slate-400">
              Exibindo {paginatedPurchases.length} de {filteredPurchases.length} compra(s)
            </Typography>
            <Pagination
              page={purchasePage}
              count={purchasePageCount}
              color="primary"
              onChange={(_, page) => setPurchasePage(page)}
              showFirstButton
              showLastButton
            />
          </Box>
        ) : null}
      </div>
    );
  };

  const renderAgenda = () => {
    if (!detail) return null;

    if (!detail.schedules.length) {
      return <Alert severity="info">Nenhum registro de agenda encontrado.</Alert>;
    }

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-6">
          <Autocomplete
            size="small"
            freeSolo
            options={agendaCampaignOptions}
            value={agendaCampaignFilter}
            onInputChange={(_, value) => setAgendaCampaignFilter(value)}
            onChange={(_, value) => setAgendaCampaignFilter(value ?? "")}
            renderInput={(params) => <TextField {...params} label="Campanha" />}
          />
          <Autocomplete
            size="small"
            freeSolo
            options={agendaOperatorOptions}
            value={agendaOperatorFilter}
            onInputChange={(_, value) => setAgendaOperatorFilter(value)}
            onChange={(_, value) => setAgendaOperatorFilter(value ?? "")}
            renderInput={(params) => <TextField {...params} label="Operador" />}
          />
          <Autocomplete
            size="small"
            freeSolo
            options={agendaLinkedOperatorOptions}
            value={agendaLinkedOperatorFilter}
            onInputChange={(_, value) => setAgendaLinkedOperatorFilter(value)}
            onChange={(_, value) => setAgendaLinkedOperatorFilter(value ?? "")}
            renderInput={(params) => <TextField {...params} label="Operador lig." />}
          />
          <TextField
            size="small"
            label="Telefone"
            value={agendaPhoneFilter}
            onChange={(e) => setAgendaPhoneFilter(e.target.value)}
          />
          <TextField
            select
            size="small"
            label="Concluído"
            value={agendaConcludedFilter}
            onChange={(e) => setAgendaConcludedFilter(e.target.value as "all" | "SIM" | "NAO")}
          >
            <MenuItem value="all">Todos</MenuItem>
            <MenuItem value="SIM">Sim</MenuItem>
            <MenuItem value="NAO">Não</MenuItem>
          </TextField>
          <TextField
            select
            size="small"
            label="Por página"
            value={String(agendaPerPage)}
            onChange={(e) => setAgendaPerPage(Number(e.target.value))}
          >
            <MenuItem value="10">10</MenuItem>
            <MenuItem value="20">20</MenuItem>
            <MenuItem value="50">50</MenuItem>
          </TextField>
        </div>

        <Box className="flex justify-end">
          <Tooltip title="Limpar filtros da agenda">
            <span>
              <IconButton
                size="small"
                onClick={() => {
                  setAgendaCampaignFilter("");
                  setAgendaOperatorFilter("");
                  setAgendaLinkedOperatorFilter("");
                  setAgendaPhoneFilter("");
                  setAgendaConcludedFilter("all");
                  setAgendaPerPage(10);
                }}
              >
                <ReplayIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Box>

        {!filteredAgenda.length ? (
          <Alert severity="info">Nenhum registro de agenda encontrado com os filtros atuais.</Alert>
        ) : null}

        {!readOnly && correctResultId !== null && <ResultCorrectionDialog scheduleId={correctResultId} onClose={() => setCorrectResultId(null)} onSaved={() => { setCorrectResultId(null); void loadDetail(true); }} />}
        {paginatedAgenda.map((schedule: CustomerScheduleDetail) => (
          <Box key={schedule.CODIGO} className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="flex items-center gap-2 bg-slate-50 px-4 py-2 dark:bg-slate-800">
              <CalendarMonthIcon fontSize="small" className="text-slate-500" />
              <Typography fontWeight={600}>{formatDate(schedule.DT_AGENDAMENTO)}</Typography>
              {schedule.RESULTADO ? <Chip label={String(schedule.RESULTADO)} size="small" variant="outlined" /> : null}
              {recordingSession && <CallRecordingAction kind="schedule" reference={schedule.CODIGO} session={recordingSession} />}
              {!readOnly && user?.NIVEL === "ADMIN" && schedule.CONCLUIDO === "SIM" && <IconButton title="Alterar resultado da ficha" onClick={() => setCorrectResultId(schedule.CODIGO)}><EditIcon fontSize="small" /></IconButton>}
            </div>
            <Divider />
            <div className="grid grid-cols-1 gap-x-6 gap-y-1 p-3 md:grid-cols-2">
              <Typography variant="body2"><span className="font-medium text-slate-500">Campanha:</span> {schedule.CAMPANHA_NOME ?? String(schedule.CAMPANHA ?? "-")}</Typography>
              <Typography variant="body2"><span className="font-medium text-slate-500">Data resultado:</span> {formatDate(schedule.DT_RESULTADO)}</Typography>
              <Typography variant="body2"><span className="font-medium text-slate-500">Operador:</span> {schedule.OPERADOR_NOME ?? String(schedule.OPERADOR ?? "-")}</Typography>
              <Typography variant="body2"><span className="font-medium text-slate-500">Operador lig.:</span> {schedule.OPERADOR_LIGACAO_NOME ?? String(schedule.OPERADOR_LIGACAO ?? "-")}</Typography>
              <Typography variant="body2"><span className="font-medium text-slate-500">Fones:</span> {[schedule.FONE1, schedule.FONE2, schedule.FONE3].filter(Boolean).join(" / ") || "-"}</Typography>
              <Typography variant="body2"><span className="font-medium text-slate-500">Fone ligado:</span> {schedule.TELEFONE_LIGADO ?? "-"}</Typography>
              <Typography variant="body2"><span className="font-medium text-slate-500">Lig. início:</span> {formatDate(schedule.DATA_HORA_LIG)}</Typography>
              <Typography variant="body2"><span className="font-medium text-slate-500">Lig. fim:</span> {formatDate(schedule.DATA_HORA_FIM)}</Typography>
            </div>
          </Box>
        ))}

        {filteredAgenda.length > 0 ? (
          <Box className="flex flex-col items-center justify-between gap-3 pt-2 md:flex-row">
            <Typography variant="body2" color="text.secondary">
              Exibindo {paginatedAgenda.length} de {filteredAgenda.length} registro(s)
            </Typography>
            <Pagination
              page={agendaPage}
              count={agendaPageCount}
              color="primary"
              onChange={(_, page) => setAgendaPage(page)}
              showFirstButton
              showLastButton
            />
          </Box>
        ) : null}
      </div>
    );
  };

  const renderCurrentTab = (value: TabValue) => {
    switch (value) {
      case "main":
        return renderMain();
      case "address":
        return renderAddress();
      case "origin":
        return renderOrigin();
      case "contacts":
        return renderContacts();
      case "observations":
        return renderObservations();
      case "calls":
        return renderCalls();
      case "phones":
        return renderPhones();
      case "purchases":
        return renderPurchases();
      case "agenda":
        return renderAgenda();
      default:
        return null;
    }
  };

  const isModal = presentation === "modal";
  const customer = detail?.customer;
  const name = customer?.RAZAO?.trim() || "Ficha do cliente";
  const initials = customer?.RAZAO?.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  const document = formatCustomerDocument(customer?.CPF_CNPJ ?? "", "CPF_CNPJ");
  const admin = user?.NIVEL === "ADMIN" ? user : null;
  const showRegistration = admin && token && focusedContactId === undefined &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.crmCustomers);
  const showHistory = admin && token && customerId > 0 && customer?.CODIGO === customerId;
  const currentTab = tab;
  const registrationActive = currentTab === "origin" && !loading && customer?.CODIGO === customerId;
  const resizeLabel = expanded ? "Restaurar tamanho da ficha do cliente" : "Expandir ficha do cliente";
  const closeDetail = () => {
    if (requestRegistrationClose.current) requestRegistrationClose.current();
    else onClose();
  };
  const tabContentSx: SxProps<Theme> = isModal
    ? { p: { xs: 1.5, sm: 2.5 }, bgcolor: (theme) => `var(--ip-surface-muted, ${theme.palette.background.default})` }
    : { pt: 1.5 };
  const tabCardSx: SxProps<Theme> = isModal ? {
    minWidth: 0, border: "1px solid var(--ip-border, #d7dee8)", borderRadius: 2,
    bgcolor: (theme) => `var(--ip-surface, ${theme.palette.background.paper})`, p: { xs: 1.5, sm: 2.5 },
    "& .MuiOutlinedInput-root": { borderRadius: 1.75 },
  } : { px: 0.5 };
  const tabClassName = "scrollbar-whatsapp min-h-0 min-w-0 flex-1 overflow-y-auto";
  const tabs = [
    { value: "main", label: "Cliente", Icon: PersonIcon },
    { value: "address", label: "Endereço", Icon: HomeIcon },
    { value: "origin", label: "Origem e classificação", Icon: TravelExploreIcon },
    { value: "phones", label: "Telefones", Icon: PhoneIcon },
    { value: "contacts", label: "Contatos", Icon: ContactsIcon },
    { value: "observations", label: "Observações", Icon: NoteAltIcon },
    { value: "calls", label: "Histórico", Icon: HeadsetMicIcon },
    ...(detail?.metadata.financialAccess?.canViewPurchases ? [{ value: "purchases", label: "Financeiro e compras", Icon: ReceiptLongIcon }] : []),
    { value: "agenda", label: "Agenda", Icon: CalendarMonthIcon },
  ] as const;

  return (
    <Box
      component="aside"
      role={isModal ? "dialog" : undefined}
      aria-modal={isModal || undefined}
      aria-labelledby={isModal ? `${tabId}-title` : undefined}
      onKeyDown={isModal ? (event) => {
        if (event.key !== "Escape" || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
        event.stopPropagation();
        closeDetail();
      } : undefined}
      className={isModal
        ? `ip-customer-detail-modal${expanded ? " is-expanded" : ""}`
        : "ip-customer-detail flex min-h-0 min-w-0 flex-1 flex-col text-[var(--ip-text)]"}
      sx={isModal ? {
        display: "flex", flexDirection: "column", color: "var(--ip-text, inherit)",
        bgcolor: (theme) => `var(--ip-surface, ${theme.palette.background.paper})`, borderRadius: { xs: 2, sm: 3 },
        width: expanded ? { xs: "calc(100vw - 12px)", sm: "calc(100vw - 24px)" } : "min(calc(100vw - 24px), 70rem)",
        height: expanded ? { xs: "calc(100dvh - 12px)", sm: "calc(100dvh - 24px)" } : "min(90dvh, 54rem)",
        minWidth: 0, overflow: "hidden", boxShadow: 24,
      } : undefined}
    >
      {isModal && (
        <Box component="header" sx={{
          px: { xs: 1.5, sm: 2.5 }, py: { xs: 1.25, sm: 1.5 },
          borderBottom: "1px solid var(--ip-border, #d7dee8)",
          bgcolor: (theme) => `var(--ip-surface-muted, ${theme.palette.background.default})`,
          display: "grid", gridTemplateColumns: "auto minmax(0, 1fr) auto",
          alignItems: "center", columnGap: { xs: 1, sm: 1.75 }, flexShrink: 0,
        }}>
          <Avatar aria-hidden="true" sx={{
            width: { xs: 36, sm: 44 }, height: { xs: 36, sm: 44 }, fontSize: { xs: 14, sm: 16 }, fontWeight: 700,
            bgcolor: "var(--ip-accent-soft, #e5eefc)", color: "var(--ip-accent, #1c4f9d)",
          }}>{initials || <PersonIcon fontSize="small" />}</Avatar>
          <Stack spacing={0.5} sx={{ minWidth: 0 }}>
            <Typography component="h2" id={`${tabId}-title`}
              sx={{ ".ip-ui .ip-crud-modal-host &, &": { fontSize: { xs: "1.05rem", sm: "1.25rem" }, fontWeight: 750 }, lineHeight: 1.25, overflowWrap: "anywhere" }}>
              {name}
            </Typography>
            <Stack direction="row" useFlexGap flexWrap="wrap" alignItems="center" sx={{ columnGap: 1, rowGap: 0.25 }}>
              <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>Cliente #{customerId}</Typography>
              {document && <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{document}</Typography>}
              {customer?.ATIVO && <Chip size="small" variant="outlined" sx={{ height: 22 }}
                color={customer.ATIVO === "SIM" ? "success" : "default"}
                label={customer.ATIVO === "SIM" ? "Ativo" : "Inativo"} />}
            </Stack>
          </Stack>
          <Stack direction="row" spacing={0.25} sx={{ alignSelf: "start" }}>
            {onRequestEdit && access && !isSystemCustomer && customer?.CODIGO === customerId && (
              <Tooltip title="Editar cliente">
                <IconButton
                  aria-label="Editar cliente"
                  color="primary"
                  onClick={() => {
                    if (currentTab === "calls" || currentTab === "agenda" || currentTab === "purchases") {
                      setTab("main");
                    }
                    onRequestEdit();
                  }}
                >
                  <EditIcon />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title={resizeLabel}>
              <IconButton onClick={() => setExpanded(value => !value)} aria-label={resizeLabel} aria-pressed={expanded}>
                {expanded ? <FullscreenExitIcon /> : <FullscreenIcon />}
              </IconButton>
            </Tooltip>
            <Tooltip title="Fechar ficha do cliente">
              <IconButton onClick={closeDetail} aria-label="Fechar ficha do cliente"><CloseIcon /></IconButton>
            </Tooltip>
          </Stack>
        </Box>
      )}

      {loading ? (
        <div className="flex flex-1 items-center justify-center">
          <CircularProgress aria-label="Carregando ficha do cliente" />
        </div>
      ) : !detail ? (
        <Box sx={{ p: 2 }}>
          <Alert severity="error" action={<Button onClick={() => void loadDetail()}>Tentar novamente</Button>}>
            Não foi possível carregar a ficha do cliente.
          </Alert>
        </Box>
      ) : focusedContactId !== undefined ? (
        <div className="min-h-0 flex-1 overflow-auto">{renderContacts()}</div>
      ) : (
        <>
          {flowReview && <Stack spacing={1} sx={{ maxHeight: "26vh", overflow: "auto", p: 1.5 }}>
            <Typography variant="subtitle2">Sugestões do formulário do WhatsApp</Typography>
            <Typography variant="caption">Compare os valores. Use a sugestão para preencher o campo e salve a seção depois de revisar.</Typography>
            {flowReview.fields.map(({ crm, label, value }) => {
              const section = crm && suggestionTab(crm);
              if (!crm || !section) return null;
              const key = crm as keyof Customer;
              const [draft, setDraft] = ({
                main: [mainDraft, setMainDraft], phones: [phonesDraft, setPhonesDraft],
                address: [addressDraft, setAddressDraft], origin: [originDraft, setOriginDraft],
              } as const)[section];
              const same = String(detail.customer[key] ?? "") === value;
              const applied = String(draft[key] ?? "") === value;
              return <Stack key={crm} direction="row" alignItems="center" gap={1}>
                <Typography variant="body2" sx={{ flex: 1, overflowWrap: "anywhere" }}>
                  <strong>{customerFields[crm]}</strong> ({label}) · {String(detail.customer[key] ?? "") || "Vazio"} → {value}
                </Typography>
                <Button size="small" disabled={same || applied || saving || locked(crm)} onClick={() => {
                  setDraft(previous => ({ ...previous, [crm]: value }));
                  if (section === "origin") setRegistrationVisited(true);
                  setTab(section);
                }}>{same ? "Já cadastrado" : applied ? "Preenchido" : locked(crm) ? "Somente leitura" : "Usar sugestão"}</Button>
              </Stack>;
            })}
          </Stack>}
          <Stack direction="row" alignItems="center" sx={{
            flexShrink: 0, minWidth: 0,
            ...(isModal && { px: { xs: 0.5, sm: 2 }, borderBottom: "1px solid var(--ip-border, #d7dee8)" }),
          }}>
            <Tabs
              value={currentTab}
              onChange={(_, value: TabValue) => {
                if (value === "origin") setRegistrationVisited(true);
                setTab(value);
              }}
              variant="scrollable"
              scrollButtons="auto"
              allowScrollButtonsMobile
              aria-label="Seções da ficha do cliente"
              sx={{
                flex: 1, minWidth: 0,
                ...(isModal && { "& .MuiTab-root": { minWidth: "auto", minHeight: 49, px: 1.5, textTransform: "none" } }),
              }}
            >
              {tabs.map(({ value, label, Icon }) => (
                <Tab key={value} value={value} label={label} disableRipple={isModal} icon={<Icon fontSize="small" />} iconPosition="start"
                  id={`${tabId}-tab-${value}`} aria-controls={`${tabId}-panel-${value}`} />
              ))}
            </Tabs>
            {showHistory && (
              <Box role="group" aria-label="Ações da ficha do cliente" sx={{
                ml: { xs: 0.25, sm: 0.75 }, pl: { xs: 0.25, sm: 0.75 },
                borderLeft: "1px solid var(--ip-border, #d7dee8)", flexShrink: 0, display: "flex", alignItems: "center",
              }}>
                <CustomerChangeHistoryAction customerId={customerId} customerName={customer.RAZAO} iconOnly />
                <CustomerReleaseLink customerId={customerId} iconOnly />
              </Box>
            )}
          </Stack>

          {(canEdit || onRequestEdit) && !isSystemCustomer && !access && (
            <Alert severity="warning" action={<Button onClick={() => void loadDetail()}>Recarregar</Button>}>
              Não foi possível confirmar suas permissões. A ficha está disponível para consulta.
            </Alert>
          )}
          {canEditModal && access?.mode === "NULOS" && (
            <Alert severity="info" sx={{ py: 0 }}>Você pode preencher apenas os campos vazios do cliente.</Alert>
          )}

            <Box
              role="tabpanel"
              id={`${tabId}-panel-${currentTab}`}
              aria-labelledby={`${tabId}-tab-${currentTab}`}
              className={tabClassName}
              sx={tabContentSx}
            >
              <Box sx={tabCardSx}>
                {isModal && currentTab !== "phones" && (
                  <Typography component="h3" fontWeight={700} sx={{ mb: 2 }}>
                    {currentTab === "main" ? "Dados do cliente" : tabs.find((item) => item.value === currentTab)?.label}
                  </Typography>
                )}
                {renderCurrentTab(currentTab)}
                {registrationVisited && showRegistration && customer?.CODIGO === customerId && (
                  <Box hidden={!registrationActive} sx={{ mt: 2 }}>
                    <Suspense fallback={<CircularProgress aria-label="Carregando classificação" />}>
                      <CustomerCrmEditor
                        key={`${instance}:${admin.CODIGO}:${customerId}`}
                        instance={instance} userId={admin.CODIGO} token={token} customerId={customerId}
                        embedded={{ supplement: true, active: registrationActive,
                          canEdit: canEditModal && canEditRegistration,
                          closeRequestRef: isModal ? requestRegistrationClose : undefined,
                          onClose: isModal ? onClose : undefined, refreshVersion: registrationRefresh,
                          onChange: () => { void loadDetail(true); onCustomerChange?.(); },
                        }}
                      />
                    </Suspense>
                  </Box>
                )}
              </Box>
            </Box>
        </>
      )}

    </Box>
  );
}
