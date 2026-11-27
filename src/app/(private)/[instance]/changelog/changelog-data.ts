export type ChangelogCategory = "novidade" | "melhoria" | "correcao";

export interface ChangelogEntry {
  date: string;
  dateKind?: "implementation";
  homologOnly?: boolean;
  requiresActivation?: boolean;
  category: ChangelogCategory;
  title: string;
  description: string;
}

// Registre entregas do produto sem nomes de empresas ou ocorrências específicas.
// Use datas decrescentes (AAAA-MM-DD) e marque os recursos que exigem solicitação de ativação.
export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    date: "2026-11-27",
    dateKind: "implementation",
    homologOnly: true,
    category: "melhoria",
    title: "Filtros de conversas e janela Iniciar Conversa",
    description:
      "Em Atendimento, quem usa a lista de conversas pode ajustar o tipo e a ordenação em um painel lateral compacto. Em Nova conversa com cliente, a busca e os resultados seguem o padrão visual do CRM e se ajustam a telas menores.",
  },
  {
    date: "2026-11-27",
    dateKind: "implementation",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Prioridade de ligações por localidades",
    description:
      "Administradores podem organizar estados e municípios em Campanhas → Ordenação → Localidades. Escolha municípios do IBGE, defina a ordem por estado ou nacional e compare os pesos da fila antes de ativar.",
  },
  {
    date: "2026-11-27",
    homologOnly: true,
    category: "correcao",
    title: "Retomada das sessões ao mudar o recebimento do WhatsApp",
    description:
      "Em Canais WhatsApp, administradores podem alternar entre Somente comparar e Entregar também pelo shadow. As sessões voltam a funcionar após a troca mesmo quando há conversas com nomes longos.",
  },
  {
    date: "2026-11-27",
    homologOnly: true,
    category: "melhoria",
    title: "Uso do CRM no celular",
    description:
      "No celular, o menu e as notificações se ajustam à tela. No WhatsApp e no Chat Interno, os anexos cabem na conversa e o botão Enviar fica separado da nova linha. Os formulários de mensagens prontas, a lista de discagens e o relatório de usuários ativos também foram ajustados para telas estreitas.",
  },
  {
    date: "2026-11-27",
    homologOnly: true,
    category: "melhoria",
    title: "Pareamento do WhatsApp pelo sino de notificações",
    description:
      "Quando um canal precisa de pareamento, os administradores do setor recebem um aviso no sino. Clique no aviso para abrir o QR quando quiser. Se o WhatsApp renovar o código, o mesmo aviso passa a mostrar a versão atual.",
  },
  {
    date: "2026-11-27",
    dateKind: "implementation",
    homologOnly: true,
    category: "melhoria",
    title: "Colunas opcionais em Clientes cadastrados",
    description:
      "Quem tem acesso à lista de Clientes pode abrir Colunas e exibir grupo, segmento, origem, mídia, unidade, campanha vinculada e responsável pelo cliente. Essas colunas começam ocultas e exibem os nomes dos vínculos quando selecionadas.",
  },
  {
    date: "2026-11-27",
    homologOnly: true,
    category: "melhoria",
    title: "Nomes das paletas em português",
    description:
      "No painel Aparência, as paletas têm nomes em português. As opções in.pulse Atual, in.pulse Clássico e in.pulse Legado ajudam a reconhecer as cores inspiradas nas versões do CRM.",
  },
  {
    date: "2026-11-27",
    homologOnly: true,
    category: "melhoria",
    title: "Acesso direto à monitoria de conversas e telefonia",
    description:
      "Em Monitoria, administradores podem abrir diretamente Conversas ou Telefonia pelo menu. A monitoria de telefonia aparece quando está habilitada para a empresa.",
  },
  {
    date: "2026-11-27",
    homologOnly: true,
    category: "melhoria",
    title: "Fotos na lista de usuários",
    description:
      "Em Usuários, a foto cadastrada aparece ao lado do nome na lista. Quando a imagem não está disponível, são exibidas as iniciais.",
  },
  {
    date: "2026-11-27",
    homologOnly: true,
    category: "melhoria",
    title: "Nomes clicáveis para abrir cadastros",
    description:
      "No Atendimento, na Monitoria, nas listas e nos relatórios do CRM, clique no nome sublinhado de um usuário, cliente ou contato para abrir o cadastro na interface nova do CRM, em outra aba. Os links respeitam o acesso do seu perfil.",
  },
  {
    date: "2026-11-27",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Variáveis do in.pulse nos templates do WhatsApp",
    description:
      "Em Comunicação → Meta → Templates, administradores podem inserir variáveis de contato, cliente e atendente ou marcar Digitar na hora. Ao enviar um template, o operador pode usar os dados do atendimento ou digitar o valor manualmente.",
  },
  {
    date: "2026-11-27",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Templates da conta oficial do WhatsApp",
    description:
      "Em Comunicação → Meta → Templates, administradores podem consultar os modelos cadastrados e seus status. Quando o cadastro estiver habilitado, o botão Novo template envia o modelo para aprovação na conta WhatsApp Business selecionada.",
  },
  {
    date: "2026-11-27",
    dateKind: "implementation",
    homologOnly: true,
    category: "melhoria",
    title: "Escolha de telefone e retorno na fila de ligações",
    description:
      "No atendimento telefônico, operadores podem escolher para qual número da ficha do cliente ligar. Ao finalizar com o resultado Rediscar, o mesmo cliente volta como próximo agendamento do operador.",
  },
  {
    date: "2026-11-27",
    homologOnly: true,
    category: "melhoria",
    title: "Discagens e gravações na Monitoria de Telefonia",
    description:
      "Em Monitoria → Telefonia → Discagens, administradores podem consultar as chamadas feitas pelo discador do CRM, filtrar por período e escutar a gravação quando disponível.",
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
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Custos do WhatsApp e orçamento por operador",
    description:
      "Em Comunicação → Meta → Custos e orçamentos, administradores podem consultar custos por categoria e definir orçamentos mensais em reais por operador. A aba mostra a estimativa de consumo do in.pulse e os dados disponíveis na Meta para o canal selecionado.",
  },
  {
    date: "2026-11-27",
    homologOnly: true,
    category: "correcao",
    title: "Visualizador de imagens centralizado",
    description:
      "Ao abrir uma imagem enviada ou recebida no histórico do chat, ela aparece no centro da tela com o nome do arquivo e os controles de zoom no rodapé. Você pode ampliar, mover a imagem e fechar pelo botão ou pela tecla Escape.",
  },
  {
    date: "2026-11-27",
    homologOnly: true,
    category: "correcao",
    title: "Foto de perfil no cabeçalho",
    description:
      "A foto cadastrada para o usuário aparece no menu do cabeçalho. Quando não há foto disponível, as iniciais continuam visíveis.",
  },
  {
    date: "2026-11-27",
    category: "melhoria",
    title: "Encerramento automático de chats em dias úteis",
    description:
      "Quando o encerramento por inatividade está ativo, a contagem pausa aos sábados, domingos e nas datas de fechamento da empresa. Administradores podem cadastrar feriados e recessos em Parâmetros → WhatsApp → Dias de fechamento, no escopo Instância, ou em Cadastros → Dias de fechamento no CRM legado.",
  },
  {
    date: "2026-11-27",
    homologOnly: true,
    category: "novidade",
    title: "Edite imagens antes de enviar",
    description:
      "Ao anexar uma imagem no chat, clique em Editar imagem na prévia. Use os ícones para desenhar, adicionar emojis, escrever ou recortar. Na ferramenta Recortar, gire a imagem 90 graus para a esquerda ou para a direita. A prévia dá mais espaço à imagem e mostra fotos de alta resolução com nitidez. O recurso está disponível para quem pode enviar mensagens na conversa.",
  },
  {
    date: "2026-11-27",
    dateKind: "implementation",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Notificações de WhatsApp com o CRM fechado",
    description:
      "Em Preferências de notificações, ative o push neste aparelho para receber avisos de mensagens e conversas de WhatsApp atribuídas diretamente a você. Toque no aviso para abrir o atendimento. O recurso depende da habilitação no ambiente e da permissão do navegador.",
  },
  {
    date: "2026-11-26",
    homologOnly: true,
    category: "novidade",
    title: "Carteiras compartilhadas nos fluxos de mensagens",
    description:
      "Em Usuários → Carteiras, administradores podem combinar pessoas, setores e perfis. Em Comunicação → Fluxos de mensagens, a etapa Atribuir atendimento encaminha a conversa para a carteira. Os participantes podem acompanhar e responder em conjunto.",
  },
  {
    date: "2026-11-26",
    homologOnly: true,
    category: "melhoria",
    title: "Recebimento de WhatsApp durante indisponibilidade do CRM",
    description:
      "Na homologação, as mensagens recebidas pelos canais configurados aguardam quando o banco da empresa está indisponível. Quando a conexão volta, o atendimento recebe as mensagens automaticamente.",
  },
  {
    date: "2026-11-26",
    homologOnly: true,
    category: "melhoria",
    title: "Acesso ao CRM por empresa",
    description:
      "Na tela de login da versão nova, todos os usuários podem conferir ou trocar a empresa antes de entrar e usar o botão Mostrar senha para revisar o que digitaram. No computador e no celular, o formulário aparece sobre um fundo com faixas de luz roxa.",
  },
  {
    date: "2026-11-26",
    homologOnly: true,
    category: "melhoria",
    title: "Transferência em Iniciar Conversa",
    description:
      "No modal Iniciar Conversa, administradores e usuários com permissão podem clicar no ícone para trazer um atendimento em andamento direto para a própria fila. Administradores podem conceder a permissão por usuário em Parâmetros.",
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
    date: "2026-11-26",
    category: "melhoria",
    title: "Colar imagens na conversa",
    description:
      "Com uma conversa aberta para envio, você pode colar uma imagem mesmo quando o cursor está fora do campo Mensagem. Confira a prévia do anexo antes de enviar.",
  },
  {
    date: "2026-11-26",
    homologOnly: true,
    category: "novidade",
    title: "Estilos e densidade no painel Aparência",
    description:
      "Combine uma das 12 paletas com o estilo Atual, Suave, Clássico ou Minimalista. A prévia mostra como a navegação, a fila e as mensagens ficam com a densidade escolhida antes de clicar em Aplicar.",
  },
  {
    date: "2026-11-26",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Agendar pela Monitoria de Telefonia",
    description:
      "Na aba Sem agendamento, administradores podem escolher um cliente e agendar o próximo contato. O formulário reúne campanha, operador, data e horário.",
  },
  {
    date: "2026-11-26",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Ouvir a gravação de uma ligação",
    description:
      "No atendimento integrado, quem tem permissão pode ouvir a gravação diretamente no registro da ligação. Quando há áudio disponível, administradores também podem reproduzi-lo na Monitoria de Telefonia e no histórico do cliente.",
  },
  {
    date: "2026-11-26",
    homologOnly: true,
    category: "melhoria",
    title: "Consulta ao histórico de alterações de clientes",
    description:
      "Administradores podem localizar um cliente por nome, código ou documento, filtrar as alterações por período, operador, operação e origem e comparar os valores anteriores com os gravados.",
  },
  {
    date: "2026-11-26",
    homologOnly: true,
    category: "melhoria",
    title: "Telefones na ficha de contato do cliente",
    description:
      "Na aba Contatos do cadastro do cliente, você pode digitar ou colar o telefone com DDD em um único campo. No celular, as ações de salvar e cancelar continuam visíveis enquanto você percorre a ficha.",
  },
  {
    date: "2026-11-25",
    requiresActivation: true,
    category: "melhoria",
    title: "Parâmetros de discagem na Telefonia web",
    description:
      "Em Configuração SIP, administradores podem ajustar o DDD local, o código da operadora e o intervalo entre chamadas automáticas.",
  },
  {
    date: "2026-11-25",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Bots de atendimento por canal de WhatsApp",
    description:
      "Quem tem permissão no canal pode criar, simular e publicar mais de um bot para o mesmo número. No gestor de fluxos, administradores escolhem qual bot iniciar na entrada da conversa ou a partir de uma regra.",
  },
  {
    date: "2026-11-25",
    homologOnly: true,
    category: "melhoria",
    title: "Largura dos painéis na Área de Atendimento",
    description:
      "Quando a fila, a conversa e os dados do cliente aparecem lado a lado, você pode arrastar os divisores ou usar o teclado para ajustar as larguras. O navegador lembra a sua escolha.",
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
