"use client";

import { WhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import type { usePairingNotifications } from "@/lib/hooks/use-pairing-notifications";
import { AppNotification, WppChatWithDetailsAndMessages, WppContact } from "@/lib/sdk-local";
import ChatIcon from "@mui/icons-material/Chat";
import NotificationsIcon from "@mui/icons-material/Notifications";
import QrCode2Icon from "@mui/icons-material/QrCode2";
import {
  Avatar,
  Badge,
  Box,
  Button,
  ButtonGroup,
  CircularProgress,
  IconButton,
  ListItemAvatar,
  ListItemText,
  Menu,
  MenuItem,
  Typography,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import ContactModal from "./contact-modal-detail";

const NOTIFICATIONS_PER_PAGE = 15;

const formatTimeAgo = (dateInput: string | Date): string => {
  const now = new Date();
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const diffInSeconds = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));
  const minutes = Math.floor(diffInSeconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (diffInSeconds < 60) return "agora mesmo";
  if (minutes < 60) return `${minutes} min`;
  if (hours < 24) return `${hours} h`;
  return `${days} d`;
};

type GetNotificationsResult = {
  totalCount: number;
  notifications: AppNotification[];
};

type PairingNotifications = Pick<ReturnType<typeof usePairingNotifications>, "items" | "open" | "markAllRead">;
type NotificationItem =
  | { kind: "persisted"; notification: AppNotification }
  | { kind: "pairing"; notification: PairingNotifications["items"][number] };

const useNotificationHandler = () => {
  const {
    notifications: contextNotifications = [],
    getNotifications,
    markAllAsReadNotification,
    markAsReadNotificationById,
  } = useContext(WhatsappContext);

  const [localNotifications, setLocalNotifications] = useState<AppNotification[]>(contextNotifications);
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchNotifications = useCallback(
    async (pageToFetch: number, append: boolean = false) => {
      if (isLoading) return;
      setIsLoading(true);
      setError(null);
      try {
        const { totalCount, notifications: newNotifications } = (await getNotifications({
          page: pageToFetch,
          pageSize: NOTIFICATIONS_PER_PAGE,
        })) as GetNotificationsResult;

        if (append) {
          setLocalNotifications((prev) => {
            const map = new Map<number, AppNotification>();
            prev.forEach((p) => map.set(p.id as number, p));
            newNotifications.forEach((n) => map.set(n.id as number, n));
            const combined = Array.from(map.values());
            setHasMore(combined.length < totalCount);
            return combined;
          });
        } else {
          setLocalNotifications(newNotifications);
          setHasMore(newNotifications.length < totalCount);
        }

        setCurrentPage(pageToFetch);
      } catch (err) {
        console.error("Erro ao buscar notificações:", err);
        setError("Não foi possível carregar as notificações.");
      } finally {
        setIsLoading(false);
      }
    },
    [getNotifications, isLoading],
  );

  const markSingleAsReadNotification = useCallback(
    async (notificationId: number) => {
      setLocalNotifications((prev) =>
        prev.map((notif) => (notif.id === notificationId ? { ...notif, read: true } : notif)),
      );
      try {
        await markAsReadNotificationById(notificationId);
      } catch (err) {
        console.error("Falha ao marcar notificação como lida:", err);
      }
    },
    [markAsReadNotificationById],
  );

  const handleLoadMore = useCallback(() => {
    if (!isLoading && hasMore) {
      fetchNotifications(currentPage + 1, true);
    }
  }, [fetchNotifications, currentPage, isLoading, hasMore]);

  const handleClear = useCallback(async () => {
    setLocalNotifications((prev) => prev.map((notif) => ({ ...notif, read: true })));
    try {
      await markAllAsReadNotification();
    } catch (err) {
      console.error("Falha ao marcar todas como lidas:", err);
    }
  }, [markAllAsReadNotification]);

  useEffect(() => {
    if (contextNotifications.length > 0 && localNotifications.length === 0) {
      setLocalNotifications(contextNotifications);
    }
  }, [contextNotifications]);

  return {
    isLoading,
    hasMore,
    localNotifications,
    error,
    fetchNotifications,
    handleLoadMore,
    handleClear,
    markSingleAsReadNotification,
  };
};

export default function NotificationsDropdown({
  openOnMount = false,
  pairingNotifications,
}: {
  openOnMount?: boolean;
  pairingNotifications: PairingNotifications;
}) {
  const theme = useTheme();
  const router = useRouter();
  const params = useParams<{ instance: string }>();
  const {
    isLoading,
    hasMore,
    localNotifications,
    error,
    fetchNotifications,
    handleLoadMore,
    handleClear,
    markSingleAsReadNotification,
  } = useNotificationHandler();

  const { getChatById } = useContext(WhatsappContext);

  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedContact, setSelectedContact] = useState<WppContact | null>(null);
  const [selectedChat, setSelectedChat] = useState<WppChatWithDetailsAndMessages | null>(null);
  const [isContactLoading, setIsContactLoading] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const bell = useRef<HTMLButtonElement>(null);
  const didOpenOnMount = useRef(false);

  useEffect(() => {
    if (!openOnMount || didOpenOnMount.current) return;
    didOpenOnMount.current = true;
    const button = bell.current;
    if (button) {
      button.focus({ preventScroll: true });
      setAnchorEl(button);
      void fetchNotifications(1, false);
    }
  }, [fetchNotifications, openOnMount]);

  const handleOpen = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      setAnchorEl(event.currentTarget);
      fetchNotifications(1, false);
    },
    [fetchNotifications],
  );

  const handleClose = useCallback(() => setAnchorEl(null), []);
  const handleModalClose = useCallback(() => setIsModalOpen(false), []);

  const handleMarkAllRead = () => {
    pairingNotifications.markAllRead();
    void handleClear();
  };

  const handleNotificationClick = useCallback(
    async (notif: AppNotification) => {
      handleClose();

      if (!notif.read) {
        markSingleAsReadNotification(notif.id as number);
      }

      if (notif.actionUrl) {
        router.push(`/${params.instance}${notif.actionUrl}`);
        return;
      }

      setIsModalOpen(true);
      setIsContactLoading(true);
      setSelectedContact(null);
      setSelectedChat(null);

      try {
        if (notif.chatId == null) {
          throw new Error("Notificação sem ID de chat.");
        }

        const chatResult = (await getChatById(notif.chatId)) as
          | WppChatWithDetailsAndMessages
          | null
          | undefined;

        const contactData = chatResult?.contact ?? null;
        setSelectedContact(contactData);
        setSelectedChat(chatResult ?? null);
      } catch (err) {
        console.error("Erro ao buscar contato:", err);
        setSelectedContact(null);
        setSelectedChat(null);
      } finally {
        setIsContactLoading(false);
      }
    },
    [getChatById, handleClose, markSingleAsReadNotification, params.instance, router],
  );

  const sortedNotifications = useMemo(() => {
    const items: NotificationItem[] = [
      ...localNotifications.map((notification) => ({ kind: "persisted" as const, notification })),
      ...pairingNotifications.items.map((notification) => ({ kind: "pairing" as const, notification })),
    ];
    return items.sort(({ notification: a }, { notification: b }) => {
      if (a.read === b.read) {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return a.read ? 1 : -1;
    });
  }, [localNotifications, pairingNotifications.items]);
  const unreadNotifications = sortedNotifications.filter(({ notification }) => !notification.read);
  const unreadCount = unreadNotifications.length;
  const filteredNotifications = filter === "unread" ? unreadNotifications : sortedNotifications;

  return (
    <>
      <IconButton ref={bell} color="inherit" onClick={handleOpen} aria-label="notificações">
        <Badge badgeContent={unreadCount} color="error" max={99}>
          <NotificationsIcon sx={{ color: theme.palette.text.primary }} />
        </Badge>
      </IconButton>

      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleClose}
        slotProps={{
          paper: {
            sx: {
              maxHeight: "min(500px, calc(100dvh - 32px))",
              width: 380,
              p: 0,
              borderRadius: "8px",
            },
          },
        }}
        transformOrigin={{ horizontal: "right", vertical: "top" }}
        anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
      >
        <Box
          px={2}
          py={1}
          display="flex"
          justifyContent="space-between"
          alignItems="center"
          flexWrap="wrap"
          gap={1}
          borderBottom={1}
          borderColor="divider"
        >
          <Typography variant="h6" component="div" sx={{ fontWeight: "bold" }}>
            Notificações
          </Typography>
          <Button
            size="small"
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0 || isLoading}
            sx={{ textTransform: "none", fontSize: "0.8rem" }}
          >
            Marcar todas como lidas
          </Button>
        </Box>

        <Box px={2} py={1} borderBottom={1} borderColor="divider">
          <ButtonGroup size="small" fullWidth>
            <Button
              variant={filter === "all" ? "contained" : "outlined"}
              onClick={() => setFilter("all")}
            >
              Tudo
            </Button>
            <Button
              variant={filter === "unread" ? "contained" : "outlined"}
              onClick={() => setFilter("unread")}
            >
              Não lidas
            </Button>
          </ButtonGroup>
        </Box>

        {error && (
          <MenuItem
            disabled
            sx={{ justifyContent: "center", color: "error.main", p: 2, whiteSpace: "normal" }}
          >
            {error}
          </MenuItem>
        )}
        {isLoading && filteredNotifications.length === 0 ? (
          <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
            <CircularProgress size={32} />
          </Box>
        ) : filteredNotifications.length === 0 ? (
          !error && (
            <MenuItem
              disabled
              sx={{ justifyContent: "center", fontStyle: "italic", p: 4, whiteSpace: "normal" }}
            >
              {filter === "unread" ? "Nenhuma notificação não lida" : "Sem notificações"}
            </MenuItem>
          )
        ) : (
          <Box>
            {filteredNotifications.map((item) => {
              const notif = item.notification;
              const title = item.kind === "pairing" ? "Canal precisa de pareamento" : item.notification.title;
              const description = item.kind === "pairing" ? item.notification.channel : item.notification.description;
              const key = item.kind === "pairing" ? `pairing:${item.notification.channel}` : `persisted:${item.notification.id}`;
              return (
                <MenuItem
                  key={key}
                  onClick={() => {
                    if (item.kind === "pairing") {
                      handleClose();
                      pairingNotifications.open(item.notification.channel);
                      return;
                    }
                    void handleNotificationClick(item.notification);
                  }}
                  sx={{
                    py: 1.5,
                    px: 2,
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    whiteSpace: "normal",
                    backgroundColor: !notif.read ? theme.palette.action.hover : "transparent",
                    "&:hover": {
                      backgroundColor: theme.palette.action.selected,
                    },
                  }}
                >
                  <ListItemAvatar sx={{ minWidth: "auto", flexShrink: 0 }}>
                    {item.kind === "pairing" ? (
                      <Avatar
                        sx={{ width: { xs: 40, sm: 56 }, height: { xs: 40, sm: 56 }, bgcolor: "primary.main" }}
                      >
                        <QrCode2Icon />
                      </Avatar>
                    ) : (
                      <Badge
                        overlap="circular"
                        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                        badgeContent={
                          <ChatIcon
                            sx={{
                              fontSize: 18,
                              p: "2px",
                              color: "white",
                              backgroundColor: "primary.main",
                              borderRadius: "50%",
                              border: `2px solid ${theme.palette.background.paper}`,
                            }}
                          />
                        }
                      >
                        <Avatar
                          alt={title}
                          sx={{ width: { xs: 40, sm: 56 }, height: { xs: 40, sm: 56 } }}
                        />
                      </Badge>
                    )}
                  </ListItemAvatar>

                  <ListItemText
                    primary={
                      <Typography
                        variant="body2"
                        sx={{ fontWeight: 500, color: "text.primary", overflowWrap: "anywhere" }}
                      >
                        {title}
                      </Typography>
                    }
                    secondary={
                      <>
                        <Typography
                          component="span"
                          variant="body2"
                          sx={{ whiteSpace: "normal", wordBreak: "break-word", display: "block" }}
                        >
                          {description}
                        </Typography>
                        <Typography
                          component="span"
                          variant="caption"
                          sx={{
                            fontWeight: !notif.read ? "bold" : "normal",
                            color: !notif.read ? "primary.main" : "text.secondary",
                          }}
                        >
                          {formatTimeAgo(notif.createdAt)}
                        </Typography>
                      </>
                    }
                    sx={{ my: 0, minWidth: 0 }}
                  />

                  {!notif.read && (
                    <Box
                      sx={{
                        width: 12,
                        height: 12,
                        borderRadius: "50%",
                        bgcolor: "primary.main",
                        flexShrink: 0,
                        ml: 1,
                      }}
                    />
                  )}
                </MenuItem>
              );
            })}
          </Box>
        )}
        {hasMore && !error && (
          <Box px={2} py={1} sx={{ textAlign: "center" }}>
            <Button
              fullWidth
              onClick={handleLoadMore}
              disabled={isLoading}
              startIcon={isLoading ? <CircularProgress size={16} /> : undefined}
            >
              {isLoading ? "Carregando..." : "Ver notificações anteriores"}
            </Button>
          </Box>
        )}
      </Menu>

      {isModalOpen && <ContactModal
        open
        onClose={handleModalClose}
        contact={selectedContact}
        chat={selectedChat}
        isLoading={isContactLoading}
      />}
    </>
  );
}
