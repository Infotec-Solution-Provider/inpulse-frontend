export type ChangelogCategory = "novidade" | "melhoria" | "correcao";

export interface ChangelogEntry {
  date: string;
  category: ChangelogCategory;
  title: string;
  description: string;
  homologOnly?: boolean;
  requiresActivation?: boolean;
  feature?: "user-goals" | "schedule-batch";
}

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    date: "16/12/2026",
    category: "novidade",
    title: "Agendamento em lote na Monitoria de Telefonia",
    description:
      "Em Monitoria → Telefonia → Sem agendamento, administradores podem selecionar clientes em várias páginas, conferir a campanha, o destino e o horário local na prévia e confirmar as ligações aptas.",
    homologOnly: true,
    requiresActivation: true,
    feature: "schedule-batch",
  },
  {
    date: "16/12/2026",
    category: "novidade",
    homologOnly: true,
    feature: "user-goals",
    title: "Metas de usuários e equipes",
    description:
      "Em Usuários → Metas, supervisores podem criar metas individuais ou coletivas, acompanhar o realizado e consultar o histórico. Quando a meta é visível, participantes acompanham o resultado em Minhas metas.",
  },
  {
    date: "16/12/2026",
    category: "melhoria",
    homologOnly: true,
    title: "Desativação de usuários e agenda",
    description: "Em Usuários, administradores podem revisar as fidelizações, definir o destino da próxima ligação de cada cliente e acompanhar as demais pendências e o ajuste no ERP.",
  },
  {
    date: "09/12/2026",
    category: "correcao",
    title: "Confirmação de mensagens prontas com anexo no WhatsApp",
    description:
      "No Atendimento, ao enviar uma mensagem pronta com anexo pelo WhatsApp oficial, a confirmação do envio é registrada no histórico da conversa.",
  },
  {
    date: "06/08/2026",
    category: "novidade",
    title: "Central de novidades",
    description: "Administradores agora podem acompanhar as novidades, correções e melhorias do Inpulse em um só lugar.",
  },
  {
    date: "31/07/2026",
    category: "melhoria",
    title: "Grupos internos mais claros",
    description: "A organização dos participantes e do grupo WhatsApp vinculado ficou mais simples de consultar e administrar.",
  },
  {
    date: "31/07/2026",
    category: "correcao",
    title: "Mensagens de grupos internos",
    description: "Corrigida a identificação do autor nas mensagens trocadas em grupos internos.",
  },
  {
    date: "24/07/2026",
    category: "melhoria",
    title: "Experiência de atendimento",
    description: "A navegação entre conversas e recursos administrativos recebeu ajustes de estabilidade e usabilidade.",
  },
];

