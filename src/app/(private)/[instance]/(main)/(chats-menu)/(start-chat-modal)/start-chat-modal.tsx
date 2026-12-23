import CustomerBusinessFiltersPanel from "@/lib/components/customer-business-filters";
import CustomerWhatsappContacts from "@/lib/components/customer-whatsapp-contacts";
import { canOpenRecord } from "@/lib/components/record-link";
import SendTemplateModal, { type SendTemplateData } from "@/lib/components/send-template-modal";
import { TRANSFER_REASON_KEY } from "@/lib/components/transfer-reason";
import useCustomerBusinessFilterOptions from "@/lib/hooks/use-customer-business-filter-options";
import type {
  ChatTransferTarget,
  Customer,
  StartChatDestination,
  WppContact,
  WppContactWithCustomer,
} from "@/lib/sdk-local";
import walletsService from "@/lib/services/wallets.service";
import {
  countCustomerBusinessFilters,
  createEmptyCustomerBusinessFilters,
  type CustomerBusinessFilters,
} from "@/lib/types/customer-business-filters";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon } from "@/lib/ui-system/icons";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import { PilotDesignProvider } from "@/lib/ui-system/provider";
import { runConversationBatch, type BatchResult } from "@/lib/utils/conversation-batch";
import {
  Alert,
  Box,
  Checkbox,
  Chip,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Popover,
  Skeleton,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { type ChangeEventHandler, useContext, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { useAuthContext } from "@/app/auth-context";
import { WhatsappContext } from "../../../whatsapp-context";
import { ContactEditor } from "../../(chat)/(actions)/edit-contact-modal";
import useChatActionScope from "../../(chat)/(actions)/use-chat-action-scope";
import StartChatModalItem from "./start-chat-modal-item";
import { StartChatCardSettings, useStartChatCardSettings } from "./start-chat-card-settings";
import { useStartChatSummaries } from "./use-start-chat-summaries";
import StartChatTransferReview from "./start-chat-transfer-review";
import styles from "./start-chat-modal.module.css";

const SALES_STAGES = [
  {
    key: "repurchase",
    label: "Na recompra",
    help: "Previsão de recompra até os próximos 7 dias, incluindo atrasos",
  },
  {
    key: "inactive_90d",
    label: "Sem comprar há 90 dias",
    help: "Última compra válida há pelo menos 90 dias",
  },
  {
    key: "first_purchase",
    label: "Primeira venda",
    help: "Clientes ativos sem compra válida registrada",
  },
] as const;
type SalesStage = (typeof SALES_STAGES)[number]["key"];

interface BatchContact {
  contact: WppContactWithCustomer;
  transferChatId: number | null;
}

interface ConversationBatch {
  items: BatchContact[];
  destination: StartChatDestination;
  transferTarget: ChatTransferTarget;
  reason?: string;
  destinationLabel: string;
}

function filtersWithPresets(
  filters: CustomerBusinessFilters,
  mineOnly: boolean,
  purchasePresetApplied: boolean,
) {
  return {
    ...filters,
    ...(mineOnly ? { loyaltyOperatorIds: [] } : {}),
    ...(purchasePresetApplied
      ? { purchaseStatus: "" as const, purchaseFrom: "", purchaseTo: "" }
      : {}),
  };
}

function getSearchValue(value: string, key: string) {
  switch (key) {
    case "nome":
      return value.toLocaleLowerCase().trim().replace(/\s+/g, " ");
    case "telefone":
    case "cpf-cnpj":
      return value.replace(/\D/g, "");
    case "razao-social":
      return value.toLocaleLowerCase();
    case "codigo":
    case "codigo-erp":
      return value.trim();
    default:
      return "";
  }
}

function toContactFilters(filters: CustomerBusinessFilters) {
  return {
    ...(filters.purchaseStatus ? { purchaseStatus: filters.purchaseStatus } : {}),
    ...(filters.purchaseStatus !== "without_purchases" && filters.purchaseFrom
      ? { purchaseFrom: filters.purchaseFrom }
      : {}),
    ...(filters.purchaseStatus !== "without_purchases" && filters.purchaseTo
      ? { purchaseTo: filters.purchaseTo }
      : {}),
    ...(filters.campaignIds.length ? { campaignIds: filters.campaignIds } : {}),
    ...(filters.segmentIds.length ? { segmentIds: filters.segmentIds } : {}),
    ...(filters.registeredFrom ? { registeredFrom: filters.registeredFrom } : {}),
    ...(filters.registeredTo ? { registeredTo: filters.registeredTo } : {}),
    ...(filters.loyaltyOperatorIds.length
      ? { loyaltyOperatorIds: filters.loyaltyOperatorIds }
      : {}),
  };
}

export type StartChatTarget =
  | { contactId: number; name: string }
  | { customerId: number; name: string; phone?: string | null };

interface StartChatModalProps {
  onClose: () => void;
  onStarted?: (chatId: number) => void;
  target?: StartChatTarget;
}

export default function StartChatModal(props: StartChatModalProps) {
  const { target } = props;
  const key = target
    ? "contactId" in target
      ? `contact-${target.contactId}`
      : `customer-${target.customerId}`
    : "browse";
  return <ScopedStartChatModal key={key} {...props} />;
}

function ScopedStartChatModal({ onClose, onStarted, target }: StartChatModalProps) {
  const {
    parameters,
    wppApi,
    startChatByContactId,
    transferAttendance,
    getChats,
    updateChatContact,
    refreshParameters,
  } = useContext(WhatsappContext);
  const { instance, user, impersonating } = useAuthContext();
  const scope = useChatActionScope();
  const directed = Boolean(target);
  const contactId = target && "contactId" in target ? target.contactId : null;
  const customerTarget = target && "customerId" in target ? target : null;
  const targetCustomerId = customerTarget?.customerId ?? null;
  const userId = user?.CODIGO;
  const canStartInSupervision = user?.NIVEL === "ADMIN";
  const canFilterPurchases = canStartInSupervision || user?.VISUALIZA_COMPRAS === "SIM";
  const [mineOnly, setMineOnly] = useState(false);
  const [selectedStage, setSelectedStage] = useState<SalesStage | null>(null);
  const salesStage = canFilterPurchases ? selectedStage : null;
  const [searchFailed, setSearchFailed] = useState(false);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [wallets, setWallets] = useState<Awaited<ReturnType<typeof walletsService.getMyWallets>>>(
    [],
  );
  const [walletLoadFailed, setWalletLoadFailed] = useState(false);
  const [destinationKey, setDestinationKey] = useState<string>();
  const [templateStart, setTemplateStart] = useState<{
    contact: WppContactWithCustomer;
    destination: StartChatDestination;
    label: string;
  } | null>(null);
  const [startingContactId, setStartingContactId] = useState<number | null>(null);
  const startInProgress = useRef(false);
  const transferInProgress = useRef(false);
  const batchInProgress = useRef(false);
  const [selection, setSelection] = useState(new Map<number, BatchContact>());
  const [templateBatch, setTemplateBatch] = useState<ConversationBatch | null>(null);
  const [batchProgress, setBatchProgress] = useState<{ completed: number; total: number } | null>(
    null,
  );
  const [batchResult, setBatchResult] = useState<BatchResult | null>(null);
  const [review, setReview] = useState<{ batch: ConversationBatch; single: boolean } | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [transferringChatId, setTransferringChatId] = useState<number | null>(null);
  const { options: businessFilterOptions, loading: loadingBusinessFilterOptions } =
    useCustomerBusinessFilterOptions({ enabled: !directed });
  const [canTransfer, setCanTransfer] = useState(false);
  const [contacts, setContacts] = useState<WppContactWithCustomer[]>([]);
  const [editingContact, setEditingContact] = useState<WppContactWithCustomer | null>(null);
  const canEditContacts =
    !impersonating && canOpenRecord("whatsapp-contact", user?.NIVEL, parameters);
  const [searchTerm, setSearchTerm] = useState("");
  const [appliedSearchTerm, setAppliedSearchTerm] = useState("");
  const [searchField, setSearchField] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("startChatModalFilterType") || "codigo-erp";
    }
    return "codigo-erp";
  });
  const [businessFilters, setBusinessFilters] = useState(createEmptyCustomerBusinessFilters);
  const [appliedBusinessFilters, setAppliedBusinessFilters] = useState(
    createEmptyCustomerBusinessFilters,
  );
  const [filtersAnchor, setFiltersAnchor] = useState<HTMLButtonElement | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [loading, setLoading] = useState(directed);
  const resultsArea = useRef<HTMLDivElement>(null);
  const cardSettings = useStartChatCardSettings();
  const summaries = useStartChatSummaries(
    contacts,
    cardSettings.model,
    directed,
    scope.valid && !loading && !cardSettings.loading,
  );

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    walletsService
      .getMyWallets(controller.signal)
      .then((availableWallets) => {
        if (!controller.signal.aborted) setWallets(availableWallets);
      })
      .catch(() => {
        if (!controller.signal.aborted) setWalletLoadFailed(true);
      });
    return () => controller.abort();
  }, [instance, userId]);

  useEffect(() => {
    if (!wppApi.current || !scope.valid) return;

    const controller = new AbortController();
    setLoading(true);
    setSearchFailed(false);
    const params: NonNullable<Parameters<typeof wppApi.current.getContactsWithCustomer>[0]> = {
      page,
      perPage: 10,
      ...toContactFilters(filtersWithPresets(appliedBusinessFilters, mineOnly, !!salesStage)),
      ...(mineOnly ? { mineOnly: true } : {}),
      ...(salesStage ? { salesStage } : {}),
    };
    const sanitizedTerm = getSearchValue(appliedSearchTerm, searchField);

    if (sanitizedTerm) {
      if (searchField === "nome") params.name = sanitizedTerm;
      if (searchField === "telefone") params.phone = sanitizedTerm;
      if (searchField === "codigo") params.customerId = Number(sanitizedTerm) || undefined;
      if (searchField === "codigo-erp") params.customerErp = sanitizedTerm;
      if (searchField === "cpf-cnpj") params.customerCnpj = sanitizedTerm;
      if (searchField === "razao-social") params.customerName = sanitizedTerm;
    }

    const query =
      contactId !== null
        ? { id: contactId, monitor: true, page: 1, perPage: 1 }
        : targetCustomerId !== null
          ? { customerId: targetCustomerId, monitor: true, page, perPage: 10 }
          : params;
    wppApi.current
      .getContactsWithCustomer(query, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        const entries = Array.isArray(response.data) ? response.data : [];
        const visible = directed
          ? entries.filter(
              (contact) =>
                contact.instance === instance &&
                !contact.isDeleted &&
                !contact.whatsappId?.endsWith("@g.us") &&
                (contactId !== null
                  ? contact.id === contactId
                  : contact.customerId === targetCustomerId),
            )
          : entries;
        setCanTransfer(response.canTransfer === true);
        setContacts(visible);
        setTotalPages(Math.max(1, Number(response.pagination?.totalPages) || 1));
        setTotalResults(
          contactId !== null ? visible.length : Number(response.pagination?.total) || 0,
        );
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error("Erro ao buscar contatos:", error);
        setSearchFailed(true);
        setContacts([]);
        setTotalPages(1);
        setTotalResults(0);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [
    appliedBusinessFilters,
    appliedSearchTerm,
    contactId,
    directed,
    instance,
    mineOnly,
    page,
    salesStage,
    scope.valid,
    searchAttempt,
    searchField,
    targetCustomerId,
    wppApi,
  ]);

  const handleChangeTerm: ChangeEventHandler<HTMLInputElement | HTMLTextAreaElement> = (event) => {
    setSearchTerm(event.target.value);
  };

  const handleChangeField: ChangeEventHandler<HTMLInputElement | HTMLTextAreaElement> = (event) => {
    const value = event.target.value;
    setSearchField(value);
    setSearchTerm("");
    setAppliedSearchTerm("");
    setPage(1);
    if (typeof window !== "undefined") localStorage.setItem("startChatModalFilterType", value);
  };

  const handleSearch = () => {
    setAppliedSearchTerm(searchTerm);
    setAppliedBusinessFilters({ ...businessFilters });
    setPage(1);
  };

  const handleClearBusinessFilters = () => {
    const empty = createEmptyCustomerBusinessFilters();
    setBusinessFilters(empty);
    setAppliedBusinessFilters(createEmptyCustomerBusinessFilters());
    setPage(1);
  };

  useEffect(() => {
    resultsArea.current?.scrollTo({ top: 0 });
  }, [appliedBusinessFilters, appliedSearchTerm, page, searchField]);

  const defaultDestination =
    canStartInSupervision && parameters["start_chats_as_admin"] === "true" ? "supervision" : "self";
  const selectedDestination = destinationKey ?? defaultDestination;
  const selectedWallet = wallets.find(({ id }) => String(id) === selectedDestination);
  const destination: StartChatDestination = selectedWallet
    ? { type: "wallet", walletId: selectedWallet.id }
    : selectedDestination === "supervision" && canStartInSupervision
      ? { type: "supervision" }
      : { type: "self" };
  const destinationLabel = selectedWallet
    ? `Carteira · ${selectedWallet.name}`
    : destination.type === "supervision"
      ? "Supervisão do setor"
      : "Para mim";
  const transferDestinationName = selectedWallet
    ? `a carteira ${selectedWallet.name}`
    : destination.type === "supervision"
      ? "a supervisão do setor"
      : null;
  const allowTransfer = canTransfer && Boolean(userId && userId > 0);
  useEffect(() => {
    if (allowTransfer) void refreshParameters?.().catch(() => {});
  }, [allowTransfer, refreshParameters]);
  const selected = [...selection.values()];
  const startCount = selected.filter(({ transferChatId }) => transferChatId === null).length;
  const transferCount = selected.length - startCount;
  const reasonMode = parameters[TRANSFER_REASON_KEY];
  const requestReason = reasonMode === "optional" || reasonMode === "required";
  const batchBlocked =
    (transferCount > 0 && !allowTransfer) ||
    (destination.type === "wallet" && selected.some(({ contact }) => contact.isOnlyAdmin));
  const busy = batchProgress !== null || startingContactId !== null || transferringChatId !== null;
  const progressLabel = batchProgress
    ? `Processando atendimentos · ${batchProgress.completed} de ${batchProgress.total}`
    : undefined;
  const batchAction =
    startCount && transferCount
      ? "Iniciar e transferir selecionados"
      : startCount
        ? "Iniciar selecionados"
        : "Transferir selecionados";

  const transferTargetFor = (actorId: number): ChatTransferTarget =>
    destination.type === "wallet"
      ? { walletId: destination.walletId }
      : destination.type === "supervision"
        ? -1
        : actorId;

  const captureBatch = (items: BatchContact[], actorId: number): ConversationBatch => ({
    items,
    destination,
    destinationLabel,
    transferTarget: transferTargetFor(actorId),
  });

  const openReview = (batch: ConversationBatch, single: boolean) => {
    returnFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setReview({ batch, single });
  };

  const cancelReview = () => {
    setReview(null);
    const trigger = returnFocus.current;
    requestAnimationFrame(() => {
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    });
  };

  const transferSingle = async (batch: ConversationBatch) => {
    const { transferChatId: chatId, contact } = batch.items[0];
    if (chatId === null) return;
    if (
      !allowTransfer ||
      !userId ||
      !scope.isActive() ||
      transferInProgress.current ||
      startInProgress.current ||
      batchInProgress.current
    )
      return;
    if (batch.destination.type === "wallet" && contact.isOnlyAdmin) {
      toast.error("Este contato é restrito à supervisão.");
      return;
    }
    transferInProgress.current = true;
    setTransferringChatId(chatId);
    try {
      await transferAttendance(chatId, batch.transferTarget, undefined, batch.reason);
      if (!scope.isActive()) return;
      toast.success(
        `Atendimento transferido para ${batch.destination.type === "self" ? "você" : batch.destinationLabel}.`,
      );
      onClose();
    } catch (error) {
      if (scope.isActive())
        toast.error(
          error instanceof Error ? error.message : "Não foi possível confirmar a transferência.",
        );
    } finally {
      transferInProgress.current = false;
      if (scope.isActive()) setTransferringChatId(null);
    }
  };

  const handleTransfer = (chatId: number, contact: WppContactWithCustomer) => {
    if (!allowTransfer || !userId || !scope.isActive() || busy) return;
    const batch = captureBatch([{ contact, transferChatId: chatId }], userId);
    if (requestReason) openReview(batch, true);
    else void transferSingle(batch);
  };

  const handleStart = async (
    contactId: number,
    target: StartChatDestination,
    template?: SendTemplateData,
    wait = false,
  ) => {
    if (
      !scope.isActive() ||
      startInProgress.current ||
      transferInProgress.current ||
      batchInProgress.current
    )
      return;
    startInProgress.current = true;
    setStartingContactId(contactId);
    try {
      if (wait && template) {
        await wppApi.current.sendTemplateAndWait(contactId, template, directed);
        if (scope.isActive()) {
          toast.success("Template enviado. Aguardando resposta do cliente.");
          onClose();
        }
        return;
      }
      const { id } = await startChatByContactId(contactId, template, target, !directed, directed);
      if (scope.isActive()) {
        onStarted?.(id);
        onClose();
      }
    } catch (error) {
      if (scope.isActive()) {
        toast.error(
          error instanceof Error ? error.message : "Não foi possível iniciar o atendimento.",
        );
        if (directed) {
          setTemplateStart(null);
          setSearchAttempt((attempt) => attempt + 1);
        }
      }
    } finally {
      startInProgress.current = false;
      if (scope.isActive()) setStartingContactId(null);
    }
  };

  const handleSelectContact = (contact: WppContactWithCustomer) => {
    if (
      !scope.isActive() ||
      startInProgress.current ||
      transferInProgress.current ||
      batchInProgress.current
    )
      return;
    if (destination.type === "wallet" && contact.isOnlyAdmin) {
      toast.error("Este contato é restrito à supervisão.");
    } else if (parameters["is_official"] === "true") {
      setTemplateStart({ contact, destination, label: destinationLabel });
    } else {
      void handleStart(contact.id, destination);
    }
  };

  const toggleSelection = (item: BatchContact) => {
    setSelection((current) => {
      const next = new Map(current);
      if (next.has(item.contact.id)) next.delete(item.contact.id);
      else next.set(item.contact.id, item);
      return next;
    });
  };

  const selectionItem = (contact: WppContactWithCustomer) => {
    const transferChatId = allowTransfer ? (contact.activeChatId ?? null) : null;
    const hasActiveChat = Boolean(
      contact.hasActiveChat || contact.activeChatId || contact.chatingWith,
    );
    const selectable =
      (transferChatId !== null || !hasActiveChat) &&
      !(destination.type === "wallet" && contact.isOnlyAdmin);
    return { contact, transferChatId, hasActiveChat, selectable };
  };
  const selectablePage = contacts.map(selectionItem).filter((item) => item.selectable);
  const checkedOnPage = selectablePage.filter(({ contact }) => selection.has(contact.id)).length;
  const togglePage = (checked: boolean) => {
    setSelection((current) => {
      const next = new Map(current);
      for (const { contact, transferChatId } of selectablePage) {
        if (checked) next.set(contact.id, { contact, transferChatId });
        else next.delete(contact.id);
      }
      return next;
    });
  };

  const handleContactSaved = (updated: WppContact, newCustomer?: Customer) => {
    if (!scope.isActive()) return;
    const customerId = updated.customerId ?? null;
    const linkedCustomer = newCustomer?.CODIGO === customerId ? newCustomer : undefined;
    const update = (contact: WppContactWithCustomer) => ({
      ...contact,
      name: updated.name,
      customerId,
      customer: linkedCustomer ?? (customerId === contact.customerId ? contact.customer : null),
    });

    updateChatContact(updated.id, updated.name, linkedCustomer);
    setContacts((current) =>
      current.map((contact) => (contact.id === updated.id ? update(contact) : contact)),
    );
    setSelection((current) => {
      const selectedContact = current.get(updated.id);
      if (!selectedContact) return current;
      return new Map(current).set(updated.id, {
        ...selectedContact,
        contact: update(selectedContact.contact),
      });
    });
    setEditingContact(null);
    setSearchAttempt((attempt) => attempt + 1);
  };

  const runBatch = async (batch: ConversationBatch, templates?: SendTemplateData[], wait = false) => {
    if (
      !scope.isActive() ||
      batchInProgress.current ||
      startInProgress.current ||
      transferInProgress.current
    )
      return;
    batchInProgress.current = true;
    setBatchResult(null);
    setBatchProgress({ completed: 0, total: batch.items.length });
    try {
      const result = await runConversationBatch(batch.items, templates, wait, {
        isActive: scope.isActive,
        transfer: (id) => transferAttendance(id, batch.transferTarget, undefined, batch.reason),
        start: (id, template) => startChatByContactId(id, template, batch.destination, false),
        sendAndWait: (id, template) => wppApi.current.sendTemplateAndWait(id, template),
        progress: (completed) => setBatchProgress({ completed, total: batch.items.length }),
      });
      if (scope.isActive()) setBatchResult(result);
    } finally {
      batchInProgress.current = false;
      if (scope.isActive()) {
        setSelection(new Map());
        setBatchProgress(null);
        setTemplateBatch(null);
        setSearchAttempt((attempt) => attempt + 1);
        getChats();
        resultsArea.current?.scrollTo({ top: 0 });
      }
    }
  };

  const needsTemplate = (batch: ConversationBatch) =>
    parameters["is_official"] === "true" &&
    batch.items.some(({ transferChatId }) => transferChatId === null);

  const continueBatch = (batch: ConversationBatch) => {
    if (needsTemplate(batch)) setTemplateBatch(batch);
    else void runBatch(batch);
  };

  const handleBatch = () => {
    if (!userId || !scope.isActive() || busy || !selected.length || batchBlocked) return;
    const batch = captureBatch(selected, userId);
    if (transferCount && requestReason) openReview(batch, false);
    else continueBatch(batch);
  };

  const confirmReview = (reason?: string) => {
    if (
      !review ||
      !allowTransfer ||
      !scope.isActive() ||
      busy ||
      (reasonMode === "required" && !reason)
    )
      return;
    const batch = { ...review.batch, reason: requestReason ? reason : undefined };
    if (review.single) void transferSingle(batch);
    else if (!batchBlocked) {
      setReview(null);
      continueBatch(batch);
    }
  };

  const activeBusinessFiltersCount = countCustomerBusinessFilters(
    filtersWithPresets(businessFilters, mineOnly, !!salesStage),
  );

  if (!scope.valid) return null;

  if (templateBatch) {
    return (
      <Box
        sx={{ display: "contents" }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            if (!batchInProgress.current) setTemplateBatch(null);
          }
        }}
      >
        <SendTemplateModal
          allowWait
          onClose={() => setTemplateBatch(null)}
          onSendBatch={(templates, wait) => runBatch(templateBatch, templates, wait)}
          sending={batchProgress !== null}
          destinationLabel={templateBatch.destinationLabel}
          progressLabel={progressLabel}
          transferCount={
            templateBatch.items.filter(({ transferChatId }) => transferChatId !== null).length
          }
          recipients={templateBatch.items
            .filter(({ transferChatId }) => transferChatId === null)
            .map(({ contact }) => ({ contact, customer: contact.customer }))}
        />
      </Box>
    );
  }

  if (templateStart) {
    const { contact, destination: target, label } = templateStart;
    return (
      <SendTemplateModal
        allowWait
        onClose={() => setTemplateStart(null)}
        onSendTemplate={(data, wait) => handleStart(contact.id, target, data, wait)}
        sending={startingContactId !== null}
        destinationLabel={label}
        contact={contact}
        customer={contact.customer}
      />
    );
  }

  return (
    <PilotDesignProvider
      className={`ip-crud-dialog ${styles.modal}`}
      style={{ display: "contents" }}
    >
      {review && (
        <StartChatTransferReview
          items={review.batch.items}
          destination={review.batch.destinationLabel}
          mode={reasonMode}
          busy={busy}
          blocked={!allowTransfer || (!review.single && batchBlocked)}
          needsTemplate={needsTemplate(review.batch)}
          onBack={cancelReview}
          onConfirm={confirmReview}
        />
      )}
      <Box
        role="dialog"
        aria-modal="true"
        aria-labelledby="start-chat-heading"
        onKeyDown={(event) => {
          if (busy && event.key === "Escape") event.stopPropagation();
        }}
        sx={{
          display: review ? "none" : "flex",
          flexDirection: "column",
          overflow: "hidden",
          width: "min(54rem, calc(100vw - 24px))",
          maxHeight: "min(48rem, calc(100dvh - 24px))",
          bgcolor: "var(--ip-surface-raised)",
          color: "text.primary",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: "var(--ip-panel-radius)",
          boxShadow: "var(--ip-shadow-overlay)",
        }}
      >
        <DialogTitle
          component="header"
          sx={{ display: "flex", alignItems: "center", gap: 1, px: { xs: 1.5, sm: 2.5 }, py: 1 }}
        >
          <span className={styles.mark}>
            <UiIcon name="conversations" scale="toolbar" />
          </span>
          <Typography component="h1" variant="h2" id="start-chat-heading" sx={{ flex: 1 }}>
            Iniciar Conversa
          </Typography>
          <OperationalIconButton
            label="Fechar início de conversa"
            onClick={onClose}
            disabled={busy}
          >
            <UiIcon name="close" scale="toolbar" />
          </OperationalIconButton>
        </DialogTitle>

        <DialogContent
          ref={resultsArea}
          dividers
          sx={{
            minHeight: 0,
            px: { xs: 1.5, sm: 2.5 },
            pt: 0,
            pb: 1.5,
            bgcolor: "var(--ip-surface-muted)",
          }}
        >
          <div className={styles.toolbar}>
            <div className={styles.searchRow}>
              {target ? (
                <Typography component="h2" variant="body1" fontWeight={600}>
                  {target.name}
                </Typography>
              ) : (
                <Box
                  component="form"
                  aria-label="Busca de contatos"
                  onSubmit={(event) => {
                    event.preventDefault();
                    handleSearch();
                  }}
                  sx={{
                    display: "grid",
                    alignItems: "center",
                    gap: 1,
                    minWidth: 0,
                    gridTemplateColumns: "minmax(0, 1fr) auto",
                    "@media (min-width: 520px)": {
                      gridTemplateColumns: "minmax(0, 1fr) auto auto",
                    },
                  }}
                >
                  <TextField
                    id="start-chat-search"
                    size="small"
                    label="Buscar contato"
                    value={searchTerm}
                    onChange={handleChangeTerm}
                    sx={{
                      gridColumn: "1 / -1",
                      "@media (min-width: 520px)": { gridColumn: "auto" },
                    }}
                    slotProps={{ htmlInput: { enterKeyHint: "search" } }}
                  />
                  <TextField
                    select
                    id="start-chat-search-field"
                    size="small"
                    label="Filtrar por"
                    value={searchField}
                    onChange={handleChangeField}
                    sx={{ "@media (min-width: 520px)": { minWidth: 142 } }}
                  >
                    <MenuItem value="nome">Nome</MenuItem>
                    <MenuItem value="telefone">Telefone</MenuItem>
                    <MenuItem value="codigo">Código InPulse</MenuItem>
                    <MenuItem value="codigo-erp">Código ERP</MenuItem>
                    <MenuItem value="cpf-cnpj">CPF/CNPJ</MenuItem>
                    <MenuItem value="razao-social">Razão Social</MenuItem>
                  </TextField>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                    <OperationalIconButton
                      type="button"
                      label="Filtros CRM"
                      tooltip={
                        activeBusinessFiltersCount
                          ? `Filtros CRM (${activeBusinessFiltersCount})`
                          : undefined
                      }
                      tone="edit"
                      aria-description={
                        activeBusinessFiltersCount
                          ? `Filtros selecionados: ${activeBusinessFiltersCount}`
                          : undefined
                      }
                      aria-haspopup="dialog"
                      aria-expanded={Boolean(filtersAnchor)}
                      aria-controls={filtersAnchor ? "start-chat-crm-filters" : undefined}
                      onClick={(event) => setFiltersAnchor(event.currentTarget)}
                    >
                      <ActionIcon name="funnel-simple" scale="toolbar" />
                    </OperationalIconButton>
                    <OperationalIconButton
                      label="Pesquisar"
                      type="submit"
                      tone="info"
                      disabled={loading}
                    >
                      <ActionIcon name="magnifying-glass" scale="toolbar" />
                    </OperationalIconButton>
                  </Box>
                </Box>
              )}
              {(!directed || contacts.length > 0) &&
                (canStartInSupervision || wallets.length > 0) && (
                  <TextField
                    select
                    id="start-chat-destination"
                    label="Destino do atendimento"
                    size="small"
                    value={selectedWallet ? String(selectedWallet.id) : destination.type}
                    onChange={(event) => setDestinationKey(event.target.value)}
                    disabled={busy}
                    sx={{ minWidth: 0, width: "100%" }}
                  >
                    <MenuItem value="self">Para mim</MenuItem>
                    {canStartInSupervision && (
                      <MenuItem value="supervision">Supervisão do setor</MenuItem>
                    )}
                    {wallets.map(({ id, name }) => (
                      <MenuItem key={id} value={String(id)}>
                        Carteira · {name}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
            </div>
            {!directed && (
              <Box
                role="group"
                aria-label="Filtros de venda"
                sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.75, mt: 1.5 }}
              >
                <Chip
                  size="small"
                  label="Meus fidelizados"
                  aria-pressed={mineOnly}
                  color={mineOnly ? "primary" : "default"}
                  variant={mineOnly ? "filled" : "outlined"}
                  onClick={() => {
                    setMineOnly((current) => !current);
                    setPage(1);
                  }}
                />
                {canFilterPurchases &&
                  SALES_STAGES.map(({ key, label, help }) => (
                    <Tooltip key={key} title={help} describeChild>
                      <Chip
                        label={label}
                        size="small"
                        aria-pressed={salesStage === key}
                        color={salesStage === key ? "primary" : "default"}
                        variant={salesStage === key ? "filled" : "outlined"}
                        onClick={() => {
                          setSelectedStage((current) => (current === key ? null : key));
                          setPage(1);
                        }}
                      />
                    </Tooltip>
                  ))}
                {(mineOnly || salesStage) && (
                  <OperationalIconButton
                    label="Limpar filtros rápidos"
                    onClick={() => {
                      setMineOnly(false);
                      setSelectedStage(null);
                      setPage(1);
                    }}
                  >
                    <UiIcon name="clear" />
                  </OperationalIconButton>
                )}
              </Box>
            )}
            {walletLoadFailed && (
              <Typography role="status" variant="body2" color="error">
                Não foi possível carregar suas carteiras.
              </Typography>
            )}
          </div>
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, my: 1.25 }}>
            {!directed && selectablePage.length > 0 && !loading && (
              <Checkbox
                size="small"
                disabled={busy}
                checked={checkedOnPage === selectablePage.length}
                indeterminate={checkedOnPage > 0 && checkedOnPage < selectablePage.length}
                slotProps={{
                  input: { "aria-label": "Selecionar todos os contatos disponíveis nesta página" },
                }}
                onChange={(_, checked) => togglePage(checked)}
                sx={{ p: 0.5 }}
              />
            )}
            <Typography role="status" variant="body2" color="text.secondary" fontWeight={600}>
              {loading
                ? "Carregando contatos…"
                : searchFailed
                  ? ""
                  : `${totalResults} ${totalResults === 1 ? "resultado" : "resultados"}`}
            </Typography>
            {activeBusinessFiltersCount > 0 && (
              <OperationalIconButton label="Limpar filtros" onClick={handleClearBusinessFilters}>
                <UiIcon name="clear" />
              </OperationalIconButton>
            )}
            {appliedSearchTerm && (
              <Chip
                size="small"
                variant="outlined"
                label={`Busca: ${appliedSearchTerm}`}
                onDelete={() => {
                  setAppliedSearchTerm("");
                  setSearchTerm("");
                  setPage(1);
                }}
              />
            )}
            <Box sx={{ ml: "auto", minWidth: 0, maxWidth: "100%" }}>
              <StartChatCardSettings settings={cardSettings} disabled={busy} />
            </Box>
          </Box>

          {!directed && (
            <Popover
              open={Boolean(filtersAnchor)}
              anchorEl={filtersAnchor}
              onClose={() => setFiltersAnchor(null)}
              anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
              transformOrigin={{ vertical: "top", horizontal: "right" }}
              slotProps={{
                paper: {
                  id: "start-chat-crm-filters",
                  role: "dialog",
                  "aria-labelledby": "start-chat-crm-heading",
                  sx: {
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    width: 620,
                    maxWidth: "calc(100vw - 32px)",
                    maxHeight: "min(32rem, calc(100dvh - 32px))",
                  },
                },
              }}
            >
              <DialogTitle id="start-chat-crm-heading">Filtros CRM</DialogTitle>
              <DialogContent dividers sx={{ minHeight: 0, px: { xs: 1.5, sm: 2.5 }, py: 1.5 }}>
                {loadingBusinessFilterOptions && (
                  <Typography role="status" variant="body2" color="text.secondary" sx={{ pb: 1 }}>
                    Carregando opções…
                  </Typography>
                )}
                <CustomerBusinessFiltersPanel
                  filters={businessFilters}
                  options={businessFilterOptions}
                  onChange={setBusinessFilters}
                  purchasePresetApplied={!!salesStage}
                  loyaltyPresetApplied={mineOnly}
                />
              </DialogContent>
              <DialogActions>
                <OperationalIconButton
                  label="Cancelar"
                  onClick={() => {
                    setBusinessFilters(appliedBusinessFilters);
                    setFiltersAnchor(null);
                  }}
                >
                  <UiIcon name="close" />
                </OperationalIconButton>
                <OperationalIconButton
                  label="Aplicar filtros"
                  tone="success"
                  onClick={() => {
                    handleSearch();
                    setFiltersAnchor(null);
                  }}
                >
                  <UiIcon name="finish" />
                </OperationalIconButton>
              </DialogActions>
            </Popover>
          )}

          {summaries.failed && (
            <Alert
              severity="warning"
              sx={{ mb: 1 }}
              action={
                <OperationalIconButton label="Recarregar dados dos cards" onClick={summaries.retry}>
                  <UiIcon name="refresh" />
                </OperationalIconButton>
              }
            >
              Dados complementares indisponíveis. Você ainda pode usar os contatos.
            </Alert>
          )}
          {batchResult && (
            <Alert
              severity={batchResult.failures.length ? "warning" : "success"}
              onClose={() => setBatchResult(null)}
              sx={{ mb: 1.5 }}
            >
              {batchResult.started} {batchResult.started === 1 ? "iniciado" : "iniciados"} ·{" "}
              {batchResult.transferred}{" "}
              {batchResult.transferred === 1 ? "transferido" : "transferidos"}
              {batchResult.awaiting > 0 && ` · ${batchResult.awaiting} aguardando resposta`}
              {batchResult.preserved > 0 && ` · ${batchResult.preserved} em atendimento, sem envio ou transferência`}
              {!!batchResult.failures.length && (
                <>
                  <Typography variant="body2">
                    Falha ou confirmação pendente em {batchResult.failures.length}{" "}
                    {batchResult.failures.length === 1 ? "contato" : "contatos"}.
                  </Typography>
                  <Box component="ul" sx={{ pl: 2.5, m: 0, maxHeight: 120, overflow: "auto" }}>
                    {batchResult.failures.map(({ id, name, message }) => (
                      <li key={id}>
                        {name} — {message}
                      </li>
                    ))}
                  </Box>
                </>
              )}
            </Alert>
          )}
          {searchFailed && (
            <Alert
              severity="error"
              action={
                <OperationalIconButton
                  label="Tentar novamente"
                  onClick={() => setSearchAttempt((count) => count + 1)}
                >
                  <UiIcon name="refresh" />
                </OperationalIconButton>
              }
            >
              Não foi possível buscar os contatos.
            </Alert>
          )}
          {customerTarget && !loading && !searchFailed && contacts.length === 0 ? (
            <CustomerWhatsappContacts
              customerId={customerTarget.customerId}
              allowEdit={!impersonating}
              monitorScope
              suggestedContact={customerTarget}
              onAdded={() => {
                if (!scope.isActive()) return;
                setPage(1);
                setSearchAttempt((attempt) => attempt + 1);
              }}
            />
          ) : (
            <Box
              component="ul"
              aria-label="Contatos"
              aria-busy={loading}
              sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 1.25, m: 0, p: 0 }}
            >
              {loading ? (
                Array.from({ length: 3 }, (_, index) => (
                  <Box
                    component="li"
                    key={index}
                    aria-hidden="true"
                    sx={{ display: "flex", alignItems: "center", gap: 1.5, p: 1.5 }}
                  >
                    <Skeleton variant="circular" width={36} height={36} />
                    <Box sx={{ flex: 1 }}>
                      <Skeleton width="45%" />
                      <Skeleton width="28%" />
                    </Box>
                  </Box>
                ))
              ) : contacts.length ? (
                contacts.map((contact) => {
                  const { transferChatId, hasActiveChat, selectable } = selectionItem(contact);
                  const editable =
                    canEditContacts &&
                    !contact.isDeleted &&
                    !contact.whatsappId?.endsWith("@g.us") &&
                    (!contact.isOnlyAdmin || canStartInSupervision);
                  return (
                    <StartChatModalItem
                      key={contact.id}
                      cardModel={cardSettings.model}
                      summary={summaries.values?.get(contact.id)}
                      summaryLoading={cardSettings.loading || summaries.loading}
                      contact={{
                        ...contact,
                        customerId: contact.customerId ?? undefined,
                        avatarUrl: contact.avatarUrl ?? undefined,
                      }}
                      customer={contact.customer}
                      chatingWith={contact.chatingWith}
                      hasActiveChat={hasActiveChat}
                      transferChatId={transferChatId}
                      transferringChatId={transferringChatId}
                      startingContactId={startingContactId}
                      transferAction={`Transferir para ${transferDestinationName ?? "mim"}`}
                      batchBusy={batchProgress !== null}
                      showContextActions={!directed}
                      selected={selection.has(contact.id)}
                      selectable={selectable}
                      onToggleSelected={() => toggleSelection({ contact, transferChatId })}
                      onTransfer={(chatId) => void handleTransfer(chatId, contact)}
                      onStart={() => handleSelectContact(contact)}
                      onEdit={!directed && editable ? () => setEditingContact(contact) : undefined}
                      onSelect={onClose}
                    />
                  );
                })
              ) : searchFailed ? null : (
                <li className="ip-crud-state">
                  <UiIcon name="empty" scale="empty" />
                  <Typography variant="body2">Nenhum contato encontrado</Typography>
                </li>
              )}
            </Box>
          )}
        </DialogContent>

        {selection.size > 0 && (
          <Box
            sx={{
              bgcolor: "var(--ip-accent-soft)",
              color: "var(--ip-accent)",
              px: { xs: 1.5, sm: 2.5 },
              py: 0.75,
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Typography variant="body2" role="status" sx={{ flexGrow: 1, fontWeight: 600 }}>
                {progressLabel ??
                  `${selection.size} ${selection.size === 1 ? "selecionado" : "selecionados"} · ${startCount} para iniciar · ${transferCount} para transferir`}
              </Typography>
              <OperationalIconButton
                label="Limpar seleção"
                onClick={() => setSelection(new Map())}
                disabled={busy}
              >
                <UiIcon name="clear" />
              </OperationalIconButton>
              <OperationalIconButton
                label={batchAction}
                className={styles.primary}
                onClick={handleBatch}
                disabled={busy || batchBlocked}
              >
                <UiIcon name={transferCount > 0 ? "transfer" : "conversations"} />
              </OperationalIconButton>
            </Box>
            {batchBlocked && (
              <Typography variant="body2" color="error">
                Revise a seleção. Há contatos que não podem ser transferidos ou encaminhados ao
                destino escolhido.
              </Typography>
            )}
          </Box>
        )}
        {(!directed || totalPages > 1) && (
          <DialogActions
            disableSpacing
            sx={{ justifyContent: "space-between", px: { xs: 1.5, sm: 2.5 }, py: 1 }}
          >
            <OperationalIconButton
              label="Anterior"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page === 1 || loading || busy}
            >
              <UiIcon name="back" />
            </OperationalIconButton>
            <Typography variant="body2" color="text.secondary">
              Página {page} de {totalPages}
            </Typography>
            <OperationalIconButton
              label="Próxima"
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={page >= totalPages || loading || busy}
            >
              <UiIcon name="back" style={{ transform: "rotate(180deg)" }} />
            </OperationalIconButton>
          </DialogActions>
        )}
      </Box>
      {editingContact && canEditContacts && (
        <ContactEditor
          contact={{
            ...editingContact,
            customerId: editingContact.customerId ?? undefined,
            avatarUrl: editingContact.avatarUrl ?? undefined,
          }}
          customer={editingContact.customer}
          dialog
          onClose={() => setEditingContact(null)}
          onSaved={handleContactSaved}
        />
      )}
    </PilotDesignProvider>
  );
}
