export type ChangelogCategory = "novidade" | "melhoria" | "correcao";

export interface ChangelogEntry {
  // Só preencher na primeira publicação. Notas sem data ficam fora da Central.
  date: string | null;
  category: ChangelogCategory;
  title: string;
  description: string;
  homologOnly?: boolean;
  requiresActivation?: boolean;
  feature?: "user-goals" | "schedule-window" | "schedule-batch";
}

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    date: null,
    category: "melhoria",
    homologOnly: true,
    title: "Cadastro de cliente em janela",
    description:
      "Em Clientes → Cadastro, Novo cliente abre o formulário em uma janela sobre a lista. Depois de salvar, a lista é atualizada. Os campos disponíveis seguem as permissões do seu perfil.",
  },
  {
    date: null,
    category: "novidade",
    homologOnly: true,
    title: "Importação de clientes e compras do ERP",
    description:
      "Em Importar, administradores podem enviar arquivos de clientes e compras do ERP, conferir a prévia e baixar o relatório de ocorrências. Na importação de clientes, confirme os municípios e estados sinalizados antes de processar o arquivo.",
  },
  {
    date: null,
    category: "novidade",
    title: "Agendamento em lote na Monitoria de Telefonia",
    description:
      "Em Monitoria → Telefonia → Sem agendamento, administradores podem selecionar clientes em várias páginas, conferir a campanha, o destino e o horário local na prévia e confirmar as ligações aptas.",
    homologOnly: true,
    requiresActivation: true,
    feature: "schedule-batch",
  },
  {
    date: null,
    homologOnly: true,
    category: "correcao",
    title: "Cidade e estado no cadastro e na importação",
    description:
      "Em Clientes, selecione a UF e procure o município na lista ou deixe os dois campos em branco. Quem importa clientes pelo Mail List pode revisar as sugestões na prévia ou baixar os erros e reenviar o arquivo. Corrija todas as localidades inválidas para liberar a importação.",
  },
  {
    date: null,
    homologOnly: true,
    requiresActivation: true,
    feature: "schedule-window",
    category: "melhoria",
    title: "Hora local do cliente nos agendamentos",
    description:
      "Ao agendar uma ligação, confira o horário do CRM e o do cliente. Se o horário estiver indisponível, você pode escolher e confirmar a próxima opção compatível com turnos, agenda e feriados. Em Campanhas, a prévia considera os fusos do lote. Administradores podem revisar os fusos em Estados CRM.",
  },
  {
    date: null,
    homologOnly: true,
    category: "melhoria",
    title: "Pausa de ligações nas campanhas",
    description:
      "Em Campanhas → Gerenciar → Operação, administradores podem pausar e retomar a campanha e a fila de ligações sem operador separadamente. A pausa preserva os agendamentos e permite concluir as ligações em atendimento.",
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

export function isPublished(entry: ChangelogEntry, isHomolog: boolean): boolean {
  return Boolean(entry.date) && (!entry.homologOnly || isHomolog);
}
