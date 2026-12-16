import { createRoot } from "react-dom/client";
import { CssBaseline, ThemeProvider } from "@mui/material";
import lightTheme from "../../src/lib/themes/light";
import ContactModal from "../../src/app/(private)/[instance]/(cruds)/contacts/(table)/(modal)/contact-modal";
import LinkCustomerModal from "../../src/app/(private)/[instance]/(cruds)/contacts/(table)/(modal)/link-customer-modal";
import MergeContactsDialog, { useContactMergeAvailability } from "../../src/app/(private)/[instance]/(cruds)/contacts/(table)/(modal)/merge-contacts-dialog";
import type { Customer, WppContact } from "../../src/lib/sdk-local";
import { state } from "./doubles";
import "./harness.css";

const query = new URLSearchParams(location.search);
const editContact = {
  id: 8, instance: "fixture", name: "Contato de teste", phone: "5551987654321",
  isBlocked: false, isOnlyAdmin: false, sectors: [{ contactId: 8, sectorId: 2 }],
  ...(query.has("international") && { phone: "12025550101" }),
  ...(query.has("linked") && {
    customerId: 12, customer: { CODIGO: 12, RAZAO: "Empresa de teste A" } as Customer,
  }),
  ...(query.has("legacy") && {
    CLIENTE_ID: 55, sectors: undefined, sectorIds: [42], phone: "+1 202 555 0100",
  }),
};
function MergeFixture() {
  const ready = useContactMergeAvailability("fixture", "fixture", "fixture-token", !query.has("no-admin"));
  return ready ? <MergeContactsDialog instance="fixture" token="fixture-token"
    onClose={() => { state.closed++; }} onMerged={() => { state.refreshed++; }} /> : null;
}

createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={lightTheme}><CssBaseline />
    <div style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: 8 }}>
      {query.has("merge")
        ? <MergeFixture />
        : query.has("edit") ? <ContactModal contact={editContact} />
        : query.has("register") ? <ContactModal />
          : <LinkCustomerModal contact={{ id: 8, instance: "fixture", name: "Contato de teste", phone: "5511999990000", isBlocked: false, isOnlyAdmin: false } as WppContact} onLinked={async () => { state.refreshed++; }} />}
    </div>
  </ThemeProvider>
);
