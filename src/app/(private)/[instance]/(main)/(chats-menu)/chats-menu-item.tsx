import { AuthContext } from "@/app/auth-context";
import { Avatar, ListItemIcon, ListItemText, Menu, MenuItem, Tooltip } from "@mui/material";
import { BriefcaseBusiness, Pin, ShieldCheck, UserRound } from "lucide-react";
import { ReactNode, useContext, useId, useMemo, useState } from "react";
import { ContactsContext } from "../../(cruds)/contacts/contacts-context";
import { InternalChatContext } from "../../internal-context";
import { ActionIcon } from "@/lib/ui-system/action-icons";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import { UiIcon } from "@/lib/ui-system/icons";
import { ChatPriorityMark, chatPriorityHighlight } from "@/lib/components/chat-priority";
import { WppChatPriority } from "@/lib/sdk-local/types/whatsapp.types";
import ChatsMenuItemSchedule, { conversationKinds, type ConversationKind } from "./chats-menu-item-tag";

const ownerIcons = {
  personal: UserRound,
  wallet: BriefcaseBusiness,
  supervision: ShieldCheck,
};

export type ConversationOwner = { kind: keyof typeof ownerIcons; label: string };

interface ChatsMenuItemProps {
  name: string;
  customer?: string;
  avatar?: string;
  lazyAvatar?: boolean;
  message: ReactNode;
  mentionText?: string;
  messageDate: Date | null;
  kind: ConversationKind;
  owner?: ConversationOwner;
  priority?: WppChatPriority;
  isScheduled?: boolean;
  isUnread?: boolean;
  isOpen?: boolean;
  isPinned?: boolean;
  onTogglePin?: () => void;
  onToggleUnread?: () => void;
  onClick?: () => void;
}

