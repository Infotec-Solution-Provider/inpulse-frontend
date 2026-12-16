import { MessageCircle, MessagesSquare, UsersRound } from "lucide-react";

export const conversationKinds = {
  whatsapp: { label: "WhatsApp", icon: MessageCircle },
  internal: { label: "Chat interno", icon: MessagesSquare },
  group: { label: "Grupo interno", icon: UsersRound },
};

export type ConversationKind = keyof typeof conversationKinds;

export default function ChatsMenuItemSchedule() {
  return <span className="attendance-conversation-tag" data-kind="scheduled">Agendado</span>;
}
