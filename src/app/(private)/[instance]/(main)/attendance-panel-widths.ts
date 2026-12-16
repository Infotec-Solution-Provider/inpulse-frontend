"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

type Panel = "navigation" | "details";
type Preferences = Partial<Record<Panel, number>>;

interface WidthRange {
  width: number;
  min: number;
  max: number;
}

interface AttendanceWidthsOptions {
  instance: string;
  userId?: number;
  integrated: boolean;
  detailsVisible: boolean;
  appointment: boolean;
}

const MIN_NAVIGATION = 260;
const MIN_CONVERSATION = 300;
const DETAILS_GAP = 10;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
}

function readPreferences(key: string): Preferences {
  try {
    const entry = JSON.parse(localStorage.getItem(key) ?? "{}");
    return {
      navigation: Number.isFinite(entry?.navigation) ? entry.navigation : undefined,
      details: Number.isFinite(entry?.details) ? entry.details : undefined,
    };
  } catch {
    return {};
  }
}

export function useAttendancePanelWidths({
  instance, userId, integrated, detailsVisible, appointment,
}: AttendanceWidthsOptions) {
  const areaRef = useRef<HTMLElement>(null);
  const key = instance && userId != null
    ? `inpulse:attendance-widths:v1:${encodeURIComponent(instance)}:${userId}`
    : null;
  const [saved, setSaved] = useState<{ key: string | null; widths: Preferences }>();
  const preferences = saved?.key === key ? saved.widths : {};
  const [preview, setPreview] = useState<{ key: string | null; panel: Panel; width: number }>();
  const [area, setArea] = useState<{ width: number; gap: number; viewport: number }>();

  useLayoutEffect(() => {
    if (key) setSaved({ key, widths: readPreferences(key) });
  }, [key]);

  useLayoutEffect(() => {
    const element = areaRef.current;
    if (!element) return;
    const measure = () => {
      const style = getComputedStyle(element);
      const width = element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const gap = parseFloat(style.columnGap) || 0;
      const viewport = window.innerWidth;
      setArea((previous) => previous?.width === width && previous.gap === gap &&
        previous.viewport === viewport ? previous : { width, gap, viewport });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const previewWidth = (panel: Panel, width: number) => setPreview({ key, panel, width });
  const cancelResize = useCallback(() => setPreview(undefined), []);
  const saveWidth = (panel: Panel, width: number) => {
    const widths = { ...preferences, [panel]: width };
    setPreview(undefined);
    setSaved({ key, widths });
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify(widths));
    } catch {
      // The current layout still works when storage is unavailable.
    }
  };

  let navigation: WidthRange | undefined;
  let details: WidthRange | undefined;
  if (area && area.viewport >= 768) {
    const integratedDesktop = integrated && area.viewport >= 1140;
    const showDetails = integratedDesktop && detailsVisible;
    const panelSpace = area.width - area.gap - (showDetails ? DETAILS_GAP : 0);
    const originalNavigation = integratedDesktop
      ? clamp(area.width * 0.23, 278, 312)
      : area.viewport >= 1440 ? 344 : 320;
    const originalWorkspace = area.width - area.gap - originalNavigation;
    const originalDetails = appointment
      ? Math.min(clamp(originalWorkspace * 0.38, 270, 360), originalWorkspace - MIN_CONVERSATION - DETAILS_GAP)
      : clamp(area.viewport * 0.19, 208, 258);
    const extra = integratedDesktop
      ? Math.max(0, originalWorkspace - DETAILS_GAP - originalDetails) * 0.15
      : 0;

    const minDetails = showDetails
      ? clamp(panelSpace - MIN_CONVERSATION - MIN_NAVIGATION, 0, appointment ? 270 : 208)
      : 0;
    const maxNavigation = Math.max(0, panelSpace - MIN_CONVERSATION - minDetails);
    const minNavigation = Math.min(MIN_NAVIGATION, maxNavigation);
    const currentWidth = (panel: Panel, fallback: number) =>
      preview?.key === key && preview.panel === panel ? preview.width : preferences[panel] ?? fallback;
    const navigationWidth = clamp(
      currentWidth("navigation", originalNavigation + extra), minNavigation, maxNavigation,
    );
    const maxDetails = showDetails ? Math.max(minDetails, panelSpace - MIN_CONVERSATION - navigationWidth) : 0;
    const detailsWidth = clamp(currentWidth("details", originalDetails + extra), minDetails, maxDetails);
    navigation = {
      width: navigationWidth,
      min: minNavigation,
      max: Math.max(0, panelSpace - MIN_CONVERSATION - detailsWidth),
    };
    if (showDetails) details = { width: detailsWidth, min: minDetails, max: maxDetails };
  }

  return { areaRef, navigation, details, previewWidth, saveWidth, cancelResize };
}
