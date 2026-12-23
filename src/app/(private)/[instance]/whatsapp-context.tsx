import { AuthContext } from "@/app/auth-context";
import { DEFAULT_FEATURE_PARAMETERS, resolveFeatureParameters } from "@/lib/feature-flags";
import { loadWhatsappSectorSession, readWhatsappSessionMetadata } from "@/lib/whatsapp-sector-bootstrap";
import { approvedWhatsappSectors, resolveSectorNamespace, sectorNamespaceKey } from "@/lib/sector-namespace";
import { MessageSendStageError, type SendStage } from "@/lib/utils/message-send-diagnostics";
import { scheduleHolidayError } from "@/lib/schedule-holiday-error";
import type { RepurchaseConfirmation } from "@/lib/components/repurchase-dialog";
import HorizontalLogo from "@/assets/img/hlogodark.png";
import type { TemplateVariableSource } from "@/lib/utils/message-variables";
import { SendTemplateData } from "@/lib/components/send-template-modal";
import ChatFinishedHandler from "@/lib/event-handlers/chat-finished";
import ChatStartedHandler from "@/lib/event-handlers/chat-started";
import ChatTransferHandler from "@/lib/event-handlers/chat-transfer";
import ReceiveMessageHandler from "@/lib/event-handlers/message";
import EditedMessageHandler from "@/lib/event-handlers/message-edit";
import MessageDeleteHandler from "@/lib/event-handlers/message-delete";
import MessageReactionHandler from "@/lib/event-handlers/message-reaction";
import MessageStatusHandler from "@/lib/event-handlers/message-status";
import ReadChatHandler from "@/lib/event-handlers/read-chat";
import processChatsAndMessages from "@/lib/process-chats-and-messages";
import { readRequestLimitMessage } from "@/lib/utils/read-request-limit";
import chatsFilterReducer, {
  ChangeFiltersAction,
  ChatsFiltersState,
} from "@/lib/reducers/chats-filter.reducer";
import {
  AppNotification,
  ChatTransferTarget,
  Customer,
  FileDirType,
  ForwardMessagesData,
  SendMessageData,
  SocketEventType,
  StartChatDestination,
  UserNotificationPreferences,
  WhatsappClient,
  WppChat,
  type WppChatPriority,
  WppChatWithDetails,
  WppChatWithDetailsAndMessages,
  WppMessage,
  MessageReactionSnapshot,
  WppSchedule,
} from "@/lib/sdk-local";
import { Logger, sanitizeErrorMessage } from "@in.pulse-crm/utils";
import {
  ActionDispatch,
  createContext,
  Dispatch,
  ReactNode,
  SetStateAction,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { toast } from "react-toastify";
import { DetailedInternalChat } from "./internal-context";
import { SocketContext } from "./socket-context";
import type { TenantUiPolicy } from "@/lib/tenant-ui-policy";
import { WhatsappSessionContext } from "./whatsapp-session-context";
import { WhatsappChatListContext } from "./whatsapp-chat-list-context";
import filesService from "../../../lib/services/files.service";
import usersService from "../../../lib/services/users.service";
import { isDevicePushRegistered } from "@/lib/utils/push-notifications";
import { dispatchConfiguredNotification } from "../../../lib/utils/notification-dispatch";
import {
  createDefaultNotificationPreferences,
  normalizeNotificationPreferences,
  shouldDispatchNotification,
} from "../../../lib/utils/notification-preferences";
import {
  createFileUploadTraceId,
  logFileUploadTrace,
  logFileUploadTraceError,
} from "../../../lib/utils/file-upload-trace";
import getFileSHA256 from "../../../lib/utils/get-file-sha256";
import {
  assertPersistedMessage,
  createMessageAttemptKey,
  DefinitiveMessageSendError,
  MessageSendCoordinator,
  sendDirectMessage,
  sendIdentifiedMessage,
} from "@/lib/utils/reliable-message-send";
import compareMessageStatus from "@/lib/utils/compare-message-status";
import { useConfirmedReaction } from "@/lib/hooks/use-confirmed-reaction";
import useSessionChanges, { type SyncStatus } from "@/lib/hooks/use-session-changes";
import { mergeChangedCache, mergeChangedChats, mergeChangedMessages } from "@/lib/utils/session-change-state";
import { watchChatAvatar } from "@/lib/utils/watch-chat-avatar";
import {
  canReactToWhatsappMessage,
  MessageReactionTarget,
  preserveReactionHistory,
  preserveReactionHistoryCache,
} from "@/lib/utils/message-reactions";
import {
  EMPTY_MENTION_DIRECTORY,
  MentionDirectory,
  preserveChatMentionHistory,
  preserveMentionHistory,
  preserveMentionHistoryCache,
} from "@/lib/utils/message-mentions";
export interface DetailedChat extends WppChatWithDetails {
  isUnread: boolean;
  lastMessage: WppMessage | null;
  chatType: "wpp";
  isPinned?: boolean;
}

export interface DetailedSchedule extends WppSchedule {
  customer: Customer | null;
}
interface GetNotificationsParams {
  page: number;
  pageSize: number;
}

interface GetNotificationsResponse {
  notifications: AppNotification[];
  totalCount: number;
}

interface SendMessageOptions {
  onPrepared?: (fileId: number | undefined) => void;
  idempotencyKey?: string;
  clientId?: number;
  fileId?: number;
  sendAsChatOwner?: boolean;
  contactId: number;
  text: string;
  quotedId?: number | null;
  chatId?: number | null;
  file?: File;
  readyMessageId?: number;
  sendAsDocument: boolean;
  sendAsAudio: boolean;
}

interface TracedSendMessageOptions extends SendMessageOptions {
  fileId?: number;
  traceId?: string;
}

interface IWhatsappContext {
  messageSync: SyncStatus;
  pullNewMessages: () => void;
  mentionDirectoryRef: React.RefObject<MentionDirectory>;
  wppApi: React.RefObject<WhatsappClient>;
  chats: DetailedChat[];
  chat: WppChatWithDetailsAndMessages | undefined;
  messages: Record<number, WppMessage[]>;
  sectors: { id: number; name: string }[];
  currentChat: DetailedChat | DetailedInternalChat | null;
  currentChatMessages: WppMessage[];
  monitorSchedules: DetailedSchedule[];
  openChat: (chat: DetailedChat, preloadedMessages?: WppMessage[], markAsRead?: boolean) => void;
  setCurrentChat: Dispatch<SetStateAction<DetailedChat | DetailedInternalChat | null>>;
  setCurrentChatMessages: Dispatch<SetStateAction<WppMessage[]>>;
  sendMessage: (to: string, data: SendMessageOptions) => Promise<WppMessage>;
  lookupMessageAttempt: (clientId: number, key: string) => Promise<WppMessage | null>;
  editMessage: (messageId: string, newText: string, isInternal?: boolean) => Promise<void>;
  reactToMessage: (message: WppMessage, emoji: string) => Promise<MessageReactionSnapshot>;
  forwardMessages: (data: ForwardMessagesData) => Promise<void>;
  transferAttendance: (chatId: number, target: ChatTransferTarget, signal?: AbortSignal, reason?: string) => Promise<void>;
  transferToSector: (chatId: number, sectorId: number, reason?: string) => Promise<void>;
  chatFilters: ChatsFiltersState;
  getChatsMonitor: () => void;
  getMonitorSchedules: () => void;
  changeChatFilters: ActionDispatch<[ChangeFiltersAction]>;
  finishChat: (chatId: number, resultId: number, scheduleDate?: Date | null, signal?: AbortSignal, repurchase?: RepurchaseConfirmation) => Promise<void>;
  startChatByContactId: (contactId: number, template?: SendTemplateData, destination?: StartChatDestination, openOnStart?: boolean, monitor?: boolean) => Promise<{ id: number }>;
  updateChatContact: (contactId: number, newName: string, newCustomer?: Customer | null, newPhone?: string) => void;
  currentChatRef: React.RefObject<DetailedChat | DetailedInternalChat | null>;
  monitorChats: DetailedChat[];
  getChats: () => void;
  getChatById: (chatId: number) => void;
  createSchedule: (chat: WppChat, date: Date) => Promise<void>;
  notifications: AppNotification[];
  getNotifications: (params: GetNotificationsParams) => Promise<GetNotificationsResponse>;
  markAllAsReadNotification: () => void;
  markAsReadNotificationById: (notificationId: number) => Promise<void>;
  notificationPreferences: UserNotificationPreferences;
  updateNotificationPreferences: (payload: Partial<UserNotificationPreferences>) => Promise<void>;
  refreshNotificationPreferences: () => Promise<void>;
  templates: MessageTemplate[];
  parameters: Record<string, string>;
  tenantPolicy: TenantUiPolicy | null;
  whatsappSectorId: number | null;
  refreshParameters: () => Promise<void>;
  loadChatMessages: (chat: DetailedChat) => Promise<WppMessage[]>;
  globalChannel: React.RefObject<WppClient | null>;
  chatsChannels: React.RefObject<Map<number, number>>;
  channels: WppClient[];
  loaded: boolean;
  initializationFailed?: boolean;
  retryInitialization?: () => void;
  selectedChannel: WppClient | null;
  setSelectedChannel: Dispatch<SetStateAction<WppClient | null>>;
  isReadOnlyMode: boolean;
  prepareReadOnlyOpen: (enabled: boolean) => void;
  updateChatPriority: (chatId: number, priority: WppChatPriority, signal?: AbortSignal) => Promise<void>;
  updateChatPreference: (
    type: "wpp" | "internal",
    chatId: number,
    action: "pin" | "unpin" | "read" | "unread",
  ) => Promise<{ isPinned: boolean; isMarkedUnread: boolean }>;
}

interface WhatsappProviderProps {
  children: ReactNode;
}

export interface MessageTemplate {
  id: string;
  name: string;
  language: string;
  category: string;
  status: string;
  text: string;
  source: string;
  raw: any;
  variableSources?: TemplateVariableSource[];
}

export interface WppClient {
  id: number;
  name: string;
  type: "WWEBJS" | "REMOTE" | "WABA" | "GUPSHUP";
}

interface SectorData {
  defaultClientId: number;
  id: number;
  instance: string;
  name: string;
  receiveChats: boolean;
  startChats: boolean;
}

export const WPP_BASE_URL = process.env["NEXT_PUBLIC_WHATSAPP_URL"] || "http://localhost:8005";
export const FILES_BASE_URL =
  process.env["NEXT_PUBLIC_FILES_URL"] || "https://inpulse.infotecrs.inf.br";
export const NOTIFICATIONS_PER_PAGE = 15;
export const WhatsappContext = createContext({} as IWhatsappContext);

export default function WhatsappProvider({ children }: WhatsappProviderProps) {
  const { token, instance, user, impersonating } = useContext(AuthContext);
  const sessionScope = JSON.stringify([
    instance,
    user?.CODIGO,
    user?.SETOR,
    user?.NIVEL,
    user?.ATIVO,
    !!token,
  ]);
  const liveAuth = useRef({ token, user, instance, scope: sessionScope });
  liveAuth.current = { token, user, instance, scope: sessionScope };
  const { socket } = useContext(SocketContext);
  const mentionDirectoryRef = useRef<MentionDirectory>(EMPTY_MENTION_DIRECTORY);
  const mentionScope = `${instance}:${user?.CODIGO ?? ""}`;
  const mentionScopeRef = useRef(mentionScope);
  if (mentionScopeRef.current !== mentionScope || !token) {
    mentionScopeRef.current = mentionScope;
    mentionDirectoryRef.current = EMPTY_MENTION_DIRECTORY;
  }

  const [channels, setChannels] = useState<WppClient[]>([]);
  const globalChannel = useRef<WppClient | null>(null);
  const chatsChannels = useRef(new Map<number, number>());
  const userInitiatedChatContactId = useRef<number | null>(null);
  const [chats, setChatsState] = useState<DetailedChat[]>([]);
  const setChats = useCallback((update: SetStateAction<DetailedChat[]>) => {
    setChatsState((previous) =>
      preserveChatMentionHistory(
        previous,
        typeof update === "function" ? update(previous) : update,
      ),
    );
  }, []);
  const [chat, setChat] = useState<WppChatWithDetailsAndMessages | undefined>();
  const [currentChat, setCurrentChat] = useState<DetailedChat | DetailedInternalChat | null>(null);
  const currentChatRef = useRef<DetailedChat | null>(null);
  const [currentChatMessages, setCurrentChatMessagesState] = useState<WppMessage[]>([]);
  const [messages, setMessagesState] = useState<Record<number, WppMessage[]>>({});
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const setMessages = useCallback((update: SetStateAction<Record<number, WppMessage[]>>) => {
    setMessagesState((previous) =>
      preserveMentionHistoryCache(
        previous,
        preserveReactionHistoryCache(
          previous,
          typeof update === "function" ? update(previous) : update,
        ),
      ),
    );
  }, []);
  const setCurrentChatMessages = useCallback((update: SetStateAction<WppMessage[]>) => {
    setCurrentChatMessagesState((previous) => {
      const incoming = typeof update === "function" ? update(previous) : update;
      const contacts = new Set(
        incoming.map((message) => message.contactId).filter((id): id is number => !!id),
      );
      const known = [...contacts].flatMap((id) => messagesRef.current[id] ?? []);
      return preserveMentionHistory(
        preserveMentionHistory(previous, known),
        preserveMentionHistory(
          previous,
          preserveReactionHistory(
            preserveReactionHistory(previous, known),
            preserveReactionHistory(previous, incoming),
          ),
        ),
      );
    });
  }, []);
  const [sectors, setSectors] = useState<SectorData[]>([]);
  const api = useRef(new WhatsappClient(WPP_BASE_URL));
  const refreshSyncRef = useRef<() => void>(() => {});
  const manualSyncRef = useRef<() => void>(() => {});
  const [messageSync, setMessageSync] = useState<SyncStatus>({ isRefreshing: false, error: false, lastSuccessAt: null });
  useEffect(() => { setMessageSync({ isRefreshing: false, error: false, lastSuccessAt: null }); }, [sessionScope]);
  useEffect(() => {
    api.current.setAuth(token || "");
    if (token) usersService.setAuth(token);
  }, [token]);
  const [monitorChats, setMonitorChats] = useState<DetailedChat[]>([]);
  const [monitorSchedules, setMonitorSchedules] = useState<DetailedSchedule[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [templates, setTemplates] = useState<Array<MessageTemplate>>([]);
  const [parameters, setParameters] = useState<Record<string, string>>(DEFAULT_FEATURE_PARAMETERS);
  const [tenantPolicy, setTenantPolicy] = useState<TenantUiPolicy | null>(null);
  const [sectorSessionScope, setSectorSessionScope] = useState("");
  const sectorSnapshotKey = useRef("");
  const [sectorReload, setSectorReload] = useState(0);
  const [initializationFailedScope, setInitializationFailedScope] = useState<string | null>(null);
  const retryInitialization = useCallback(() => {
    setInitializationFailedScope(null);
    setSectorReload((current) => current + 1);
  }, []);
  const refreshParameters = useCallback(async () => {
    const scope = liveAuth.current.scope;
    const response = await api.current.ax.get<{ parameters: Record<string, string>; tenantPolicy?: TenantUiPolicy | null }>("/api/whatsapp/session/parameters");
    if (scope === liveAuth.current.scope) {
      const metadata = readWhatsappSessionMetadata(liveAuth.current.instance, response.data);
      setParameters(resolveFeatureParameters(liveAuth.current.instance, metadata.parameters));
      setTenantPolicy(metadata.tenantPolicy);
      if (sectorSnapshotKey.current !== sectorNamespaceKey(liveAuth.current.instance, liveAuth.current.user?.SETOR, metadata.tenantPolicy)) {
        setSectorReload(value => value + 1);
      }
    }
  }, []);
  const [selectedChannel, setSelectedChannel] = useState<WppClient | null>(null);
  const sendScope = JSON.stringify([instance, user?.CODIGO, !!token]);
  const sendSession = useRef({ scope: sendScope, controller: new AbortController() });
  if (sendSession.current.scope !== sendScope) {
    sendSession.current.controller.abort();
    sendSession.current = { scope: sendScope, controller: new AbortController() };
  }
  const renderSendSession = sendSession.current;
  const sendCoordinator = useRef(new MessageSendCoordinator());
  useEffect(() => {
    if (sendSession.current.controller.signal.aborted) {
      sendSession.current.controller = new AbortController();
    }
    const controller = sendSession.current.controller;
    return () => controller.abort();
  }, [sendScope]);
  const [notificationPreferences, setNotificationPreferences] =
    useState<UserNotificationPreferences>(createDefaultNotificationPreferences());
  const notificationPreferencesRef = useRef<UserNotificationPreferences>(
    createDefaultNotificationPreferences(),
  );

  const sendTracedFileMessage = useCallback(
    async (clientId: number, to: string, data: TracedSendMessageOptions, signal: AbortSignal) => {
      signal.throwIfAborted();
      return api.current.sendMessage(String(clientId), to, data, signal);
    },
    [],
  );
  const [isReadOnlyMode, setIsReadOnlyMode] = useState(false);
  const pendingReadOnlyOpenRef = useRef(false);

  const [loaded, setLoaded] = useState(false);
  const sectorNamespace = resolveSectorNamespace(instance, user?.SETOR, tenantPolicy);
  const scopedSectors = sectorSessionScope === sessionScope ? approvedWhatsappSectors(sectorNamespace, sectors) : [];
  const workspaceReady = loaded && sectorSessionScope === sessionScope &&
    sectorSnapshotKey.current === sectorNamespaceKey(instance, user?.SETOR, tenantPolicy) && sectorNamespace.mode !== "blocked" &&
    (sectorNamespace.mode !== "mapped" || scopedSectors.some(sector => sector.id === sectorNamespace.whatsappSectorId));
  const whatsappSectorId = workspaceReady ? sectorNamespace.whatsappSectorId : null;
  const avatarChat = workspaceReady && token && currentChat?.chatType === "wpp" &&
    currentChat.instance === instance && currentChat.avatarEligible && !currentChat.contact?.isDeleted &&
    !currentChat.contact?.whatsappId?.endsWith("@g.us") ? currentChat : null;
  const avatarChatId = avatarChat?.id;
  const avatarContactId = avatarChat?.contactId;

  useEffect(() => {
    if (!avatarChatId || avatarChatId < 0 || !avatarContactId) return;

    const matchesChat = (chat: DetailedChat | DetailedInternalChat | null): chat is DetailedChat =>
      chat?.chatType === "wpp" && chat.instance === instance && chat.id === avatarChatId &&
      chat.contactId === avatarContactId && chat.avatarEligible === true;

    return watchChatAvatar(async (signal) => {
      const session = liveAuth.current;
      if (session.scope !== sessionScope || !session.token || !matchesChat(currentChatRef.current)) {
        throw new DOMException("Conversa alterada", "AbortError");
      }
      return api.current.refreshChatAvatar(avatarChatId, signal);
    }, (result) => {
      const active = currentChatRef.current;
      if (liveAuth.current.scope !== sessionScope || !matchesChat(active)) return;
      const update = (chat: DetailedChat) => {
        if (liveAuth.current.scope !== sessionScope || !matchesChat(chat)) return chat;
        const avatarUrl = result.status === "pending" && !result.avatarUrl ? chat.avatarUrl : result.avatarUrl;
        const avatarOriginalAvailable = result.avatarOriginalAvailable ??
          (result.status === "pending" ? chat.avatarOriginalAvailable : undefined);
        return chat.avatarUrl === avatarUrl && chat.avatarOriginalAvailable === avatarOriginalAvailable
          ? chat
          : { ...chat, avatarUrl, avatarOriginalAvailable };
      };

      const updated = update(active);
      if (updated === active) return;
      currentChatRef.current = updated;
      setCurrentChat((previous) => matchesChat(previous) ? update(previous) : previous);
      setChats((previous) => previous.map(update));
    });
  }, [avatarChatId, avatarContactId, instance, sessionScope, setChats]);

  const updateChatPriority = useCallback(async (chatId: number, priority: WppChatPriority, signal?: AbortSignal) => {
    const scope = liveAuth.current.scope;
    const confirmed = await api.current.updateChatPriority(chatId, priority, signal);
    if (scope !== liveAuth.current.scope) return;
    const update = (chat: DetailedChat) => chat.id === chatId ? { ...chat, priority: confirmed } : chat;
    setChats((previous) => previous.map(update));
    setMonitorChats((previous) => previous.map(update));
    setCurrentChat((chat) => chat?.chatType === "wpp" ? update(chat) : chat);
    if (currentChatRef.current?.chatType === "wpp") {
      currentChatRef.current = update(currentChatRef.current);
    }
  }, [setChats]);

  const updateChatPreference = useCallback(
    async (
      type: "wpp" | "internal",
      chatId: number,
      action: "pin" | "unpin" | "read" | "unread",
    ) => {
      const result = await api.current.updateChatPreference(type, chatId, action);
      const apply = (chat: DetailedChat | DetailedInternalChat) =>
        chat.id === chatId && chat.chatType === type
          ? {
              ...chat,
              isPinned: result.isPinned,
              isUnread: action === "read" ? false : action === "unread" ? true : chat.isUnread,
            }
          : chat;
      setChats((previous) => previous.map((chat) => apply(chat) as DetailedChat));
      return result;
    },
    [setChats],
  );

  useEffect(() => {
    notificationPreferencesRef.current = notificationPreferences;
  }, [notificationPreferences]);

  const refreshNotificationPreferences = useCallback(async () => {
    const session = liveAuth.current;
    if (session.scope !== sessionScope) return;
    if (!session.token || !session.user) {
      setNotificationPreferences(createDefaultNotificationPreferences());
      return;
    }

    usersService.setAuth(session.token);

    try {
      const data = await usersService.getUserNotificationPreferences(session.user.CODIGO);
      if (liveAuth.current.scope !== sessionScope) return;
      setNotificationPreferences(normalizeNotificationPreferences(data));
    } catch {
      if (liveAuth.current.scope !== sessionScope) return;
      setNotificationPreferences(createDefaultNotificationPreferences());
    }
  }, [sessionScope]);

  const updateNotificationPreferences = useCallback(
    async (payload: Partial<UserNotificationPreferences>) => {
      if (!token || !user) {
        throw new Error("Sessão indisponível para salvar preferências de notificação.");
      }

      usersService.setAuth(token);
      const updated = await usersService.upsertUserNotificationPreferences(user.CODIGO, payload);
      setNotificationPreferences(normalizeNotificationPreferences(updated));
    },
    [token, user],
  );

  const emitPolicyNotification = useCallback(
    (payload: {
      event: keyof UserNotificationPreferences["events"];
      title: string;
      body: string;
      isChatFocused: boolean;
      pushUserId?: number;
    }) => {
      const prefs = notificationPreferencesRef.current;

      if (
        !shouldDispatchNotification(prefs, {
          event: payload.event,
          isChatFocused: payload.isChatFocused,
        })
      ) {
        return;
      }

      const pushUserId = payload.pushUserId;
      dispatchConfiguredNotification(prefs, payload.event, {
        title: payload.title,
        body: payload.body,
        icon: HorizontalLogo.src,
        isPushRegistered: pushUserId && pushUserId === user?.CODIGO && !impersonating
          ? () => isDevicePushRegistered({ instance, userId: pushUserId })
          : undefined,
      });
    },
    [impersonating, instance, user?.CODIGO],
  );

  const prepareReadOnlyOpen = useCallback((enabled: boolean) => {
    pendingReadOnlyOpenRef.current = enabled;
  }, []);

  function setUniqueCurrentChatMessages(update: SetStateAction<WppMessage[]>) {
    setCurrentChatMessages((prev) => {
      const next =
        typeof update === "function" ? (update as (p: WppMessage[]) => WppMessage[])(prev) : update;

      const seen = new Set<string | number>();
      const deduped: WppMessage[] = [];

      for (const msg of next || []) {
        const id = msg.id;
        if (id == null) {
          deduped.push(msg);
          continue;
        }
        if (!seen.has(id)) {
          seen.add(id);
          deduped.push(msg);
        }
      }

      return deduped;
    });
  }

  const [chatFilters, changeChatFilters] = useReducer(chatsFilterReducer, {
    search: "",
    showingType: "all",
    sortBy: "lastMessage",
    sortOrder: "desc",
  });

  const historyRequestId = useRef(0);
  const openChat = useCallback(
    (chat: DetailedChat, preloadedMessages?: WppMessage[], markAsRead = true) => {
      const requestId = ++historyRequestId.current;
      setCurrentChat(chat);
      // Se há mensagens pré-carregadas, usa elas; senão, pega do estado messages

      const messagesToUse =
        preloadedMessages !== undefined ? preloadedMessages : messages[chat.contactId || 0] || [];

      setUniqueCurrentChatMessages(messagesToUse);
      currentChatRef.current = chat;

      // Initial loading only fetches summaries. Load history for the opened chat.
      if (preloadedMessages === undefined && chat.id && chat.contactId) {
        const scope = liveAuth.current.scope;
        void api.current.getChatById(chat.id).then((result) => {
          if (requestId !== historyRequestId.current || liveAuth.current.scope !== scope || currentChatRef.current?.id !== chat.id ||
              currentChatRef.current?.chatType !== "wpp") return;
          setUniqueCurrentChatMessages((current) => {
            const merged = new Map((result.messages || []).map((message) => [message.id, message]));
            // Keep socket updates received while the history request was pending.
            for (const message of current) merged.set(message.id, message);
            return [...merged.values()].sort((a, b) => a.id - b.id);
          });
        }).catch(() => {
          if (requestId === historyRequestId.current && liveAuth.current.scope === scope && currentChatRef.current?.id === chat.id) {
            toast.error("Falha ao carregar o histórico. Abra a conversa novamente para tentar.");
          }
        });
      }

      if (markAsRead && chat.contactId && globalChannel.current) {
        api.current.markContactMessagesAsRead(chat.contactId);

        setChats((prev) =>
          prev.map((c) => {
            if (c.id === chat.id) {
              return {
                ...c,
                isUnread: false,
              };
            }
            return c;
          }),
        );
      }
    },
    [messages],
  );

  const updateChatContact = useCallback(
    (contactId: number, newName: string, newCustomer?: Customer | null, newPhone?: string) => {
      const update = (chat: DetailedChat): DetailedChat => {
        if (!chat.contact || chat.contactId !== contactId) return chat;
        return {
          ...chat,
          contact: {
            ...chat.contact,
            name: newName,
            ...(newPhone ? { phone: newPhone } : {}),
            ...(newCustomer !== undefined && { customerId: newCustomer?.CODIGO }),
          },
          ...(newCustomer !== undefined && { customer: newCustomer }),
        };
      };
      setChats((previous) => previous.map(update));
      if (currentChatRef.current) {
        currentChatRef.current = update(currentChatRef.current);
      }
      setCurrentChat((previous) => previous?.chatType === "wpp" ? update(previous) : previous);
    },
    [setChats],
  );

  const finishChat = useCallback(
    async (chatId: number, resultId: number, scheduleDate?: Date | null, signal?: AbortSignal, repurchase?: RepurchaseConfirmation) => {
      const scope = liveAuth.current.scope;
      api.current.setAuth(token || "");
      try {
        const pending = await api.current.finishChatById(chatId, resultId, scheduleDate, signal, repurchase);
        if (pending && scope === liveAuth.current.scope) {
          toast.info("Conversa finalizada. O retorno no CRM aguarda aprovação da supervisão.");
        }
      } catch (failure) {
        if (scope === liveAuth.current.scope && scheduleHolidayError(failure)?.chatFinished) {
          setMonitorChats((prev) => prev.filter((chat) => chat.id !== chatId));
          refreshSyncRef.current();
        }
        throw failure;
      }
      if (scope !== liveAuth.current.scope) return;
      setMonitorChats((prev) => prev.filter((c) => c.id !== chatId));
    },
    [api, token],
  );

  const transferAttendance = useCallback(
    async (chatId: number, target: ChatTransferTarget, signal?: AbortSignal, reason?: string) => {
      const scope = liveAuth.current.scope;
      api.current.setAuth(token || "");
      await api.current.transferAttendance(chatId, target, signal, reason);
      if (scope !== liveAuth.current.scope) return;

      const userId = typeof target === "number" ? target : undefined;
      const walletId = typeof target === "number" ? undefined : target.walletId;
      if (walletId !== undefined || userId === -1 || userId === liveAuth.current.user?.CODIGO) {
        refreshSyncRef.current();
      } else {
        setChats((prev) => prev.filter((chat) => chat.id !== chatId));
      }
      setMonitorChats((previous) => previous.map((chat) =>
        chat.id === chatId ? { ...chat, userId, walletId } : chat,
      ));
    },
    [api, token],
  );

  const transferToSector = useCallback(async (chatId: number, sectorId: number, reason?: string) => {
    const scope = liveAuth.current.scope;
    api.current.setAuth(token || "");
    await api.current.transferToSector(chatId, sectorId, reason);
    if (scope !== liveAuth.current.scope) return;
    setChats((prev) => prev.filter((chat) => chat.id !== chatId));
    setCurrentChat((chat) => chat?.chatType === "wpp" && chat.id === chatId ? null : chat);
    setMonitorChats((prev) => prev.filter((chat) => chat.id !== chatId));
  }, [api, token]);

  const sendMessageRequest = useCallback(
    async (to: string, data: SendMessageOptions, signal: AbortSignal): Promise<WppMessage> => {
      let traceId: string | null = null;
      let dispatched = false;
      let stage: SendStage = "prepare";
      try {
        signal.throwIfAborted();
        const channelId = data.clientId ?? selectedChannel?.id;
        if (!instance) {
          throw new Error("Instância não encontrada. Recarregue a página e tente novamente.");
        }
        if (!channelId) {
          throw new Error("Nenhum canal selecionado para enviar a mensagem.");
        }

        if (!data.file) {
          data.onPrepared?.(data.fileId);
          stage = "request";
          dispatched = true;
          return await api.current.sendMessage(
            String(channelId),
            to,
            {
              ...data,
              ...(data.fileId && data.idempotencyKey ? { traceId: data.idempotencyKey } : {}),
            },
            signal,
          );
        }

        traceId = data.idempotencyKey || createFileUploadTraceId("whatsapp-send-file");
        const flowStartedAt = Date.now();
        logFileUploadTrace(traceId, "frontend.whatsapp.send-file.start", {
          instance,
          channelId,
          contactId: data.contactId,
          chatId: data.chatId,
          to,
          fileName: data.file.name,
          fileSize: data.file.size,
          fileType: data.file.type,
          sendAsAudio: data.sendAsAudio,
          sendAsDocument: data.sendAsDocument,
        });

        const hashStartedAt = Date.now();
        stage = "hash";
        const sha256 = await getFileSHA256(data.file);
        logFileUploadTrace(traceId, "frontend.whatsapp.hash.ready", {
          elapsedMs: Date.now() - hashStartedAt,
          sha256,
        });

        const dedupeStartedAt = Date.now();
        stage = "file-lookup";
        const res = await filesService.getFileByHash(instance, sha256);
        logFileUploadTrace(traceId, "frontend.whatsapp.dedupe.checked", {
          elapsedMs: Date.now() - dedupeStartedAt,
          foundExistingFile: !!res.file,
          existingFileId: res.file?.id,
        });

        if (!!res.file) {
          const sendFileData = {
            ...data,
            idempotencyKey: data.idempotencyKey,
            contactId: data.contactId,
            text: data.text,
            chatId: data.chatId,
            fileId: res.file.id,
            quotedId: data.quotedId,
            sendAsAudio: data.sendAsAudio,
            sendAsChatOwner: data.sendAsChatOwner,
            sendAsDocument: data.sendAsDocument,
            readyMessageId: data.readyMessageId,
            traceId,
          };

          logFileUploadTrace(traceId, "frontend.whatsapp.send-message.start", {
            mode: "dedupe-hit",
            fileId: res.file.id,
            elapsedMs: Date.now() - flowStartedAt,
          });
          signal.throwIfAborted();
          data.onPrepared?.(res.file.id);
          dispatched = true;
          stage = "request";
          const message = await sendTracedFileMessage(channelId, to, sendFileData, signal);
          logFileUploadTrace(traceId, "frontend.whatsapp.send-message.success", {
            mode: "dedupe-hit",
            elapsedMs: Date.now() - flowStartedAt,
          });

          return message;
        }

        stage = "upload";
        const uploadedFile = await filesService.uploadBrowserFile({
          instance,
          dirType: FileDirType.PUBLIC,
          file: data.file,
          contentHash: sha256,
          traceId,
        });
        logFileUploadTrace(traceId, "frontend.whatsapp.upload.completed", {
          elapsedMs: Date.now() - flowStartedAt,
          uploadedFileId: uploadedFile.id,
          uploadedFileSize: uploadedFile.size,
        });

        logFileUploadTrace(traceId, "frontend.whatsapp.send-message.start", {
          mode: "uploaded",
          fileId: uploadedFile.id,
          elapsedMs: Date.now() - flowStartedAt,
        });
        signal.throwIfAborted();
        data.onPrepared?.(uploadedFile.id);
        dispatched = true;
        stage = "request";
        const message = await sendTracedFileMessage(
          channelId,
          to,
          {
            ...data,
            idempotencyKey: data.idempotencyKey,
            contactId: data.contactId,
            text: data.text,
            chatId: data.chatId,
            fileId: uploadedFile.id,
            quotedId: data.quotedId,
            sendAsAudio: data.sendAsAudio,
            sendAsChatOwner: data.sendAsChatOwner,
            sendAsDocument: data.sendAsDocument,
            readyMessageId: data.readyMessageId,
            traceId,
          },
          signal,
        );
        logFileUploadTrace(traceId, "frontend.whatsapp.send-file.success", {
          elapsedMs: Date.now() - flowStartedAt,
          fileId: uploadedFile.id,
        });
        return message;
      } catch (err) {
        traceId && logFileUploadTraceError(traceId, "frontend.whatsapp.send-file.error", err);
        const stagedError = new MessageSendStageError(stage, err);
        if (!dispatched && !signal.aborted) {
          throw new DefinitiveMessageSendError(
            err instanceof Error ? err.message : "Não foi possível preparar a mensagem para envio.",
            stagedError,
          );
        }
        throw stagedError;
      }
    },
    [instance, selectedChannel, sendTracedFileMessage],
  );

  const registerPersistedMessage = useCallback((message: WppMessage) => {
    const contactId = message.contactId;
    if (!contactId) return;
    const merge = (previous: WppMessage[]) => {
      const existing = previous.find((item) => item.id === message.id);
      if (!existing) return [...previous, message].sort((a, b) => a.id - b.id);
      return previous.map((item) =>
        item.id === message.id
          ? { ...item, ...message, status: compareMessageStatus(item.status, message.status) }
          : item,
      );
    };
    setMessages((previous) => ({ ...previous, [contactId]: merge(previous[contactId] ?? []) }));
    const activeChat = currentChatRef.current;
    if (activeChat?.chatType === "wpp" && activeChat.contactId === message.contactId) {
      setCurrentChatMessages(merge);
    }
    setChats((previous) =>
      previous.map((chat) =>
        chat.id === message.chatId && (!chat.lastMessage || chat.lastMessage.id <= message.id)
          ? {
              ...chat,
              lastMessage:
                chat.lastMessage?.id === message.id
                  ? {
                      ...chat.lastMessage,
                      ...message,
                      status: compareMessageStatus(chat.lastMessage.status, message.status),
                    }
                  : message,
            }
          : chat,
      ),
    );
  }, []);

  const lookupMessageAttempt = useCallback(
    async (clientId: number, key: string): Promise<WppMessage | null> => {
      const session = renderSendSession;
      const signal = session.controller.signal;
      signal.throwIfAborted();
      if (sendSession.current !== session || !token || !user) {
        throw new Error("Sessão indisponível para consultar o envio.");
      }
      const message = await api.current.getMessageAttempt(String(clientId), key, signal);
      signal.throwIfAborted();
      if (sendSession.current !== session) {
        throw new Error("A sessão mudou durante a consulta do envio.");
      }
      if (message) registerPersistedMessage(assertPersistedMessage(message));
      return message;
    },
    [renderSendSession, token, user, registerPersistedMessage],
  );

  const sendMessage = useCallback(
    async (to: string, data: SendMessageOptions): Promise<WppMessage> => {
      // Bind the request to the session that produced this callback.
      const session = renderSendSession;
      const signal = session.controller.signal;
      const clientId = data.clientId ?? selectedChannel?.id;
      if (!instance || !token || !user)
        throw new DefinitiveMessageSendError("Sessão indisponível para envio.");
      if (!clientId)
        throw new DefinitiveMessageSendError("Nenhum canal selecionado para enviar a mensagem.");
      signal.throwIfAborted();
      const key = data.idempotencyKey ?? createMessageAttemptKey();
      return sendCoordinator.current.run(`${session.scope}:${clientId}`, key, async () => {
        signal.throwIfAborted();
        const message = data.idempotencyKey
          ? await sendIdentifiedMessage(
              { ...data, clientId, idempotencyKey: key },
              (request) => sendMessageRequest(to, request, signal),
              (attemptKey) => api.current.getMessageAttempt(String(clientId), attemptKey, signal),
              signal,
            )
          : await sendDirectMessage({ ...data, clientId }, (request) =>
              sendMessageRequest(to, request, signal),
            );
        signal.throwIfAborted();
        registerPersistedMessage(message);
        return message;
      });
    },
    [
      instance,
      token,
      user,
      selectedChannel,
      sendMessageRequest,
      registerPersistedMessage,
      renderSendSession,
    ],
  );

  const editMessage = useCallback(
    async (messageId: string, newText: string, isInternal: boolean = false) => {
      const channelId = selectedChannel?.id ?? globalChannel.current?.id;

      if (!channelId) {
        throw new Error("Nenhum canal WhatsApp disponível para editar a mensagem.");
      }

      await api.current.editMessage(String(channelId), messageId, newText, isInternal);
    },
    [selectedChannel],
  );

  const applyConfirmedReaction = useCallback((snapshot: MessageReactionSnapshot) => {
    MessageReactionHandler(setMessages, setCurrentChatMessages, currentChatRef, "http")(snapshot);
  }, []);
  const requestReaction = useCallback(
    (target: MessageReactionTarget, emoji: string, signal: AbortSignal) => {
      if (isReadOnlyMode)
        return Promise.reject(new Error("Esta conversa está em modo somente leitura."));
      if (!target.clientId)
        return Promise.reject(new Error("A mensagem não possui canal WhatsApp identificado."));
      return api.current.setMessageReaction(target.clientId, target.messageId, emoji, signal);
    },
    [isReadOnlyMode],
  );
  const confirmReaction = useConfirmedReaction(requestReaction, applyConfirmedReaction);
  const reactToMessage = useCallback(
    (message: WppMessage, emoji: string) => {
      const channel = channels.find((item) => item.id === message.clientId);
      if (!canReactToWhatsappMessage(message, channel?.type, currentChatRef.current)) {
        return Promise.reject(
          new Error("Reações não estão disponíveis para esta mensagem ou canal."),
        );
      }
      return confirmReaction(
        { messageType: "wpp", messageId: message.id, clientId: message.clientId },
        emoji,
      );
    },
    [channels, confirmReaction],
  );

  useEffect(
    () =>
      socket.subscribe(
        SocketEventType.WppMessageReaction,
        MessageReactionHandler(setMessages, setCurrentChatMessages, currentChatRef),
      ),
    [socket],
  );

  const getChatsMonitor = useCallback(() => {
    if (typeof token === "string" && token.length > 0 && api.current) {
      api.current.setAuth(token);
      api.current.getChatsMonitor().then(({ chats, messages }) => {
        const { chatsMessages, detailedChats } = processChatsAndMessages(chats, messages);
        setMonitorChats(detailedChats);
        setMessages(chatsMessages);
      }).catch((error) => {
        if (!readRequestLimitMessage(error)) toast.error("Falha ao carregar a monitoria.");
      });
    } else {
      setMonitorChats([]);
      setMessages({});
    }
  }, [token, api.current]);

  const getMonitorSchedules = useCallback(() => {
    if (typeof token === "string" && token.length > 0 && api.current) {
      api.current.setAuth(token);
      api.current.getSchedules().then((res) => {
        setMonitorSchedules(res.data as DetailedSchedule[]);
      });
    } else {
      setMonitorSchedules([]);
    }
  }, [token, api.current]);

  const markAsReadNotificationById = useCallback(
    async (notificationId: number) => {
      try {
        if (!token) return;
        await api.current.markOneAsReadNotification(notificationId);
        setNotifications((prev) =>
          prev.map((notif) => (notif.id === notificationId ? { ...notif, read: true } : notif)),
        );
      } catch {
        toast.error("Falha ao marcar notificação como lida!");
      }
    },
    [token],
  );

  const getNotifications = useCallback(
    async ({
      page,
      pageSize,
    }: {
      page: number;
      pageSize: number;
    }): Promise<{ notifications: AppNotification[]; totalCount: number }> => {
      const session = liveAuth.current;
      if (session.scope !== sessionScope) return { notifications: [], totalCount: 0 };
      if (!session.token) {
        setNotifications([]);
        return { notifications: [], totalCount: 0 };
      }

      api.current.setAuth(session.token);

      const response = await api.current.getNotifications({
        page,
        pageSize,
      });
      if (liveAuth.current.scope !== sessionScope) {
        return { notifications: [], totalCount: 0 };
      }

      const notificationsData = response?.data;
      const newNotifications = Array.isArray(notificationsData?.notifications)
        ? notificationsData.notifications
        : [];
      const totalCount =
        typeof notificationsData?.totalCount === "number" ? notificationsData.totalCount : 0;

      if (page === 1) {
        setNotifications(newNotifications);
      } else {
        setNotifications((prevNotifications) => [...prevNotifications, ...newNotifications]);
      }

      return { notifications: newNotifications, totalCount };
    },
    [sessionScope],
  );

  const markAllAsReadNotification = useCallback(async () => {
    if (!(typeof token === "string" && token.length > 0 && api.current)) return;

    try {
      api.current.setAuth(token);
      await api.current.markAllAsReadNotification();

      setNotifications((prevNotifications) =>
        prevNotifications.map((notif) => ({
          ...notif,
          read: true,
        })),
      );
      toast.success("Todas as notificações foram marcadas como lidas.");
    } catch (error) {
      toast.error("Falha ao marcar as notificações como lidas.");
      console.error("Erro ao marcar notificações como lidas:", error);
    }
  }, [token, api.current]);

  const createSchedule = useCallback(
    async (chat: WppChat, date: Date) => {
      try {
        await api.current.createSchedule({
          chatId: chat.id,
          contactId: chat.contactId!,
          scheduledFor: user!.CODIGO,
          sectorId: chat.sectorId!,
          date,
        });

        toast.success("Agendamento criado com sucesso!");
      } catch (err) {
        toast.error("Falha ao criar agendamento\n" + sanitizeErrorMessage(err));
        console.error("Falha ao criar agendamento", err);
      }
    },
    [user],
  );

  const loadChatMessages = useCallback(async (chat: DetailedChat) => {
    if (!chat.id) return [];

    if (chat.contactId) {
      const res = await api.current.getChatById(chat.id);
      const loadedMessages = res.messages || [];
      setMessages((prev) => ({ ...prev, [chat.contactId || 0]: loadedMessages }));
      return loadedMessages;
    }
    return [];
  }, []);

  const getChatById = useCallback(async (chatId: number) => {
    if (!chatId) return;
    const res = await api.current.getChatById(chatId);
    setChat(res);
    return res;
  }, []);

  const forwardMessages = useCallback(
    async (data: ForwardMessagesData) => {
      try {
        api.current.setAuth(token || "");
        const channelId = selectedChannel?.id ?? globalChannel.current?.id;

        if (!channelId) {
          toast.error("Nenhum canal WhatsApp disponível para encaminhar mensagens.");
          return;
        }

        await api.current.forwardMessages(String(channelId), data);
        toast.success("Mensagens encaminhadas com sucesso!");
      } catch (err) {
        const errorMessage = sanitizeErrorMessage(err);
        toast.error(`Falha ao encaminhar mensagens: ${errorMessage}`);
        console.error("Falha ao encaminhar mensagens", err);
      }
    },
    [selectedChannel, token],
  );

  const getChats = useCallback(() => {
    refreshSyncRef.current();
  }, []);

  const startChatByContactId = useCallback(
    async (contactId: number, template?: SendTemplateData, destination?: StartChatDestination, openOnStart = true, monitor = false) => {
      api.current.setAuth(token || "");
      if (openOnStart) {
        pendingReadOnlyOpenRef.current = false;
        userInitiatedChatContactId.current = contactId;
      }
      try {
        return await api.current.startChatByContactId(contactId, template, destination, monitor);
      } catch (error) {
        if (openOnStart && userInitiatedChatContactId.current === contactId) userInitiatedChatContactId.current = null;
        throw error;
      }
    },
    [api, token],
  );

  useEffect(() => {
    if (!currentChat) {
      setIsReadOnlyMode(false);
      pendingReadOnlyOpenRef.current = false;
      return;
    }

    setIsReadOnlyMode(pendingReadOnlyOpenRef.current);
    pendingReadOnlyOpenRef.current = false;
  }, [currentChat]);

  useEffect(() => {
    const session = liveAuth.current;
    const sessionUser = session.user;
    let active = true;
    const isCurrent = () => active && liveAuth.current.scope === sessionScope;
    if (session.token && sessionUser) {
      api.current.setAuth(session.token);
      usersService.setAuth(session.token);
      refreshNotificationPreferences();
      void loadWhatsappSectorSession<WppClient>(api.current.ax, {
        instance, crmSectorId: sessionUser.SETOR, token: session.token, isCurrent,
      }).then(async (snapshot) => {
        if (!snapshot || !isCurrent()) return;
        const { channels: channelsData, parameters } = snapshot;
        const activeChannel = channelsData.find(channel => channel.id === snapshot.defaultClientId) || channelsData[0] || null;
        setSectors(snapshot.sectors as SectorData[]);
        setTenantPolicy(snapshot.tenantPolicy);
        sectorSnapshotKey.current = sectorNamespaceKey(instance, sessionUser.SETOR, snapshot.tenantPolicy);
        setSectorSessionScope(sessionScope);
        setParameters(resolveFeatureParameters(instance, parameters));
        globalChannel.current = activeChannel;
        setSelectedChannel((current) => current ?? activeChannel);
        setChannels(channelsData);
        setInitializationFailedScope(null);
        setLoaded(true);
        if (parameters["is_official"] === "true" && activeChannel?.id) {
          try {
            const response = await api.current.ax.get(`/api/whatsapp/${activeChannel.id}/templates`);
            if (isCurrent()) setTemplates(response.data.templates ?? []);
          } catch {
            if (isCurrent()) setTemplates([]);
          }
        } else setTemplates([]);
        if (isCurrent()) void getNotifications({ page: 1, pageSize: NOTIFICATIONS_PER_PAGE }).catch(() => {});
      }).catch(() => {
        if (!isCurrent()) return;
        setSectors([]); setChannels([]); setSelectedChannel(null); globalChannel.current = null;
        setSectorSessionScope(""); setLoaded(false);
        setInitializationFailedScope(sessionScope);
        sectorSnapshotKey.current = "";
        console.error("Não foi possível validar os setores e canais WhatsApp desta sessão.");
      });
      return () => {
        active = false;
        setSectors([]); setChannels([]); setSelectedChannel(null); globalChannel.current = null;
        setSectorSessionScope("");
        sectorSnapshotKey.current = "";
        setChats([]);
        setMessages([]);
        setTemplates([]);
        setParameters(DEFAULT_FEATURE_PARAMETERS);
        setTenantPolicy(null);
        setNotifications([]);
        setNotificationPreferences(createDefaultNotificationPreferences());
        setLoaded(false);
      };
    }
    // Token rotation updates credentials without discarding the current workspace.
  }, [sessionScope, sectorReload, refreshNotificationPreferences, getNotifications]);

  useEffect(() => {
    if (socket) {
      socket.on(
        SocketEventType.WppContactMessagesRead,
        ReadChatHandler(currentChatRef, setChats, setMessages, setUniqueCurrentChatMessages, user?.CODIGO),
      );
      socket.on(
        SocketEventType.WppChatStarted,
        ChatStartedHandler(
          api.current,
          socket,
          setMessages,
          setChats,
          openChat,
          userInitiatedChatContactId,
          emitPolicyNotification,
        ),
      );
      socket.on(
        SocketEventType.WppChatFinished,
        ChatFinishedHandler(
          socket,
          chats,
          currentChat,
          setMessages,
          setChats,
          setCurrentChat,
          setUniqueCurrentChatMessages,
          () => getNotifications({ page: 1, pageSize: NOTIFICATIONS_PER_PAGE }),
        ),
      );
      socket.on(
        SocketEventType.WppChatTransfer,
        ChatTransferHandler(
          api.current,
          socket,
          chats,
          currentChat,
          setMessages,
          setChats,
          setCurrentChat,
          setUniqueCurrentChatMessages,
        ),
      );
      const handleMessage = ReceiveMessageHandler(
        api.current,
        setMessages,
        setUniqueCurrentChatMessages,
        setChats,
        currentChatRef,
        chats,
        emitPolicyNotification,
        () => mentionDirectoryRef.current,
      );
      socket.on(SocketEventType.WppMessage, (data: { message: WppMessage; pushUserId?: number }) => {
        handleMessage(data);
        // Auto-update per-chat channel based on incoming message
        const { message } = data;
        if (message.clientId) {
          const matchedChat = chats.find((c) => c.contactId === message.contactId);
          if (matchedChat) {
            chatsChannels.current.set(matchedChat.id, message.clientId);
          }

          const current = currentChatRef.current;
          if (current && current.chatType === "wpp" && current.contactId === message.contactId) {
            const channel = channels.find((ch) => ch.id === message.clientId);
            if (channel) {
              setSelectedChannel(channel);
            }
          }
        }
      });

      socket.on(
        SocketEventType.WppMessageEdit,
        EditedMessageHandler(setMessages, setUniqueCurrentChatMessages, currentChatRef),
      );

      socket.on(
        SocketEventType.WppMessageDelete,
        MessageDeleteHandler(setMessages, setUniqueCurrentChatMessages),
      );

      socket.on(
        SocketEventType.WppMessageStatus,
        MessageStatusHandler(setMessages, setUniqueCurrentChatMessages, currentChatRef),
      );
      return () => {
        socket.off(SocketEventType.WppMessage);
        socket.off(SocketEventType.WppChatStarted);
        socket.off(SocketEventType.WppContactMessagesRead);
        socket.off(SocketEventType.WppMessageEdit);
        socket.off(SocketEventType.WppMessageDelete);
      };
    }
  }, [socket, chats, currentChat, emitPolicyNotification, user?.CODIGO]);

  useSessionChanges({
    scope: JSON.stringify([sessionScope, sectorSnapshotKey.current]),
    enabled: !!token && !!user && workspaceReady,
    api: api.current,
    socket,
    refreshRef: refreshSyncRef,
    manualRefreshRef: manualSyncRef,
    onSyncStatus: (patch) => setMessageSync((previous) => ({ ...previous, ...patch })),
    activeChat: () => currentChat,
    snapshot: (snapshot) => {
      const { chatsMessages, detailedChats } = processChatsAndMessages(snapshot.chats, snapshot.messages);
      setChats(detailedChats);
      setMessages(chatsMessages);
      const active = currentChat;
      if (active?.chatType === "wpp" && !isReadOnlyMode) {
        const next = detailedChats.find((chat) => chat.id === active.id);
        ++historyRequestId.current;
        currentChatRef.current = next ?? null;
        setCurrentChat(next ?? null);
        setUniqueCurrentChatMessages(next ? snapshot.messages.filter((message) => message.chatId === next.id) : []);
      }
    },
    changes: (changes) => {
      if (!changes.chats.length && !changes.messages.length && !changes.removedChatIds.length && !changes.removedMessageIds.length) return;
      setChats((previous) => mergeChangedChats(previous, changes));
      setMessages((previous) => mergeChangedCache(previous, changes));
      const active = currentChat;
      if (active?.chatType === "wpp") {
        if (changes.removedChatIds.includes(active.id)) {
          ++historyRequestId.current;
          currentChatRef.current = null;
          setCurrentChat(null);
          setUniqueCurrentChatMessages([]);
        } else {
          const summary = changes.chats.find((chat) => chat.id === active.id);
          if (summary) {
            const updated = { ...active, ...summary };
            currentChatRef.current = updated;
            setCurrentChat(updated);
          }
          const incoming = changes.messages.filter((message) => message.chatId === active.id);
          const removed = [
            ...changes.removedMessageIds,
            ...changes.messages.filter((message) => message.chatId !== active.id).map((message) => message.id),
          ];
          const removedIds = new Set(removed);
          if (incoming.length || (removedIds.size && currentChatMessages.some((message) => removedIds.has(message.id)))) {
            setUniqueCurrentChatMessages((previous) => mergeChangedMessages(previous, incoming, removed));
          }
        }
      }
    },
  });

  const sessionValue = useMemo(() => ({ parameters, channels, loaded }), [parameters, channels, loaded]);
  const chatListValue = useMemo(() => ({ chats, currentChat, chatFilters, changeChatFilters, openChat, parameters }),
    [chats, currentChat, chatFilters, changeChatFilters, openChat, parameters]);

  return (
    <WhatsappContext.Provider
      value={{
        messageSync,
        pullNewMessages: () => manualSyncRef.current(),
        mentionDirectoryRef,
        chats,
        messages,
        currentChat: currentChat,
        currentChatMessages: currentChatMessages,
        openChat,
        setCurrentChat,
        finishChat,
        startChatByContactId,
        sendMessage,
        lookupMessageAttempt,
        editMessage,
        reactToMessage,
        forwardMessages,
        setCurrentChatMessages: setUniqueCurrentChatMessages,
        wppApi: api,
        chatFilters,
        changeChatFilters,
        updateChatContact,
        sectors: scopedSectors,
        currentChatRef,
        transferAttendance,
        transferToSector,
        getChatsMonitor,
        monitorChats,
        getChats,
        createSchedule,
        getMonitorSchedules,
        monitorSchedules,
        notifications,
        getNotifications,
        markAllAsReadNotification,
        templates,
        parameters,
        tenantPolicy,
        refreshParameters,
        loadChatMessages,
        notificationPreferences,
        updateNotificationPreferences,
        refreshNotificationPreferences,
        markAsReadNotificationById,
        getChatById,
        chat,
        channels: workspaceReady ? channels : [],
        globalChannel,
        chatsChannels,
        loaded: workspaceReady,
        initializationFailed: initializationFailedScope === sessionScope ||
          (loaded && sectorSessionScope === sessionScope && !workspaceReady),
        retryInitialization,
        whatsappSectorId,
        selectedChannel: workspaceReady ? selectedChannel : null,
        setSelectedChannel,
        isReadOnlyMode,
        prepareReadOnlyOpen,
        updateChatPriority,
        updateChatPreference,
      }}
    >
      <WhatsappSessionContext.Provider value={sessionValue}>
        <WhatsappChatListContext.Provider value={chatListValue}>
          {children}
        </WhatsappChatListContext.Provider>
      </WhatsappSessionContext.Provider>
    </WhatsappContext.Provider>
  );
}

export const useWhatsappContext = () => {
  const context = useContext(WhatsappContext);
  if (!context) {
    throw new Error("useWhatsappContext must be used within a WhatsappProvider");
  }
  return context;
};