export default function ChatsMenuItem({
  name,
  avatar,
  lazyAvatar,
  message,
  mentionText,
  messageDate,
  kind,
  owner,
  priority,
  isScheduled,
  customer,
  isUnread,
  isOpen,
  onClick,
  isPinned,
  onTogglePin,
  onToggleUnread,
}: ChatsMenuItemProps) {
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [loadedAvatar, setLoadedAvatar] = useState<string>();
  const showsAvatarPhoto = Boolean(avatar && loadedAvatar === avatar);
  const unreadLabelId = useId();
  const kindLabelId = useId();
  const ownerLabelId = useId();
  const { label: kindLabel, icon: KindIcon } = conversationKinds[kind];
  const OwnerIcon = ownerIcons[owner?.kind ?? "personal"];
  const priorityColor = chatPriorityHighlight(priority);
  const { user } = useContext(AuthContext);
  const { users } = useContext(InternalChatContext);
  const { state } = useContext(ContactsContext);
  const lastMessageDateText = useMemo(() => {
    if (!messageDate || Number.isNaN(messageDate.getTime())) return null;
    if (messageDate.toDateString() === new Date().toDateString()) {
      return messageDate.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    }
    return messageDate.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  }, [messageDate]);

  function wasMentioned(text: string): boolean {
    const matches = text.match(/@(\d{6,})/g);
    if (!matches) return false;
    const mentionedPhones = matches.map((match) => match.replace("@", ""));
    const userPhones = new Set<string>();
    if (user?.WHATSAPP) userPhones.add(user.WHATSAPP.replace(/\D/g, ""));
    const matchUser = users.find((candidate) => candidate.CODIGO === user?.CODIGO);
    if (matchUser?.WHATSAPP) userPhones.add(matchUser.WHATSAPP.replace(/\D/g, ""));
    for (const contact of state.contacts) {
      if (contact.id === user?.CODIGO && contact.phone) {
        userPhones.add(contact.phone.replace(/\D/g, ""));
      }
    }
    return mentionedPhones.some((phone) => userPhones.has(phone));
  }

  const messageForMention = mentionText ?? (typeof message === "string" ? message : "");
  const hasMention = isUnread && wasMentioned(messageForMention);

  return (
    <div
      role="listitem"
      className="attendance-conversation-item"
      data-selected={Boolean(isOpen)}
      data-unread={Boolean(isUnread)}
      data-conversation-kind={kind}
    >
      <button
        type="button"
        aria-current={isOpen ? "true" : undefined}
        aria-label={"Abrir conversa com " + name}
        aria-describedby={[kindLabelId, owner && ownerLabelId, isUnread && unreadLabelId].filter(Boolean).join(" ")}
        className="attendance-conversation-open"
        data-testid="chat-menu-item"
        data-clickable="true"
        onClick={onClick}
      >
        <span className="attendance-conversation-avatar">
          <Avatar component="span" alt="" src={lazyAvatar ? undefined : avatar} sx={{ width: 40, height: 40 }}>
            {(!lazyAvatar || !showsAvatarPhoto) && name.trim().charAt(0).toUpperCase()}
            {lazyAvatar && avatar && (
              // Avatar preloads its src. Let the browser schedule these thumbnails as the list scrolls.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={avatar}
                alt=""
                src={avatar}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="attendance-conversation-avatar-photo"
                style={{ opacity: showsAvatarPhoto ? 1 : 0 }}
                onLoad={() => setLoadedAvatar(avatar)}
                onError={() => setLoadedAvatar(undefined)}
              />
            )}
          </Avatar>
          <span className="attendance-conversation-kind" title={kindLabel}>
            <KindIcon size={16} aria-hidden="true" />
            <span id={kindLabelId} className="sr-only">{kindLabel}</span>
          </span>
          {isUnread && <span className="attendance-unread-dot" aria-hidden="true" />}
        </span>
        <span className="attendance-conversation-copy">
          <span className="attendance-conversation-identity">
            <span className="attendance-conversation-name" title={name} style={{ color: priorityColor }}>
              {name}
            </span>
            {owner && (
              <>
                <Tooltip title={owner.label}>
                  <span className="attendance-conversation-owner" aria-hidden="true">
                    <OwnerIcon size={14} />
                  </span>
                </Tooltip>
                <span id={ownerLabelId} className="sr-only">{owner.label}</span>
              </>
            )}
            {isPinned && <UiIcon icon={Pin} scale="metadata" aria-label="Conversa fixada" />}
            {(priorityColor || lastMessageDateText) && (
              <span className="attendance-conversation-meta">
                {priorityColor && <ChatPriorityMark value={priority} variant="flag" />}
                {lastMessageDateText && (
                  <time
                    dateTime={messageDate!.toISOString()}
                    title={messageDate!.toLocaleString("pt-BR")}
                    className="attendance-conversation-time"
                  >
                    {lastMessageDateText}
                  </time>
                )}
              </span>
            )}
          </span>
          {customer && (
            <span className="attendance-conversation-customer" title={customer} style={{ color: priorityColor }}>
              {customer}
            </span>
          )}
          <span className="attendance-conversation-snippet">
            <span className="attendance-conversation-preview font-emoji">{message}</span>
          </span>
          {(isScheduled || hasMention) && (
            <span className="attendance-conversation-tags">
              {isScheduled && <ChatsMenuItemSchedule />}
              {hasMention && <span className="attendance-conversation-mention">Você foi mencionado</span>}
            </span>
          )}
          {isUnread && <span id={unreadLabelId} className="sr-only">Não lida</span>}
        </span>
      </button>
      {(onTogglePin || onToggleUnread) && (
        <div className="attendance-conversation-more">
          <OperationalIconButton
            label={`Mais ações da conversa de ${name}`}
            tooltip="Mais ações"
            aria-haspopup="menu"
            aria-expanded={Boolean(menuAnchor)}
            onClick={(event) => setMenuAnchor(event.currentTarget)}
          >
            <UiIcon name="more" scale="row" />
          </OperationalIconButton>
        </div>
      )}
      {/* O menu fica fora da ação de abrir, preservando a leitura explícita da conversa. */}
      {(onTogglePin || onToggleUnread) && (
        <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
          {onTogglePin && (
            <MenuItem
              className="ip-action-menu-item"
              data-action-tone="edit"
              onClick={() => {
                setMenuAnchor(null);
                onTogglePin();
              }}
            >
              <ListItemIcon>
                <ActionIcon name={isPinned ? "push-pin-slash" : "push-pin"} />
              </ListItemIcon>
              <ListItemText>{isPinned ? "Desafixar conversa" : "Fixar conversa"}</ListItemText>
            </MenuItem>
          )}
          {onToggleUnread && (
            <MenuItem
              className="ip-action-menu-item"
              data-action-tone={isUnread ? "success" : "info"}
              onClick={() => {
                setMenuAnchor(null);
                onToggleUnread();
              }}
            >
              <ListItemIcon>
                <ActionIcon name={isUnread ? "check-circle" : "envelope-simple"} />
              </ListItemIcon>
              <ListItemText>{isUnread ? "Marcar como lida" : "Marcar como não lida"}</ListItemText>
            </MenuItem>
          )}
        </Menu>
      )}
    </div>
  );
}
