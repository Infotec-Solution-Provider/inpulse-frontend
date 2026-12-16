"use client";
import { AuthContext } from "@/app/auth-context";
import { useTriageDelegation } from "@/lib/permissions/use-triage-delegation";
import { AdminConsoleEntry } from "@/lib/admin/admin-console-entry";
import HorizontalLogo from "@/assets/img/hlogodark.png";
import NotificationPreferencesModal from "@/lib/components/notification-preferences-modal";
import LazyNotificationsDropdown from "@/lib/components/lazy-notifications-dropdown";
import ThemeToggleButton from "@/lib/components/theme-toggle-button";
import { FEATURE_FLAGS, isFeatureEnabled } from "@/lib/feature-flags";
import { isExternalOperator } from "@/lib/permissions/operator-access";
import { userGoalsEnabled } from "@/lib/services/user-goals.service";
import { aiRoutes, crudsRoutes, monitorRoutes, reportsRoutes } from "@/lib/ui-system/navigation";
import { useCentralRecordingAccess } from "@/lib/telephony/central-recordings-access";
import { UserRole } from "@/lib/sdk-local";
import AppRegistrationIcon from "@mui/icons-material/AppRegistration";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import BarChartIcon from "@mui/icons-material/BarChart";
import CampaignIcon from "@mui/icons-material/Campaign";
import CellTowerIcon from "@mui/icons-material/CellTower";
import AccountTreeIcon from "@mui/icons-material/AccountTree";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import HeadsetMicIcon from "@mui/icons-material/HeadsetMic";
import LogoutIcon from "@mui/icons-material/Logout";
import MenuIcon from "@mui/icons-material/Menu";
import MonitorIcon from "@mui/icons-material/Monitor";
import NewReleasesIcon from "@mui/icons-material/NewReleases";
import NotificationsIcon from "@mui/icons-material/Notifications";
import SettingsIcon from "@mui/icons-material/Settings";
import {
  Box,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
} from "@mui/material";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useContext, useEffect, useState } from "react";
import HeaderNavItem from "./header-nav-item";
import { useWhatsappContext, WhatsappContext } from "./whatsapp-context";

/*
const toolsRoutes = [
  { title: "Mensagens em massa", href: "/tools/mass-messages" },
  { title: "Mensagens automáticas", href: "/tools/automatic-messages" },
];
*/

