import AccountTreeRounded from "@mui/icons-material/AccountTreeRounded";
import AssessmentRounded from "@mui/icons-material/AssessmentRounded";
import BadgeRounded from "@mui/icons-material/BadgeRounded";
import CampaignRounded from "@mui/icons-material/CampaignRounded";
import EventAvailableRounded from "@mui/icons-material/EventAvailableRounded";
import ForumRounded from "@mui/icons-material/ForumRounded";
import GroupsRounded from "@mui/icons-material/GroupsRounded";
import HandymanRounded from "@mui/icons-material/HandymanRounded";
import NotificationsActiveRounded from "@mui/icons-material/NotificationsActiveRounded";
import PsychologyRounded from "@mui/icons-material/PsychologyRounded";
import SettingsRounded from "@mui/icons-material/SettingsRounded";
import SpaceDashboardRounded from "@mui/icons-material/SpaceDashboardRounded";
import SupportAgentRounded from "@mui/icons-material/SupportAgentRounded";
import WidgetsRounded from "@mui/icons-material/WidgetsRounded";
import { getContrastRatio } from "@mui/material/styles";
import type { NavigationIcon } from "./navigation";
import type { UiColors, UiMode } from "./tokens";

const icons: Record<NavigationIcon, { Icon: typeof SupportAgentRounded } & Record<UiMode, string>> = {
  headset: { Icon: SupportAgentRounded, light: "#14734F", dark: "#83CCAB" },
  repurchase: { Icon: EventAvailableRounded, light: "#206474", dark: "#84D7E6" },
  monitor: { Icon: SpaceDashboardRounded, light: "#275C9B", dark: "#8AB6E9" },
  records: { Icon: WidgetsRounded, light: "#666293", dark: "#A6A2D8" },
  customers: { Icon: BadgeRounded, light: "#755498", dark: "#C8ADE7" },
  users: { Icon: GroupsRounded, light: "#42667C", dark: "#A6C5D7" },
  communication: { Icon: ForumRounded, light: "#08766D", dark: "#82D6C6" },
  settings: { Icon: SettingsRounded, light: "#63596C", dark: "#C0B5CC" },
  tools: { Icon: HandymanRounded, light: "#855A2A", dark: "#E8BB8D" },
  pipelines: { Icon: AccountTreeRounded, light: "#405AC0", dark: "#AAB8FC" },
  ai: { Icon: PsychologyRounded, light: "#6F46AA", dark: "#D0B4F9" },
  campaign: { Icon: CampaignRounded, light: "#A34561", dark: "#F0A9BE" },
  reports: { Icon: AssessmentRounded, light: "#2E7692", dark: "#85C9DF" },
  news: { Icon: NotificationsActiveRounded, light: "#965125", dark: "#EAB48C" },
};

function colorAgainst(background: string, preferred: string, alternate: string) {
  if (getContrastRatio(preferred, background) >= 3) return preferred;
  if (getContrastRatio(alternate, background) >= 3) return alternate;
  return getContrastRatio("#000000", background) >= getContrastRatio("#ffffff", background)
    ? "#000000"
    : "#ffffff";
}

export function getNavigationGlyph(name: NavigationIcon, mode: UiMode, palette: UiColors) {
  const glyph = icons[name];
  const preferred = glyph[mode];
  const alternate = glyph[mode === "light" ? "dark" : "light"];

  return {
    name,
    Icon: glyph.Icon,
    normal: colorAgainst(palette.surface, preferred, alternate),
    hover: colorAgainst(palette.surfaceMuted, preferred, alternate),
    pressed: colorAgainst(palette.pressed, preferred, alternate),
    highlighted: colorAgainst(palette.accentSoft, preferred, alternate),
  };
}
