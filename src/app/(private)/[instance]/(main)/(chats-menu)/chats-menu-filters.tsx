"use client";

import {
  availableWalletFilter,
  type ChatsFiltersState,
  type ShowingMessagesType,
  type WalletFilterValue,
} from "@/lib/reducers/chats-filter.reducer";
import {
  Button,
  FormControl,
  FormHelperText,
  InputAdornment,
  InputLabel,
  Menu,
  MenuItem,
  Popover,
  Select,
  TextField,
} from "@mui/material";
import { useContext, useEffect, useId, useState } from "react";
import { AuthContext } from "@/app/auth-context";
import { useAppContext } from "../../app-context";
import { useWhatsappChatList } from "../../whatsapp-chat-list-context";
import { WhatsappContext } from "../../whatsapp-context";
import { SocketContext } from "../../socket-context";
import ConversationSyncStatus from "@/lib/components/conversation-sync-status";
import { canAccessInternalChats, isExternalOperator } from "@/lib/permissions/operator-access";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { OperationalPanel } from "@/lib/ui-system/components";
import { UiIcon } from "@/lib/ui-system/icons";
import dynamic from "next/dynamic";
import ChatTypeCarousel from "./chat-type-carousel";
import type { DialAgendaSchedule } from "./(schedules-modal)/schedule-actions";

const SchedulesModal = dynamic(() => import("./(schedules-modal)/schedules-modal"), { ssr: false });
const StartChatModal = dynamic(() => import("./(start-chat-modal)/start-chat-modal"), {
  ssr: false,
});
const StartInternalChatModal = dynamic(
  () => import("./(start-internal-chat-modal)/start-internal-chat-modal"),
  { ssr: false },
);

const CHAT_TYPES: { value: ShowingMessagesType; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "mine", label: "Minhas" },
  { value: "wallets", label: "Carteiras" },
  { value: "unread", label: "Não lidas" },
  { value: "external", label: "Clientes" },
  { value: "internal", label: "Internas" },
  { value: "scheduled", label: "Agendadas" },
];
const SORT_LABELS: Record<ChatsFiltersState["sortBy"], string> = {
  lastMessage: "Última mensagem",
  startedAt: "Data de início",
  finishedAt: "Data de finalização",
  userCreator: "Responsável ou criador",
};

type WalletNames = ReadonlyMap<number, string> | null | undefined;

function WalletFilter({ walletNames, canViewSupervision, value, onChange }: {
  walletNames: WalletNames;
  canViewSupervision: boolean;
  value: WalletFilterValue | undefined;
  onChange: (value: WalletFilterValue | undefined) => void;
}) {
  const labelId = useId();
  const helpId = useId();
  return (
    <FormControl fullWidth size="small">
      <InputLabel id={labelId}>Carteira</InputLabel>
      <Select
        label="Carteira"
        labelId={labelId}
        value={availableWalletFilter(value, walletNames, canViewSupervision) ?? "all"}
        onChange={(event) => {
          const selected = event.target.value;
          if (selected === "all") onChange(undefined);
          else if (selected === "supervision") onChange(selected);
          else onChange(Number(selected));
        }}
        aria-describedby={walletNames === null ? helpId : undefined}
      >
        <MenuItem value="all">Todas as carteiras</MenuItem>
        {canViewSupervision && <MenuItem value="supervision">Supervisão</MenuItem>}
        {walletNames && Array.from(walletNames, ([id, name]) => (
          <MenuItem key={id} value={id}>{name}</MenuItem>
        ))}
      </Select>
      {walletNames === null && <FormHelperText id={helpId}>Não foi possível carregar os nomes das carteiras.</FormHelperText>}
    </FormControl>
  );
}

