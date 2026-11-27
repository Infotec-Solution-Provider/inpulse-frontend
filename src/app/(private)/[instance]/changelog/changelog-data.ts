export type ChangelogCategory = "novidade" | "melhoria" | "correcao";

export interface ChangelogEntry {
  date: string;
  dateKind?: "implementation";
  category: ChangelogCategory;
  title: string;
  description: string;
}

// Datas em ordem decrescente (AAAA-MM-DD). Use a data de publicação quando conhecida.
export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    date: "2026-11-27",
    category: "melhoria",
    title: "Escolha de telefone e retorno na fila de ligações",
    description:
      "No atendimento telefônico, operadores podem escolher para qual número da ficha do cliente ligar. Ao finalizar com o resultado Rediscar, o mesmo cliente volta como próximo agendamento do operador.",
  },
  {
    date: "2026-11-24",
    category: "correcao",
    title: "Gravação e reprodução de áudios no WhatsApp",
    description:
      "O gravador avisa quando não detecta som, e a reprodução no CRM carrega o áudio completo. As notas de voz do WhatsApp oficial passaram a ser enviadas em Ogg/Opus.",
  },
  {
    date: "2026-11-24",
    category: "correcao",
    title: "Atualização das reações do WhatsApp oficial",
    description:
      "As reações voltaram a aparecer em tempo real quando são adicionadas ou removidas.",
  },
  {
    date: "2026-11-19",
    category: "novidade",
    title: "Navegação personalizável",
    description:
      "No CRM novo, você pode reorganizar e ocultar itens do menu e dos submenus de acordo com a sua rotina.",
  },
  {
    date: "2026-11-19",
    category: "melhoria",
    title: "Cadastro de clientes mais fácil de consultar",
    description:
      "No CRM novo, o cadastro tem sub-abas e destaca o campo que precisa de atenção ao salvar. O endereço do cliente pode ser aberto no Google Maps.",
  },
  {
    date: "2026-11-19",
    category: "melhoria",
    title: "Busca de parâmetros na Central Administrativa",
    description:
      "Administradores da Infotec podem buscar parâmetros e navegar por fonte e categoria. A seção Features fica no menu de Tenants.",
  },
  {
    date: "2026-11-19",
    category: "novidade",
    title: "Configuração SIP na Odim",
    description: "Administradores da Odim podem acessar a configuração de ramais SIP pelo CRM.",
  },
  {
    date: "2026-11-18",
    category: "novidade",
    title: "Discador no cabeçalho do CRM",
    description:
      "No CRM novo, onde a telefonia está habilitada, o discador abre em uma janela com teclado e aceita números ou ramais colados.",
  },
  {
    date: "2026-11-18",
    category: "melhoria",
    title: "Histórico de conversas internas na Monitoria",
    description:
      "Na versão anterior do CRM, supervisores autorizados podem abrir conversas internas na Monitoria e carregar mensagens mais antigas.",
  },
  {
    date: "2026-11-18",
    category: "novidade",
    title: "Cadastro básico de clientes na Odim",
    description:
      "Usuários da Odim com acesso a Clientes podem criar um cadastro pelo botão Novo cliente.",
  },
  {
    date: "2026-11-17",
    category: "novidade",
    title: "Entrar como usuário",
    description:
      "Administradores podem abrir uma sessão temporária como outro usuário ativo da mesma empresa pelo cadastro de usuários. A sessão abre em outra aba e pode ser encerrada a qualquer momento.",
  },
  {
    date: "2026-11-17",
    category: "novidade",
    title: "Central Administrativa da Infotec",
    description:
      "Administradores da Infotec podem acessar a Central Administrativa pela opção Administração do CRM.",
  },
  {
    date: "2026-11-16",
    category: "correcao",
    title: "Avisos técnicos do WhatsApp oficial",
    description:
      "Eventos como avisos de mudança de número ficam registrados sem abrir atendimentos nem acionar a distribuição ou respostas automáticas.",
  },
  {
    date: "2026-11-16",
    category: "correcao",
    title: "Acesso ao WhatsApp na Odim",
    description:
      "O WhatsApp voltou a ficar disponível para os operadores autorizados da Odim, com a distribuição de conversas da empresa.",
  },
  {
    date: "2026-11-13",
    category: "novidade",
    title: "Reações em conversas individuais",
    description:
      "No WhatsApp oficial, você pode adicionar, trocar ou remover uma reação em mensagens de conversas individuais.",
  },
  {
    date: "2026-11-13",
    category: "melhoria",
    title: "Aviso de espera na Monitoria",
    description: "O aviso aparece quando o cliente está aguardando uma resposta do atendente.",
  },
  {
    date: "2026-11-12",
    category: "correcao",
    title: "Destinatários de transferências",
    description:
      "Usuários desativados ou com a exibição no WhatsApp desabilitada deixam de aparecer como destino de transferência no atendimento e na Monitoria.",
  },
  {
    date: "2026-11-12",
    category: "correcao",
    title: "Ordem das mensagens na Monitoria",
    description: "O histórico permanece em ordem cronológica ao carregar mensagens anteriores.",
  },
  {
    date: "2026-11-12",
    category: "melhoria",
    title: "Marcadores de espera configuráveis",
    description:
      "No CRM novo, a Monitoria destaca esperas a partir de 30 minutos e 24 horas por padrão. Administradores podem ajustar esses limites nos parâmetros do WhatsApp.",
  },
  {
    date: "2026-11-12",
    category: "melhoria",
    title: "Janela Iniciar conversa mais compacta",
    description:
      "No CRM novo, a janela aproveita melhor o espaço para selecionar o contato e o canal.",
  },
  {
    date: "2026-11-11",
    category: "correcao",
    title: "Mensagens não lidas em conversas atribuídas",
    description:
      "Ao atribuir ou transferir uma conversa, as mensagens ainda não lidas continuam sinalizadas e o contador é atualizado.",
  },
  {
    date: "2026-11-11",
    category: "correcao",
    title: "Citações no histórico do WhatsApp",
    description:
      "Ao abrir uma conversa, as respostas voltam a mostrar o contexto da mensagem citada quando o histórico contém a referência.",
  },
  {
    date: "2026-11-11",
    category: "novidade",
    title: "Nova interface para a Infotec",
    description: "A Infotec passou a acessar Atendimento e Monitoria pela nova interface do CRM.",
  },
  {
    date: "2026-11-11",
    category: "melhoria",
    title: "Regras de fidelização na Suprimaxxi",
    description:
      "Na Suprimaxxi, o início de conversas respeita a regra de fidelização ao operador. Supervisores administradores podem seguir com a abertura.",
  },
  {
    date: "2026-11-10",
    category: "novidade",
    title: "Nova interface e histórico na Odim",
    description:
      "A Odim passou a usar a nova interface do CRM e ganhou acesso à consulta de conversas históricas.",
  },
  {
    date: "2026-10-23",
    category: "melhoria",
    title: "Atualização de mensagens sem recarregar",
    description:
      "O atendimento recupera mensagens que ficaram fora da atualização em tempo real e mostra quando a conversa foi sincronizada. O botão Atualizar permite consultar novas mensagens manualmente.",
  },
  {
    date: "2026-10-23",
    category: "correcao",
    title: "Canal selecionado ao abrir uma conversa",
    description:
      "Ao abrir uma conversa existente, o canal inicial segue o da última mensagem para dar continuidade ao atendimento.",
  },
  {
    date: "2026-10-20",
    category: "melhoria",
    title: "Primeira devolutiva nos relatórios",
    description:
      "Os relatórios da Exatron usam o mesmo critério no indicador, no gráfico e no detalhe. A tela mostra quais respostas entram no cálculo da média.",
  },
  {
    date: "2026-10-20",
    category: "melhoria",
    title: "Contatos sem cliente no cadastro",
    description:
      "Na Exatron, a lista Sem cliente ajuda a localizar contatos sem vínculo. É possível buscar o cliente por CPF ou CNPJ e confirmar a associação.",
  },
  {
    date: "2026-10-20",
    category: "melhoria",
    title: "Identificação do autor de modelos",
    description:
      "Na Exatron, os novos envios manuais de modelos do WhatsApp passam a registrar o usuário que fez o envio.",
  },
  {
    date: "2026-10-20",
    category: "correcao",
    title: "Envio de PDFs no WhatsApp da Exatron",
    description:
      "O envio de PDFs pelo canal da Exatron foi corrigido e validado com confirmação de entrega.",
  },
  {
    date: "2026-10-16",
    category: "correcao",
    title: "Indicadores de entrega e leitura na Exatron",
    description:
      "Foram corrigidas atualizações dos indicadores de entrega e leitura das mensagens do WhatsApp da Exatron.",
  },
  {
    date: "2026-09-18",
    dateKind: "implementation",
    category: "novidade",
    title: "Conversas fixadas e não lidas",
    description:
      "Você pode fixar uma conversa na lista e marcá-la como não lida para retomá-la depois.",
  },
  {
    date: "2026-08-27",
    dateKind: "implementation",
    category: "correcao",
    title: "Edição de mensagens internas",
    description: "A edição de mensagens internas voltou a salvar a versão corrigida da mensagem.",
  },
  {
    date: "2026-08-17",
    dateKind: "implementation",
    category: "melhoria",
    title: "Painel de sessões de WhatsApp",
    description:
      "Onde o módulo Canais está habilitado, o painel apresenta os detalhes e o estado das sessões de WhatsApp.",
  },
  {
    date: "2026-08-11",
    dateKind: "implementation",
    category: "novidade",
    title: "Identificação de autores em grupos vinculados",
    description:
      "Administradores podem consultar remetentes dos grupos vinculados ao WhatsApp e atribuir um nome para facilitar a identificação.",
  },
  {
    date: "2026-08-07",
    dateKind: "implementation",
    category: "novidade",
    title: "Exportação de conversa em PDF",
    description:
      "Onde o recurso está habilitado, administradores e supervisores podem solicitar um PDF da conversa de WhatsApp pelo cabeçalho do atendimento.",
  },
  {
    date: "2026-08-06",
    category: "novidade",
    title: "Central de novidades",
    description:
      "Administradores agora podem acompanhar as novidades, correções e melhorias do Inpulse em um só lugar.",
  },
  {
    date: "2026-07-31",
    category: "melhoria",
    title: "Grupos internos mais claros",
    description:
      "A organização dos participantes e do grupo WhatsApp vinculado ficou mais simples de consultar e administrar.",
  },
  {
    date: "2026-07-31",
    category: "correcao",
    title: "Mensagens de grupos internos",
    description: "Corrigida a identificação do autor nas mensagens trocadas em grupos internos.",
  },
  {
    date: "2026-07-24",
    category: "melhoria",
    title: "Experiência de atendimento",
    description:
      "A navegação entre conversas e recursos administrativos recebeu ajustes de estabilidade e usabilidade.",
  },
];
