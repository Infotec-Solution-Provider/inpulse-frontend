import React from "react";
import { createRoot } from "react-dom/client";
import { CssBaseline, ThemeProvider, createTheme } from "@mui/material";
import { EmailWorkspace } from "@/lib/components/crm-email/page";
import { EmailAttendanceDialog } from "@/lib/components/crm-email/attendance";
import { navigate } from "../monitor/navigation-doubles";
navigate(`/tenant-a/crm-email${location.search}`);
function Attendance() {
  const [open, setOpen] = React.useState(true);
  return (
    <>
      <button onClick={() => setOpen(true)}>Retomar ligação</button>
      <EmailAttendanceDialog
        open={open}
        onClose={() => setOpen(false)}
        token="test-token"
        instance="tenant-a"
        location="CALL"
        contextKey="tenant-a:agent:CALL:14"
        recipient={{ email: "customer@example.test", variables: { CONTATO_MAIL: "Marina" } }}
        recipientPicker={<div>Marina · customer@example.test</div>}
        observation={"Pedido de orçamento\nDetalhes da ligação"}
      />
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={createTheme()}>
    <CssBaseline />
    {location.search.includes("call") ? (
      <Attendance />
    ) : (
      <EmailWorkspace
        token="test-token"
        instance="tenant-a"
        isAdmin={!location.search.includes("operator")}
      />
    )}
  </ThemeProvider>,
);
