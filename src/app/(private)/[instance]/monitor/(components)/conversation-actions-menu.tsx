"use client";

import { Bot, Flag } from "lucide-react";
import Link from "next/link";
import { IconButton, ListItemIcon, Menu, MenuItem, Tooltip } from "@mui/material";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChatPriorityMenu } from "@/lib/components/chat-priority";
import type { WppChatPriority } from "@/lib/sdk-local/types/whatsapp.types";
import { OperationalIconButton, UiIcon } from "@/lib/ui-system";

interface ConversationActionsMenuProps {
  title: string;
  inline: boolean;
  priority?: WppChatPriority;
  onPriorityChange?: (priority: WppChatPriority) => Promise<void>;
  handleTransfer?: (() => void) | null;
  handleFinish?: (() => void) | null;
  assistantHref?: string;
  onMenuOpenChange?: (open: boolean) => void;
}

export default function ConversationActionsMenu({
  title, inline, priority, onPriorityChange, handleTransfer, handleFinish, assistantHref, onMenuOpenChange,
}: ConversationActionsMenuProps) {
  const [menu, setMenu] = useState<{ anchor: HTMLElement; kind: "actions" | "priority"; inline: boolean } | null>(null);
  const controls = useRef<HTMLDivElement>(null);
  const menuOpen = useRef(false);
  useEffect(
    () => () => {
      // Release only the interlock owned by this card when its row is removed.
      if (menuOpen.current) onMenuOpenChange?.(false);
    },
    [onMenuOpenChange],
  );
  const openMenu = (anchor: HTMLElement, kind: "actions" | "priority") => {
    menuOpen.current = true;
    onMenuOpenChange?.(true);
    setMenu({ anchor, kind, inline });
  };
  const closeMenu = useCallback(() => {
    menuOpen.current = false;
    setMenu(null);
    onMenuOpenChange?.(false);
  }, [onMenuOpenChange]);
  useLayoutEffect(() => {
    if (!menu || menu.inline === inline) return;
    closeMenu();
    controls.current?.querySelector<HTMLElement>("button, a")?.focus();
  }, [closeMenu, inline, menu]);

  const shownMenu = menu?.inline === inline ? menu : null;
  const menuId = useId();
  const transferLabel = `Transferir atendimento de ${title}`;
  const finishLabel = `Finalizar atendimento de ${title}`;
  return (
    <div ref={controls} className="flex shrink-0 items-center">
      {inline ? (
        <>
          {onPriorityChange && (
            <OperationalIconButton
              label={`Alterar urgência de ${title}`}
              tooltip="Alterar urgência"
              aria-haspopup="menu"
              aria-expanded={shownMenu?.kind === "priority"}
              onClick={(event) => openMenu(event.currentTarget, "priority")}
            >
              <Flag size={16} aria-hidden="true" />
            </OperationalIconButton>
          )}
          {handleTransfer && (
            <OperationalIconButton label={transferLabel} tooltip="Transferir atendimento" onClick={handleTransfer}>
              <UiIcon name="transfer" scale="row" />
            </OperationalIconButton>
          )}
          {handleFinish && (
            <OperationalIconButton label={finishLabel} tooltip="Finalizar atendimento" onClick={handleFinish}>
              <UiIcon name="finish" scale="row" />
            </OperationalIconButton>
          )}
          {assistantHref && (
            <Tooltip title="Abrir no Assistente" describeChild>
              <span className="ip-icon-action-host">
                <IconButton component={Link} href={assistantHref} prefetch={false}
                  className="ip-icon-action" aria-label="Abrir no Assistente">
                  <Bot size={16} aria-hidden="true" />
                </IconButton>
              </span>
            </Tooltip>
          )}
        </>
      ) : (
        <>
          <OperationalIconButton
            label={`Mais ações de ${title}`}
            tooltip="Mais ações"
            aria-haspopup="menu"
            aria-expanded={Boolean(shownMenu)}
            aria-controls={shownMenu?.kind === "actions" ? menuId : undefined}
            onClick={(event) => openMenu(event.currentTarget, "actions")}
          >
            <UiIcon name="more" scale="row" />
          </OperationalIconButton>
          <Menu
            id={menuId}
            anchorEl={shownMenu?.anchor}
            open={shownMenu?.kind === "actions"}
            onClose={closeMenu}
          >
            {onPriorityChange && (
              <MenuItem aria-haspopup="menu" onClick={() => setMenu((current) => current && { ...current, kind: "priority" })}>
                <ListItemIcon><Flag size={16} aria-hidden="true" /></ListItemIcon>
                Alterar urgência
              </MenuItem>
            )}
            {handleTransfer && (
              <MenuItem
                aria-label={transferLabel}
                onClick={() => {
                  closeMenu();
                  handleTransfer();
                }}
              >
                <ListItemIcon>
                  <UiIcon name="transfer" scale="row" />
                </ListItemIcon>
                Transferir atendimento
              </MenuItem>
            )}
            {handleFinish && (
              <MenuItem
                aria-label={finishLabel}
                onClick={() => {
                  closeMenu();
                  handleFinish();
                }}
              >
                <ListItemIcon>
                  <UiIcon name="finish" scale="row" />
                </ListItemIcon>
                Finalizar atendimento
              </MenuItem>
            )}
            {assistantHref && (
              <MenuItem component={Link} href={assistantHref} prefetch={false} onClick={closeMenu}>
                <ListItemIcon><Bot size={16} aria-hidden="true" /></ListItemIcon>
                Abrir no Assistente
              </MenuItem>
            )}
          </Menu>
        </>
      )}
      {onPriorityChange && (
        <ChatPriorityMenu
          anchorEl={shownMenu?.kind === "priority" ? shownMenu.anchor : null}
          value={priority}
          onChange={onPriorityChange}
          onClose={closeMenu}
        />
      )}
    </div>
  );
}
