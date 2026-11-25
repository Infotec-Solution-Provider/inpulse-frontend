"use client";

import { useThemeContext } from "@/app/theme-context";
import { Box, IconButton, ListSubheader, Menu, MenuItem, Tooltip } from "@mui/material";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useId, useState } from "react";
import { UiIcon } from "./icons";
import { getUiPalette, UI_THEME_PROFILES, type UiThemeProfile } from "./tokens";

const modeChoices = {
  light: { label: "Claro", icon: Sun },
  dark: { label: "Escuro", icon: Moon },
  system: { label: "Sistema", icon: Monitor },
} as const;

const modes = ["light", "dark", "system"] as const;
const profiles = Object.keys(UI_THEME_PROFILES) as UiThemeProfile[];

export function AppearanceMenu() {
  const { theme, preference, setPreference, profile, setProfile } = useThemeContext();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const menuId = useId();

  return (
    <>
      <Tooltip title={`Aparência · ${UI_THEME_PROFILES[profile].label}`}>
        <IconButton
          aria-label="Preferência de tema"
          aria-haspopup="menu"
          aria-expanded={Boolean(anchor)}
          aria-controls={anchor ? menuId : undefined}
          onClick={(event) => setAnchor(event.currentTarget)}
        >
          <UiIcon icon={modeChoices[preference].icon} scale="toolbar" />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        variant="menu"
        slotProps={{
          list: { id: menuId, "aria-label": "Aparência" },
          paper: { sx: { width: "min(272px, calc(100vw - 32px))" } },
        }}
      >
        <ListSubheader disableSticky role="presentation" sx={{ lineHeight: "28px" }}>
          Modo
        </ListSubheader>
        {modes.map((mode) => (
          <MenuItem
            key={mode}
            role="menuitemradio"
            aria-checked={mode === preference}
            selected={mode === preference}
            onClick={() => {
              setPreference(mode);
              setAnchor(null);
            }}
          >
            <UiIcon icon={modeChoices[mode].icon} scale="metadata" />
            <Box component="span" sx={{ flex: 1 }}>
              {modeChoices[mode].label}
            </Box>
            {mode === preference && <UiIcon icon={Check} scale="metadata" />}
          </MenuItem>
        ))}
        <ListSubheader
          disableSticky
          role="presentation"
          sx={{ mt: 0.75, pt: 0.5, borderTop: "1px solid", borderColor: "divider", lineHeight: "28px" }}
        >
          Paleta
        </ListSubheader>
        {profiles.map((choice) => {
          const colors = getUiPalette(theme, choice);
          const selected = choice === profile;
          return (
            <MenuItem
              key={choice}
              role="menuitemradio"
              aria-checked={selected}
              selected={selected}
              onClick={() => {
                setProfile(choice);
                setAnchor(null);
              }}
            >
              <Box
                component="span"
                aria-hidden="true"
                sx={{
                  display: "inline-flex",
                  overflow: "hidden",
                  flexShrink: 0,
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 1,
                  "& > span": { width: 9, height: 16 },
                }}
              >
                <span style={{ backgroundColor: colors.accent }} />
                <span style={{ backgroundColor: colors.bg }} />
                <span style={{ backgroundColor: colors.text }} />
              </Box>
              <Box component="span" sx={{ flex: 1 }}>
                {UI_THEME_PROFILES[choice].label}
              </Box>
              {selected && <UiIcon icon={Check} scale="metadata" />}
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}
