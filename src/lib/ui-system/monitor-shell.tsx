"use client";
import { OperatorPause } from "@/lib/components/operator-pause";

import { AuthContext } from "@/app/auth-context";
import { AdminConsoleEntry } from "@/lib/admin/admin-console-entry";
import { WhatsappContext } from "@/app/(private)/[instance]/whatsapp-context";
import { useThemeContext } from "@/app/theme-context";
import HorizontalLogo from "@/assets/img/hlogodark.png";
import LazyNotificationsDropdown from "@/lib/components/lazy-notifications-dropdown";
import NotificationPreferencesModal from "@/lib/components/notification-preferences-modal";
import FrontendVersionSwitch from "@/lib/components/frontend-version-switch";
import {
  Avatar,
  Box,
  Button,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import {
  AudioLines,
  Blocks,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu as MenuIcon,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Workflow,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  getNavigationItems,
  activeNavigationPath,
  sidebarExpandedPreference,
  sidebarStorageKey,
  type NavigationItem,
} from "./navigation";
import type { ThemePreference } from "./theme-preference";
import { UiIcon } from "./icons";
import { NavigationEditor } from "./navigation-editor";
import {
  defaultNavigationPreferences,
  navigationPreferencesKey,
  readNavigationPreferences,
  visibleNavigation,
  type NavigationPreferences,
} from "./navigation-preferences";
import { NavigationTree } from "./navigation-tree";
import { PilotDesignProvider } from "./provider";
import { uiCssVariables } from "./tokens";

const narrowToolbar = "@media (max-width: 420px)";

function Sidebar({
  expanded,
  mobile,
  instance,
  items,
  activeIds,
  locationKey,
  onNavigate,
  onToggle,
  onCustomize,
}: {
  expanded: boolean;
  mobile?: boolean;
  instance: string;
  items: NavigationItem[];
  activeIds: string[];
  locationKey: string;
  onNavigate: () => void;
  onToggle: () => void;
  onCustomize?: () => void;
}) {
  return (
    <Box
      sx={{
        width: mobile ? "100%" : expanded ? 240 : 64,
        flexShrink: 0,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        bgcolor: "var(--ip-surface)",
        borderRight: "1px solid var(--ip-border)",
      }}
    >
      <Box
        sx={{
          height: 64,
          display: "flex",
          alignItems: "center",
          justifyContent: mobile ? "space-between" : expanded ? "flex-start" : "center",
          px: mobile ? 1.5 : expanded ? 2.5 : 0,
          flexShrink: 0,
        }}
      >
        <Link
          href={`/${instance}/`}
          onClick={onNavigate}
          aria-label="in.pulse — Área de Atendimento"
          style={{ display: "flex", alignItems: "center", gap: 10 }}
        >
          <Image
            src={HorizontalLogo}
            alt="in.pulse"
            width={32}
            height={32}
            style={{ objectFit: "contain", width: 32, height: 32 }}
            priority
          />
          {expanded && (
            <Typography
              component="span"
              sx={{
                fontSize: 19,
                fontWeight: 600,
                letterSpacing: "-0.045em",
                color: "var(--ip-text)",
              }}
            >
              in<span style={{ color: "var(--ip-accent)" }}>.</span>pulse
            </Typography>
          )}
        </Link>
        {mobile && (
          <IconButton
            aria-label="Fechar navegação"
            onClick={onNavigate}
            sx={{ width: 44, height: 44 }}
          >
            <UiIcon icon={X} scale="toolbar" />
          </IconButton>
        )}
      </Box>
      <Box
        component="nav"
        aria-label="Navegação principal"
        sx={{ minHeight: 0, overflowY: "auto", overscrollBehaviorY: "contain", flex: 1, pt: 2 }}
      >
        {expanded && (
          <Typography
            component="p"
            sx={{
              m: 0,
              px: 2.5,
              mb: 1.5,
              fontSize: 10,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              fontWeight: 600,
              color: "var(--ip-muted)",
            }}
          >
            Área de trabalho
          </Typography>
        )}
        <NavigationTree
          items={items}
          expanded={expanded}
          instance={instance}
          activeIds={activeIds}
          locationKey={locationKey}
          onNavigate={onNavigate}
        />
      </Box>
      {onCustomize && (
        <Box
          sx={{
            px: 1,
            py: 0.5,
            flexShrink: 0,
            borderTop: "1px solid var(--ip-border)",
            textAlign: expanded ? "left" : "center",
          }}
        >
          {expanded ? (
            <Button
              fullWidth
              aria-haspopup="dialog"
              onClick={onCustomize}
              startIcon={<UiIcon icon={SlidersHorizontal} scale="toolbar" />}
              sx={{ justifyContent: "flex-start", minHeight: 44, color: "var(--ip-text)" }}
            >
              Personalizar navegação
            </Button>
          ) : (
            <Tooltip title="Personalizar navegação">
              <IconButton
                aria-label="Personalizar navegação"
                aria-haspopup="dialog"
                onClick={onCustomize}
                size="small"
              >
                <UiIcon icon={SlidersHorizontal} scale="toolbar" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      )}
      {!mobile && (
        <Box
          sx={{
            p: 1,
            borderTop: "1px solid var(--ip-border)",
            display: "flex",
            alignItems: "center",
            justifyContent: expanded ? "space-between" : "center",
            minHeight: 56,
          }}
        >
          {expanded && (
            <Typography variant="caption" noWrap sx={{ pl: 1.5, color: "var(--ip-muted)" }}>
              {instance}
            </Typography>
          )}
          <Tooltip title={expanded ? "Recolher navegação" : "Expandir navegação"}>
            <IconButton
              aria-label={expanded ? "Recolher navegação" : "Expandir navegação"}
              aria-expanded={expanded}
              onClick={onToggle}
              size="small"
            >
              <UiIcon icon={expanded ? PanelLeftClose : PanelLeftOpen} scale="toolbar" />
            </IconButton>
          </Tooltip>
        </Box>
      )}
    </Box>
  );
}

const themeChoices: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Escuro", icon: Moon },
  { value: "system", label: "Sistema", icon: Monitor },
];

/** Page chrome lives below persistent chat and phone providers. */
export default function MonitorShell({ children }: { children: ReactNode }) {
  const { instance, user, signOut, impersonating } = useContext(AuthContext);
  const { parameters, loaded } = useContext(WhatsappContext);
  const { preference, setPreference, theme } = useThemeContext();
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";
  const desktop = useMediaQuery("(min-width:1024px)");
  const wide = useMediaQuery("(min-width:1280px)");
  const [expanded, setExpanded] = useState(false);
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [themeAnchor, setThemeAnchor] = useState<HTMLElement | null>(null);
  const [userAnchor, setUserAnchor] = useState<HTMLElement | null>(null);
  const [notificationSettingsOpen, setNotificationSettingsOpen] = useState(false);
  const [navigationSettings, setNavigationSettings] = useState<{
    key: string;
    preferences: NavigationPreferences;
  } | null>(null);
  const [editorScope, setEditorScope] = useState<string | null>(null);
  const storageKey = user && instance ? sidebarStorageKey(instance, user.CODIGO) : null;
  const navigationKey =
    user && instance && !impersonating ? navigationPreferencesKey(instance, user.CODIGO) : null;
  const navigationReady = loaded && navigationKey !== null && navigationSettings?.key === navigationKey;
  const preferences = navigationReady
    ? navigationSettings.preferences
    : defaultNavigationPreferences;
  const catalog = useMemo(
    () => getNavigationItems(parameters, user?.NIVEL, instance, user?.LOGIN),
    [parameters, user?.NIVEL, instance, user?.LOGIN],
  );
  const items = useMemo(() => visibleNavigation(catalog, preferences), [catalog, preferences]);
  const activePath = useMemo(
    () => activeNavigationPath(catalog, pathname, instance, search),
    [catalog, pathname, instance, search],
  );
  const activeIds = activePath.map((item) => item.id);
  const locationKey = `${pathname}?${search}`;

  useEffect(() => {
    setEditorScope(null);
    if (!navigationKey) {
      setNavigationSettings(null);
      return;
    }
    const load = () => {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(navigationKey);
      } catch {
        /* The default navigation is available even when storage is blocked. */
      }
      setNavigationSettings({ key: navigationKey, preferences: readNavigationPreferences(saved) });
    };
    const sync = (event: StorageEvent) => {
      if (event.key === navigationKey || event.key === null) load();
    };
    load();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [navigationKey]);

  function saveNavigation(next: NavigationPreferences) {
    if (!navigationReady || editorScope !== navigationKey) return false;
    try {
      localStorage.setItem(navigationKey, JSON.stringify(next));
    } catch {
      return false;
    }
    setNavigationSettings({ key: navigationKey, preferences: next });
    setEditorScope(null);
    return true;
  }

  useEffect(() => {
    if (!storageKey) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(storageKey);
    } catch {
      /* Optional browser preference. */
    }
    setExpanded(sidebarExpandedPreference(saved, window.innerWidth));
    setLoadedScope(storageKey);
  }, [storageKey, wide]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname, desktop]);
  const toggleExpanded = () => {
    const next = !expanded;
    setExpanded(next);
    if (storageKey && loadedScope === storageKey) {
      try {
        localStorage.setItem(storageKey, next ? "expanded" : "compact");
      } catch {
        /* Keep controls functional without storage. */
      }
    }
  };
  const pageTitle = activePath[0]?.title ?? "in.pulse";
  const ThemeIcon = themeChoices.find((choice) => choice.value === preference)?.icon ?? Monitor;
  const closeNavigation = () => setMobileOpen(false);
  const customizeNavigation = navigationReady ? () => setEditorScope(navigationKey) : undefined;

  return (
    <Box
      style={uiCssVariables(theme)}
      sx={{
        display: "flex",
        width: "100%",
        minWidth: 0,
        height: "100%",
        boxSizing: "border-box",
        pt: "env(safe-area-inset-top)",
        pb: "env(safe-area-inset-bottom)",
        pl: "env(safe-area-inset-left)",
        pr: "env(safe-area-inset-right)",
        color: "var(--ip-text)",
        bgcolor: "var(--ip-bg)",
        overflow: "hidden",
      }}
    >
      <a
        href="#app-main"
        className="ip-skip-link"
        style={{
          position: "absolute",
          top: -100,
          left: 16,
          zIndex: 1600,
          padding: "8px 12px",
          background: "var(--ip-accent)",
          color: "var(--ip-on-accent)",
          borderRadius: 8,
        }}
        onFocus={(event) => {
          event.currentTarget.style.top = "12px";
        }}
        onBlur={(event) => {
          event.currentTarget.style.top = "-100px";
        }}
      >
        Ir para o conteúdo
      </a>
      {desktop && (
        <PilotDesignProvider style={{ flexShrink: 0 }}>
          <Sidebar
            expanded={expanded}
            instance={instance}
            items={items}
            activeIds={activeIds}
            locationKey={locationKey}
            onNavigate={closeNavigation}
            onToggle={toggleExpanded}
            onCustomize={customizeNavigation}
          />
        </PilotDesignProvider>
      )}
      <Box sx={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, minHeight: 0 }}>
        <div className="flex shrink-0 justify-end bg-slate-200 px-4 py-1 dark:bg-slate-800">
          <FrontendVersionSwitch />
        </div>
        <PilotDesignProvider style={{ height: "auto", flexShrink: 0 }}>
          {" "}
          <Box
            component="header"
            sx={{
              minHeight: { xs: 56, sm: 64 },
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              px: { xs: 1, sm: 2, md: 3 },
              gap: { xs: 0.5, sm: 1 },
              borderBottom: "1px solid var(--ip-border)",
              bgcolor: "var(--ip-surface)",
              [narrowToolbar]: {
                display: "grid",
                gridTemplateColumns: "minmax(0, 1fr) auto",
                gridTemplateAreas: '"menu actions" "title title"',
                py: 0.5,
                rowGap: 0,
              },
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", minWidth: 0, gap: 1.5, gridArea: "menu" }}>
              {!desktop && (
                <IconButton
                  aria-label="Abrir navegação"
                  aria-expanded={mobileOpen}
                  onClick={() => setMobileOpen(true)}
                  sx={{ width: 44, height: 44, flexShrink: 0 }}
                >
                  <UiIcon icon={MenuIcon} scale="toolbar" />
                </IconButton>
              )}
              <Box
                sx={{
                  display: { xs: "none", sm: "flex" },
                  alignItems: "center",
                  minWidth: 0,
                  gap: 1,
                }}
              >
                <Typography
                  sx={{
                    display: { xs: "none", sm: "block" },
                    color: "var(--ip-muted)",
                    fontSize: 12,
                  }}
                >
                  Área de trabalho
                </Typography>
                <UiIcon
                  icon={ChevronRight}
                  scale="metadata"
                  style={{ color: "var(--ip-muted)", flexShrink: 0 }}
                />
                <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{pageTitle}</Typography>
              </Box>
              <Box
                component="span"
                sx={{
                  display: { xs: "none", sm: "block" },
                  bgcolor: "var(--ip-surface-muted)",
                  borderRadius: "6px",
                  px: 1,
                  py: 0.375,
                  color: "var(--ip-muted)",
                  fontSize: 11,
                  maxWidth: 160,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
                title={`Instância: ${instance}`}
              >
                {instance}
              </Box>
            </Box>
            <Box
              sx={{
                display: { xs: "block", sm: "none" },
                flex: 1,
                minWidth: 0,
                gridArea: "title",
                [narrowToolbar]: { display: "flex", alignItems: "baseline", gap: 1, px: 1 },
              }}
            >
              <Typography noWrap sx={{ fontSize: 12, fontWeight: 600 }}>
                {pageTitle}
              </Typography>
              <Typography
                noWrap
                title={`Instância: ${instance}`}
                sx={{ fontSize: 10, color: "var(--ip-muted)" }}
              >
                {instance}
              </Typography>
            </Box>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: { xs: 0, sm: 0.5 },
                flexShrink: 0,
                gridArea: "actions",
              }}
            >
              <Tooltip title="Preferência de tema">
                <IconButton
                  aria-label="Preferência de tema"
                  aria-haspopup="menu"
                  aria-expanded={Boolean(themeAnchor)}
                  onClick={(event) => setThemeAnchor(event.currentTarget)}
                >
                  <UiIcon icon={ThemeIcon} scale="toolbar" />
                </IconButton>
              </Tooltip>
              <LazyNotificationsDropdown />
              <Divider
                orientation="vertical"
                flexItem
                sx={{ display: { xs: "none", sm: "block" }, mx: 1, my: 1 }}
              />
              <Button
                aria-label={`Menu do usuário ${user?.NOME ?? ""}`}
                aria-haspopup="menu"
                aria-expanded={Boolean(userAnchor)}
                onClick={(event) => setUserAnchor(event.currentTarget)}
                sx={{
                  minWidth: 44,
                  px: 0.5,
                  gap: 1,
                  color: "var(--ip-text)",
                  textTransform: "none",
                }}
              >
                <Avatar
                  sx={{
                    width: 28,
                    height: 28,
                    fontSize: 11,
                    fontWeight: 600,
                    bgcolor: "var(--ip-accent-soft)",
                    color: "var(--ip-accent)",
                  }}
                >
                  {user?.NOME?.trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((value) => value[0])
                    .join("") || "U"}
                </Avatar>
                <Typography
                  noWrap
                  sx={{ display: { xs: "none", md: "block" }, fontSize: 12, maxWidth: 140 }}
                >
                  {user?.NOME}
                </Typography>
                <UiIcon icon={ChevronDown} scale="metadata" />
              </Button>
            </Box>
          </Box>
          <Drawer
            anchor="left"
            open={!desktop && mobileOpen}
            onClose={closeNavigation}
            slotProps={{
              paper: {
                sx: {
                  width: "min(calc(240px + env(safe-area-inset-left)), calc(100vw - 48px))",
                  pt: "env(safe-area-inset-top)",
                  pb: "env(safe-area-inset-bottom)",
                  pl: "env(safe-area-inset-left)",
                  overflow: "hidden",
                  bgcolor: "var(--ip-surface)",
                },
              },
            }}
          >
            <Sidebar
              mobile
              expanded
              instance={instance}
              items={items}
              activeIds={activeIds}
              locationKey={locationKey}
              onNavigate={closeNavigation}
              onToggle={toggleExpanded}
              onCustomize={customizeNavigation}
            />
          </Drawer>
          <Menu
            anchorEl={themeAnchor}
            open={Boolean(themeAnchor)}
            onClose={() => setThemeAnchor(null)}
          >
            <Typography sx={{ px: 2, py: 1, fontSize: 12, color: "text.secondary" }}>
              Aparência
            </Typography>
            {themeChoices.map((choice) => (
              <MenuItem
                key={choice.value}
                selected={choice.value === preference}
                onClick={() => {
                  setPreference(choice.value);
                  setThemeAnchor(null);
                }}
                sx={{ minWidth: 180, gap: 1.5 }}
              >
                <UiIcon icon={choice.icon} scale="metadata" />
                <ListItemText primary={choice.label} />
                {choice.value === preference && (
                  <UiIcon icon={Check} scale="metadata" aria-label="Selecionado" />
                )}
              </MenuItem>
            ))}
          </Menu>
          <Menu
            anchorEl={userAnchor}
            open={Boolean(userAnchor)}
            onClose={() => setUserAnchor(null)}
            slotProps={{ paper: { sx: { minWidth: 240, maxWidth: "calc(100vw - 32px)" } } }}
          >
            <Box sx={{ px: 2, py: 1, minWidth: 0 }}>
              <Typography noWrap sx={{ fontSize: 13, fontWeight: 600 }}>
                {user?.NOME}
              </Typography>
              <Typography noWrap variant="caption" color="text.secondary">
                Instância: {instance}
              </Typography>
            </Box>
            <Divider />
            <AdminConsoleEntry menu />
            <MenuItem
              onClick={() => {
                setUserAnchor(null);
                setNotificationSettingsOpen(true);
              }}
              sx={{ gap: 1.5, fontSize: 13 }}
            >
              <UiIcon icon={Settings} scale="metadata" />
              Preferências de notificações
            </MenuItem>
            <MenuItem
              onClick={() => {
                setUserAnchor(null);
                void signOut();
              }}
              sx={{ gap: 1.5, fontSize: 13 }}
            >
              <UiIcon icon={LogOut} scale="metadata" />
              Sair
            </MenuItem>
          </Menu>
          <NotificationPreferencesModal
            open={notificationSettingsOpen}
            onClose={() => setNotificationSettingsOpen(false)}
          />
          {navigationReady && editorScope === navigationKey && (
            <NavigationEditor
              catalog={catalog}
              preferences={preferences}
              onSave={saveNavigation}
              onCancel={() => setEditorScope(null)}
            />
          )}
        </PilotDesignProvider>
        <OperatorPause />
        <Box
          component="main"
          id="app-main"
          tabIndex={-1}
          sx={{ minHeight: 0, minWidth: 0, overflowY: "auto", flex: 1, outline: "none" }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );
}
