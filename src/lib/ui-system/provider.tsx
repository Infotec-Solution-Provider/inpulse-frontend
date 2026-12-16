"use client";

import {
  createContext,
  useContext,
  useMemo,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useThemeContext } from "@/app/theme-context";
import { ThemeProvider, useTheme } from "@mui/material/styles";
import { createPilotTheme } from "./theme";
import { customWallpaperCss } from "./theme-preference";
import { uiCssVariables } from "./tokens";
import "./interface-fonts.css";
import "./pilot.css";
import "./conversation-wallpaper.css";
import "./christmas-wallpaper.css";

const PilotPortalContext = createContext<(() => HTMLElement | null) | undefined>(undefined);
export const usePilotPortal = () => useContext(PilotPortalContext);

/** Scoped adoption: the legacy app retains its theme; pilot portals inherit this scope. */
export function PilotDesignProvider({
  children,
  className = "",
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const mode = useTheme().palette.mode;
  const { profile, style: visualStyle, density, wallpaper, customPalette, customWallpaper, font, textColor } =
    useThemeContext();
  const root = useRef<HTMLDivElement>(null);
  const container = useMemo(() => () => root.current, []);
  const theme = useMemo(
    () => createPilotTheme(mode, container, profile, visualStyle, density, customPalette, { font, textColor }),
    [mode, container, profile, visualStyle, density, customPalette, font, textColor],
  );
  return (
    <ThemeProvider theme={theme}>
      <PilotPortalContext.Provider value={container}>
        <div
          ref={root}
          className={`ip-ui ${className}`}
          data-ui-theme={mode}
          data-ui-palette={profile}
          data-ui-wallpaper={wallpaper}
          data-ui-style={visualStyle}
          data-ui-density={density}
          style={{
            ...uiCssVariables(mode, profile, visualStyle, density, customPalette, { font, textColor }),
            ...customWallpaperCss(wallpaper, customWallpaper),
            ...style,
          } as CSSProperties}
        >
          {children}
        </div>
      </PilotPortalContext.Provider>
    </ThemeProvider>
  );
}
