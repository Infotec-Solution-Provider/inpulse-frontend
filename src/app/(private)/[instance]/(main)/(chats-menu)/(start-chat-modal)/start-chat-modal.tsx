import CustomerBusinessFiltersPanel from "@/lib/components/customer-business-filters";
import CustomerWhatsappContacts from "@/lib/components/customer-whatsapp-contacts";
import { canOpenRecord } from "@/lib/components/record-link";
import SendTemplateModal, { type SendTemplateData } from "@/lib/components/send-template-modal";
import { TRANSFER_REASON_KEY, TransferReasonField } from "@/lib/components/transfer-reason";
import useCustomerBusinessFilterOptions from "@/lib/hooks/use-customer-business-filter-options";
import type { ChatTransferTarget, Customer, StartChatDestination, WppContact, WppContactWithCustomer } from "@/lib/sdk-local";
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
import {
  Alert,
  Box,
  Button,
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

const SALES_STAGES = [
  { key: "repurchase", label: "Na recompra", help: "Previsão de recompra até os próximos 7 dias, incluindo atrasos" },
  { key: "inactive_90d", label: "Sem comprar há 90 dias", help: "Última compra válida há pelo menos 90 dias" },
  { key: "first_purchase", label: "Primeira venda", help: "Clientes ativos sem compra válida registrada" },
] as const;
type SalesStage = typeof SALES_STAGES[number]["key"];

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

function filtersWithPresets(filters: CustomerBusinessFilters, mineOnly: boolean, purchasePresetApplied: boolean) {
  return {
    ...filters,
    ...(mineOnly ? { loyaltyOperatorIds: [] } : {}),
    ...(purchasePresetApplied ? { purchaseStatus: "" as const, purchaseFrom: "", purchaseTo: "" } : {}),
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
  const key = target ? ("contactId" in target ? `contact-${target.contactId}` : `customer-${target.customerId}`) : "browse";
  return <ScopedStartChatModal key={key} {...props} />;
}

function ScopedStartChatModal({ onClose, onStarted, target }: StartChatModalProps) {
  const { parameters, wppApi, startChatByContactId, transferAttendance, getChats, updateChatContact, refreshParameters } = useContext(WhatsappContext);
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
  const [wallets, setWallets] = useState<Awaited<ReturnType<typeof walletsService.getMyWallets>>>([]);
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
  const [batchProgress, setBatchProgress] = useState<{ completed: number; total: number } | null>(null);
  const [batchResult, setBatchResult] = useState<{
    started: number;
    transferred: number;
    failures: { id: number; name: string; message: string }[];
  } | null>(null);
  const [reason, setReason] = useState("");
  const [transferringChatId, setTransferringChatId] = useState<number | null>(null);
  const { options: businessFilterOptions, loading: loadingBusinessFilterOptions } =
    useCustomerBusinessFilterOptions({ enabled: !directed });
  const [canTransfer, setCanTransfer] = useState(false);
  const [contacts, setContacts] = useState<WppContactWithCustomer[]>([]);
  const [editingContact, setEditingContact] = useState<WppContactWithCustomer | null>(null);
  const canEditContacts = !impersonating && canOpenRecord("whatsapp-contact", user?.NIVEL, parameters);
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

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    walletsService.getMyWallets(controller.signal).then((availableWallets) => {
      if (!controller.signal.aborted) setWallets(availableWallets);
    }).catch(() => {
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

    const query = contactId !== null ? { id: contactId, monitor: true, page: 1, perPage: 1 } :
      targetCustomerId !== null ? { customerId: targetCustomerId, monitor: true, page, perPage: 10 } : params;
    wppApi.current.getContactsWithCustomer(query, controller.signal).then((response) => {
        if (controller.signal.aborted) return;
        const entries = Array.isArray(response.data) ? response.data : [];
        const visible = directed
          ? entries.filter((contact) =>
              contact.instance === instance &&
              !contact.isDeleted &&
              !contact.whatsappId?.endsWith("@g.us") &&
              (contactId !== null ? contact.id === contactId : contact.customerId === targetCustomerId),
            )
          : entries;
        setCanTransfer(response.canTransfer === true);
        setContacts(visible);
        setTotalPages(Math.max(1, Number(response.pagination?.totalPages) || 1));
        setTotalResults(contactId !== null ? visible.length : Number(response.pagination?.total) || 0);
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
  }, [appliedBusinessFilters, appliedSearchTerm, contactId, directed, instance, mineOnly, page, salesStage, scope.valid, searchAttempt, searchField, targetCustomerId, wppApi]);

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

  const defaultDestination = canStartInSupervision && parameters["start_chats_as_admin"] === "true" ? "supervision" : "self";
  const selectedDestination = destinationKey ?? defaultDestination;
  const selectedWallet = wallets.find(({ id }) => String(id) === selectedDestination);
  const destination: StartChatDestination = selectedWallet
    ? { type: "wallet", walletId: selectedWallet.id }
    : selectedDestination === "supervision" && canStartInSupervision ? { type: "supervision" } : { type: "self" };
  const destinationLabel = selectedWallet ? `Carteira · ${selectedWallet.name}`
    : destination.type === "supervision" ? "Supervisão do setor" : "Para mim";
  const transferDestinationName = selectedWallet ? `a carteira ${selectedWallet.name}`
    : destination.type === "supervision" ? "a supervisão do setor" : null;
  const allowTransfer = canTransfer && Boolean(userId && userId > 0);
  useEffect(() => {
    if (allowTransfer) void refreshParameters?.().catch(() => {});
  }, [allowTransfer, refreshParameters]);
  const selected = [...selection.values()];
  const startCount = selected.filter(({ transferChatId }) => transferChatId === null).length;
  const transferCount = selected.length - startCount;
  const reasonMode = parameters[TRANSFER_REASON_KEY];
  const needsReason = reasonMode === "required" && !reason.trim();
  const transferReason = reasonMode === "disabled" ? undefined : reason.trim() || undefined;
  const batchBlocked = (transferCount > 0 && !allowTransfer) ||
    (destination.type === "wallet" && selected.some(({ contact }) => contact.isOnlyAdmin));
  const busy = batchProgress !== null || startingContactId !== null || transferringChatId !== null;
  const progressLabel = batchProgress
    ? `Processando atendimentos · ${batchProgress.completed} de ${batchProgress.total}`
    : undefined;
  const batchAction = startCount && transferCount ? "Iniciar e transferir selecionados"
    : startCount ? "Iniciar selecionados" : "Transferir selecionados";

  const transferTargetFor = (actorId: number): ChatTransferTarget =>
    destination.type === "wallet" ? { walletId: destination.walletId }
      : destination.type === "supervision" ? -1 : actorId;

  const handleTransfer = async (chatId: number, contact: WppContactWithCustomer) => {
    if (!allowTransfer || !userId || !scope.isActive() || transferInProgress.current || startInProgress.current || batchInProgress.current) return;
    if (destination.type === "wallet" && contact.isOnlyAdmin) {
      toast.error("Este contato é restrito à supervisão.");
      return;
    }

    if (needsReason) {
      toast.error("Informe o motivo da transferência.");
      return;
    }
    const target = transferTargetFor(userId);
    transferInProgress.current = true;
    setTransferringChatId(chatId);
    try {
      await transferAttendance(chatId, target, undefined, transferReason);
      if (!scope.isActive()) return;
      toast.success(`Atendimento transferido para ${transferDestinationName ?? "você"}.`);
      onClose();
    } catch (error) {
      if (scope.isActive()) toast.error(error instanceof Error ? error.message : "Não foi possível confirmar a transferência.");
    } finally {
      transferInProgress.current = false;
      if (scope.isActive()) setTransferringChatId(null);
    }
  };

  const handleStart = async (contactId: number, target: StartChatDestination, template?: SendTemplateData) => {
    if (!scope.isActive() || startInProgress.current || transferInProgress.current || batchInProgress.current) return;
    startInProgress.current = true;
    setStartingContactId(contactId);
    try {
      const { id } = await startChatByContactId(contactId, template, target, !directed, directed);
      if (scope.isActive()) {
        onStarted?.(id);
        onClose();
      }
    } catch (error) {
      if (scope.isActive()) {
        toast.error(error instanceof Error ? error.message : "Não foi possível iniciar o atendimento.");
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
    if (!scope.isActive() || startInProgress.current || transferInProgress.current || batchInProgress.current) return;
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
    setContacts((current) => current.map((contact) => contact.id === updated.id ? update(contact) : contact));
    setSelection((current) => {
      const selectedContact = current.get(updated.id);
      if (!selectedContact) return current;
      return new Map(current).set(updated.id, { ...selectedContact, contact: update(selectedContact.contact) });
    });
    setEditingContact(null);
    setSearchAttempt((attempt) => attempt + 1);
  };

  const runBatch = async (batch: ConversationBatch, templates?: SendTemplateData[]) => {
    if (!scope.isActive() || batchInProgress.current || startInProgress.current || transferInProgress.current) return;
    batchInProgress.current = true;
    setBatchResult(null);
    setBatchProgress({ completed: 0, total: batch.items.length });
    const result: NonNullable<typeof batchResult> = { started: 0, transferred: 0, failures: [] };
    let templateIndex = 0;
    try {
      for (const [index, { contact, transferChatId }] of batch.items.entries()) {
        if (!scope.isActive()) break;
        try {
          if (transferChatId !== null) {
            await transferAttendance(transferChatId, batch.transferTarget, undefined, batch.reason);
            result.transferred++;
          } else {
            const template = templates?.[templateIndex++];
            await startChatByContactId(contact.id, template, batch.destination, false);
            result.started++;
          }
        } catch (error) {
          result.failures.push({
            id: contact.id,
            name: contact.name,
            message: error instanceof Error ? error.message : "Não foi possível confirmar o atendimento.",
          });
        }
        if (scope.isActive()) setBatchProgress({ completed: index + 1, total: batch.items.length });
      }
    } finally {
      batchInProgress.current = false;
      if (scope.isActive()) {
        setSelection(new Map());
        setBatchProgress(null);
        setTemplateBatch(null);
        setBatchResult(result);
        setSearchAttempt((attempt) => attempt + 1);
        getChats();
        resultsArea.current?.scrollTo({ top: 0 });
      }
    }
  };

  const handleBatch = () => {
    if (!userId || !scope.isActive() || busy || !selected.length || batchBlocked || (transferCount > 0 && needsReason)) return;
    const batch = { items: selected, destination, transferTarget: transferTargetFor(userId), destinationLabel, reason: transferReason };
    if (startCount && parameters["is_official"] === "true") setTemplateBatch(batch);
    else void runBatch(batch);
  };

  const activeBusinessFiltersCount = countCustomerBusinessFilters(filtersWithPresets(businessFilters, mineOnly, !!salesStage));

  if (directed && !scope.valid) return null;

  if (templateBatch) {
    return (
      <SendTemplateModal
        onClose={() => setTemplateBatch(null)}
        onSendBatch={(templates) => void runBatch(templateBatch, templates)}
        sending={batchProgress !== null}
        destinationLabel={templateBatch.destinationLabel}
        progressLabel={progressLabel}
        transferCount={templateBatch.items.filter(({ transferChatId }) => transferChatId !== null).length}
        recipients={templateBatch.items.filter(({ transferChatId }) => transferChatId === null)
          .map(({ contact }) => ({ contact, customer: contact.customer }))}
      />
    );
  }

  if (templateStart) {
    const { contact, destination: target, label } = templateStart;
    return (
      <SendTemplateModal
        onClose={() => setTemplateStart(null)}
        onSendTemplate={(data) => void handleStart(contact.id, target, data)}
        sending={startingContactId !== null}
        destinationLabel={label}
        contact={contact}
        customer={contact.customer}
      />
    );
  }

  return (
    <PilotDesignProvider className="ip-crud-dialog" style={{ display: "contents" }}>
      <Box
        role="dialog"
        aria-modal="true"
        aria-labelledby="start-chat-heading"
        onKeyDown={(event) => { if (batchProgress && event.key === "Escape") event.stopPropagation(); }}
        sx={{
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          width: "min(54rem, calc(100vw - 24px))",
          maxHeight: "min(42rem, calc(100dvh - 24px))",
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
          <Typography component="h1" variant="h2" id="start-chat-heading" sx={{ flex: 1 }}>
            Iniciar Conversa
          </Typography>
          <OperationalIconButton label="Fechar início de conversa" onClick={onClose} disabled={batchProgress !== null}>
            <UiIcon name="close" scale="toolbar" />
          </OperationalIconButton>
        </DialogTitle>

        <DialogContent
          ref={resultsArea}
          dividers
          sx={{ minHeight: 0, px: { xs: 1.5, sm: 2.5 }, py: 1.5 }}
        >
          {target ? (
            <Typography component="h2" variant="body1" fontWeight={600}>
              {target.name}
            </Typography>
          ) : <>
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
              gridTemplateColumns: "minmax(0, 1fr) auto",
              "@media (min-width: 520px)": { gridTemplateColumns: "minmax(0, 1fr) auto auto" },
            }}
          >
            <TextField
              id="start-chat-search"
              size="small"
              label="Buscar contato"
              value={searchTerm}
              onChange={handleChangeTerm}
              sx={{ gridColumn: "1 / -1", "@media (min-width: 520px)": { gridColumn: "auto" } }}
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
                tooltip={activeBusinessFiltersCount ? `Filtros CRM (${activeBusinessFiltersCount})` : undefined}
                tone="edit"
                aria-description={activeBusinessFiltersCount ? `Filtros selecionados: ${activeBusinessFiltersCount}` : undefined}
                aria-haspopup="dialog"
                aria-expanded={Boolean(filtersAnchor)}
                aria-controls={filtersAnchor ? "start-chat-crm-filters" : undefined}
                onClick={(event) => setFiltersAnchor(event.currentTarget)}
              >
                <ActionIcon name="funnel-simple" scale="toolbar" />
              </OperationalIconButton>
              <Tooltip title="Pesquisar" describeChild>
                <Box component="span" sx={{ display: "inline-flex" }}>
                  <Button
                    type="submit"
                    variant="contained"
                    data-action-tone="info"
                    aria-label="Pesquisar"
                    disabled={loading}
                    sx={{ width: 40, height: 40, minWidth: 40, p: 0 }}
                  >
                    <ActionIcon name="magnifying-glass" scale="toolbar" />
                  </Button>
                </Box>
              </Tooltip>
            </Box>
          </Box>

          <Box role="group" aria-label="Filtros de venda" sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.75, mt: 1.5 }}>
            <Chip
              label="Meus fidelizados"
              aria-pressed={mineOnly}
              color={mineOnly ? "primary" : "default"}
              variant={mineOnly ? "filled" : "outlined"}
              onClick={() => { setMineOnly(current => !current); setPage(1); }}
            />
            {canFilterPurchases && SALES_STAGES.map(({ key, label, help }) => (
              <Tooltip key={key} title={help} describeChild>
                <Chip
                  label={label}
                  aria-pressed={salesStage === key}
                  color={salesStage === key ? "primary" : "default"}
                  variant={salesStage === key ? "filled" : "outlined"}
                  onClick={() => { setSelectedStage(current => current === key ? null : key); setPage(1); }}
                />
              </Tooltip>
            ))}
            {(mineOnly || salesStage) && (
              <Button size="small" onClick={() => { setMineOnly(false); setSelectedStage(null); setPage(1); }}>
                Limpar filtros rápidos
              </Button>
            )}
          </Box>
          </>}

          {(!directed || contacts.length > 0) && (canStartInSupervision || wallets.length > 0) && (
            <TextField
              select
              id="start-chat-destination"
              label="Destino do atendimento"
              size="small"
              value={selectedWallet ? String(selectedWallet.id) : destination.type}
              onChange={(event) => setDestinationKey(event.target.value)}
              disabled={busy}
              sx={{ mt: 1.5, minWidth: { sm: 240 }, width: { xs: "100%", sm: "auto" }, maxWidth: "100%" }}
            >
              <MenuItem value="self">Para mim</MenuItem>
              {canStartInSupervision && <MenuItem value="supervision">Supervisão do setor</MenuItem>}
              {wallets.map(({ id, name }) => <MenuItem key={id} value={String(id)}>Carteira · {name}</MenuItem>)}
            </TextField>
          )}
          {walletLoadFailed && <Typography role="status" variant="body2" color="error">Não foi possível carregar suas carteiras.</Typography>}

          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, my: 1.5 }}>
            {activeBusinessFiltersCount > 0 && (
              <Button size="small" onClick={handleClearBusinessFilters}>
                Limpar filtros
              </Button>
            )}
            {appliedSearchTerm && <Chip size="small" variant="outlined" label={`Busca: ${appliedSearchTerm}`} />}
            <Typography role="status" variant="body2" color="text.secondary" sx={{ ml: "auto" }}>
              {loading ? "Carregando contatos…" : searchFailed ? "" : `${totalResults} ${totalResults === 1 ? "resultado" : "resultados"}`}
            </Typography>
          </Box>

          {!directed && <Popover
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
              <Button
                onClick={() => {
                  setBusinessFilters(appliedBusinessFilters);
                  setFiltersAnchor(null);
                }}
              >
                Cancelar
              </Button>
              <Button
                variant="contained"
                onClick={() => {
                  handleSearch();
                  setFiltersAnchor(null);
                }}
              >
                Aplicar filtros
              </Button>
            </DialogActions>
          </Popover>}

          {allowTransfer && <TransferReasonField mode={reasonMode} value={reason} onChange={setReason} disabled={busy} />}
          {batchResult && (
            <Alert severity={batchResult.failures.length ? "warning" : "success"} onClose={() => setBatchResult(null)} sx={{ mb: 1.5 }}>
              {batchResult.started} {batchResult.started === 1 ? "iniciado" : "iniciados"} · {batchResult.transferred} {batchResult.transferred === 1 ? "transferido" : "transferidos"}
              {!!batchResult.failures.length && (
                <>
                  <Typography variant="body2">Falha ou confirmação pendente em {batchResult.failures.length} {batchResult.failures.length === 1 ? "contato" : "contatos"}.</Typography>
                  <Box component="ul" sx={{ pl: 2.5, m: 0, maxHeight: 120, overflow: "auto" }}>
                    {batchResult.failures.map(({ id, name, message }) => <li key={id}>{name} — {message}</li>)}
                  </Box>
                </>
              )}
            </Alert>
          )}
          {searchFailed && (
            <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => setSearchAttempt(count => count + 1)}>Tentar novamente</Button>}>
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
          ) : <Box component="ul" aria-label="Contatos" aria-busy={loading} sx={{ display: "grid", gap: 1, m: 0, p: 0 }}>
            {loading ? (
              Array.from({ length: 3 }, (_, index) => (
                <Box component="li" key={index} aria-hidden="true" sx={{ display: "flex", alignItems: "center", gap: 1.5, p: 1.5 }}>
                  <Skeleton variant="circular" width={36} height={36} />
                  <Box sx={{ flex: 1 }}>
                    <Skeleton width="45%" />
                    <Skeleton width="28%" />
                  </Box>
                </Box>
              ))
            ) : contacts.length ? (
              contacts.map((contact) => {
                const transferChatId = allowTransfer ? contact.activeChatId ?? null : null;
                const hasActiveChat = Boolean(contact.hasActiveChat || contact.activeChatId || contact.chatingWith);
                const selectable = (transferChatId !== null || !hasActiveChat) && !(destination.type === "wallet" && contact.isOnlyAdmin);
                const editable = canEditContacts && !contact.isDeleted && !contact.whatsappId?.endsWith("@g.us") &&
                  (!contact.isOnlyAdmin || canStartInSupervision);
                return <StartChatModalItem
                  key={contact.id}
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
                />;
              })
            ) : searchFailed ? null : (
              <li className="ip-crud-state">
                <UiIcon name="empty" scale="empty" />
                <Typography variant="body2">Nenhum contato encontrado</Typography>
              </li>
            )}
          </Box>}
        </DialogContent>

        {selection.size > 0 && (
          <Box sx={{ borderBottom: 1, borderColor: "divider", px: { xs: 1.5, sm: 2.5 }, py: 1 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              <Typography variant="body2" role="status" sx={{ flexGrow: 1 }}>
                {progressLabel ?? `${selection.size} ${selection.size === 1 ? "selecionado" : "selecionados"} · ${startCount} para iniciar · ${transferCount} para transferir`}
              </Typography>
              <Button size="small" onClick={() => setSelection(new Map())} disabled={busy}>Limpar seleção</Button>
              <Button variant="contained" size="small" onClick={handleBatch} disabled={busy || batchBlocked || (transferCount > 0 && needsReason)}>{batchAction}</Button>
            </Box>
            {batchBlocked && <Typography variant="body2" color="error">Revise a seleção. Há contatos que não podem ser transferidos ou encaminhados ao destino escolhido.</Typography>}
          </Box>
        )}
        {(!directed || totalPages > 1) && <DialogActions disableSpacing sx={{ justifyContent: "space-between", px: { xs: 1.5, sm: 2.5 }, py: 1 }}>
          <Button
            size="small"
            variant="outlined"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={page === 1 || loading}
          >
            Anterior
          </Button>
          <Typography variant="body2" color="text.secondary">
            Página {page} de {totalPages}
          </Typography>
          <Button
            size="small"
            variant="outlined"
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            disabled={page >= totalPages || loading}
          >
            Próxima
          </Button>
        </DialogActions>}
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
