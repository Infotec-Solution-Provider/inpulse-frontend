"use client";

import { Box, Switch, Typography } from "@mui/material";
import type { LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

export const operatorGrid = {
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  "@media (min-width: 640px)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
  columnGap: "14px",
  rowGap: 1.5,
  alignItems: "start",
  minWidth: 0,
  "& > :only-child": { gridColumn: "1 / -1" },
} as const;

export const operatorLabel = {
  fontSize: 13,
  lineHeight: "18px",
  fontWeight: 500,
  mb: "5px",
} as const;

// Keep MUI's own labels, ids and helper text in normal flow, including when empty.
export const operatorFormSx = {
  "--operator-control-height": "38px",
  "@media (max-width: 767px)": { "--operator-control-height": "40px" },
  "@media (pointer: coarse)": { "--operator-control-height": "44px" },
  "& .MuiTextField-root": {
    minWidth: 0,
    "& .MuiInputLabel-root": {
      ...operatorLabel,
      position: "static",
      transform: "none",
      maxWidth: "100%",
      whiteSpace: "normal",
      overflowWrap: "anywhere",
      pointerEvents: "auto",
      color: "text.primary",
      "&.Mui-disabled": { color: "text.secondary" },
      "&.Mui-focused": { color: "primary.main" },
      "&.Mui-error": { color: "error.main" },
    },
    "& .MuiOutlinedInput-root": { minHeight: "var(--operator-control-height)" },
    "& .MuiOutlinedInput-notchedOutline": { top: 0, "& legend": { display: "none" } },
    "& .MuiFormHelperText-root": { mx: 0, lineHeight: 1.45, overflowWrap: "anywhere" },
    "& .MuiSelect-select": { whiteSpace: "normal", overflowWrap: "anywhere" },
  },
} as const;

export function OperatorHeading({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <Typography
      component="h3"
      variant="subtitle2"
      fontWeight={600}
      sx={{ display: "flex", alignItems: "center", gap: 1 }}
    >
      <Box component="span" color="primary.main" sx={{ display: "inline-flex", flexShrink: 0 }}>
        <Icon size={17} strokeWidth={1.8} aria-hidden />
      </Box>
      {children}
    </Typography>
  );
}

type OperatorSwitchProps = {
  label: string;
  hint?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
};

export function OperatorSwitch({ label, hint, checked, disabled, onChange }: OperatorSwitchProps) {
  const id = useId();
  return (
    <Box
      component="label"
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: 44,
        gap: 2,
        py: 1,
        cursor: disabled ? "default" : "pointer",
      }}
    >
      <Box component="span" sx={{ minWidth: 0 }}>
        <Typography component="span" variant="body2" fontWeight={500} id={id} display="block">
          {label}
        </Typography>
        {hint && (
          <Typography
            component="span"
            variant="caption"
            color="text.secondary"
            display="block"
            id={id + "-hint"}
            sx={{ lineHeight: 1.45, mt: 0.25 }}
          >
            {hint}
          </Typography>
        )}
      </Box>
      <Switch
        checked={checked}
        disabled={disabled}
        onChange={(_, value) => onChange(value)}
        sx={{
          width: 34,
          height: 20,
          p: 0,
          "& .MuiSwitch-switchBase": {
            p: "3px",
            color: "common.white",
            "&.Mui-checked": { transform: "translateX(14px)", color: "common.white" },
            "&.Mui-checked + .MuiSwitch-track": { bgcolor: "primary.main", opacity: 1 },
            "&.Mui-disabled + .MuiSwitch-track": { opacity: 0.4 },
          },
          "& .MuiSwitch-track": { borderRadius: "10px", bgcolor: "text.secondary", opacity: 0.65 },
          "& .MuiSwitch-thumb": { width: 14, height: 14 },
          "&:has(.Mui-focusVisible)": {
            outline: "2px solid",
            outlineColor: "primary.main",
            outlineOffset: 3,
          },
        }}
        slotProps={{
          input: { "aria-labelledby": id, "aria-describedby": hint ? id + "-hint" : undefined },
        }}
      />
    </Box>
  );
}
