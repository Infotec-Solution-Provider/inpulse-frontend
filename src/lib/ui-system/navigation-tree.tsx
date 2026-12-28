"use client";

import { useThemeContext } from "@/app/theme-context";
import {
  Box,
  Collapse,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Tooltip,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { UiIcon, uiIconMetrics } from "./icons";
import { navigationGroupTrail, navigationLeaves, type NavigationItem } from "./navigation";
import { getNavigationGlyph } from "./navigation-icons";
import { ReportsNavigationEntry, type ReportShortcuts } from "./reports-navigation-entry";
import { getUiPalette } from "./tokens";

type Props = {
  items: NavigationItem[];
  expanded: boolean;
  instance: string;
  activeIds: string[];
  locationKey: string;
  reportShortcuts: ReportShortcuts;
  onNavigate: () => void;
};

const pendingIndicator = {
  flexShrink: 0,
  width: 9,
  height: 9,
  bgcolor: "error.main",
  borderRadius: "50%",
} as const;

export function NavigationTree({
  items,
  expanded,
  instance,
  activeIds,
  locationKey,
  reportShortcuts,
  onNavigate,
}: Props) {
  const mode = useTheme().palette.mode;
  const { profile, customPalette } = useThemeContext();
  const palette = getUiPalette(mode, profile, customPalette);

  return (
    <List disablePadding>
      {items.map((item) => (
        <Entry
          key={item.id}
          item={item}
          expanded={expanded}
          instance={instance}
          onNavigate={onNavigate}
          activeIds={activeIds}
          locationKey={locationKey}
          glyph={getNavigationGlyph(item.icon ?? "records", mode, palette)}
          reportShortcuts={item.id === "reports" ? reportShortcuts : undefined}
        />
      ))}
    </List>
  );
}

function Entry({
  item,
  expanded,
  instance,
  onNavigate,
  activeIds,
  locationKey,
  glyph,
  reportShortcuts,
  depth = 0,
}: {
  item: NavigationItem;
  expanded: boolean;
  instance: string;
  onNavigate: () => void;
  activeIds: string[];
  locationKey: string;
  glyph?: ReturnType<typeof getNavigationGlyph>;
  reportShortcuts?: ReportShortcuts;
  depth?: number;
}) {
  const active = activeIds.includes(item.id),
    selected = activeIds.at(-1) === item.id;
  const [open, setOpen] = useState(active);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [trail, setTrail] = useState<string[]>([]);
  const menuList = useRef<HTMLUListElement>(null);
  const currentTrail = item.kind === "group" ? navigationGroupTrail(item.routes, trail) : [];
  const current = currentTrail.at(-1) ?? item;
  useLayoutEffect(() => {
    if (!anchor) return;
    menuList.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [anchor, current.id]);
  useEffect(() => {
    if (active) setOpen(true);
    setAnchor(null);
    setTrail([]);
  }, [locationKey, active]);
  const groupId = `navigation-${item.id}`;
  const pending = item.pending || (item.kind === "group" && navigationLeaves(item.routes).some((route) => route.pending));
  const accessibleTitle = pending ? `${item.title}, com pendências` : item.title;
  const sx = {
    minHeight: { xs: 44, lg: "var(--ip-nav-row-height)" },
    "@media (pointer: coarse)": { minHeight: 44 },
    mx: 1,
    mb: 0.25,
    py: "var(--ip-nav-padding-y)",
    px: expanded ? 1.5 : 1.25,
    ml: expanded ? 1 + depth * 1.5 : 1,
    borderRadius: "var(--ip-control-radius)",
    minWidth: 0,
    color: active ? "var(--ip-text)" : "var(--ip-muted)",
    "--ip-navigation-icon": glyph?.normal,
    "&.Mui-selected, &.Mui-selected:hover, &.Mui-selected.Mui-focusVisible": {
      bgcolor: "var(--ip-accent-soft)",
      color: "var(--ip-accent)",
      boxShadow: "inset 3px 0 0 var(--ip-accent)",
      "--ip-navigation-icon": glyph?.highlighted,
    },
    "&.Mui-focusVisible": { "--ip-navigation-icon": glyph?.highlighted },
    "&:hover": {
      bgcolor: "var(--ip-surface-muted)",
      color: "var(--ip-text)",
      "--ip-navigation-icon": glyph?.hover,
    },
    "&:active": { bgcolor: "var(--ip-pressed)", "--ip-navigation-icon": glyph?.pressed },
  };
  const content = (
    <>
      {glyph && (
        <ListItemIcon sx={{ minWidth: expanded ? 30 : 20, color: "inherit" }}>
          <glyph.Icon
            data-navigation-icon={glyph.name}
            aria-hidden="true"
            focusable="false"
            sx={{
              fontSize: uiIconMetrics.sizes.navigation,
              color: "var(--ip-navigation-icon)",
              "@media (forced-colors: active)": { color: "inherit" },
            }}
          />
        </ListItemIcon>
      )}
      {expanded && (
        <ListItemText
          primary={item.title}
          primaryTypographyProps={{ fontSize: depth ? 12 : 13, fontWeight: active ? 600 : 500 }}
          sx={{ m: 0 }}
        />
      )}
      {pending && (
        <Box component="span" role="img" aria-label="Com pendências" sx={{
          ...pendingIndicator,
          ...(expanded ? { ml: 1 } : { position: "absolute", right: 6, top: 6 }),
        }} />
      )}
      {expanded && item.kind === "group" && (
        <UiIcon icon={open ? ChevronDown : ChevronRight} scale="metadata" />
      )}
    </>
  );
  if (item.kind === "link") {
    const entry = (
      <Tooltip title={expanded ? "" : accessibleTitle} placement="right">
        <ListItemButton
          component={Link}
          href={`/${instance}${item.href}`}
          onClick={onNavigate}
          selected={selected}
          aria-label={expanded ? undefined : accessibleTitle}
          aria-current={selected ? "page" : undefined}
          sx={
            reportShortcuts
              ? {
                  ...sx,
                  mx: 0,
                  ml: 0,
                  mb: 0,
                  pr: expanded ? 1.5 : 0,
                  flex: 1,
                }
              : sx
          }
        >
          {content}
        </ListItemButton>
      </Tooltip>
    );
    return reportShortcuts ? (
      <ReportsNavigationEntry
        key={reportShortcuts.scope}
        expanded={expanded}
        instance={instance}
        locationKey={locationKey}
        shortcuts={reportShortcuts}
        onNavigate={onNavigate}
      >
        {entry}
      </ReportsNavigationEntry>
    ) : (
      entry
    );
  }

  return (
    <>
      <Tooltip title={expanded ? "" : accessibleTitle} placement="right">
        <ListItemButton
          onClick={(event) =>
            expanded ? setOpen((value) => !value) : setAnchor(event.currentTarget)
          }
          aria-label={expanded ? undefined : accessibleTitle}
          aria-expanded={expanded ? open : Boolean(anchor)}
          aria-controls={expanded && open ? groupId : undefined}
          aria-haspopup={expanded ? undefined : "menu"}
          sx={sx}
        >
          {content}
        </ListItemButton>
      </Tooltip>
      <Collapse in={expanded && open} timeout={160} unmountOnExit>
        <List component="div" id={groupId} disablePadding>
          {item.routes.map((child) => (
            <Entry
              key={child.id}
              item={child}
              expanded
              instance={instance}
              onNavigate={onNavigate}
              activeIds={activeIds}
              locationKey={locationKey}
              depth={depth + 1}
            />
          ))}
        </List>
      </Collapse>
      <Menu
        anchorEl={anchor}
        open={!expanded && Boolean(anchor)}
        onClose={() => {
          setAnchor(null);
          setTrail([]);
        }}
        anchorOrigin={{ vertical: "top", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{
          paper: { sx: { width: 260, maxWidth: "calc(100vw - 24px)" } },
          list: { ref: menuList, "aria-label": current.title },
        }}
      >
        {currentTrail.length > 0 && (
          <MenuItem onClick={() => setTrail(currentTrail.slice(0, -1).map((group) => group.id))}>
            <UiIcon icon={ChevronLeft} scale="metadata" />
            <Box component="span" ml={1}>
              Voltar para {currentTrail.at(-2)?.title ?? item.title}
            </Box>
          </MenuItem>
        )}
        <Box
          component="li"
          sx={{ px: 2, py: 1, fontSize: 12, fontWeight: 600, color: "text.secondary" }}
        >
          {current.title}
        </Box>
        {current.kind === "group" &&
          current.routes.map((child) =>
            child.kind === "link" ? (
              <MenuItem
                key={child.id}
                component={Link}
                href={`/${instance}${child.href}`}
                selected={activeIds.at(-1) === child.id}
                aria-current={activeIds.at(-1) === child.id ? "page" : undefined}
                onClick={() => {
                  setAnchor(null);
                  setTrail([]);
                  onNavigate();
                }}
                sx={{ minHeight: 44, fontSize: 13 }}
              >
                {child.title}
                {child.pending && (
                  <Box component="span" role="img" aria-label="Com pendências" sx={{ ...pendingIndicator, ml: 1 }} />
                )}
              </MenuItem>
            ) : (
              <MenuItem
                key={child.id}
                onClick={() => setTrail([...currentTrail.map((group) => group.id), child.id])}
                sx={{ minHeight: 44, fontSize: 13, justifyContent: "space-between" }}
              >
                {child.title}
                <UiIcon icon={ChevronRight} scale="metadata" />
              </MenuItem>
            ),
          )}
      </Menu>
    </>
  );
}
