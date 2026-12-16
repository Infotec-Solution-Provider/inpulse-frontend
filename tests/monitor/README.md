# Monitoria de conversas e telefonia

Execute `npm run test:monitor:e2e` na raiz do frontend. O teste inicia um servidor
Vite em `127.0.0.1:4185`, renderiza os componentes reais e o estado real da monitoria,
e intercepta as APIs com dados fictícios. Não inicia os serviços ou consulta tenants.

Cobertura: aplicar/limpar filtros, persistência sem texto pesquisado, paginação,
resposta HTTP atrasada, isolamento por instância, atualização manual/socket e pausa,
reconexão/renovação de token sem acumular listeners, aba oculta, Retry-After,
finalização somente após confirmação, falha de transferência, fechamento de ação ao
trocar instância, permissão ADMIN, histórico sem leitura automática e layout responsivo.

As imagens em `test-results/monitor-*.png` mostram desktop, modo compacto escuro e
celular. Os componentes de mensagens e envio são substituídos no harness; este teste
não verifica envio real, mídia, MySQL, autenticação de produção ou entrega WhatsApp.

`telephony.pw.ts` cobre as três visualizações e suas preferências, todos os grupos de
filtros, múltipla escolha entre páginas, cancelamento, cidades homônimas e limpeza de
geografia dependente, dia/mês completo em America/Sao_Paulo, respostas atrasadas,
Retry-After, pausa, troca de aba/instância, remoção de chip sem aplicar outro rascunho
e detalhes somente leitura. As opções e resultados vêm de `telephony-fixtures.ts`.
O modal de detalhes do cliente é substituído por uma apresentação mínima: testa-se
o vínculo de cliente/permissão e o fechamento por escopo, não os históricos reais.
Não há chamada para iniciar/finalizar telefonia nem acesso ao Asterisk/CRM real.

As regras de negócio SQL da telefonia são exercitadas separadamente no
customers-service por `npm run test:telephony-monitor` (SQLite descartável em memória).
Esta suíte de navegador não substitui o smoke test e EXPLAIN no MySQL do destino.

`schedule-edit.pw.ts` cobre a edição individual de data/hora civil e operador da
agenda, incluindo valores legados ausentes, seleção elegível paginada, patch só
dos campos alterados, carteira preservada, conflito, erro de validação, duplo envio,
resposta perdida e reconciliação por recibo. `not_confirmed` mantém a edição
bloqueada: não prova rollback e nunca dispara novo PATCH automaticamente.
Um recibo durável `applied` confirma a operação mesmo sem detalhe de releitura.
Os códigos `SCHEDULE_EDIT_UNAVAILABLE` e `SCHEDULE_EDIT_NOT_COMMITTED` permitem
nova tentativa manual; outros 503 continuam inconclusivos.
Também cobre fechamento por tenant/usuário/modo, resposta atrasada, pausa de
auto-refresh e telas móvel/paisagem/escura, com imagens `test-results/schedule-edit-*.png`.
Os handlers de agendas são explícitos; uma mutation sem fixture responde 501 em
vez de cair no mock de consulta. Prioridade e validade aparecem indisponíveis,
sem campos graváveis até o contrato funcional ser confirmado.

Os testes de lógica executam via `npm run test:unit` (incluem a monitoria) e a
verificação de tipos via `npx tsc --noEmit --incremental false`.

O piloto também renderiza `MonitorShell`, `PilotDesignProvider` e o provider real
de preferências de tema. Next Link/Image/navegação são adaptados para navegação
local, sem servidor Next ou autenticação real. Notificações e cadastro do cliente
continuam simulados; o tema, o host de overlays, os menus e o foco são reais.

`ui-system.pw.ts` cobre claro/escuro/sistema, migração da preferência anterior,
persistência da lateral por usuário/tenant, dimensões240/64, menu mobile320px,
menus por teclado, retorno ao layout legado, tooltip sem recorte e foco/ARIA da
consulta lateral. Não é uma auditoria manual com leitor de tela.

As regressões de Conversas cobrem chips3+N, remoção independente do rascunho e
pausa durante filtros/menu de ações. As seleções da Telefonia usam subvisões no
mesmo painel ou editor, preservando um único diálogo e o foco ao retornar.

`density.pw.ts` usa nomes fictícios longos para conferir registros completos no
desktop e no celular, ações somente com ícone e alvos de toque, tooltips por mouse
e teclado, retorno de foco e preferências desktop ao ocultar alternadores no mobile.

`navigation-pages.pw.ts` verifica acesso direto, menu desktop e móvel, retorno pelo histórico, recarga e isolamento das consultas entre páginas. O endereço antigo restaura a última opção disponível.
