"use client";

import { Button, Chip, Drawer, IconButton, Popover } from "@mui/material";
import { useId, useLayoutEffect, useState, type ReactNode } from "react";
import { usePilotPortal } from "./provider";
import { UiIcon } from "./icons";

export interface OperationalPanelProps {
  open: boolean;
  title: string;
  titleColor?: string;
  titleAdornment?: ReactNode;
  description?: ReactNode;
  onClose: () => void;
  width?: number;
  children: ReactNode;
  footer?: ReactNode;
  headerAction?: ReactNode;
  embedded?: boolean;
  anchorEl?: HTMLElement | null;
  closeLabel?: string;
}
export function OperationalPanel({
  open,
  title,
  titleColor,
  titleAdornment,
  description,
  onClose,
  width = 480,
  children,
  footer,
  headerAction,
  embedded = false,
  anchorEl,
  closeLabel,
}: OperationalPanelProps) {
  const titleId = useId();
  const descriptionId = useId();
  const container = usePilotPortal();
  const [anchorBottom, setAnchorBottom] = useState(0);

  useLayoutEffect(() => {
    if (!anchorEl || !open) return;
    const measureAnchor = () => setAnchorBottom(anchorEl.getBoundingClientRect().bottom);
    measureAnchor();
    window.addEventListener("resize", measureAnchor);
    return () => window.removeEventListener("resize", measureAnchor);
  }, [anchorEl, open]);

  const heading = <h2 id={titleId} className="ip-panel-title" style={{ color: titleColor }}>{title}</h2>;
  const content = (
    <>
      <header className="ip-panel-header">
        <div className="min-w-0 flex-1">
          {headerAction && <div className="mb-2">{headerAction}</div>}
          {titleAdornment
            ? <div className="flex flex-wrap items-center gap-x-2 gap-y-1">{heading}{titleAdornment}</div>
            : heading}
          {description && (
            <p id={descriptionId} className="ip-panel-description">
              {description}
            </p>
          )}
        </div>
        <IconButton
          autoFocus={embedded}
          onClick={onClose}
          aria-label={closeLabel || `Fechar ${title.toLowerCase()}`}
        >
          <UiIcon name="close" scale="toolbar" />
        </IconButton>
      </header>
      <div className="ip-panel-body">{children}</div>
      {footer && <footer className="ip-panel-footer">{footer}</footer>}
    </>
  );
  if (anchorEl !== undefined) {
    const gap = 6;
    const margin = 8;
    return (
      <Popover
        open={open}
        anchorEl={anchorEl}
        container={container}
        onClose={onClose}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: -gap, horizontal: "right" }}
        marginThreshold={margin}
        slotProps={{
          paper: {
            role: "dialog",
            "aria-modal": true,
            "aria-labelledby": titleId,
            "aria-describedby": description ? descriptionId : undefined,
            className: "ip-panel ip-panel-compact",
            style: {
              maxHeight: `calc(100dvh - ${anchorBottom + gap + margin}px)`,
            },
            sx: {
              width,
              maxWidth: `calc(100vw - ${2 * margin}px)`,
            },
          },
        }}
      >
        {content}
      </Popover>
    );
  }
  if (!open) return null;
  if (embedded)
    return (
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className="ip-panel ip-panel-embedded"
        style={{ "--ip-panel-width": `${width}px` } as React.CSSProperties}
      >
        {content}
      </aside>
    );
  return (
    <Drawer
      open={open}
      anchor="right"
      onClose={(_event, reason) => {
        if (reason !== "backdropClick") onClose();
      }}
      ModalProps={{ container }}
      slotProps={{
        paper: {
          role: "dialog",
          "aria-modal": true,
          "aria-labelledby": titleId,
          "aria-describedby": description ? descriptionId : undefined,
          className: "ip-panel",
          sx: {
            width,
            maxWidth: "100vw",
            borderRadius: 0,
            borderLeft: "1px solid var(--ip-border)",
            backgroundImage: "none",
            "@media(max-width:1023px)": { width: "100vw" },
          },
        },
      }}
    >
      {content}
    </Drawer>
  );
}

export interface AppliedFilterChip {
  key: string;
  label: string;
  description?: string;
  onDelete: () => void;
}
export function FilterChipBar({
  items,
  onShowAll,
  maxVisible = 3,
  onClearAll,
}: {
  items: AppliedFilterChip[];
  onShowAll: () => void;
  maxVisible?: number;
  onClearAll?: () => void;
}) {
  if (!items.length) return null;
  const visible = items.slice(0, maxVisible),
    more = items.length - visible.length;
  return (
    <div className="ip-filter-chips" aria-label="Filtros aplicados">
      <UiIcon name="filter" scale="metadata" className="ip-muted shrink-0" />
      {visible.map((item) => (
        <Chip
          key={item.key}
          label={item.label}
          title={item.description || item.label}
          aria-label={`Filtro aplicado ${item.label}. Pressione Delete para remover.`}
          onDelete={item.onDelete}
          size="small"
          deleteIcon={
            <span className="ip-chip-delete-target" aria-hidden="true">
              <UiIcon name="close" scale="metadata" />
            </span>
          }
        />
      ))}
      {more > 0 && (
        <Button size="small" onClick={onShowAll}>
          +{more} filtros
        </Button>
      )}
      {onClearAll && (
        <Button size="small" color="inherit" onClick={onClearAll}>
          Limpar filtros
        </Button>
      )}
    </div>
  );
}

export function MonitorEmptyState({
  title,
  description,
  onReset,
  onRefresh,
  busy = false,
}: {
  title: string;
  description: string;
  onReset?: () => void;
  onRefresh?: () => void;
  busy?: boolean;
}) {
  return (
    <div role="status" className="ip-empty-state">
      <span className="ip-empty-icon">
        <UiIcon name="empty" scale="empty" />
      </span>
      <h2>{title}</h2>
      <p>{description}</p>
      <div className="ip-actions">
        {onReset && (
          <Button variant="outlined" color="inherit" disabled={busy} onClick={onReset}>
            Limpar filtros
          </Button>
        )}
        {onRefresh && (
          <Button disabled={busy} onClick={onRefresh}>
            Atualizar lista
          </Button>
        )}
      </div>
    </div>
  );
}
