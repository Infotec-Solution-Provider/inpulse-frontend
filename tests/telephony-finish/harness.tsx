import { createRoot } from "react-dom/client";
import "../telephony/harness.css";
import FinishChatModal from "../../src/app/(private)/[instance]/(main)/(chat)/(actions)/finish-chat-modal";
import TelephoneFinishModal from "../../src/app/(private)/[instance]/(main)/(chats-menu)/telephone-finish-modal";
import { mapTelephonyScheduleToQueueItem, type TelephoneFinishExtensions } from "../../src/app/(private)/[instance]/(main)/(chats-menu)/telephone-dialer.types";
const state = {
  legacy: 0, committed: 0, before: 0,
  legacyExtensions: undefined as TelephoneFinishExtensions | undefined,
  legacyResult: undefined as { resultId: number; scheduleDate: string | undefined } | undefined,
  blockRequestId: undefined as number | undefined,
};
declare global {
  interface Window {
    finishHarness: typeof state;
  }
}
window.finishHarness = state;
const noNumber = new URLSearchParams(location.search).has("no-number");
const appointment = mapTelephonyScheduleToQueueItem({
  CODIGO: 41,
  CLIENTE: 3,
  CAMPANHA: 2,
  OPERADOR: 7,
  CONCLUIDO: "NAO",
  CLIENTE_FONE1: noNumber ? null : "51999999999",
  CLIENTE_FONE2: noNumber ? null : "51988888888",
  CLIENTE_RAZAO: "Cliente fixture",
  DT_AGENDAMENTO: "2026-11-13 10:00:00",
} as any);
createRoot(document.getElementById("root")!).render(
  new URLSearchParams(location.search).has("whatsapp") ? <FinishChatModal /> : <main
    style={{
      display: "flex",
        justifyContent: "center",
        alignItems: "flex-start",
      padding: 16,
      background: "#f1f5f9",
      minHeight: "100vh",
    }}
  >
    <TelephoneFinishModal
      appointment={appointment}
      onConfirm={async (resultId, scheduleDate, _operationId, _finishedAt, extensions) => {
        state.legacy++;
        state.legacyExtensions = extensions;
        state.legacyResult = { resultId, scheduleDate };
      }}
      onCheckConfirmation={async () => "not_confirmed"}
      beforeV2Confirm={async () => {
        state.before++;
      }}
      onV2Committed={async (_operationId, _recovered, blockRequestId) => {
        state.committed++;
        state.blockRequestId = blockRequestId;
      }}
    />
  </main>,
);
