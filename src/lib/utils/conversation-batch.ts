import type { SendTemplateData } from "../components/send-template-modal";

interface BatchItem {
  contact: { id: number; name: string };
  transferChatId: number | null;
}

interface BatchActions {
  isActive: () => boolean;
  transfer: (chatId: number) => Promise<unknown>;
  start: (contactId: number, template?: SendTemplateData) => Promise<unknown>;
  sendAndWait: (contactId: number, template: SendTemplateData) => Promise<unknown>;
  progress: (completed: number) => void;
}

export interface BatchResult {
  started: number;
  transferred: number;
  awaiting: number;
  preserved: number;
  failures: { id: number; name: string; message: string }[];
}

/** The modal prepares values only for recipients without an active conversation. Never retry uncertain deliveries. */
export async function runConversationBatch(
  items: BatchItem[],
  templates: SendTemplateData[] | undefined,
  wait: boolean,
  actions: BatchActions,
): Promise<BatchResult> {
  const result: BatchResult = { started: 0, transferred: 0, awaiting: 0, preserved: 0, failures: [] };
  const count = items.filter(({ transferChatId }) => transferChatId === null).length;
  let templateIndex = 0;
  for (const [index, { contact, transferChatId }] of items.entries()) {
    if (!actions.isActive()) break;
    try {
      if (transferChatId !== null) {
        if (wait) result.preserved++;
        else {
          await actions.transfer(transferChatId);
          result.transferred++;
        }
      } else {
        const template = templates?.[templateIndex++];
        if ((wait || templates) && (!template || templates?.length !== count)) {
          throw new Error("Os templates não correspondem aos contatos selecionados. Reabra a seleção.");
        }
        if (wait && template) {
          await actions.sendAndWait(contact.id, template);
          result.awaiting++;
        } else {
          await actions.start(contact.id, template);
          result.started++;
        }
      }
    } catch (error) {
      result.failures.push({
        id: contact.id,
        name: contact.name,
        message: error instanceof Error ? error.message : "Não foi possível confirmar o atendimento.",
      });
    }
    if (actions.isActive()) actions.progress(index + 1);
  }
  return result;
}
