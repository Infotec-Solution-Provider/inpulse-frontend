export type ChangelogCategory = "novidade" | "melhoria" | "correcao";

export interface ChangelogEntry {
  date: string | null;
  feature?: "user-goals" | "schedule-window" | "schedule-batch" | "schedule-temporary";
  dateKind?: "implementation";
  homologOnly?: boolean;
  instances?: readonly string[];
  requiresActivation?: boolean;
  category: ChangelogCategory;
  title: string;
  description: string;
}

// Registre entregas do produto sem nomes de empresas ou ocorrências específicas.
// Use datas decrescentes (AAAA-MM-DD) e marque os recursos que exigem solicitação de ativação.
export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    date: "2027-01-01",
    homologOnly: true,
    category: "melhoria",
    title: "Nomes clicáveis para abrir cadastros",
    description:
      "No Atendimento, na Monitoria, nos cadastros e nos relatórios, clique no nome sublinhado de um usuário, cliente ou contato para abrir a ficha na mesma tela. A edição depende das suas permissões. Ao fechar a ficha, você volta ao ponto em que estava. Na lista lateral do Atendimento, clicar no nome abre a conversa.",
  },
  {
    date: "2026-12-30",
    homologOnly: true,
    category: "correcao",
    title: "Transferência de ligações no mesmo horário",
    description:
      "Em Administração de clientes → Transferência, supervisores podem transferir ligações de clientes diferentes para o mesmo horário, mesmo que o substituto já tenha outra ligação marcada para esse horário. A prévia e a confirmação respeitam os limites diários da empresa e do operador. Entre horários diferentes, mantenha pelo menos 15 minutos.",
  },
  {
    date: "2026-12-30",
    homologOnly: true,
    category: "correcao",
    title: "Busca pelas 27 UFs na Monitoria",
    description:
      "Em Monitoria → Clientes → Filtro do CRM, a supervisão pode pesquisar qualquer uma das 27 UFs pela sigla ou pelo nome, com ou sem acentos. A lista inclui estados sem clientes no recorte consultado.",
  },
  {
    date: "2026-12-30",
    homologOnly: true,
    category: "correcao",
    title: "Horário de Brasília no comprovante de desativação",
    description:
      "Em Usuários → Acesso, administradores podem conferir a data da desativação no formato dia/mês/ano e a hora de Brasília no comprovante e na lista de desativações anteriores.",
  },
  {
    date: "2026-12-30",
    homologOnly: true,
    instances: ["infotec", "suprimaxxi"],
    category: "correcao",
    title: "Prazo de recompra na prévia da agenda",
    description:
      "Em Monitoria → Agenda telefônica, a prévia mostra a data de recompra e quantos dias o agendamento ultrapassa o prazo quando a empresa exige autorização ou bloqueia a data. O CRM usa o intervalo médio entre dias de compra. Se o histórico for insuficiente, vale o prazo do cadastro.",
  },
  {
    date: "2026-12-30",
    homologOnly: true,
    instances: ["infotec", "suprimaxxi"],
    category: "melhoria",
    title: "Ligações no mesmo horário",
    description:
      "Operadores e supervisores podem agendar clientes diferentes para o mesmo operador no mesmo horário. A fila segue a prioridade das ligações. Para horários diferentes, mantenha o intervalo mínimo de 15 minutos.",
  },
  {
    date: "2026-12-30",
    homologOnly: true,
    category: "melhoria",
    title: "Orientação na transferência temporária de agendamentos",
    description:
      "Em Administração de clientes → Transferência, supervisores veem um lembrete antes de selecionar e confirmar os agendamentos. Use a transferência temporária somente em caso de férias, recesso ou afastamento por atestado médico.",
  },
  {
    date: "2026-12-30",
    homologOnly: true,
    category: "melhoria",
    title: "Estados do IBGE nos filtros do CRM",
    description:
      "Nos filtros de Clientes, Meus Agendamentos, Disparos e público de campanhas, pesquise pela sigla ou pelo nome de qualquer uma das 27 UFs do IBGE. O cadastro manual de estados saiu do menu Outros dos administradores. As prioridades de campanha foram preservadas.",
  },
  {
    date: "2026-12-30",
    homologOnly: true,
    feature: "user-goals",
    category: "melhoria",
    title: "Contagem automática de clientes cadastrados nas metas",
    description:
      "Em Gestão de metas, a supervisão pode escolher Clientes cadastrados sem solicitar a ativação do indicador. O CRM conta cada cliente uma vez, pelo primeiro cadastro registrado no período por um participante, e exclui as importações identificadas. Em Minhas metas, os operadores acompanham o resultado das metas visíveis.",
  },
  {
    date: "2026-12-29",
    homologOnly: true,
    category: "melhoria",
    title: "Fila com detalhes em Meus Agendamentos",
    description:
      "No Atendimento, operadores podem abrir Meus Agendamentos e selecionar um retorno para ver os dados do contato e as ações disponíveis ao lado da fila. No celular, os detalhes aparecem abaixo do item selecionado. Use os atalhos Atrasados e Hoje para filtrar a fila. Nas empresas com metas habilitadas, o resumo fica no cabeçalho.",
  },
  {
    date: "2026-12-28",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Modelos de e-mail para atendimento e campanhas",
    description:
      "Em Comunicação → Email → Modelos, administradores podem criar modelos, delegar a edição e liberar o uso por setor, perfil ou usuário. Os vínculos diretos também valem no Delphi. Operadores podem escolher um modelo autorizado ao escrever um e-mail, durante uma conversa de WhatsApp ou ao finalizar uma ligação. Com campanhas habilitadas, administradores podem completar os dados e conferir a prévia de cada destinatário. O envio exige uma conta SMTP ativa.",
  },
  {
    date: "2026-12-28",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Indicadores do telefone no Atendimento",
    description:
      "Abra Meus indicadores de telefonia no telefone do Atendimento para consultar agendamentos, atrasos, cotações e atividade de ligações. As chamadas sem resposta aparecem junto às ligações feitas. O painel mostra também o receptivo e o tempo de sessão no CRM nas empresas com medição ativa.",
  },
  {
    date: "2026-12-28",
    homologOnly: true,
    feature: "user-goals",
    category: "melhoria",
    title: "Progresso direto nos cards de metas",
    description:
      "Em Gestão de metas e Minhas metas, os cards destacam o realizado e o alvo. A barra mostra o progresso dos indicadores de crescimento, e os ícones identificam o estado da meta. As ações da supervisão estão no menu do card.",
  },
  {
    date: "2026-12-28",
    homologOnly: true,
    requiresActivation: true,
    category: "correcao",
    title: "Estimativa de custos da Meta em canais de consulta",
    description:
      "Em Comunicação → Meta → Custos e orçamentos, administradores de empresas com a gestão da Meta habilitada podem consultar a estimativa do in.pulse também para canais vinculados apenas para consulta. Ela considera os recibos de entrega e leitura disponíveis no CRM para o mês selecionado.",
  },
  {
    date: "2026-12-28",
    homologOnly: true,
    instances: ["infotec", "suprimaxxi"],
    category: "novidade",
    title: "Solicitações de agendamento fora do período de recompra",
    description:
      "Em Monitoria → Solicitações de recompra, supervisores escolhem como tratar datas fora do prazo do cliente na agenda do CRM. Podem bloquear, exigir aprovação ou permitir o agendamento. Ao solicitar aprovação, o operador pode incluir um motivo e acompanhar a decisão na mesma tela. Supervisores recebem um aviso e veem um ponto no menu enquanto houver pedidos pendentes. Ao aprovar, o supervisor efetiva o agendamento.",
  },
  {
    date: "2026-12-28",
    homologOnly: true,
    feature: "user-goals",
    category: "correcao",
    title: "Apuração de vendas nas metas",
    description:
      "Em Minhas metas, Quantidade de vendas e Ticket médio são calculados com os lançamentos registrados no CRM. As metas ativas e as apurações pendentes são atualizadas automaticamente.",
  },
  {
    date: "2026-12-28",
    category: "melhoria",
    title: "Reagendamento temporário na Agenda telefônica",
    description:
      "Em Monitoria → Agenda telefônica → Agendamentos, administradores podem selecionar ligações, clicar no calendário com relógio e preencher Válido até. Ao vencer a validade, as ligações pendentes e intactas voltam ao horário, à ordem, à prioridade e ao operador originais.",
    homologOnly: true,
    instances: ["infotec"],
    feature: "schedule-temporary",
  },
  {
    date: "2026-12-28",
    homologOnly: true,
    category: "correcao",
    title: "Estados e cidades no cadastro de clientes",
    description:
      "Em Clientes, use os estados e municípios do catálogo do IBGE ao cadastrar ou corrigir um endereço. A empresa pode salvar qualquer combinação válida sem cadastrar a UF manualmente.",
  },
  {
    date: "2026-12-28",
    homologOnly: true,
    feature: "user-goals",
    category: "melhoria",
    title: "Andamento das metas em Meus Agendamentos",
    description:
      "Em Atendimento → Meus Agendamentos, operadores podem conferir o realizado e o alvo das metas em andamento que estão visíveis para eles. Use Minhas metas para consultar os detalhes. O indicador Clientes cadastrados apura os períodos com histórico auditado na empresa.",
  },
  {
    date: "2026-12-28",
    homologOnly: true,
    category: "melhoria",
    title: "Edição dos prazos de inatividade por unidade",
    description:
      "Em Campanhas → Gerenciar → Por unidade → Editar dados, administradores podem ajustar os dias de inatividade recente e antiga de uma unidade já criada. Os novos prazos valem nos próximos cálculos do ciclo de compra.",
  },
  {
    date: "2026-12-23",
    homologOnly: true,
    category: "melhoria",
    title: "Modelos de card na engrenagem",
    description:
      "Em Atendimento → Iniciar conversa, clique na engrenagem ao lado dos resultados para visualizar os modelos de card. Conforme suas permissões, você pode escolher seu modelo ou configurar o padrão da empresa e dos setores.",
  },
  {
    date: "2026-12-23",
    homologOnly: true,
    category: "correcao",
    title: "Cards de contatos sem cliente vinculado",
    description:
      "Em Atendimento → Iniciar conversa, os contatos sem cliente vinculado também usam o modelo escolhido. Conforme o modelo e suas permissões, você pode consultar a agenda do WhatsApp, a última mensagem, a carteira e o setor do contato. Compras e agenda telefônica dependem do vínculo com um cliente.",
  },
  {
    date: "2026-12-23",
    homologOnly: true,
    category: "melhoria",
    title: "Novos filtros para iniciar uma conversa",
    description:
      "Em Atendimento → Iniciar conversa → Filtros CRM, encontre contatos com ou sem cliente, por DDD, carteira, atendente e tempo sem atendimento. Combine o prazo do agendamento com o operador do retorno. Para clientes, filtre por responsável, último resultado, cadastro e endereço. Estados e cidades vêm do catálogo geográfico do IBGE. Quem tem acesso às compras também pode definir valores, número de pedidos e dias sem comprar.",
  },
  {
    date: "2026-12-22",
    homologOnly: true,
    category: "melhoria",
    title: "Modelos de card ao iniciar uma conversa",
    description:
      "Em Atendimento → Iniciar conversa → Nova conversa com cliente, veja o responsável pelo cliente e o próximo retorno de WhatsApp ou telefonia. Na engrenagem, a supervisão define o modelo da empresa ou do setor e pode liberar Meu modelo para cada operador. Selecione um dos dez modelos para ver uma prévia com dados fictícios. A escolha só muda ao confirmar. Quando habilitado, o motivo aparece ao clicar em Transferir e vale para todas as transferências do lote, sem afetar as novas conversas.",
  },
  {
    date: "2026-12-22",
    homologOnly: true,
    category: "correcao",
    title: "Ordem dos grupos internos no Atendimento",
    description:
      "Na Área de Atendimento, quem participa de um grupo interno já vê a conversa subir na lista quando chega uma mensagem, mesmo que o grupo tenha acabado de ser criado. Com a ordem Última mensagem · Mais recentes, as conversas fixadas continuam no topo.",
  },
  {
    date: "2026-12-22",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Gestão de templates da Meta e respostas dos clientes",
    description:
      "Em Meta > Templates, administradores podem ocultar uma versão das novas seleções em todos os números da conta, mantendo as automações existentes. Também podem consultar os arquivados, restaurar versões e verificar vínculos antes de arquivar na Meta ou excluir um idioma. No atendimento, operadores e agentes de IA podem usar botões, formulários e carrosséis. Ao iniciar uma conversa individual ou em lote, o operador pode escolher Aguardar resposta. Na ficha do cliente, revise as sugestões do formulário antes de salvar.",
  },
  {
    date: "2026-12-22",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Clientes quase inativos na Monitoria",
    description:
      "Em Monitoria → Clientes → Clientes quase inativos, administradores podem ver quem está perto de ficar inativo e conferir se há retorno no prazo. Expanda o cliente para escolher uma ficha. Com as ações da Agenda habilitadas, agende ou reagende individualmente e em lote sem mudar a carteira do cliente. Em Campanhas → Gerenciar → Por unidade → Regras da unidade, defina a antecedência do aviso para a equipe. Para unidades sem aviso, ajuste sua preferência em Filtros.",
  },
  {
    date: "2026-12-22",
    homologOnly: true,
    category: "melhoria",
    title: "Cadastro de usuários em abas",
    description:
      "Em Usuários, administradores podem criar uma conta e continuar na mesma ficha para buscar o setor, escolher as regiões de atendimento e definir o limite diário de agendamentos. No celular, os campos ficam em uma coluna. A aba WhatsApp reúne as preferências individuais. Com acesso ao módulo de e-mail, o administrador pode configurar o envio de outro usuário da empresa. Use Ver histórico para consultar ligações e agenda.",
  },
  {
    date: "2026-12-22",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Permissões de clientes e validade de acesso",
    description:
      "Em Usuários → Acesso, administradores podem limitar a edição de clientes aos campos vazios e permitir a inclusão e edição de contatos. Com os recursos de acesso habilitados na empresa, também podem autorizar a exclusão de contatos separadamente, permitir a troca de senha e definir a validade do acesso. Datas antigas aguardam confirmação. Quando o prazo vence, as sessões são encerradas. Quem tem permissão pode escolher Alterar minha senha no menu do perfil.",
  },
  {
    date: "2026-12-22",
    homologOnly: true,
    category: "melhoria",
    title: "Seleção de exceções de campanhas",
    description:
      "Em Campanhas → Exceções, administradores podem buscar o estado pela sigla ou pelo nome e escolher uma cidade da UF selecionada. A UF apenas filtra a lista. A exceção vale para todas as cidades com o mesmo nome, em qualquer estado. Em Clientes, a busca avançada mostra cadastros com código ERP. Em Segmentos, pesquise pelo nome ou código. As listas de cidades, estados e segmentos agora permitem selecionar opções além das bordas da janela.",
  },
  {
    date: "2026-12-22",
    homologOnly: true,
    category: "melhoria",
    title: "Visualização de campanhas e ações de resultado",
    description:
      "Em Campanhas → Gerenciar, alterne entre Por unidade e Lista compacta. O navegador guarda sua escolha para cada empresa. Administradores podem criar uma campanha pausada, conferir a prévia do público antes de salvar os critérios e ajustar as prioridades da fila. Em Resultados, busque uma ação pelo nome ou código para conferir o que ela faz e em quais canais se aplica.",
  },
  {
    date: "2026-12-22",
    homologOnly: true,
    requiresActivation: true,
    feature: "schedule-batch",
    category: "melhoria",
    title: "Operador e prioridade no reagendamento telefônico",
    description:
      "Em Monitoria → Agenda telefônica → Agendamentos, administradores podem clicar no calendário de uma ligação para reagendá-la sem alterar as outras ligações marcadas. Para alterar várias de uma vez, use Reagendar em lote. Nos dois casos, é possível manter ou trocar o operador, escolher a prioridade Normal ou Supervisor e conferir a prévia antes de confirmar.",
  },
  {
    date: "2026-12-22",
    homologOnly: true,
    category: "melhoria",
    title: "Revisão de clientes e solicitações em lote",
    description:
      "Em Administração de clientes, abra Clientes e clique no ícone de filtros ao lado da busca. Escolha várias opções por lista, como segmentos, responsáveis, UFs e cidades. Combine esses filtros com bairro, CEP e dados de contato. Recolha os filtros para remover escolhas individuais sem perder os clientes marcados. A pesquisa formata CPF, CNPJ, inscrição estadual e RG enquanto você digita. Em Desfidelização, confira as agendas e os contadores afetados. Em Clientes a bloquear, compare a situação do cadastro antes e depois da decisão. Em Clientes sem ação, revise o último atendimento e as pendências antes de inativar."
  },
  {
    date: "2026-12-22",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Transferência de agendamentos durante afastamentos",
    description:
      "Em Administração de clientes, na aba Transferência, administradores podem filtrar vários clientes sem perder as marcações. A janela mantém o tamanho durante a busca. Os resultados anteriores ficam atenuados até a nova lista chegar. É possível distribuir agendamentos entre substitutos ou enviá-los à Agenda Pública sem mudar os horários. O Histórico aceita nomes antigos e permite devolver itens ou conferir quantas pendências de cada lote terão a programação alterada, inclusive fora do filtro. A engrenagem define a regra de carteira para novas transferências."
  },
  {
    date: "2026-12-18",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Número e perfil em todos os canais da gestão Meta",
    description:
      "Em Comunicação → Meta → Número e perfil, administradores de empresas com a gestão da Meta habilitada podem consultar o número e atualizar o perfil e a foto, inclusive nos canais vinculados sem envio de mensagens. As alterações são aplicadas diretamente na Meta.",
  },
  {
    date: "2026-12-18",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Cadastro de canais oficiais do WhatsApp",
    description:
      "Em Comunicação → Canais → Oficiais da Meta, administradores com monitoramento de sessões e gestão da Meta habilitados podem cadastrar números do WhatsApp Business, editar o nome, substituir o token, ativar ou desativar o canal e escolher os setores com acesso.",
  },
  {
    date: "2026-12-18",
    homologOnly: true,
    category: "melhoria",
    title: "Destaques na busca da Monitoria",
    description:
      "Na Monitoria, administradores podem ver o trecho encontrado nos campos exibidos, inclusive em telefones e documentos formatados. Em Conversas, Agenda telefônica e Usuários, a busca mostra primeiro os valores exatos, depois os que começam pelo termo e, por fim, os que contêm o termo em outra posição.",
  },
  {
    date: "2026-12-17",
    homologOnly: true,
    category: "melhoria",
    title: "Agenda telefônica e chamadas receptivas",
    description:
      "Em Monitoria → Agenda telefônica, administradores podem selecionar os registros da página, exportar a seleção em CSV e acessar as ações em lote por ícones. Histórico e gravações sem ficha ficam no cabeçalho. Chamadas Receptivas tem acesso próprio na Monitoria. As ações dependem das permissões e dos recursos habilitados.",
  },
  {
    date: "2026-12-17",
    category: "melhoria",
    title: "Reagendamento em lote na Monitoria de Telefonia",
    description:
      "Em Monitoria → Agenda telefônica, administradores podem selecionar todos os registros da página, com até 100 por lote. Em Agendamentos, selecione as ligações desejadas, informe uma nova data e hora e confira na prévia quais podem ser reagendadas. Cada ligação mantém sua campanha e, por padrão, seu operador.",
    homologOnly: true,
    requiresActivation: true,
    feature: "schedule-batch",
  },
  {
    date: "2026-12-17",
    homologOnly: true,
    category: "melhoria",
    title: "Busca por código na Monitoria",
    description:
      "Em Monitoria → Conversas e Monitoria → Agenda telefônica, administradores podem escolher o campo da pesquisa, incluindo CPF/CNPJ, código do cliente e código ERP. A busca geral mostra em quais campos encontrou o termo e coloca as correspondências exatas primeiro.",
  },
  {
    date: "2026-12-16",
    homologOnly: true,
    category: "melhoria",
    title: "Ações em Meus Agendamentos",
    description:
      "Em Atendimento → Consultar agendamentos, operadores podem ligar pelo discador, abrir o WhatsApp, reagendar o retorno e consultar a ficha do cliente. As ações dependem dos canais habilitados, do vínculo do registro e das permissões do perfil.",
  },
  {
    date: "2026-12-16",
    category: "novidade",
    title: "Reagendamento temporário de ligações",
    description:
      "Em Monitoria → Agenda telefônica → Agendamentos, administradores podem reagendar ligações com validade. Após o prazo, ligações ainda pendentes e intactas voltam ao horário, à prioridade, à ordem e ao operador originais.",
    homologOnly: true,
    requiresActivation: true,
    feature: "schedule-temporary",
    instances: ["suprimaxxi"],
  },
  {
    date: "2026-12-16",
    category: "novidade",
    homologOnly: true,
    requiresActivation: true,
    title: "Chamadas receptivas, recompra e filtros do CRM na Monitoria",
    description:
      "Administradores podem consultar e exportar chamadas em Monitoria → Chamadas Receptivas. Em Monitoria → Clientes, o Filtro do CRM combina critérios de cadastro e carteira. Em Recompra a expirar, veja quais agendas estão vencidas ou a vencer pelo prazo cadastrado. As telas seguem os módulos habilitados na empresa.",
  },
  {
    date: null,
    category: "melhoria",
    homologOnly: true,
    title: "Cadastro de cliente em janela",
    description:
      "Em Clientes → Cadastro, Novo cliente abre o formulário em uma janela sobre a lista. Depois de salvar, a lista é atualizada. Os campos disponíveis seguem as permissões do seu perfil.",
  },
  {
    date: "2026-12-16",
    category: "novidade",
    homologOnly: true,
    title: "Importação de clientes e compras do ERP",
    description:
      "Em Ferramentas → Importar, administradores podem enviar arquivos de clientes e compras do ERP, conferir a prévia e baixar o relatório de ocorrências. Na importação de clientes, confirme os municípios e estados sinalizados antes de processar o arquivo.",
  },
  {
    date: "2026-12-16",
    category: "novidade",
    title: "Agendamento em lote na Monitoria de Telefonia",
    description:
      "Em Monitoria → Agenda telefônica → Sem agendamento, administradores podem selecionar clientes em várias páginas, inclusive com Selecionar todos da página, respeitando o limite do lote. Confira a campanha, o destino e o horário local na prévia antes de confirmar as ligações aptas.",
    homologOnly: true,
    requiresActivation: true,
    feature: "schedule-batch",
  },
  {
    date: "2026-12-16",
    homologOnly: true,
    category: "correcao",
    title: "Cidade e estado no cadastro e na importação",
    description:
      "Em Clientes, selecione a UF e procure o município na lista ou deixe os dois campos em branco. Quem importa clientes pelo Mail List pode revisar as sugestões na prévia ou baixar os erros e reenviar o arquivo. Corrija todas as localidades inválidas para liberar a importação.",
  },
  {
    date: "2026-12-16",
    homologOnly: true,
    requiresActivation: true,
    feature: "schedule-window",
    category: "melhoria",
    title: "Hora local do cliente nos agendamentos",
    description:
      "Ao agendar uma ligação, confira o horário do CRM e o do cliente. Se o horário estiver indisponível, você pode escolher e confirmar a próxima opção compatível com turnos, agenda e feriados. Em Campanhas, a prévia considera os fusos do lote. A agenda e a fila calculam o fuso pela cidade e pela UF. Se a localização não for identificada, a prévia avisa que foi usado o horário de Brasília.",
  },
  {
    date: "2026-12-16",
    homologOnly: true,
    category: "melhoria",
    title: "Pausa de ligações nas campanhas",
    description:
      "Em Campanhas → Gerenciar → Operação, administradores podem pausar e retomar a campanha e a fila de ligações sem operador separadamente. A pausa preserva os agendamentos e permite concluir as ligações em atendimento.",
  },
  {
    date: "2026-12-16",
    category: "novidade",
    homologOnly: true,
    feature: "user-goals",
    title: "Metas de usuários e equipes",
    description:
      "Em Usuários → Metas, supervisores podem criar metas individuais ou coletivas, acompanhar o realizado e consultar o histórico. Quando a meta é visível, participantes acompanham o resultado em Minhas metas.",
  },
  {
    date: "2026-12-16",
    category: "melhoria",
    homologOnly: true,
    instances: ["suprimaxxi"],
    title: "Desativação de usuários e agenda",
    description: "Em Usuários, administradores podem revisar as fidelizações, definir o destino da próxima ligação de cada cliente e acompanhar as demais pendências e o ajuste no ERP.",
  },
  {
    date: "2026-12-11",
    homologOnly: true,
    category: "melhoria",
    title: "Edição da ficha de cliente",
    description:
      "Na ficha do cliente, edite os dados nas abas correspondentes e adicione pessoas em Contatos. Administradores com acesso ao cadastro podem alterar classificações e marcas em Origem e classificação. O CEP pode preencher o endereço, e alterações de cidade e estado são conferidas antes de salvar.",
  },
  {
    date: "2026-12-11",
    homologOnly: true,
    category: "melhoria",
    title: "Exportação do histórico de alterações",
    description:
      "Administradores podem exportar em CSV o histórico de alterações em Clientes, tanto na consulta geral quanto no registro de um cliente. O arquivo reúne os eventos e os valores anteriores e novos conforme o período e os filtros selecionados.",
  },
  {
    date: "2026-12-10",
    homologOnly: true,
    category: "melhoria",
    title: "Reserva e retomada no discador ativo",
    description:
      "Em Atendimento → Telefonia, Próxima ligação reserva o agendamento e inicia o ciclo ativo quando o ramal está pronto. O operador pode aguardar o intervalo da empresa, clicar em Ligar agora, pausar após a ligação ou retomar uma reserva ao reabrir a fila.",
  },
  {
    date: "2026-12-10",
    homologOnly: true,
    category: "melhoria",
    title: "Fila de atendimento e histórico de consultas",
    description:
      "Em Monitoria → Agenda telefônica → Agendamentos, administradores podem pesquisar a fila por código CRM, código ERP, razão social e período. O histórico mostra as consultas dos últimos sete dias. Em Atendimento → Telefonia, Próxima ligação segue as prioridades da fila e mostra os agendamentos disponíveis para ligação.",
  },
  {
    date: "2026-12-09",
    category: "correcao",
    title: "Confirmação de mensagens prontas com anexo no WhatsApp",
    description:
      "No Atendimento, ao enviar uma mensagem pronta com anexo pelo WhatsApp oficial, a confirmação do envio é registrada no histórico da conversa.",
  },
  {
    date: "2026-12-09",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Seleção de campos e consultas HTTP nos fluxos de mensagens",
    description:
      "Em Comunicação → Fluxos de mensagens, administradores podem buscar campos da mensagem, do contato e das consultas ao configurar etapas. No recurso de integrações HTTP, podem cadastrar uma API autorizada, descrever seu retorno com um exemplo JSON ou JSON Schema e simular respostas antes de ativar o fluxo.",
  },
  {
    date: "2026-12-09",
    homologOnly: true,
    category: "correcao",
    title: "Abertura de atendimento em ligações do WhatsApp",
    description:
      "Ligações do WhatsApp abrem atendimento mesmo quando o CRM tem outro contato cadastrado com uma variante do número com ou sem o nono dígito. A abertura usa a identidade confirmada pelo WhatsApp.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Distribuição de ligações recebidas pelo WhatsApp",
    description:
      "Quando um contato liga sem atendimento aberto, o CRM distribui a chamada e cria o atendimento. Em Fluxos de mensagens, administradores podem usar a condição de ligação recebida para escolher um caminho específico e conferir o destino no simulador.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    instances: ["infotec", "suprimaxxi"],
    category: "melhoria",
    title: "Registro de atendimento avulso",
    description:
      "Em Atendimento → Iniciar Conversa, administradores podem abrir os detalhes de um cliente e usar Registrar atendimento para incluir no histórico um contato realizado fora da fila.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Prioridade de ligações por localidades",
    description:
      "Em Campanhas → Ordenação → Localidades, administradores podem preparar as prioridades de estados e municípios do IBGE e comparar os pesos com a fila atual. A nova ordem passa a valer depois que a empresa ativa a configuração.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Desfidelização de clientes",
    description:
      "Em Clientes, abra Administração e selecione Desfidelização. Administradores podem revisar um cliente pela ficha ou selecionar vários na lista. A prévia mostra os contadores de fidelização que serão zerados e as agendas pendentes que irão para a agenda pública.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Aprovação e reprovação de solicitações de bloqueio",
    description:
      "Quando o fluxo de aprovação está habilitado, a finalização telefônica pode enviar uma solicitação de bloqueio. Administradores podem revisar e decidir em Clientes, na aba Clientes a bloquear da página Administração. A aprovação inativa o cliente. A reprovação encerra a solicitação e preserva o cadastro e o resultado do atendimento.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Edição de dados e telefones na ficha do cliente",
    description:
      "Em Clientes, quem tem permissão para editar pode atualizar os dados na própria ficha. Na seção Telefones, use Adicionar telefone para cadastrar um número com DDD ou editar um número existente. Pessoas também podem ser cadastradas pela ficha, conforme a permissão.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Aviso de chamada do WhatsApp em qualquer tela",
    description:
      "Quem pode atuar em um atendimento aberto recebe o toque e pode atender a chamada do contato em qualquer tela do CRM. Em atendimentos compartilhados, a chamada fica com quem atender primeiro.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Sons das chamadas pelo WhatsApp",
    description:
      "No Atendimento, o WhatsApp toca ao receber uma chamada e emite um sinal enquanto você espera pelo atendimento de uma chamada realizada. Os sons usam as preferências de áudio da telefonia.",
  },
  {
    date: "2026-12-08",
    dateKind: "implementation",
    homologOnly: true,
    category: "melhoria",
    title: "Motivo nas transferências de atendimento",
    description:
      "Supervisores podem definir na janela Transferir conversa se o motivo é obrigatório, opcional ou desativado. Quando informado, ele fica disponível na aba Ações. O histórico também identifica a Supervisão na origem ou no destino.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Botão de chamadas em todas as conversas do WhatsApp",
    description:
      "O cabeçalho de toda conversa do WhatsApp mostra o botão de chamadas. Pessoas com acesso para atender podem ligar pelos canais habilitados, inclusive nos atendimentos da Supervisão. Quando a ligação estiver indisponível, o botão abre uma explicação.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Gravação de chamadas pelo WhatsApp",
    description:
      "Com a gravação habilitada no canal, o Atendimento grava o áudio das chamadas de voz ou vídeo atendidas no CRM. No histórico da conversa, administradores e operadores com permissão de reprodução podem escutar a gravação junto às demais ligações.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "correcao",
    title: "Botão de chamadas pelo WhatsApp ao trocar de conversa",
    description:
      "No Atendimento, ao trocar de conversa, o atalho de chamadas pelo WhatsApp acompanha o contato aberto. O cabeçalho exibe um único botão quando a conversa atribuída a você permite chamadas.",
  },
  {
    date: "2026-12-08",
    dateKind: "implementation",
    homologOnly: true,
    category: "melhoria",
    title: "Cartões no histórico de ações do atendimento",
    description:
      "Na aba Ações do Atendimento e da Monitoria, cada evento aparece em um cartão com ícone, horário e autoria, agrupado pela data. Os cartões de transferência mostram origem e destino lado a lado e permitem abrir o motivo quando ele foi registrado.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Filtros em janela central na Monitoria do WhatsApp",
    description:
      "Em Monitoria → Conversas, use o ícone de funil para abrir os filtros em uma janela central. A seleção do canal da última mensagem fica na mesma janela.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    instances: ["infotec"],
    requiresActivation: true,
    category: "novidade",
    title: "Acompanhe a atividade da equipe na Monitoria",
    description:
      "Em Monitoria → Usuários, administradores podem conferir as sessões do in.pulse, conversas de WhatsApp em espera e o volume de ligações de saída. Selecione uma pessoa para consultar o detalhe ou abra Atividade no período para filtrar os registros de WhatsApp, telefonia e CRM disponíveis para sua equipe.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Ações diretas na Monitoria",
    description:
      "Em Monitoria → Conversas, os ícones das ações disponíveis aparecem nos cartões e na lista quando há espaço. Em áreas mais estreitas, o menu de três pontos reúne as ações secundárias. Na prévia de um atendimento em andamento, o ícone de bandeira abre as opções de urgência.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Cor terciária nas paletas do Atendimento",
    description:
      "Os avisos do sistema, como transferências e finalizações, ganham uma cor própria em cada paleta, nos modos claro e escuro. Em Aparência, a prévia mostra essa diferença e o editor de paleta personalizada permite ajustar a cor terciária.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Transferências e ordem do histórico de ações",
    description:
      "Na conversa de WhatsApp, os novos avisos de transferência mostram a origem e o destino na primeira linha e quem fez a transferência logo abaixo. No Atendimento e na Monitoria, o histórico de ações começa pelos registros mais antigos.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Saúde das sessões nos canais WhatsApp",
    description:
      "Em Comunicação → Canais, administradores podem escolher a sessão principal e o recebimento diretamente no card, cadastrar apoios com título e biblioteca e remover um apoio pela lixeira. O QR do apoio também pode ser gerado com a sessão conectada ou desligada. O primeiro caso desvincula o aparelho atual e o segundo liga a sessão para parear. Os canais de simulação ficam fora da checagem de saúde.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Busca e cadastro de clientes nos contatos",
    description:
      "Em Comunicação → Contatos e ao editar um contato no Atendimento, escolha entre Razão, Fantasia, CPF/CNPJ, Código Inpulse e Código ERP. Quem tem permissão pode abrir Novo cliente e conferir ou informar o telefone com DDD. Ao concluir, o cliente fica selecionado para vincular ao salvar o contato.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "novidade",
    title: "Ações em lote na Monitoria do WhatsApp",
    description:
      "Em Monitoria → Conversas, administradores podem selecionar atendimentos de WhatsApp em andamento na página atual. É possível alterar a urgência, transferir para um atendente ou finalizar com um resultado sem agendamento. Antes de confirmar, confira a quantidade selecionada. Ao terminar, a Monitoria indica quais conversas ficaram sem confirmação.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Cadastro e edição de contatos",
    description:
      "Em Comunicação → Contatos, os formulários de novo contato e edição agrupam o cliente e os setores. Ao editar, você pode conferir o número de WhatsApp e identificar o cliente já vinculado pelo código, mesmo quando o nome está indisponível.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "novidade",
    title: "Histórico de ações do atendimento",
    description:
      "Na conversa de WhatsApp, abra Ações no Histórico do atendimento. Consulte aberturas, atribuições, transferências, mudanças de urgência e finalizações, com horário e responsável quando registrado. Na Monitoria, a aba Ações fica na consulta da conversa.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    instances: ["infotec"],
    category: "melhoria",
    title: "Atualização das fotos dos contatos",
    description:
      "A foto de perfil é consultada quando começa um atendimento de WhatsApp e novamente após sete dias se o contato ainda tiver uma conversa aberta.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    instances: ["infotec"],
    category: "melhoria",
    title: "Mais nitidez na foto do contato",
    description:
      "No Atendimento, clique na foto do contato no cabeçalho da conversa. O CRM guarda a foto original disponibilizada pelo WhatsApp e usa essa versão no modal nas próximas consultas.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Filtros por responsável e carteira no Atendimento",
    description:
      "As abas Minhas e Carteiras aparecem no início da barra de filtros do Atendimento. Minhas mostra os atendimentos atribuídos a você. Em Carteiras, selecione uma carteira específica ou veja todas. Quem tem acesso à supervisão vê esses atendimentos em Todas as carteiras e também pode filtrar por Supervisão. A última seleção é lembrada neste navegador por usuário e empresa.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Tipos e responsáveis na lista de conversas",
    description:
      "No Atendimento, o ícone no avatar e a borda esquerda identificam WhatsApp, chat interno e grupo interno. Ao lado do contato de WhatsApp, um ícone mostra se a conversa é sua, de uma carteira ou da supervisão. A linha abaixo exibe o nome fantasia do cliente, com a razão social como alternativa.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Foto da conversa ampliada",
    description:
      "No Atendimento, clique na foto no cabeçalho da conversa para vê-la ampliada. A opção aparece quando há uma foto associada à conversa.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Registro de alterações nas ações da ficha",
    description:
      "A ficha do cliente tem um cabeçalho mais compacto. Administradores podem abrir o registro de alterações pelo ícone de relógio ao lado das abas da ficha ou na coluna Ações da lista de Clientes.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Cadastro completo na ficha do cliente",
    description:
      "Abra a ficha em Clientes ou no Atendimento e use o botão Expandir no cabeçalho para ocupar quase toda a tela. Os dados, as pessoas e as marcas podem ser consultados nas seções correspondentes. As opções de edição seguem as permissões de cada tela.",
  },
  {
    date: "2026-12-08",
    dateKind: "implementation",
    homologOnly: true,
    category: "melhoria",
    title: "Ícones coloridos no menu principal",
    description:
      "As seções do menu principal do CRM têm novos ícones preenchidos com cores próprias. Configurações usa uma engrenagem. Os ícones aparecem na barra expandida, na barra recolhida e no menu de celular, nos temas claro e escuro.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    category: "melhoria",
    title: "Aparência da urgência das conversas",
    description:
      "As conversas de WhatsApp têm três níveis de urgência: Normal, Alta e Urgente. Em Alta e Urgente, a bandeira, o nome do contato e o da empresa recebem a mesma cor. No Atendimento, clique na bandeira do cabeçalho para editar. Na Monitoria, use Mais ações → Alterar urgência.",
  },
  {
    date: "2026-12-08",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Cadastro de feriados",
    description:
      "Em Cadastros → Outros → Feriados, administradores podem adicionar feriados e recessos. No calendário do WhatsApp, o nome é opcional e pode ser editado. Nas empresas com o calendário ativado, essas datas são usadas na régua mensal, na agenda do CRM e na finalização automática de conversas por dias úteis. Ao finalizar um atendimento, o calendário destaca os feriados e pede confirmação quando a empresa permite agendar nessas datas.",
  },
  {
    date: "2026-12-07",
    homologOnly: true,
    category: "novidade",
    title: "Histórico de login e pausas do Delphi",
    description:
      "Em Relatórios → Atendimento e WhatsApp, administradores podem consultar as entradas e saídas dos módulos Ativo e Receptivo em Histórico de login do Delphi. Em Pausas Realizadas, a origem Delphi mostra as pausas encerradas registradas no sistema anterior. As duas consultas exibem as datas disponíveis no histórico da empresa e oferecem exportação CSV.",
  },
  {
    date: "2026-12-07",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Mescla de contatos de WhatsApp",
    description:
      "Em Comunicação → Contatos, administradores podem revisar dois cadastros, escolher qual será mantido e confirmar a mescla do histórico de conversas. A prévia mostra os atendimentos e as mensagens que serão movidos.",
  },
  {
    date: "2026-12-07",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Campanhas de e-mail e acompanhamento",
    description:
      "Em Comunicação → Email → Enviar → Campanha, administradores podem selecionar e excluir destinatários, revisar uma prévia e salvar a campanha. A opção Revisar envio de teste usa um único endereço. Em Comunicação → Email → Acompanhar, é possível iniciar a campanha e consultar o status de cada entrega. O envio de teste e o disparo da campanha dependem da configuração e da habilitação do SMTP.",
  },
  {
    date: "2026-12-07",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Envio individual de e-mail",
    description:
      "Em Comunicação → Email → Enviar, operadores com acesso ao módulo podem adicionar destinatários, cópia, cópia oculta e anexos, formatar a mensagem e revisar a prévia antes de confirmar. O envio exige uma conta SMTP ativa no CRM para o remetente configurado. Consulte o status em Comunicação → Email → Acompanhar.",
  },
  {
    date: "2026-12-07",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Regras de novo dígito na Telefonia web",
    description:
      "Em Configuração SIP → Telefonia web → Discagem e conexão automática, administradores podem definir por DDD quando acrescentar o nono dígito em ligações de saída. A tabela mostra as UFs de cada DDD. As regras passam a valer quando a empresa habilita a discagem compatível com o Delphi e o acréscimo do nono dígito na Telefonia web.",
  },
  {
    date: "2026-12-07",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Régua mensal e diária por operador e carteira",
    description:
      "Em Relatórios → Régua mensal e diária, administradores podem comparar metas e resultados do mês e por dia, ajustar o calendário de dias úteis e baixar o Excel com o mesmo recorte.",
  },
  {
    date: "2026-12-07",
    homologOnly: true,
    category: "melhoria",
    title: "Consulta e impressão da ordem de ligações",
    description:
      "Em Relatórios → Ordem prevista de ligações, operadores podem consultar e imprimir a própria fila de ligações. Administradores podem escolher a fila por operador.",
  },
  {
    date: "2026-12-07",
    homologOnly: true,
    category: "melhoria",
    title: "Filtros rápidos e exportação de clientes cadastrados",
    description:
      "Em Clientes → Clientes cadastrados, administradores podem salvar combinações de filtros e colunas para a equipe e exportar os resultados em CSV ou PDF com o recorte atual.",
  },
  {
    date: "2026-12-07",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Correções na Central de Novidades",
    description:
      "Em Novidades, administradores podem selecionar Correções ou buscar pelo nome de uma correção. A exibição depende da configuração da empresa.",
  },
  {
    date: "2026-12-07",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Editor de fluxos de mensagens",
    description:
      "Em Comunicação → Fluxos de mensagens, administradores podem montar regras de distribuição por setor, salvar um rascunho e simular o resultado. O fluxo vigente continua em uso até a ativação de uma revisão.",
  },
  {
    date: "2026-12-07",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Gerenciamento de canais oficiais pela Meta",
    description:
      "Em Comunicação → Meta, administradores podem selecionar um canal oficial e consultar os recursos liberados para ele. A empresa precisa ter uma conta própria do WhatsApp Business vinculada e conceder as permissões da Meta.",
  },
  {
    date: "2026-12-07",
    dateKind: "implementation",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Importação e atualização em lote no Mail List",
    description:
      "Em Ferramentas → Importar → Mail List, administradores podem importar mais de 500 registros por CSV. Para alterar cadastros existentes, escolha Atualizar clientes existentes e confira na prévia quais campos serão alterados por código CRM ou ERP.",
  },
  {
    date: "2026-12-04",
    homologOnly: true,
    category: "melhoria",
    title: "Registro de alterações no cadastro do cliente",
    description:
      "Na ficha ou no cadastro de um cliente, administradores podem clicar em Ver registro de alterações para consultar quem alterou os dados, quando a mudança foi feita e quais eram os valores antes e depois.",
  },
  {
    date: "2026-12-04",
    homologOnly: true,
    instances: ["infotec"],
    category: "melhoria",
    title: "Clientes sem ação na administração de clientes",
    description:
      "Em Clientes, abra a aba Clientes sem ação na página Administração. Administradores podem consultar clientes cujo último atendimento concluído tem um resultado sem ação associada, revisar a seleção e confirmar a inativação em lote.",
  },
  {
    date: "2026-12-03",
    category: "melhoria",
    title: "Urgência da conversa no Atendimento e na Monitoria",
    description:
      "No cabeçalho do Atendimento e na lista de conversas da Monitoria, o campo Urgência mostra a prioridade da conversa de WhatsApp. Quem tem permissão para atuar na conversa pode escolher entre Baixa, Normal, Alta, Muito alta e Urgente enquanto o atendimento estiver aberto.",
  },
  {
    date: "2026-12-03",
    homologOnly: true,
    category: "melhoria",
    title: "Cabeçalho das conversas de WhatsApp",
    description:
      "No Atendimento, o cabeçalho da conversa de WhatsApp deixa de exibir o status Em atendimento, o CPF/CNPJ e o ID interno do cliente. Veja os dados do cadastro em Consultar cliente ou na Ficha do cliente do modo Integrado.",
  },
  {
    date: "2026-12-03",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Encaminhamento ao receber nova mensagem no WhatsApp",
    description:
      "Em Cadastros → Parâmetros → WhatsApp, administradores podem escolher, no escopo Usuário, para onde vão os atendimentos abertos de um operador quando o cliente voltar a escrever. O destino pode ser a supervisão do setor, uma carteira ou um usuário. A conversa mantém seu histórico.",
  },
  {
    date: "2026-12-03",
    homologOnly: true,
    category: "melhoria",
    title: "Canal padrão no início das listas de WhatsApp",
    description:
      "Ao abrir o Atendimento, Bots de atendimento ou Canais, o canal padrão aparece no início da lista quando está disponível para o seu acesso.",
  },
  {
    date: "2026-12-03",
    homologOnly: true,
    category: "melhoria",
    title: "Aparência personalizada no CRM",
    description:
      "No menu Aparência, selecione o modo Personalizado para editar as cores de fundo, superfícies, bordas, destaques, mensagens e estados. Em Tipografia, escolha entre Plus Jakarta Sans, DM Sans, Geist, Source Sans 3 e Atkinson Hyperlegible Next. Você também pode ajustar a cor do texto e conferir a prévia antes de aplicar. As preferências ficam salvas neste navegador.",
  },
  {
    date: "2026-12-03",
    homologOnly: true,
    category: "correcao",
    title: "Reprodução de áudios convertidos no Atendimento",
    description:
      "Ao abrir um áudio convertido no Atendimento, o CRM usa o tamanho final do arquivo para carregar a gravação e permitir avançar na reprodução.",
  },
  {
    date: "2026-12-03",
    homologOnly: true,
    category: "correcao",
    title: "Acesso ao editor de bots de atendimento",
    description:
      "Em Comunicação → Bots de atendimento, administradores e supervisores com acesso delegado ao canal podem abrir o editor quando a base da empresa já está preparada. Corrigimos o aviso de preparação que bloqueava o acesso em algumas bases de homologação.",
  },
  {
    date: "2026-12-03",
    homologOnly: true,
    requiresActivation: true,
    category: "novidade",
    title: "Agente de IA nos bots de atendimento",
    description:
      "Em Comunicação → Bots de atendimento, administradores e supervisores com acesso delegado ao canal podem adicionar a etapa Acionar agente de IA e escolher um agente ativo pelo nome. A etapa encerra o bot e passa a conversa ao agente escolhido. Se ele não puder assumir, a conversa segue para a equipe de contingência do bot.",
  },
  {
    date: "2026-12-03",
    homologOnly: true,
    category: "melhoria",
    title: "Clientes e contatos sem conversa na Monitoria",
    description:
      "Em Monitoria → Conversas, administradores podem encontrar clientes e contatos mesmo sem histórico e iniciar o atendimento pela própria tela. Para clientes sem contato WhatsApp, confirme o vínculo do número antes de iniciar.",
  },
  {
    date: "2026-12-03",
    homologOnly: true,
    category: "melhoria",
    title: "Filtros de triagem na Monitoria de Conversas",
    description:
      "Em Monitoria → Conversas, administradores podem filtrar por setor, sem atendente ou espera crítica. A prévia mostra desde quando o cliente aguarda. A busca aceita código ERP e indica onde procura no texto.",
  },
  {
    date: "2026-12-03",
    homologOnly: true,
    category: "correcao",
    title: "Não lidas pela última mensagem na Monitoria",
    description:
      "Em Monitoria → Conversas, o indicador e o filtro de não lidas usam a última mensagem de cada atendimento WhatsApp. Se o atendente respondeu por último, a conversa sai desse recorte.",
  },
  {
    date: "2026-12-03",
    homologOnly: true,
    category: "melhoria",
    requiresActivation: true,
    title: "Atalho para agendamentos vencidos na Monitoria",
    description:
      "Em Monitoria → Agenda telefônica → Agendamentos, administradores podem clicar no total de vencidos para ver os compromissos em atraso com os filtros atuais. O atalho fica disponível onde a Monitoria de Telefonia está habilitada.",
  },
  {
    date: "2026-12-03",
    homologOnly: true,
    category: "melhoria",
    title: "Ícones de traço nítido no Atendimento e na Telefonia",
    description:
      "As ações da Área de Atendimento agora usam ícones de contorno com botões neutros. O azul identifica as ações de rotina, o verde destaca ações como enviar e atender, e o vermelho indica encerrar ou remover. Na Telefonia, o teclado numérico identifica o discador e o logotipo do WhatsApp identifica as chamadas do canal.",
  },
  {
    date: "2026-12-03",
    homologOnly: true,
    category: "melhoria",
    title: "Formatação do WhatsApp em listas e prévias",
    description:
      "A formatação do WhatsApp aparece também na fila do Atendimento, nos cartões da Monitoria, em históricos, relatórios e prévias de mensagens e modelos. Em telas de leitura, links abrem em nova aba. Nos resumos da fila, o clique continua abrindo a conversa.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Regras combinadas no Agente de IA",
    description:
      "Em IA → Agentes → Atuação, escolha Regras combinadas nos gatilhos do modo receptivo. Combine palavras ou frases, dias e horários, canais de entrada e setores do atendimento. Em cada regra, escolha se todas as condições devem ser atendidas ou se basta uma.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    category: "melhoria",
    title: "Ícones multicoloridos no Atendimento e na Telefonia",
    description:
      "Na Área de Atendimento, os novos ícones usam cores em partes do próprio desenho para distinguir ações como editar, agendar, transferir, enviar e finalizar. O mesmo desenho aparece na barra e no menu da conversa. Na Telefonia, os símbolos distinguem abrir o discador, ligar, atender, colocar em espera e desligar. A chamada pelo WhatsApp continua identificada pelo logotipo do canal.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    category: "melhoria",
    title: "Paletas de inspiração japonesa",
    description:
      "Em Aparência → Paleta, escolha entre Sakura, Índigo Aizome, Matcha, Vermelho Torii, Cobre Momiji e Celadon. As seis opções funcionam nos modos claro e escuro e podem ser combinadas com qualquer fundo de conversa.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    category: "melhoria",
    title: "Cores dos botões de ação na Telefonia",
    description:
      "Na Área de Atendimento, os botões da Telefonia usam verde para conectar o ramal, ligar, atender ou finalizar o atendimento, vermelho para recusar ou desligar, azul para abrir o discador, roxo para ajustar o áudio ou colocar em espera e verde-petróleo para transferir.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    category: "novidade",
    title: "Paleta Natal Vermelho",
    description:
      "Em Aparência → Paleta, escolha Natal Vermelho para usar uma segunda opção natalina, com vermelho predominante, detalhes verdes e uma decoração própria na tela inicial do Atendimento. O fundo da conversa tem seu próprio controle em Aparência.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    category: "melhoria",
    title: "Busca e filtros em Iniciar Conversa",
    description:
      "Em Atendimento → Iniciar Conversa, use o ícone de filtro à esquerda da lupa para abrir os filtros do CRM. A lupa executa a busca de contatos.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    category: "melhoria",
    title: "Fundos florais, japoneses e de natureza",
    description:
      "Em Aparência → Fundo da conversa, experimente Sakura, Monte Fuji, Jardim floral, Lavanda, Paisagem nevada, Rochedos, Campo verde e Outono. Use qualquer paleta e veja a prévia antes de aplicar.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    category: "melhoria",
    title: "Fundos de conversa no Atendimento",
    description:
      "Em Aparência, a seção Fundo da conversa está disponível com qualquer paleta. Escolha e veja na prévia as novas opções Montanhas, Papel, Grade e Ondas. A paleta Natal também ganhou uma faixa decorativa na barra superior e enfeites na tela inicial do Atendimento.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    category: "melhoria",
    title: "Editar contato em Iniciar Conversa",
    description:
      "Em Atendimento → Iniciar Conversa, quem tem acesso ao cadastro de contatos pode abrir a edição pelo ícone de lápis no cartão. Ao voltar para a lista, a busca e a seleção são mantidas.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    instances: ["infotec"],
    category: "melhoria",
    title: "Fotos dos contatos no Atendimento",
    description:
      "No piloto, a fila e o cabeçalho das conversas exibem a foto disponível dos contatos atendidos por canais não oficiais do WhatsApp. A foto pode aparecer após abrir a conversa. Quando ela não está disponível, a inicial do contato continua visível.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    category: "novidade",
    title: "Tema de Natal no CRM",
    description:
      "No menu Aparência da barra superior, escolha a paleta Natal e veja como ela fica nos modos claro e escuro. No Atendimento, personalize o fundo das conversas com a foto Luzes de Natal, as texturas Neve ou Xadrez ou a opção Sem textura.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    category: "melhoria",
    title: "Contatos do WhatsApp na ficha do cliente",
    description:
      "Na aba Contatos da ficha do cliente, quem tem permissão para gerenciar contatos do WhatsApp pode cadastrar um número, editar o nome e remover o vínculo. Ao remover o vínculo, o contato e seu histórico de conversas continuam no WhatsApp.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    category: "melhoria",
    title: "Ações da conversa e ligação pelo WhatsApp",
    description:
      "Na Área de Atendimento, o menu de três pontos da conversa reúne as ações que estão fora da barra, inclusive em telas estreitas. Quando disponível, o botão verde com o ícone do WhatsApp abre as chamadas do canal. O discador telefônico usa o ícone de telefone e tem identificação própria.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    category: "melhoria",
    title: "Cores dos botões de ação no Atendimento",
    description:
      "Na Área de Atendimento, as cores ajudam a reconhecer as ações na lista, na conversa aberta e no menu do celular. Consultar usa azul, editar e filtrar usam roxo, agendar usa rosa, transferir usa verde-petróleo e iniciar, enviar e finalizar usam verde.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    category: "correcao",
    title: "Cliente vinculado em Iniciar Conversa",
    description:
      "Em Atendimento → Iniciar Conversa, a busca volta a exibir o nome, o CPF ou CNPJ e o código ERP do cliente vinculado ao contato, quando cadastrados. Use o botão de detalhes para abrir a ficha do cliente.",
  },
  {
    date: "2026-12-02",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Exceções na distribuição entre operadores disponíveis",
    description:
      "Em Comunicação → Fluxos de mensagens, administradores podem escolher quais operadores ficam fora da etapa Distribuir entre disponíveis e definir um caminho próprio para a agenda pública na etapa Verificar fidelização. A configuração entra em vigor ao ativar a revisão do fluxo.",
  },
  {
    date: "2026-12-01",
    homologOnly: true,
    category: "melhoria",
    title: "Formatação nas mensagens do WhatsApp",
    description:
      "Em Atendimento e em Monitoria → Conversas, mensagens e legendas do WhatsApp exibem negrito, itálico, texto riscado, listas, citações, trechos de código e links clicáveis.",
  },
  {
    date: "2026-12-01",
    homologOnly: true,
    category: "melhoria",
    title: "Detalhes dos templates da Meta em uma janela",
    description:
      "Em Comunicação → Meta → Templates, administradores podem clicar no ícone de olho da coluna Ações para consultar o texto, as variáveis e o motivo de rejeição do template quando disponível.",
  },
  {
    date: "2026-12-01",
    homologOnly: true,
    category: "melhoria",
    title: "Feedback visual na Área de Atendimento",
    description:
      "Em Atendimento, rótulos coloridos distinguem WhatsApp, chat interno, grupo interno e agendamento. A conversa selecionada, as não lidas e as menções têm destaques próprios. Na conversa aberta, o estado do atendimento e os avisos de entrega ficam mais visíveis.",
  },
  {
    date: "2026-12-01",
    homologOnly: true,
    category: "melhoria",
    title: "Filtros de venda em Iniciar Conversa",
    description:
      "Em Atendimento → Iniciar Conversa, use Meus fidelizados para ver contatos vinculados a você. Com permissão de compras, combine esse filtro com Na recompra, Sem comprar há 90 dias ou Primeira venda.",
  },
  {
    date: "2026-12-01",
    homologOnly: true,
    category: "novidade",
    title: "Iniciar atendimento por carteira ou supervisão",
    description:
      "Em Atendimento → Iniciar Conversa, selecione um ou vários contatos para iniciar atendimentos no mesmo destino. Quem tem permissão para transferir também pode incluir atendimentos já em andamento. Escolha Para mim, uma carteira da qual participa ou, se for supervisor, a fila de supervisão do setor.",
  },
  {
    date: "2026-12-01",
    homologOnly: true,
    category: "melhoria",
    title: "Cores por tipo na Monitoria de Conversas",
    description:
      "Em Monitoria → Conversas, administradores podem distinguir atendimentos, conversas internas, grupos internos, agendamentos e finalizados pela faixa lateral e pelo rótulo colorido. Os alertas de espera aparecem junto ao tempo de espera do cliente.",
  },
  {
    date: "2026-12-01",
    homologOnly: true,
    category: "melhoria",
    title: "Filtros de conversas e janela Iniciar Conversa",
    description:
      "Em Atendimento, ajuste o tipo e a ordenação das conversas no painel compacto abaixo do botão Filtros e ordenação. Em Nova conversa com cliente, a busca se ajusta a telas menores, a ação de iniciar é um ícone e uma etiqueta colorida abaixo dos dados do contato identifica quem está atendendo.",
  },
  {
    date: "2026-11-30",
    category: "correcao",
    title: "Links para anexos grandes no WhatsApp oficial",
    description:
      "Nas conversas pelo canal oficial, arquivos acima do limite de mídia do WhatsApp voltam a ser enviados por link de download. O link aparece na conversa junto da legenda.",
  },
  {
    date: "2026-11-30",
    category: "melhoria",
    title: "Filtro de período no relatório de usuários ativos",
    description:
      "Em Relatórios → Usuários ativos, administradores de todas as empresas podem escolher as datas de início e fim e exportar o resultado em CSV. A tela abre com os últimos três meses.",
  },
  {
    date: "2026-11-30",
    homologOnly: true,
    category: "melhoria",
    title: "Colunas opcionais em Clientes cadastrados",
    description:
      "Quem tem acesso à lista de Clientes pode abrir Colunas e exibir grupo, segmento, origem, mídia, unidade, campanha vinculada e responsável pelo cliente. Essas colunas começam ocultas e exibem os nomes dos vínculos quando selecionadas.",
  },
  {
    date: "2026-11-30",
    homologOnly: true,
    requiresActivation: true,
    category: "melhoria",
    title: "Notificações de WhatsApp com o CRM fechado",
    description:
      "Em Preferências de notificações, ative o push neste aparelho para receber avisos de mensagens e conversas de WhatsApp atribuídas diretamente a você. Toque no aviso para abrir o atendimento. O recurso depende da habilitação no ambiente e da permissão do navegador.",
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
      "Em Monitoria → Agenda telefônica → Discagens, administradores podem consultar as chamadas feitas pelo discador do CRM, filtrar por período e escutar a gravação quando disponível.",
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

export function isPublished(entry: ChangelogEntry, isHomolog: boolean): boolean {
  return Boolean(entry.date) && (!entry.homologOnly || isHomolog);
}