export default function ChatsMenuFilters({ walletNames, onDialSchedule }: {
  walletNames: WalletNames;
  onDialSchedule?: DialAgendaSchedule;
}) {
  const { openModal, closeModal } = useAppContext();
  const { user } = useContext(AuthContext);
  const { changeChatFilters, chatFilters, parameters } = useWhatsappChatList();
  const { messageSync, pullNewMessages } = useContext(WhatsappContext);
  const { connectionStatus, lastWebSocketAt } = useContext(SocketContext);
  const isExternal = isExternalOperator(user?.NIVEL);
  const canViewSupervision = user?.NIVEL === "ADMIN";
  const canStartInternalChat = canAccessInternalChats(parameters, user?.NIVEL);
  const [newChatMenuAnchorEl, setNewChatMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [newInternalChatAnchorEl, setNewInternalChatAnchorEl] = useState<HTMLElement | null>(null);
  const [filtersAnchor, setFiltersAnchor] = useState<HTMLButtonElement | null>(null);
  const [schedulesOpen, setSchedulesOpen] = useState(false);
  const [draft, setDraft] = useState(chatFilters);
  const availableTypes = isExternal
    ? CHAT_TYPES.filter((type) => type.value === "internal")
    : CHAT_TYPES;

  const cancelFilters = () => {
    setDraft(chatFilters);
    setFiltersAnchor(null);
  };
  const applyFilters = () => {
    const showingType = isExternal ? "internal" : draft.showingType;
    changeChatFilters({
      type: "change-showing-type",
      showingType,
      ...(showingType === "wallets"
        ? { walletFilter: availableWalletFilter(draft.walletFilter, walletNames, canViewSupervision) }
        : {}),
    });
    changeChatFilters({ type: "change-sort-by", sortBy: draft.sortBy });
    changeChatFilters({ type: "change-sort-order", sortOrder: draft.sortOrder });
    setFiltersAnchor(null);
  };

  useEffect(() => {
    if (isExternal && chatFilters.showingType !== "internal") {
      changeChatFilters({ type: "change-showing-type", showingType: "internal" });
    }
  }, [isExternal, chatFilters.showingType, changeChatFilters]);

  return (
    <div className="attendance-conversation-filters">
      <header className="attendance-conversation-heading">
        <h1>Conversas</h1>
        <div className="attendance-conversation-actions">
          <OperationalIconButton
            id="schedules-button"
            label="Consultar agendamentos"
            tone="schedule"
            tooltip="Agendamentos"
            onClick={() => setSchedulesOpen(true)}
          >
            <ActionIcon name="calendar-dots" scale="toolbar" />
          </OperationalIconButton>
          <OperationalIconButton
            id="filter-chats-button"
            label="Filtrar e ordenar conversas"
            tone="edit"
            tooltip="Filtros e ordenação"
            aria-haspopup="dialog"
            aria-expanded={Boolean(filtersAnchor)}
            onClick={(event) => {
              setDraft(chatFilters);
              setFiltersAnchor(event.currentTarget);
            }}
          >
            <ActionIcon name="funnel-simple" scale="toolbar" />
          </OperationalIconButton>
          {(!isExternal || canStartInternalChat) && (
            <OperationalIconButton
              id="start-button"
              label="Iniciar conversa"
              tone="success"
              aria-haspopup="menu"
              aria-controls={newChatMenuAnchorEl ? "start-menu" : undefined}
              aria-expanded={Boolean(newChatMenuAnchorEl)}
              onClick={(event) => setNewChatMenuAnchorEl(event.currentTarget)}
            >
              <ActionIcon name="plus-circle" scale="toolbar" />
            </OperationalIconButton>
          )}
        </div>
      </header>
      <ConversationSyncStatus connectionStatus={connectionStatus} lastWebSocketAt={lastWebSocketAt}
        sync={messageSync} onRefresh={pullNewMessages} />

      <TextField
        id="chats-search"
        label="Buscar conversa"
        placeholder="Nome, telefone ou documento"
        value={chatFilters.search}
        fullWidth
        size="small"
        onChange={(event) =>
          changeChatFilters({ type: "change-search", search: event.target.value })
        }
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <UiIcon name="search" scale="row" />
              </InputAdornment>
            ),
            endAdornment: chatFilters.search ? (
              <InputAdornment position="end">
                <OperationalIconButton
                  label="Limpar busca de conversas"
                  onClick={() => changeChatFilters({ type: "change-search", search: "" })}
                >
                  <UiIcon name="close" scale="metadata" />
                </OperationalIconButton>
              </InputAdornment>
            ) : undefined,
          },
        }}
      />

      <ChatTypeCarousel
        options={availableTypes}
        value={chatFilters.showingType}
        onChange={(showingType) => {
          if (showingType !== chatFilters.showingType) {
            changeChatFilters({ type: "change-showing-type", showingType });
          }
        }}
      />
      {!isExternal && chatFilters.showingType === "wallets" && (
        <WalletFilter
          walletNames={walletNames}
          canViewSupervision={canViewSupervision}
          value={chatFilters.walletFilter}
          onChange={(walletFilter) => changeChatFilters({ type: "change-showing-type", showingType: "wallets", walletFilter })}
        />
      )}
      <div className="attendance-conversation-order">
        <UiIcon name="sort" scale="metadata" />
        <span>
          {SORT_LABELS[chatFilters.sortBy]} ·{" "}
          {chatFilters.sortBy === "userCreator"
            ? chatFilters.sortOrder === "asc"
              ? "A–Z"
              : "Z–A"
            : chatFilters.sortOrder === "desc"
              ? "Mais recentes"
              : "Mais antigas"}
        </span>
      </div>

      <Menu
        id="start-menu"
        anchorEl={newChatMenuAnchorEl}
        open={Boolean(newChatMenuAnchorEl)}
        onClose={() => setNewChatMenuAnchorEl(null)}
      >
        {!isExternal && (
          <MenuItem
            className="ip-action-menu-item"
            data-action-tone="success"
            onClick={() => {
              openModal(<StartChatModal onClose={closeModal} />);
              setNewChatMenuAnchorEl(null);
            }}
          >
            <ActionIcon name="chat-circle-dots" />
            <span className="ml-3">Nova conversa com cliente</span>
          </MenuItem>
        )}
        {canStartInternalChat && (
          <MenuItem
            className="ip-action-menu-item"
            data-action-tone="success"
            onClick={() => {
              setNewInternalChatAnchorEl(newChatMenuAnchorEl);
              setNewChatMenuAnchorEl(null);
            }}
          >
            <ActionIcon name="user-circle" />
            <span className="ml-3">Nova conversa interna</span>
          </MenuItem>
        )}
      </Menu>

      <Popover
        open={Boolean(newInternalChatAnchorEl)}
        anchorEl={newInternalChatAnchorEl}
        onClose={() => setNewInternalChatAnchorEl(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{
          paper: {
            role: "dialog",
            "aria-modal": true,
            "aria-labelledby": "start-internal-chat-heading",
            sx: { width: 352, maxWidth: "calc(100vw - 32px)", maxHeight: "calc(100dvh - 32px)" },
          },
        }}
      >
        <StartInternalChatModal onClose={() => setNewInternalChatAnchorEl(null)} />
      </Popover>

      {schedulesOpen && <SchedulesModal onClose={() => setSchedulesOpen(false)} onDialSchedule={onDialSchedule} />}
      <OperationalPanel
        open={Boolean(filtersAnchor)}
        anchorEl={filtersAnchor}
        title="Filtros de conversas"
        width={344}
        onClose={cancelFilters}
        footer={
          <>
            <Button color="inherit" onClick={cancelFilters}>
              Cancelar
            </Button>
            <Button
              className="ip-action-solid"
              data-action-tone="edit"
              variant="contained"
              startIcon={<ActionIcon name="funnel-simple" />}
              onClick={applyFilters}
            >
              Aplicar filtros
            </Button>
          </>
        }
      >
        <div className="attendance-filter-fields">
          <FormControl fullWidth size="small">
            <InputLabel id="conversation-type-label">Tipo de conversa</InputLabel>
            <Select
              labelId="conversation-type-label"
              id="conversation-type-select"
              label="Tipo de conversa"
              value={isExternal ? "internal" : draft.showingType}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  showingType: event.target.value as ShowingMessagesType,
                }))
              }
            >
              {availableTypes.map((type) => (
                <MenuItem key={type.value} value={type.value}>
                  {type.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          {!isExternal && draft.showingType === "wallets" && (
            <WalletFilter
              walletNames={walletNames}
              canViewSupervision={canViewSupervision}
              value={draft.walletFilter}
              onChange={(walletFilter) => setDraft((current) => ({ ...current, walletFilter }))}
            />
          )}
          <FormControl fullWidth size="small">
            <InputLabel id="sort-by-label">Ordenar por</InputLabel>
            <Select
              labelId="sort-by-label"
              id="sort-by-select"
              label="Ordenar por"
              value={draft.sortBy}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  sortBy: event.target.value as ChatsFiltersState["sortBy"],
                }))
              }
            >
              {Object.entries(SORT_LABELS).map(([value, label]) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl fullWidth size="small">
            <InputLabel id="sort-order-label">Ordem</InputLabel>
            <Select
              labelId="sort-order-label"
              id="sort-order-select"
              label="Ordem"
              value={draft.sortOrder}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  sortOrder: event.target.value as ChatsFiltersState["sortOrder"],
                }))
              }
            >
              <MenuItem value="asc">Crescente</MenuItem>
              <MenuItem value="desc">Decrescente</MenuItem>
            </Select>
          </FormControl>
        </div>
      </OperationalPanel>
    </div>
  );
}
