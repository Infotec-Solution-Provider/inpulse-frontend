"use client";

import { ListItemIcon, Menu, MenuItem, Tooltip } from "@mui/material";
import { Check, Flag } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "react-toastify";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { WppChatPriority } from "@/lib/sdk-local/types/whatsapp.types";
import { OperationalIconButton } from "@/lib/ui-system/actions";
import "./chat-priority.css";

type PriorityValue = WppChatPriority | null | undefined;
type PriorityChange = (priority: WppChatPriority) => Promise<void>;

const levels = {
  [WppChatPriority.NORMAL]: { label: "Normal", color: "var(--ip-muted, light-dark(#52646b, #b0bdc0))" },
  [WppChatPriority.HIGH]: { label: "Alta", color: "light-dark(#855300, #f2be57)" },
  [WppChatPriority.URGENCY]: { label: "Urgente", color: "light-dark(#b32143, #ff89a4)" },
};

const choices = [WppChatPriority.NORMAL, WppChatPriority.HIGH, WppChatPriority.URGENCY] as const;

export const chatPriorityOptions = choices.map((value) => ({ value, label: levels[value].label }));

function displayedPriority(value: PriorityValue) {
  if (value === WppChatPriority.URGENCY || value === WppChatPriority.VERY_HIGH) {
    return WppChatPriority.URGENCY;
  }
  return value === WppChatPriority.HIGH ? WppChatPriority.HIGH : WppChatPriority.NORMAL;
}

function priorityLabel(value: PriorityValue) {
  return value == null ? "Não informada" : levels[displayedPriority(value)].label;
}

function chatPriorityTone(value: PriorityValue) {
  return levels[displayedPriority(value)].color;
}

export function chatPriorityHighlight(value: PriorityValue) {
  const level = displayedPriority(value);
  return level === WppChatPriority.NORMAL ? undefined : levels[level].color;
}

export function ChatPriorityMark({ value, variant }: {
  value: PriorityValue;
  variant: "badge" | "flag";
}) {
  const label = priorityLabel(value);
  const hint = `Urgência: ${label}`;
  const style = { color: chatPriorityTone(value) };

  if (variant === "badge") {
    return (
      <span className="ip-chat-priority-badge" style={style} aria-label={hint}>
        <Flag size={12} aria-hidden="true" />
        {label}
      </span>
    );
  }

  return (
    <Tooltip title={hint}>
      <span className="ip-chat-priority-icon" style={style} role="img" aria-label={hint}>
        <Flag size={16} aria-hidden="true" />
      </span>
    </Tooltip>
  );
}

export function ChatPriorityMenu({ anchorEl, onClose, value, onChange }: {
  anchorEl: HTMLElement | null;
  onClose: () => void;
  value: PriorityValue;
  onChange: PriorityChange;
}) {
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);

  async function select(priority: WppChatPriority) {
    if (pending.current) return;
    if (value === priority) {
      onClose();
      return;
    }

    pending.current = true;
    setSaving(true);
    try {
      await onChange(priority);
      onClose();
    } catch (error) {
      toast.error(`Não foi possível atualizar a urgência. ${sanitizeErrorMessage(error)}`);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <Menu
      anchorEl={anchorEl}
      open={Boolean(anchorEl)}
      onClose={() => { if (!pending.current) onClose(); }}
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      transformOrigin={{ vertical: "top", horizontal: "right" }}
      slotProps={{ list: { "aria-label": "Alterar urgência", "aria-busy": saving } }}
    >
      {choices.map((priority) => {
        const selected = value != null && displayedPriority(value) === priority;
        const { label, color } = levels[priority];
        return (
          <MenuItem
            key={priority}
            role="menuitemradio"
            aria-checked={selected}
            aria-disabled={saving || undefined}
            selected={selected}
            onClick={() => void select(priority)}
          >
            <ListItemIcon style={{ color }}><Flag size={16} aria-hidden="true" /></ListItemIcon>
            <span>{label}</span>
            {selected && <Check size={16} aria-hidden="true" className="ip-chat-priority-check" />}
          </MenuItem>
        );
      })}
    </Menu>
  );
}

export function ChatPriorityButton({ value, onChange }: {
  value: PriorityValue;
  onChange?: PriorityChange;
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  if (!onChange) return <ChatPriorityMark variant="flag" value={value} />;
  return (
    <>
      <OperationalIconButton
        className="ip-chat-priority-button"
        label={`Alterar urgência. Nível atual: ${priorityLabel(value)}`}
        tooltip={`Urgência: ${priorityLabel(value)}`}
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        style={{ color: chatPriorityTone(value) }}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <Flag size={16} aria-hidden="true" />
      </OperationalIconButton>
      <ChatPriorityMenu anchorEl={anchor} onClose={() => setAnchor(null)} value={value} onChange={onChange} />
    </>
  );
}
