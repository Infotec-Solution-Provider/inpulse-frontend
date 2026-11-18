---
id: INF-20261117-002
title: Padrão de frontend, identidade visual e UI/UX dos relatórios
service: inpulse-frontend
type: refactor
status: done
owner: codex
created_at: 2026-11-18
updated_at: 2026-11-18
related_paths:
  - inpulse-frontend/src/components/reports
  - inpulse-frontend/src/lib/reports
  - inpulse-frontend/src/lib/ui-system
source_docs:
  - planejamento/cross-service/INF-20261117-002-refatoracao-relatorios/quality-audit-20261118.md
  - inpulse-frontend/docs/visual-manual.md
---

# Padrão de frontend dos relatórios do in.pulse

A central, o acesso rápido, as páginas de relatório e os seus detalhes devem parecer parte do mesmo CRM. Cada página precisa ajudar a pessoa a localizar o relatório, escolher o recorte, entender o resultado e saber exatamente o que será exportado. Este padrão detalha o aceite de experiência e frontend da [auditoria de qualidade](quality-audit-20261118.md).

## 1. Identidade visual

**Fonte de verdade para Relatórios.** Adotar o sistema visual do CRM moderno em src/lib/ui-system. O manual anterior dá contexto às telas legadas. Quando suas classes e dimensões divergirem, Relatórios usa os tokens e os componentes do sistema moderno. A central e as páginas hoje combinam esses componentes com cores slate/índigo aplicadas localmente e diferentes larguras. A migração começa nos componentes compartilhados. [Tokens do CRM](C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/src/lib/ui-system/tokens.ts:2) · [Variações atuais no catálogo](C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/src/components/reports/ReportCatalog.tsx:28) · [Estrutura da página](C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/src/components/reports/ReportWorkflow.tsx:25)

| Elemento | Padrão de implementação | Como aprovar |
|---|---|---|
| Cor e superfície | Fundo, painéis, bordas, texto e estados vêm dos papéis semânticos --ip-* e do tema MUI. Violeta --ip-accent identifica ação primária, seleção e destaque de navegação. Aviso, erro e sucesso usam papéis próprios com rótulo ou ícone de apoio. Base neutra, bordas discretas e elevação concentrada em sobreposições. | Comparar os mesmos estados em claro e escuro. Estender as verificações de contraste dos tokens às séries de dados. Cards, filtros, tabelas, modal e popover adotam os mesmos papéis. Uma cor nova de dado entra na paleta compartilhada, com semântica e contraste documentados. |
| Tipografia | Inter carregada pelo sistema, com fallback existente. Título de página em 24 px semibold, seção em 18 px, corpo em 14 px, tabela em 13 px e metadados em 12 px como base antes do zoom. Usar um h1 por página e cabeçalhos na ordem do conteúdo. Números em coluna com alinhamento à direita e dígitos tabulares. Datas, moeda, unidades e precisão em pt-BR conforme o contrato do relatório. | Ler sem ferramenta de inspeção a hierarquia título, recorte, número e ação. Exercitar títulos longos, valores grandes e rótulos que quebram linha. Conferir centavos e precisão do dado quando aplicável. |
| Grade e densidade | Recuo de 16 px em área estreita e 24 px em área ampla. Espaço de 24 px entre seções, com 16 px internos em superfícies compactas e 24 px em painéis amplos. Raios de 8 px em controles e 12 px em painéis. Largura de conteúdo proposta de 1440 px, com até 1600 px quando a análise tabular exigir espaço e a necessidade for demonstrada. Usar a largura disponível no conteúdo, inclusive com menu expandido. | Alinhar título, filtros, resumo e resultados no mesmo eixo. Conferir 390, 768 e 1440 px, zoom e menu recolhido/expandido. Em tabela larga, a rolagem fica na tabela e a página inteira continua utilizável. |
| Controles e ícones | Altura base de 36 px com mouse e 44 px para controles primários ao toque, por padrão do produto. Ícones Lucide via UiIcon, com escalas do sistema. Um botão primário por etapa. Links navegam, botões executam e ações destrutivas têm rótulo e confirmação contextual, com foco inicial na opção segura quando forem irreversíveis. | Conferir foco visível, nome acessível para botão só com ícone, estado desabilitado com motivo perceptível e uso com toque. Uma tabela larga mantém ações encontráveis sem empurrar filtros ou paginação para fora da tela. |
| Gráficos e indicadores | Linha para série temporal, barras para comparação ou ranking e composição só quando houver total e categorias adequados. Rotular unidade, período, legenda e eventual Top N. A mesma série mantém cor e significado entre telas. Período anterior ganha distinção visual e textual, como tracejado e rótulo. Mudança de tipo preserva as séries ou explica a mudança de recorte. | O dado essencial é compreensível sem hover e sem depender apenas da cor. A tabela ou alternativa textual traz os mesmos valores, unidade e período. Validar casos sem dado, zero, séries longas, escopo de Top N e comparação. |

