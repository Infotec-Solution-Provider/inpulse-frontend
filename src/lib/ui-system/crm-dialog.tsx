"use client";
import { Dialog as MuiDialog, type DialogProps } from "@mui/material";
import { PilotDesignProvider } from "./provider";

/** Nested menus and confirmations must portal inside their owning modal layer. */
export function CrmDialog({
  children,
  stableHeight,
  sx,
  ...props
}: DialogProps & { stableHeight?: number }) {
  return (
    <MuiDialog
      {...props}
      sx={
        stableHeight
          ? [
              {
                "& > .MuiDialog-container > .MuiDialog-paper": {
                  height: stableHeight,
                  maxHeight: "calc(100dvh - 32px)",
                  marginBlock: "16px",
                },
              },
              ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]
          : sx
      }
    >
      <PilotDesignProvider className="ip-crud-dialog" style={{ display: "contents" }}>
        {children}
      </PilotDesignProvider>
    </MuiDialog>
  );
}