const MobileMenu = ({
  open,
  onClose,
  instance,
  isUserAdmin,
  triageDelegated,
  userRole,
  signOut,
  reportsRoutes,
}: {
  open: boolean;
  onClose: () => void;
  instance: string;
  isUserAdmin: boolean;
  triageDelegated: boolean;
  userRole: UserRole | null | undefined;
  signOut: () => void;
  reportsRoutes: { title: string; href: string }[];
}) => {
  const pathname = usePathname();
  const baseHref = pathname.split("/")[1];
  const { parameters } = useWhatsappContext();
  const visibleAiRoutes = aiRoutes(parameters);
  const showMassMessages = isFeatureEnabled(parameters, FEATURE_FLAGS.massMessages);
  const showSessionMonitoring = isFeatureEnabled(
    parameters,
    FEATURE_FLAGS.whatsappSessionMonitoring,
  );
  const showMeta = isUserAdmin && isFeatureEnabled(parameters, FEATURE_FLAGS.metaManagement);
  const showMessageFlows = isUserAdmin && isFeatureEnabled(parameters, FEATURE_FLAGS.messageFlowEditor);

  const availableCrudRoutes = crudsRoutes(parameters, isUserAdmin, userRole, instance, triageDelegated);
  const recordingsAllowed = useCentralRecordingAccess().state === "allowed";
  const availableMonitorRoutes = monitorRoutes(parameters, isUserAdmin, recordingsAllowed, instance);

  const renderMenuItems = (routes: { title: string; href: string }[]) => {
    return routes.map((route) => (
      <ListItem key={route.title} disablePadding>
        <Link href={`/${baseHref}${route.href}`} className="w-full" onClick={onClose}>
          <ListItemButton>
            <ListItemText primary={route.title} />
          </ListItemButton>
        </Link>
      </ListItem>
    ));
  };

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: 280,
          bgcolor: "background.paper",
          color: "text.primary",
        },
      }}
    >
      <Box role="presentation" onClick={onClose} onKeyDown={onClose}>
        <List>
          <ListItem>
            <Link href={`/${instance}/`} className="w-full">
              <Image src={HorizontalLogo} alt="Logo" height={36} className="cursor-pointer" />
            </Link>
          </ListItem>
          <Divider />

          {/* Área de Atendimento */}
          <ListItem>
            <Link href={`/${instance}/`} className="w-full">
              <ListItemButton>
                <ListItemIcon>
                  <HeadsetMicIcon />
                </ListItemIcon>
                <ListItemText primary="Área de Atendimento" />
              </ListItemButton>
            </Link>
          </ListItem>

          {/* Monitoria */}
          {userGoalsEnabled(instance) && !isExternalOperator(userRole) && renderMenuItems([{ title: "Minhas metas", href: "/my-goals" }])}
          {showSessionMonitoring && (
            <ListItem>
              <Link href={`/${instance}/channels`} className="w-full">
                <ListItemButton>
                  <ListItemIcon>
                    <CellTowerIcon />
                  </ListItemIcon>
                  <ListItemText primary="Canais WhatsApp" />
                </ListItemButton>
              </Link>
            </ListItem>
          )}
          {showMeta && (
            <ListItem>
              <Link href={`/${instance}/meta`} className="w-full">
                <ListItemButton>
                  <ListItemIcon>
                    <CellTowerIcon />
                  </ListItemIcon>
                  <ListItemText primary="Meta" />
                </ListItemButton>
              </Link>
            </ListItem>
          )}
          {showMessageFlows && (
            <ListItem>
              <Link href={`/${instance}/message-flows`} className="w-full">
                <ListItemButton>
                  <ListItemIcon><AccountTreeIcon /></ListItemIcon>
                  <ListItemText primary="Fluxos de mensagens" />
                </ListItemButton>
              </Link>
            </ListItem>
          )}

          {availableMonitorRoutes.length > 0 && (
            <>
              <ListItem>
                <ListItemText primary="Monitoria" sx={{ pl: 2, pt: 1, fontWeight: "bold" }} />
              </ListItem>
              {renderMenuItems(availableMonitorRoutes)}
            </>
          )}

          {/* Cadastros */}
          {availableCrudRoutes.length > 0 && (
            <>
              <ListItem>
                <ListItemText primary="Cadastros" sx={{ pl: 2, pt: 1, fontWeight: "bold" }} />
              </ListItem>
              {renderMenuItems(availableCrudRoutes)}
            </>
          )}

          {isUserAdmin && visibleAiRoutes.length > 0 && (
            <>
              <ListItem>
                <ListItemText primary="IA" sx={{ pl: 2, pt: 1, fontWeight: "bold" }} />
              </ListItem>
              {renderMenuItems(visibleAiRoutes)}
            </>
          )}

          {/* Relatórios */}
          {isUserAdmin && (
            <>
              {showMassMessages && (
                <>
                  <ListItem>
                    <ListItemText primary="Disparos" sx={{ pl: 2, pt: 1, fontWeight: "bold" }} />
                  </ListItem>
                  {renderMenuItems([{ title: "Mensagens em massa", href: "/tools/mass-messages" }])}
                </>
              )}

              <ListItem>
                <ListItemText primary="Relatórios" sx={{ pl: 2, pt: 1, fontWeight: "bold" }} />
              </ListItem>
              {renderMenuItems(reportsRoutes)}
              <ListItem>
                <Link href={`/${instance}/changelog`} className="w-full">
                  <ListItemButton>
                    <ListItemIcon>
                      <NewReleasesIcon />
                    </ListItemIcon>
                    <ListItemText primary="Novidades" />
                  </ListItemButton>
                </Link>
              </ListItem>
            </>
          )}
          <Divider sx={{ my: 2 }} />

          <AdminConsoleEntry menu />
          {/* Logout */}
          <ListItem>
            <ListItemButton onClick={signOut}>
              <ListItemIcon>
                <LogoutIcon />
              </ListItemIcon>
              <ListItemText primary="Sair" />
            </ListItemButton>
          </ListItem>
        </List>
      </Box>
    </Drawer>
  );
};

