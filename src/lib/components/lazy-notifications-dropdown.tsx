"use client";

import { WhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { usePairingNotifications } from "@/lib/hooks/use-pairing-notifications";
import NotificationsIcon from "@mui/icons-material/Notifications";
import { Badge, IconButton } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { lazy, Suspense, useContext, useState } from "react";

const loadDropdown = () => import("./notifications-dropdown");
const NotificationsDropdown = lazy(loadDropdown);

export default function LazyNotificationsDropdown() {
  const theme = useTheme();
  const { notifications = [] } = useContext(WhatsappContext);
  const { items, open, markAllRead } = usePairingNotifications();
  const [activated, setActivated] = useState(false);
  const unreadCount =
    notifications.filter((notification) => !notification.read).length +
    items.filter((notification) => !notification.read).length;
  const preload = () => void loadDropdown();

  const bell = (
    <IconButton
      color="inherit"
      aria-label="notificações"
      onMouseEnter={preload}
      onFocus={preload}
      onClick={() => setActivated(true)}
    >
      <Badge badgeContent={unreadCount} color="error" max={99}>
        <NotificationsIcon sx={{ color: theme.palette.text.primary }} />
      </Badge>
    </IconButton>
  );

  if (!activated) return bell;

  return (
    <Suspense fallback={bell}>
      <NotificationsDropdown pairingNotifications={{ items, open, markAllRead }} openOnMount />
    </Suspense>
  );
}
