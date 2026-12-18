"use client";

import { Alert, Button, Checkbox, FormControlLabel, Menu, MenuItem, Skeleton } from "@mui/material";
import { useAuthContext } from "@/app/auth-context";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { MonitorEmptyState, UiIcon } from "@/lib/ui-system";
import { supervisorAssistantHref } from "@/lib/utils/supervisor-actions";
import dynamic from "next/dynamic";
import { useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import FinishChatModal from "../(main)/(chat)/(actions)/finish-chat-modal";
import TransferChatModal from "../(main)/(chat)/(actions)/transfer-chat-modal";
import { AppContext } from "../app-context";
import useInternalChatContext from "../internal-context";
import type { WppChatPriority } from "@/lib/sdk-local/types/whatsapp.types";
import { useWhatsappContext } from "../whatsapp-context";
import MonitorCard from "./(components)/card";
import BatchActionDialog, { batchActionLabels, type BatchAction, type BatchTarget } from "./(components)/batch-action-dialog";
import MonitorFilters from "./(components)/filters";
import MonitorToolbar from "./(components)/monitor-toolbar";
import MonitorSummary, { MonitorSummaryAlert } from "./(components)/summary";
import MonitorPagination from "./(components)/monitor-pagination";
import MonitorConversationPreview from "./(components)/conversation-preview";
import MonitorPeopleResults, { type MonitorConversationTarget } from "./(components)/people-results";
import getMonitorCardProps from "./(functions)/get-card-props";
import useMonitorContext from "./context";
import { monitorWaitThresholds } from "./wait-thresholds";
import { useMonitorClock } from "./use-monitor-clock";
import "./conversation-density.css";

const StartChatModal = dynamic(() => import("../(main)/(chats-menu)/(start-chat-modal)/start-chat-modal"), {
  ssr: false,
});

const emptySelection: ReadonlySet<number> = new Set<number>();

export default function ConversationMonitor() {
  const {
    appliedFilters,
    chats,
    isLoading,
    isRefreshing,
    error,
    lastUpdatedAt,
    refetch,
    confirmChatPriority,
    viewMode,
    resetFilters,
    setActionMenuOpen,
    page,
    pageSize,
  } = useMonitorContext();
  const { sectors, setCurrentChat, parameters, updateChatPriority, tenantPolicy } = useWhatsappContext();
  const waitThresholds = monitorWaitThresholds(parameters);
  const now = Math.max(useMonitorClock(), lastUpdatedAt ?? 0);
  const { instance, user } = useAuthContext();
  const canUseAssistant = user?.NIVEL === "ADMIN" &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.ai) &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.aiSupervisor) &&
    isFeatureEnabled(parameters, FEATURE_FLAGS.aiSupervisorActions);
  const { users } = useInternalChatContext();
  const { openModal, closeModal } = useContext(AppContext);
  const actionCapacity = useRef<HTMLSpanElement>(null);
  const [actionSlots, setActionSlots] = useState(2);
  useLayoutEffect(() => {
    const ruler = actionCapacity.current;
    if (!ruler) return;
    const update = () => {
      const { width, height } = ruler.getBoundingClientRect();
      if (height > 0) setActionSlots(Math.floor(width / height));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(ruler);
    return () => observer.disconnect();
  }, []);

  const selectionScope = JSON.stringify([page, pageSize, appliedFilters]);
  const eligibleIds = useMemo(() => new Set(chats.flatMap((chat) =>
    "chatType" in chat && chat.chatType === "wpp" && !chat.isFinished ? [chat.id] : [],
  )), [chats]);
  const [selection, setSelection] = useState<{ scope: string; ids: ReadonlySet<number> }>({
    scope: selectionScope,
    ids: emptySelection,
  });
  const [batchMenu, setBatchMenu] = useState<HTMLElement | null>(null);
  const [batch, setBatch] = useState<{ action: BatchAction; targets: BatchTarget[] } | null>(null);
  const batchMenuId = useId();
  const batchButtonId = useId();
  const selectedIds = selection.scope === selectionScope ? selection.ids : emptySelection;
  const selectedCount = [...selectedIds].filter((id) => eligibleIds.has(id)).length;
  const allSelected = eligibleIds.size > 0 && selectedCount === eligibleIds.size;
  const selectionDisabled = isLoading || isRefreshing || Boolean(error);
  const batchDisabled = selectedCount === 0 || selectionDisabled;

  useEffect(() => {
    setSelection((current) => {
      if (current.scope !== selectionScope) return { scope: selectionScope, ids: emptySelection };
      const ids = [...current.ids].filter((id) => eligibleIds.has(id));
      return ids.length === current.ids.size ? current : { scope: selectionScope, ids: new Set(ids) };
    });
  }, [selectionScope, eligibleIds]);

  const batchOpen = Boolean(batchMenu || batch);
  useEffect(() => {
    if (!batchOpen) return;
    setActionMenuOpen(true);
    return () => setActionMenuOpen(false);
  }, [batchOpen, setActionMenuOpen]);

  const changeSelection = (id: number, checked: boolean) => {
    setSelection((current) => {
      const ids = new Set(current.scope === selectionScope ? current.ids : emptySelection);
      if (checked) ids.add(id);
      else ids.delete(id);
      return { scope: selectionScope, ids };
    });
  };

  const openBatch = (action: BatchAction) => {
    if (batchDisabled) return;
    const targets = chats.flatMap((chat) =>
      "chatType" in chat && chat.chatType === "wpp" && !chat.isFinished && selectedIds.has(chat.id)
        ? [{ id: chat.id, title: chat.contact?.name || "Contato excluído" }]
        : [],
    );
    if (targets.length === 0) return;
    setBatchMenu(null);
    setBatch({ action, targets });
  };

  const searchText = appliedFilters.searchText.trim();
  const searchColumn = appliedFilters.searchColumn;
  const startConversation = (target: MonitorConversationTarget) => {
    openModal(<StartChatModal target={target} onClose={closeModal} onStarted={() => {
      toast.success("Conversa iniciada.");
      refetch();
    }} />);
  };

  return (
    <div className="ip-page ip-conversations-page mx-auto flex min-h-full w-full max-w-[1800px] flex-col gap-4 lg:h-full lg:min-h-0 lg:overflow-hidden">
      <MonitorToolbar />
      <MonitorSummary />
      <MonitorSummaryAlert />
      <MonitorFilters />
      <div className="flex min-h-0 flex-1 flex-col">
        <section
          aria-label="Conversas da monitoria"
          aria-busy={isLoading || isRefreshing}
          className="flex min-h-0 min-w-0 flex-1 flex-col self-stretch"
        >
          {error && (
            <Alert
              severity="error"
              className="mb-3"
              action={
                <Button color="inherit" onClick={refetch} disabled={isLoading || isRefreshing}>
                  Tentar novamente
                </Button>
              }
            >
              {error}
              {chats.length > 0 && " Os dados exibidos são da última consulta bem-sucedida."}
            </Alert>
          )}
          {eligibleIds.size > 0 && (
            <div className="flex shrink-0 flex-wrap items-center gap-x-3 pb-2">
              <FormControlLabel
                className="!m-0"
                label="Selecionar conversas desta página"
                control={
                  <Checkbox checked={allSelected} disabled={selectionDisabled}
                    indeterminate={selectedCount > 0 && !allSelected}
                    slotProps={{ input: { "aria-checked": selectedCount > 0 && !allSelected ? "mixed" : undefined } }}
                    onChange={() => setSelection({ scope: selectionScope, ids: allSelected ? emptySelection : eligibleIds })} />
                }
              />
              <Button id={batchButtonId} variant="outlined"
                aria-haspopup="menu" aria-expanded={Boolean(batchMenu)}
                aria-controls={batchMenu ? batchMenuId : undefined} aria-disabled={batchDisabled}
                endIcon={<UiIcon name="chevronDown" scale="metadata" />}
                sx={{ '&[aria-disabled="true"]': { opacity: 0.5, cursor: "default" } }}
                onClick={(event) => { if (!batchDisabled) setBatchMenu(event.currentTarget); }}>
                Ações em lote
              </Button>
              {selectedCount > 0 && (
                <span className="ip-muted text-sm" role="status">
                  {selectedCount === 1 ? "1 selecionada" : `${selectedCount} selecionadas`}
                </span>
              )}
              <Menu id={batchMenuId} anchorEl={batchMenu} open={Boolean(batchMenu)}
                onClose={() => setBatchMenu(null)}
                slotProps={{ list: { "aria-labelledby": batchButtonId } }}>
                <MenuItem onClick={() => openBatch("priority")}>{batchActionLabels.priority}</MenuItem>
                {tenantPolicy?.canTransferAttendance !== false && (
                  <MenuItem onClick={() => openBatch("transfer")}>{batchActionLabels.transfer}</MenuItem>
                )}
                <MenuItem onClick={() => openBatch("finish")}>{batchActionLabels.finish}</MenuItem>
              </Menu>
            </div>
          )}
          <div
            className={`ip-results ip-conversation-results ${viewMode === "compact" ? "ip-conversation-results--compact" : ""} scrollbar-whatsapp min-h-0 min-w-0 flex-1`}
            data-assistant-actions={canUseAssistant || undefined}
            style={{ overflowY: "auto" }}
          >
            <span ref={actionCapacity} className="ip-conversation-action-capacity" aria-hidden="true" />
            {searchText && searchColumn !== "message" && (
              <MonitorPeopleResults key={JSON.stringify([searchText, searchColumn])}
                searchText={searchText} searchColumn={searchColumn} hasConversations={chats.length > 0}
                onSelect={startConversation} />
            )}
            {viewMode === "compact" && chats.length > 0 && (
              <div aria-hidden="true" className="ip-muted ip-conversation-columns">
                <span>Conversa</span>
                <span>Responsável</span>
                <span>Situação e atividade</span>
                <span className="text-right">Ações</span>
              </div>
            )}
            {isLoading && chats.length === 0 ? (
              <div role="status" aria-label="Carregando conversas" className="space-y-2">
                {[0, 1, 2, 3, 4].map((key) => (
                  <Skeleton
                    key={key}
                    variant="rounded"
                    height={viewMode === "compact" ? 72 : 140}
                  />
                ))}
              </div>
            ) : (
              <ul
                aria-label={
                  viewMode === "compact" ? "Lista compacta de conversas" : "Lista de conversas"
                }
                className={`ip-conversation-list ${viewMode === "compact" ? "ip-conversation-list--compact" : ""}`}
              >
                {chats.map((chat) => {
                  const key = `${"chatType" in chat ? chat.chatType : "schedule"}-${chat.id}`;
                  const isWhatsapp = "chatType" in chat && chat.chatType === "wpp";
                  const activeWpp = isWhatsapp && !chat.isFinished;
                  const changePriority = activeWpp
                    ? async (priority: WppChatPriority) => {
                        await updateChatPriority(chat.id, priority);
                        confirmChatPriority(chat.id, priority);
                      }
                    : undefined;
                  return (
                    <MonitorCard
                      key={key}
                      {...getMonitorCardProps(chat, users, sectors)}
                      searchText={searchText}
                      priority={isWhatsapp ? chat.priority : undefined}
                      onPriorityChange={changePriority}
                      compact={viewMode === "compact"}
                      waitThresholds={waitThresholds}
                      now={now}
                      onMenuOpenChange={setActionMenuOpen}
                      actionSlots={actionSlots}
                      selection={activeWpp ? {
                        checked: selectedIds.has(chat.id),
                        disabled: selectionDisabled,
                        onChange: (checked) => changeSelection(chat.id, checked),
                      } : undefined}
                      assistantHref={canUseAssistant && isWhatsapp
                        ? supervisorAssistantHref(instance, { chatId: chat.id, customerId: chat.customer?.CODIGO })
                        : undefined}
                      handleView={
                        "chatType" in chat
                          ? () => openModal(<MonitorConversationPreview chat={chat} onPriorityChange={changePriority} />)
                          : null
                      }
                      handleTransfer={
                        activeWpp
                          ? () => {
                              setCurrentChat(chat);
                              openModal(<TransferChatModal chatId={chat.id} onSuccess={refetch} />);
                            }
                          : null
                      }
                      handleFinish={
                        activeWpp
                          ? () => {
                              setCurrentChat(chat);
                              openModal(<FinishChatModal chatId={chat.id} onSuccess={refetch} />);
                            }
                          : null
                      }
                    />
                  );
                })}
              </ul>
            )}
            {!isLoading && !error && chats.length === 0 && (
              <MonitorEmptyState
                title="Nenhuma conversa encontrada"
                description="Ajuste os filtros aplicados ou atualize a lista para buscar novas conversas."
                onReset={resetFilters}
                onRefresh={refetch}
                busy={isRefreshing}
              />
            )}
          </div>
          <div className="shrink-0">
            <MonitorPagination />
          </div>
        </section>
      </div>
      {batch && (
        <BatchActionDialog {...batch} onClose={() => setBatch(null)} onComplete={() => {
          setSelection({ scope: selectionScope, ids: emptySelection });
          refetch();
        }} />
      )}
    </div>
  );
}