### Estrutura de referência

| Tipo de tela | Ordem dos elementos |
|---|---|
| Central | Título e busca → categorias → contagem e resultados. Cada card tem nome reconhecível, propósito em uma frase e tipo de saída que ajude a decidir. A busca do menu e a central compartilham catálogo, termos e permissões. |
| Relatório de análise | Breadcrumb e título → filtros → ação Gerar relatório → resumo aplicado → indicadores/gráfico quando úteis → tabela ou detalhe → exportação no resultado. Expor o propósito do relatório junto ao título. O gráfico entra quando ajuda a responder uma pergunta. |
| Posição atual | Título e contexto → ação para consultar → horário de referência → indicadores/tabela. A tela usa filtros compatíveis com a fonte e identifica a posição atual. |
| Arquivo assíncrono | Título → filtros e formato → Gerar arquivo → confirmação → histórico com situação e ação Baixar quando concluído. Exibir percentual apenas quando houver progresso medido. |
| Ferramenta de configuração | Título e destino → campos e prévia quando suportada → ação de salvar ou confirmar → feedback e retorno. Distinguir configuração, resultado e histórico pelo propósito, títulos e ações. |

## 2. Jornada e comportamento

| Critério | Requisito de UI/UX |
|---|---|
| Encontrar e voltar | O título Relatórios abre a central e a seta abre o acesso rápido. A busca ignora acentos, encontra nomes e sinônimos e anuncia quando não há correspondência. Ao voltar da página ou do detalhe, preservar busca/categoria, filtros e parte relevante da posição/foco na mesma sessão, quando aplicável. Um link direto usa a entrada padrão. Dados sensíveis e resultados permanecem fora da URL e das preferências persistidas. |
| Configurar o recorte | Mostrar período e filtros essenciais. Agrupar os complementares quando disputarem espaço. Rótulos permanecem visíveis e explicam o alcance de Todos, seleção vazia e dependências. Seletores extensos buscam por nome ou código, mantêm seleções ao paginar e oferecem recuperação após falha. Ao aplicar/limpar atalhos, alterar o rascunho. Validar antes de executar e levar o foco ao primeiro campo inválido. |
| Gerar e interpretar | Uma ação deliberada cria uma execução lógica. A tela identifica os filtros aplicados, o período e o horário relevante, separando horário da consulta de frescor da fonte. Manter o resultado anterior identificável durante atualização ou falha. Mudanças de filtro deixam o resultado anterior visível com aviso e mantêm a exportação bloqueada até reconciliar os filtros. Descartar erro de validação recupera o contexto anterior. Falha na fonte mantém sinalização e ação de tentar novamente. |
| Investigar | A busca na tabela altera o resultado já carregado ou consulta a busca paginada prevista no contrato. Informar o universo em que a busca opera. Ordenação estável ao mudar de página quando relevante, cabeçalhos semânticos, total correto e explicitação de Top N/cortes. Abrir detalhe mantém contexto da linha e do período. Fechar devolve o foco ao acionador. |
| Exportar e recuperar | A ação identifica o formato e o alcance, como todos os resultados do recorte, seleção ou nova geração. Expor se o arquivo vem da mesma execução ou de reconsulta permitida. Falha apresenta motivo útil e próximo passo. Em arquivos assíncronos, o estado é recuperado após recarga e falha de conexão. Exclusão pede confirmação com o arquivo identificado e só retira a linha após sucesso. |

### Estados obrigatórios conforme a superfície

| Estado | Comunicação e ação |
|---|---|
| Inicial e preenchimento | Dizer o que falta para gerar. Uma consulta concluída nunca fica implícita só pela presença dos filtros padrão. |
| Carregando filtros | Identificar o seletor que carrega. Quando falhar, preservar a seleção e indicar como tentar novamente. |
| Gerando | Indicar processamento no local do resultado, impedir geração duplicada e reservar espaço para evitar saltos. Oferecer cancelamento quando houver suporte ao contrato, diferenciando cancelar espera de cancelamento na origem. |
| Pronto ou zero medido | Mostrar recorte, unidades e resultado. Zero é um valor de uma consulta com dados válidos. |
| Sem dados ou sem correspondência | Diferenciar ausência no período de uma busca sem correspondência na tabela. Permitir ajustar o filtro que causou o estado. |
| Parcial, truncado ou desatualizado | Mostrar a fonte, o corte ou o horário que o usuário precisa conhecer. Diferenciar total disponível de total exibido. A ação de exportar explicita a política correspondente. |
| Erro de consulta ou falta de acesso | Mostrar texto persistente, com solução ou recuperação quando houver. Preservar filtros. Ajustar controles às permissões atuais. |
| Arquivo em fila, pronto ou falhou | Exibir situação, identificação e ação compatível. Resultados parciais são identificados e o download é autorizado novamente. |

