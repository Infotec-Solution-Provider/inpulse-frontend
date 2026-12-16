import { PilotDesignProvider } from "../../src/lib/ui-system";
import { createRoot } from "react-dom/client";
import { useState } from "react";
import { CssBaseline, Modal, ThemeProvider } from "@mui/material";
import lightTheme from "../../src/lib/themes/light";
import darkTheme from "../../src/lib/themes/dark";
import CustomerSegmentsPage from "../../src/app/(private)/[instance]/(cruds)/customer-segments/page";
import CustomerSegmentSelector from "../../src/lib/components/customer-segment-selector";
import CustomerCrmDetailModal from "../../src/app/(private)/[instance]/(main)/(chats-menu)/(start-chat-modal)/customer-crm-detail-modal";
import "./doubles";
import "../telephony/harness.css";

const dark = new URLSearchParams(location.search).has("dark");
const selector = new URLSearchParams(location.search).has("selector");
const modal = new URLSearchParams(location.search).has("modal");
const nested = new URLSearchParams(location.search).has("nested");
const legacy = new URLSearchParams(location.search).has("legacy");
const readOnly = new URLSearchParams(location.search).has("readonly");
function ModalHarness() {
  const [customerId, setCustomerId] = useState(40);
  const [tokenVersion, setTokenVersion] = useState(0);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const ficha = (
    <CustomerCrmDetailModal
      customerId={customerId}
      canEdit={!readOnly}
      canEditRegistration={!readOnly}
      onClose={close}
    />
  );
  return (
    <>
      {!nested && <div
        style={{
          position: "fixed",
          zIndex: 9999,
          right: 0,
          top: 0,
          padding: 4,
          background: "#fff",
        }}
      >
        <button onClick={() => setCustomerId(40)}>Abrir cliente 40</button>
        <button onClick={() => setCustomerId(41)}>Abrir cliente 41</button>
        <button
          onClick={() => {
            window.segmentTest.authToken = `local-test-refreshed-${tokenVersion + 1}`;
            setTokenVersion((value) => value + 1);
          }}
        >
          Atualizar token
        </button>
        <span data-testid="modal-context">
          Contexto #{customerId} · Token {tokenVersion}
        </span>
      </div>}
      {nested ? <>
        <button onClick={() => setOpen(true)}>Abrir ficha do cliente</button>
        {open && (
          <Modal open className="flex items-center justify-center" onClose={(_event, reason) => {
            if (reason !== "backdropClick") close();
          }}>
            <div className={legacy ? undefined : "ip-crud-modal-host"}>{ficha}</div>
          </Modal>
        )}
      </> : ficha}
    </>
  );
}
function SelectorHarness() {
  const [customer, setCustomer] = useState(window.segmentTest.customer);
  return (
    <div className="mx-auto max-w-xl p-6">
      <h1>Ficha do cliente #{customer.CODIGO}</h1>
      <p data-testid="current-customer-segment">
        Segmento atual: {customer.SEGMENTO ?? "—"} · {customer.NOME ?? "—"}
      </p>
      <CustomerSegmentSelector
        customerId={customer.CODIGO}
        segmentId={customer.SEGMENTO}
        segmentName={customer.NOME}
        canEdit={!readOnly}
        onSaved={(assignment) => {
          window.segmentTest.savedCallbacks += 1;
          setCustomer({
            CODIGO: assignment.CODIGO,
            SEGMENTO: assignment.SEGMENTO,
            NOME: assignment.segment?.NOME ?? null,
          });
        }}
        onReload={async () => {
          window.segmentTest.reloads += 1;
          if (window.segmentTest.failReload) throw new Error("Failed read");
          setCustomer({ ...window.segmentTest.customer });
        }}
      />
      <button onClick={() => setCustomer({ CODIGO: 41, SEGMENTO: 1, NOME: "Atacado" })}>
        Abrir cliente 41
      </button>
    </div>
  );
}
document.documentElement.classList.toggle("dark", dark);
const content = (
  <div style={{ height: "100dvh", overflow: "hidden" }}>
    {modal ? <ModalHarness /> : selector ? <SelectorHarness /> : <CustomerSegmentsPage />}
  </div>
);
createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={dark ? darkTheme : lightTheme}>
    <CssBaseline />
    {legacy ? content : <PilotDesignProvider style={{ height: "100dvh" }}>{content}</PilotDesignProvider>}
  </ThemeProvider>,
);
