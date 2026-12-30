# Cadastros auxiliares CRM

Os cadastros auxiliares de Clientes incluem grupos, cargos de contatos, origens e marcas. Em Outros ficam as áreas telefônicas e as mídias. A manutenção de cidades do CRM anterior continua acessível em Campanhas → Ordenação → Localidades enquanto a empresa usa a ordenação anterior. A administração é restrita a ADMIN. A API aplica a mesma autorização.

O cadastro manual de estados foi desativado para todas as empresas. Favoritos de `/{instance}/crm-catalogs/states` mostram uma orientação sem consultar o catálogo. A API administrativa recusa leitura e gravação. A lista de UFs dos filtros de Clientes, Meus Agendamentos, Disparos e público das campanhas vem de `/api/instances/geo/states`. A busca aceita sigla ou nome sem acentos e envia a sigla para o filtro.

O formulário anterior de Cidades continua usando `/api/crm-catalogs/options/states` para escolher uma UF existente na empresa. As referências históricas ficam preservadas quando o campo permanece intacto. A ordenação anterior e a importação de prioridades ainda usam a tabela `uf`. Desativar o cadastro não migra prioridades nem altera o fuso dos clientes.

Edição e exclusão enviam o snapshot completo original. Conflito preserva o rascunho e exige recarregar o registro. Uma resposta com `outcome: UNKNOWN`, inclusive HTTP 409, bloqueia reenvio. O usuário deve conferir a lista antes de iniciar outra alteração. Nenhuma escrita é repetida automaticamente. Renovação da sessão durante uma escrita conserva esse bloqueio; mudança de tenant descarta o estado visual anterior e ignora respostas atrasadas.

O serviço verifica os vínculos antes da exclusão. Cidades com referências textuais têm proteção contra mudanças de nome e UF. Para alterar prioridades, use Campanhas → Ordenação.

Os contratos de `types/crm-catalogs.types.ts` no SDK local e em inpulse-libs excluem `states` das operações de manutenção. `getCrmCatalogStates` permanece disponível para a consulta de opções de Cidades.

Verificação local: `npx vitest run src/lib/crm-catalogs-form.test.ts src/lib/sdk-local/crm-catalogs-api.test.ts src/lib/ui-system/navigation.test.ts`, `npm run test:crm-catalogs:e2e`, `npx tsc --noEmit`, `npx next build --webpack`. O navegador isolado usa fixtures sem API remota; não equivale a uma sessão autenticada em homologação.