Exemplos de mensagens para padronizar o vocabulário. **Nenhum registro no período selecionado.** **Filtros alterados. Gere novamente para atualizar o resultado.** **A consulta falhou. Tentar novamente.** Pode haver adaptação ao domínio usando os mesmos termos para a mesma ação em todo o módulo.

## 3. Qualidade técnica e acessibilidade

- **Composição.** Usar PilotDesignProvider e as fundações do CRM nas telas e sobreposições do módulo. Preferir CrmDialog em confirmações e edições que se encaixem no componente. Conferir se o portal conserva tema, ordem de camadas e foco. Reaproveitar o catálogo, o shell, os seletores e a execução comuns. Adaptadores de cada relatório traduzem filtros, formatos e erros sem duplicar a jornada comum. Variações de configuração ou execução assíncrona ficam no modelo de superfície correspondente.
- **Formatação robusta.** Distinguir data civil de instante e formatar no fuso indicado. Separar zero, campo ausente e valor inválido. Respostas com valores fora do contrato não derrubam a página. Adaptadores e formatadores compartilhados cobrem acentuação, números grandes, centavos e unidades em pt-BR.
- **Execução previsível.** Navegar, digitar e editar filtros não iniciam a consulta de negócio. Carregar opções é leitura independente. Capturar filtros ao executar, impedir duplo envio e ignorar respostas antigas. Cancelar requisições suportadas ao trocar de escopo. Aplicar o mesmo controle em detalhes, agenda, reconsulta automática e exportações.
- **Resiliência e desempenho.** Contar requisições, medir da ação ao resultado útil e reaproveitar metas da auditoria. Paginação local identifica o total carregado. Quando o volume exigir paginação real ou processamento em segundo plano, a interface mostra alcance, fila, progresso e recuperação compatíveis com a API. Manter os indicadores da interface em p75 LCP até 2,5 s, INP até 200 ms e CLS até 0,1, medidos por classe de dispositivo. [Core Web Vitals](https://web.dev/articles/vitals)
- **Acessibilidade.** WCAG 2.2 AA. Contraste mínimo de 4,5:1 para texto comum e 3:1 para texto grande e elementos visuais essenciais nos casos definidos. Conferir reflow equivalente a 320 CSS px, sequência de teclado, foco visível e desobstruído e anúncios de estado concisos. Combobox segue navegação por setas, Enter e Esc adequada ao tipo. Modal gerencia e devolve o foco ao fechar. Gestos de arraste têm alternativa acionável por clique e teclado. Respeitar preferência de movimento reduzido. [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [Combobox do W3C](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) · [Diálogo modal do W3C](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
- **Dados acessíveis e privacidade.** Usar cabeçalhos de tabela associados às células e rótulo de ordenação onde houver comando de ordenar. Garantir alternativa equivalente ao gráfico. Evitar conteúdo sensível nas mensagens de erro, na URL, na telemetria ou em filtros persistidos. O escopo da interface e o da API devem corresponder. [Tabelas do W3C](https://www.w3.org/WAI/tutorials/tables/) · [Gráficos do W3C](https://www.w3.org/WAI/tutorials/images/complex/)

## 4. Aceite de frontend por entrega

| Evidência | Critério de aprovação |
|---|---|
| Revisão visual | Regressões visuais com diferenças de captura revisadas nos temas claro e escuro, em 390, 768 e 1440 px para os modelos afetados. Incluir casos com dados, texto longo e estado crítico. A referência deve ser controlada por dados sintéticos, tema, viewport e fonte estáveis. Exigir revisão para atualizar a referência visual. Registrar exceção de identidade com intenção e captura. |
| Testes funcionais | Cobrir link direto, volta ao catálogo, filtros inválidos, erro de opções, requisição tardia fora de escopo, carregamento, resultado, vazio, parcial e exportação conforme o tipo de tela. Expressar o fluxo pelo que o usuário vê e pelas requisições esperadas. Checar foco e localização após fechar busca, drawer ou detalhe. |
| Acessibilidade e navegador | Varredura automatizada sem violações de nível grave nas jornadas avaliadas, complementada por teclado e leitor de tela. Checar reflow a 320 CSS px, 200% de texto e contraste de estados. Cobrir fluxos críticos em Chromium, Firefox e WebKit, um cenário móvel por toque e rede lenta. Registrar erros de interface, layout ou hidratação em vez de aceitar só uma resposta HTTP 200. |
| Usabilidade | Rodada moderada com perfis que consultam e exportam, incluindo pessoas pouco familiarizadas com a tela. A tarefa é encontrar um relatório, aplicar um recorte, identificar o significado de um número, baixar o arquivo correto ou recuperar um erro. Medir conclusão sem ajuda, erros de interpretação e tempo de descoberta para comparar antes/depois. Meta interna inicial de pelo menos 4 de 5 participantes concluindo cada tarefa crítica sem ajuda. O piloto é evidência de usabilidade e serve para corrigir impedimentos observados. [Testes moderados](https://www.gov.uk/service-manual/user-research/using-moderated-usability-testing) · [Benchmark de usabilidade](https://www.gov.uk/service-manual/measuring-success/usability-benchmarking-a-website-or-whole-service) |
| Evidência em homologação | Registrar rota, tenant, papel, dados sintéticos ou controlados, build, teste, resultado, exceção e responsável pelo aceite. Jornada confirmada no navegador complementa a conciliação e os demais critérios da auditoria. Revisão de contraste, leitores de tela, regressão visual e desempenho são grupos de prova, cada qual com seu resultado. |

## Onde aplicar primeiro

1. **Central, atalho e shell.** Firmar fundo, destaque, largura, tipografia, breadcrumb e retorno com contexto. O atalho recente, pesquisa e teclado já têm testes que devem continuar aprovados. [Catálogo](C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/src/components/reports/ReportCatalog.tsx:28) · [Atalho no menu](C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/tests/monitor/report-navigation.pw.ts:22)
2. **Filtros, tabela e gráfico comuns.** Introduzir os estados da jornada, o alcance de pesquisa e ordenação, a paleta de dados e a alternativa equivalente dos gráficos. Hoje a tabela comum pesquisa e pagina as linhas recebidas e gráficos de famílias diferentes declaram paletas próprias. [Tabela e gráficos](C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/src/components/reports/ReportResults.tsx:34) · [Filtro pesquisável](C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/src/components/reports/SearchableEntityFilter.tsx:27)
3. **Três referências de aceite.** Usar Vendas para análise com filtros e detalhe, Exportação de Conversas para fila e histórico e um relatório personalizado para resultado parcial e edição. São referências de comportamento e revisão visual condicionadas aos bloqueadores específicos já mapeados. Aplicar o padrão comum às demais rotas a partir dessas jornadas.
4. **Cobertura.** Os ensaios atuais cobrem central, atalho, alguns fluxos e verificações responsivas. A suite de relatórios usa Chromium e algumas capturas. Comparação visual automatizada, leitor de tela, cobertura dos outros navegadores e pesquisa com usuários ainda precisam ser demonstrados. [Configuração Playwright](C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/tests/reports.config.ts:1) · [Cenários visuais existentes](C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/tests/reports/flows.pw.ts:399)


## Itens já identificados na implementação

- **Identidade inconsistente.** O catálogo usa fundo em gradiente e o shell usa superfícies fixas sobre o tema semântico. As famílias de gráficos têm paletas separadas. Consolidar superfícies e papéis de séries nos componentes compartilhados, com revisão clara e escura.
- **Comportamento ao voltar e após erro.** A central guarda busca e categoria na URL, e o breadcrumb aponta para a entrada limpa. Restaurar a seleção após erro de validação deixa o bloqueio de exportação ativo na abstração atual. Tratar os dois fluxos com testes. [Volta à central](C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/src/components/reports/ReportWorkflow.tsx:33) · [Estado do formulário](C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/src/lib/reports/use-report-form.ts:34)
- **Ações que exigem tratamento acessível.** O histórico SQL carrega a consulta por um item clicável que precisa virar controle semântico. O editor de gráficos dos personalizados precisa de nome explícito para o seletor de tipo e de alternativa simples ao arraste. [Histórico SQL](<C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/src/app/(private)/[instance]/reports/report-generator/history-list-item.tsx:32>) · [Editor de gráficos](C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/src/components/reports/GeneratedReportRenderer.tsx:212)
- **Dados e falhas.** Validar datas externas antes de formatar nos personalizados, descartar respostas tardias de detalhe e agenda e preservar a linha de Métricas se a exclusão falhar. A interface precisa comunicar separadamente ausência, erro e atraso. [Formatador de personalizados](C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/src/components/reports/GeneratedReportRenderer.tsx:54) · [Agenda e detalhe](<C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/src/app/(private)/[instance]/reports/operators/operators-dashboard.tsx:640>) · [Lista de métricas](<C:/Workspace/wt/reports-refactor-20261117/inpulse-frontend/src/app/(private)/[instance]/reports/metrics/page.tsx:37>)
