import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import FrontendSessionGate from "../../src/lib/components/frontend-session-gate";
import FrontendVersionSwitch from "../../src/lib/components/frontend-version-switch";
import LegacyChatHistoryModal from "../../src/lib/components/legacy-chat-history-modal";
import ModuleRouteGate from "../../src/lib/components/module-route-gate";
import MetaPage from "../../src/app/(private)/[instance]/(cruds)/meta/page";
import WalletsPage from "../../src/app/(private)/[instance]/(cruds)/wallets/page";
import WalletsProvider from "../../src/app/(private)/[instance]/(cruds)/wallets/context";
import { authSession } from "../../src/lib/auth-session";
import MessageFlowsPage from "../../src/app/(private)/[instance]/(cruds)/message-flows/page";
import { useManualBot } from "../../src/app/(private)/[instance]/(main)/(chat)/(actions)/manual-bot";
import SendTemplateModal, { type SendTemplateData } from "../../src/lib/components/send-template-modal";
import { CrmLeaveGuardProvider, useCrmLeaveGuard } from "../../src/lib/ui-system/leave-guard";
import "./doubles";

function Probe() {
  (window as any).flagTest.state.renders++;
  useEffect(() => { (window as any).flagTest.state.effects++; }, []);
  return <p>Módulo montado</p>;
}
function ManualAction() {
  const [chatId, select] = useState(51);
  const action = useManualBot("fixture-token", 33, chatId, "7/23//");
  return <><button onClick={() => select(52)}>Trocar atendimento</button>
    {action.available && <button onClick={action.open}>Abrir início manual</button>}{action.dialog}</>;
}
function Draft() {
  const [value, setValue] = useState("");
  useCrmLeaveGuard(Boolean(value));
  return <><p>Interface {location.pathname.startsWith("/nova/") ? "nova" : "atual"}</p><label>Rascunho<input value={value} onChange={event => setValue(event.target.value)} /></label><FrontendVersionSwitch /></>;
}
function History() {
  const [open, setOpen] = useState(true);
  return open ? <LegacyChatHistoryModal chatId={41} onClose={() => setOpen(false)} /> : <p>Histórico fechado</p>;
}
function SendTemplate() {
  const [sent, setSent] = useState<SendTemplateData>();
  const contactName = new URLSearchParams(location.search).get("contact");
  const contact = contactName ? {
    id: 1, name: contactName, instance: "odim", phone: "5500000000000", isBlocked: false, isOnlyAdmin: false,
  } : undefined;
  return (
    <>
      <SendTemplateModal contact={contact} onSendTemplate={setSent} />
      {sent && <pre data-testid="sent-template">{JSON.stringify(sent)}</pre>}
    </>
  );
}
const mode = new URLSearchParams(location.search).get("mode");
if (mode === "wallets") authSession.setAccessToken("fixture-token");
createRoot(document.getElementById("root")!).render(
  mode === "wallets" ? <WalletsProvider><WalletsPage /></WalletsProvider> :
  mode === "message-flows" ? <ModuleRouteGate><MessageFlowsPage /></ModuleRouteGate> :
  mode === "manual-bot" ? <ManualAction /> :
  mode === "meta" ? <MetaPage /> :
  mode === "send-template" ? <SendTemplate /> :
  mode === "history" ? <History /> :
  mode === "route"
    ? <ModuleRouteGate><Probe /></ModuleRouteGate>
    : <FrontendSessionGate><CrmLeaveGuardProvider scope="odim:23" navigate={url => location.assign(url)}><Draft /></CrmLeaveGuardProvider></FrontendSessionGate>,
);
