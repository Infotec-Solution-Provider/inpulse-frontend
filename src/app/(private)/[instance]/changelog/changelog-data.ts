export type ChangelogCategory = "novidade" | "melhoria" | "correcao";

export interface ChangelogEntry {
  date: string;
  dateKind?: "implementation";
  requiresActivation?: boolean;
  category: ChangelogCategory;
  title: string;
  description: string;
}

// Registre entregas do produto sem nomes de empresas ou ocorrências específicas.
// Use datas decrescentes (AAAA-MM-DD) e marque os recursos que exigem solicitação de ativação.
export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    date: "2026-11-30",
    category: "novidade",
    title: "Edite imagens antes de enviar",
    description:
      "No chat, quem pode enviar mensagens pode tocar em Editar imagem na prévia de um anexo JPEG, PNG ou WebP. Desenhe, adicione texto ou emojis, recorte ou gire a imagem. Toque em Aplicar edições para voltar à prévia com a legenda e em Enviar quando estiver pronta.",
  },
  {
    date: "2026-11-30",
    category: "melhoria",
    title: "Acesso ao relatório de usuários ativos",
    description:
      "O relatório Usuários ativos e a exportação em CSV estão temporariamente disponíveis apenas para a conta autorizada.",
  },
  {
    date: "2026-11-30",
    category: "correcao",
    title: "Logo do in.pulse no login e no menu",
    description: "O logo do in.pulse volta a aparecer na tela de entrada e no menu da nova interface, no celular e no computador.",
  },
  {
    date: "2026-11-29",
    category: "melhoria",
    title: "Uso do CRM no celular",
    description:
      "No celular, o menu e as notificações se ajustam à tela. Em conversas, use Enter para começar uma linha e Enviar para confirmar. É possível ampliar imagens por toque, escolher o setor das mensagens prontas e filtrar relatórios em telas estreitas. Na opção Nome de Iniciar conversa, é possível localizar contatos pelo nome completo ou por um trecho. O atalho instalado abre o CRM da sua empresa. A Monitoria exibe os indicadores das conversas e permite filtrar pelos cartões. Em Relatórios, Mensagens por Operador e Performance Geral usam os setores e registros do CRM da empresa. O Funil de Vendas está identificado como demonstração. Administradores também podem atualizar a situação de acesso de um operador no cadastro de usuários.",
  },
  {
    date: "2026-11-27",
    category: "melhoria",
    title: "Escolha de telefone e retorno na fila de ligações",
    description:
      "No atendimento telefônico, operadores podem escolher para qual número da ficha do cliente ligar. Ao finalizar com o resultado Rediscar, o mesmo cliente volta como próximo agendamento do operador.",
  },
  {
    date: "2026-11-27",
    category: "melhoria",
    title: "Cadastro e ficha do cliente",
    description:
      "Em Clientes e na ficha aberta pelo atendimento, CPF, CNPJ, RG e inscrição estadual ganham formatação ao digitar ou colar. O endereço sugere estados e cidades, e a ficha mostra os nomes de origem e classificação. Quem pode editar o cadastro tem campos separados para DDD e telefone e pode adicionar ou remover números pelos ícones.",
  },
  {
    date: "2026-11-27",
    category: "melhoria",
    title: "Encerramento automático de chats em dias úteis",
    description:
      "Quando o encerramento por inatividade está ativo, a contagem pausa aos sábados, domingos e nas datas de fechamento da empresa. Administradores podem cadastrar feriados e recessos em Parâmetros → WhatsApp → Dias de fechamento, no escopo Instância, ou em Cadastros → Dias de fechamento no CRM legado.",
  },
  {
    date: "2026-11-26",
    category: "melhoria",
    title: "Chat Interno no relatório de usuários ativos",
    description:
      "Em Relatórios → Usuários ativos, administradores veem também quem enviou mensagens no Chat Interno. A tabela e o CSV mostram os envios separados por canal.",
  },
  {
    date: "2026-11-26",
    category: "novidade",
    title: "Relatório de usuários ativos",
    description:
      "Em Relatórios, administradores podem consultar quem enviou mensagens de WhatsApp nos últimos três meses, ver o volume e a data do último envio e exportar a lista em CSV.",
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
    category: "novidade",
    requiresActivation: true,
    title: "Configuração de ramais SIP no CRM",
    description: "Administradores podem consultar e configurar ramais SIP na área de Telefonia.",
  },
  {
    date: "2026-11-18",
    category: "novidade",
    requiresActivation: true,
    title: "Discador no cabeçalho do CRM",
    description:
      "O CRM novo tem um discador no cabeçalho com teclado e opção de colar números e ramais.",
  },
  {
    date: "2026-11-18",
    category: "melhoria",
    title: "Histórico de conversas internas na Monitoria",
    description:
      "Na versão anterior do CRM, supervisores autorizados podem abrir conversas internas na Monitoria e carregar mensagens mais antigas.",
  },
  {
    date: "2026-11-17",
    category: "novidade",
    title: "Entrar como usuário",
    description:
      "Administradores podem abrir uma sessão temporária como outro usuário ativo da mesma empresa pelo cadastro de usuários. A sessão abre em outra aba e pode ser encerrada a qualquer momento.",
  },
  {
    date: "2026-11-16",
    category: "correcao",
    title: "Avisos técnicos do WhatsApp oficial",
    description:
      "Eventos como avisos de mudança de número ficam registrados sem abrir atendimentos nem acionar a distribuição ou respostas automáticas.",
  },
  {
    date: "2026-11-13",
    category: "novidade",
    title: "Reações em conversas individuais",
    description:
      "No CRM novo, você pode adicionar, trocar ou remover reações em mensagens de conversas individuais abertas no WhatsApp oficial.",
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
    category: "melhoria",
    requiresActivation: true,
    title: "Fidelização ao iniciar conversas",
    description:
      "A empresa pode configurar a abertura de conversas para respeitar o vínculo entre o cliente e seu operador responsável.",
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
      "O indicador, o gráfico e o detalhe usam o mesmo critério. A tela mostra quais respostas entram no cálculo da média.",
  },
  {
    date: "2026-10-20",
    category: "melhoria",
    title: "Contatos sem cliente no cadastro",
    description:
      "No cadastro de contatos, a lista Sem cliente ajuda a localizar contatos sem vínculo. Você pode buscar o cliente por CPF ou CNPJ e confirmar a associação.",
  },
  {
    date: "2026-10-20",
    category: "melhoria",
    title: "Identificação do autor de modelos",
    description:
      "Os novos envios manuais de modelos do WhatsApp registram o usuário que fez o envio.",
  },
  {
    date: "2026-10-16",
    category: "correcao",
    title: "Indicadores de entrega e leitura no WhatsApp",
    description:
      "Os canais conectados por sessão atualizam os indicadores de entrega e leitura quando recebem as confirmações do WhatsApp.",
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
    requiresActivation: true,
    title: "Painel de sessões de WhatsApp",
    description: "O módulo Canais reúne os detalhes e o estado das sessões de WhatsApp.",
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
    requiresActivation: true,
    title: "Exportação de conversa em PDF",
    description:
      "Administradores e supervisores podem solicitar um PDF da conversa de WhatsApp pelo cabeçalho do atendimento.",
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