export default function Header() {
  const { currentChat, parameters } = useContext(WhatsappContext);
  const { signOut, user, instance, token } = useContext(AuthContext);
  const recordingsAllowed = useCentralRecordingAccess().state === "allowed";
  const triageDelegated = useTriageDelegation(token, !!user && user.NIVEL !== "ADMIN" && parameters[FEATURE_FLAGS.triage] === "true");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [notificationSettingsOpen, setNotificationSettingsOpen] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };

    checkMobile();
    window.addEventListener("resize", checkMobile);

    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  if (isMobile && currentChat) {
    // Oculta o header quando um chat está aberto no mobile
    return null;
  }

  const isUserAdmin = user?.NIVEL === UserRole.ADMIN;
  const isExternal = isExternalOperator(user?.NIVEL);

  const availableCrudRoutes = crudsRoutes(parameters, isUserAdmin, user?.NIVEL, instance, triageDelegated);
  const availableMonitorRoutes = monitorRoutes(parameters, isUserAdmin, recordingsAllowed, instance);
  const visibleAiRoutes = aiRoutes(parameters);
  const visibleReportsRoutes = reportsRoutes(parameters, instance);
  const showFunnels = !isExternal && isFeatureEnabled(parameters, FEATURE_FLAGS.funnels);
  const showMassMessages = isUserAdmin && isFeatureEnabled(parameters, FEATURE_FLAGS.massMessages);
  const showSessionMonitoring =
    isUserAdmin && isFeatureEnabled(parameters, FEATURE_FLAGS.whatsappSessionMonitoring);
  const showMeta = isUserAdmin && isFeatureEnabled(parameters, FEATURE_FLAGS.metaManagement);
  const showMessageFlows = isUserAdmin && isFeatureEnabled(parameters, FEATURE_FLAGS.messageFlowEditor);
  const showAiMenu = isUserAdmin && visibleAiRoutes.length > 0;
  const showReportsMenu = isUserAdmin && visibleReportsRoutes.length > 0;

  return (
    <header className="sticky top-0 z-20 shadow-md">
      <div className="flex items-center">
        <div className="mx-auto flex w-screen items-center justify-between bg-slate-200 px-4 py-4 pt-3 dark:bg-slate-800 md:pt-3">
          <div className="flex items-center gap-4">
            {isMobile && (
              <IconButton
                color="inherit"
                aria-label="open drawer"
                edge="start"
                onClick={handleDrawerToggle}
                className="mr-2"
              >
                <MenuIcon className="text-gray-900 dark:text-slate-200" />
              </IconButton>
            )}
            <Link href={`/${instance}/`}>
              <Image src={HorizontalLogo} alt="Logo" height={36} className="cursor-pointer" />
            </Link>
          </div>

          <div className="hidden flex-1 justify-center md:flex">
            <nav>
              <menu className="flex items-center gap-4 text-sm font-semibold text-gray-900 dark:text-slate-200">
                <HeaderNavItem title="Área de Atendimento" href="/">
                  <HeadsetMicIcon className="text-gray-900 dark:text-slate-200" />
                </HeaderNavItem>
                {userGoalsEnabled(instance) && !isExternal && (
                  <HeaderNavItem title="Minhas metas" href="/my-goals">
                    <BarChartIcon className="text-gray-900 dark:text-slate-200" />
                  </HeaderNavItem>
                )}
                {availableMonitorRoutes.length > 0 && (
                  <HeaderNavItem title="Monitoria" routes={availableMonitorRoutes}>
                    <MonitorIcon className="text-gray-900 dark:text-slate-200" />
                  </HeaderNavItem>
                )}
                {isUserAdmin && showSessionMonitoring && (
                  <HeaderNavItem title="Canais WhatsApp" href="/channels">
                    <CellTowerIcon className="text-gray-900 dark:text-slate-200" />
                  </HeaderNavItem>
                )}
                {showMeta && (
                  <HeaderNavItem title="Meta" href="/meta">
                    <CellTowerIcon className="text-gray-900 dark:text-slate-200" />
                  </HeaderNavItem>
                )}
                {showMessageFlows && (
                  <HeaderNavItem title="Fluxos de mensagens" href="/message-flows">
                    <AccountTreeIcon className="text-gray-900 dark:text-slate-200" />
                  </HeaderNavItem>
                )}
                {availableCrudRoutes.length > 0 && (
                  <HeaderNavItem title="Cadastros" routes={availableCrudRoutes}>
                    <AppRegistrationIcon className="text-gray-900 dark:text-slate-200" />
                  </HeaderNavItem>
                )}
                {isUserAdmin && showFunnels && (
                  <HeaderNavItem title="Pipelines" href="/funnel">
                    <FilterAltIcon className="text-gray-900 dark:text-slate-200" />
                  </HeaderNavItem>
                )}
                {isUserAdmin && showAiMenu && (
                  <HeaderNavItem title="IA" routes={visibleAiRoutes}>
                    <AutoAwesomeIcon className="text-gray-900 dark:text-slate-200" />
                  </HeaderNavItem>
                )}
                {isUserAdmin && showMassMessages && (
                  <HeaderNavItem title="Disparos" href="/tools/mass-messages">
                    <CampaignIcon className="text-gray-900 dark:text-slate-200" />
                  </HeaderNavItem>
                )}
                {isUserAdmin && showReportsMenu && (
                  <HeaderNavItem title="Relatórios" routes={visibleReportsRoutes}>
                    <BarChartIcon className="text-gray-900 dark:text-slate-200" />
                  </HeaderNavItem>
                )}
                {isUserAdmin && (
                  <HeaderNavItem title="Novidades" href="/changelog">
                    <NewReleasesIcon className="text-gray-900 dark:text-slate-200" />
                  </HeaderNavItem>
                )}
              </menu>
            </nav>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <AdminConsoleEntry />
            <ThemeToggleButton />

            <LazyNotificationsDropdown />

            <IconButton
              color="inherit"
              aria-label="configurações de notificações"
              onClick={() => setNotificationSettingsOpen(true)}
            >
              <SettingsIcon className="text-gray-900 dark:text-slate-200" />
            </IconButton>

            <h1 className="mx-4 truncate text-gray-900 dark:text-slate-200">{user?.NOME}</h1>

            <IconButton onClick={signOut}>
              <LogoutIcon className="text-gray-900 dark:text-slate-200" />
            </IconButton>
          </div>

          <div className="flex gap-2 md:hidden">
            <IconButton>
              <NotificationsIcon className="text-gray-900 dark:text-slate-200" />
            </IconButton>
            <IconButton onClick={() => setNotificationSettingsOpen(true)}>
              <SettingsIcon className="text-gray-900 dark:text-slate-200" />
            </IconButton>
            <IconButton onClick={signOut}>
              <LogoutIcon className="text-gray-900 dark:text-slate-200" />
            </IconButton>
          </div>
        </div>
      </div>

      {/* Menu Mobile */}
      <MobileMenu
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        instance={instance}
        isUserAdmin={isUserAdmin}
        triageDelegated={triageDelegated}
        userRole={user?.NIVEL}
        signOut={signOut}
        reportsRoutes={visibleReportsRoutes}
      />

      <NotificationPreferencesModal
        open={notificationSettingsOpen}
        onClose={() => setNotificationSettingsOpen(false)}
      />
    </header>
  );
}
