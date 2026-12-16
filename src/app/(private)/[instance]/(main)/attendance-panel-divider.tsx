"use client";

import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";

interface AttendancePanelDividerProps {
  label: string;
  controls: string;
  edge: "left" | "right";
  width: number;
  min: number;
  max: number;
  onPreview: (width: number) => void;
  onSave: (width: number) => void;
  onCancel: () => void;
}

export function AttendancePanelDivider({
  label, controls, edge, width, min, max, onPreview, onSave, onCancel,
}: AttendancePanelDividerProps) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  const direction = edge === "right" ? 1 : -1;
  const bounded = (value: number) => Math.round(Math.max(min, Math.min(value, max)));

  useEffect(() => () => {
    if (drag.current) onCancel();
  }, [onCancel]);

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    let target: number;
    switch (event.key) {
      case "ArrowLeft":
        target = width - 16 * direction;
        break;
      case "ArrowRight":
        target = width + 16 * direction;
        break;
      case "Home":
        target = min;
        break;
      case "End":
        target = max;
        break;
      default:
        return;
    }
    event.preventDefault();
    onSave(bounded(target));
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, width };
  }

  function dragWidth(event: PointerEvent<HTMLDivElement>) {
    return drag.current && bounded(drag.current.width + direction * (event.clientX - drag.current.x));
  }

  return (
    <div
      className="attendance-divider"
      data-edge={edge}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-controls={controls}
      aria-valuenow={Math.round(width)}
      aria-valuemin={Math.round(min)}
      aria-valuemax={Math.round(max)}
      aria-valuetext={`${Math.round(width)} pixels`}
      tabIndex={0}
      onKeyDown={handleKey}
      onPointerDown={startDrag}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const value = dragWidth(event);
        if (value !== null) onPreview(value);
      }}
      onPointerUp={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const value = dragWidth(event);
        const moved = drag.current?.x !== event.clientX;
        drag.current = null;
        if (moved && value !== null) onSave(value);
        else onCancel();
      }}
      onLostPointerCapture={() => {
        if (!drag.current) return;
        drag.current = null;
        onCancel();
      }}
    />
  );
}
