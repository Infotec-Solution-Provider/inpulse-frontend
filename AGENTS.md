# Política de Novidades do CRM

Cada entrega que muda o que alguém pode fazer, ver ou entender no CRM deve atualizar a Central de Novidades. Isso inclui recursos novos, mudanças de fluxo ou permissão, relatórios e configurações, e correções de comportamento percebidas pelo usuário. A regra vale também quando a implementação está em um serviço de backend.

A Central se destina aos usuários do CRM, incluindo administradores da própria empresa. Entregas exclusivas do painel administrativo interno do in.pulse (`admin-console`) ficam na documentação interna e no diário da entrega. Registre a dispensa de nota conforme esta política, inclusive quando a entrega interna estiver restrita à homologação ou a uma instância.

## Durante a entrega

1. Quem conduz a mudança avalia o impacto e é responsável pela nota. Em entregas com vários serviços, associe os commits ao mesmo registro em `planejamento/` e publique uma nota por mudança percebida. Agrupe ajustes da mesma funcionalidade.
2. Atualize o catálogo `src/app/(private)/[instance]/changelog/changelog-data.ts` na mesma entrega. Escreva em português para quem usa o CRM. O título identifica a função. A descrição diz onde encontrá-la, o que mudou e quem tem acesso. Use `novidade`, `melhoria` ou `correcao` e indique versão, perfil, canal ou ativação quando aplicável. Use `requiresActivation` para recursos que dependem de habilitação. Preserve a privacidade de clientes e operadores.
3. Use a data de disponibilização no ambiente e mantenha as entradas em ordem decrescente. Na primeira publicação restrita à homologação, marque `homologOnly: true`. Na promoção, atualize a **mesma entrada** com a data de produção, remova a marca e reposicione a nota. Confirme que a versão, as dependências e as permissões descritas estão disponíveis no destino. Entregas ainda locais ou pilotos exclusivos de uma empresa ficam no diário até haver disponibilidade adequada para o público da Central.
4. Quem revisa ou publica confere cada mudança relevante do pacote, inclusive a que veio de outro serviço. Registre no diário o título, os commits do serviço e do catálogo, o ambiente e a evidência. Se o deploy for manual, confira a nota no pacote efetivo e abra **Novidades** como administrador no ambiente publicado. Se a nota aguarda uma promoção, deixe a pendência vinculada à entrega.

## Conferência antes da integração

No frontend, execute `node scripts/check-novidades.mjs BASE HEAD` com os commits que delimitam a mudança. A verificação também roda nos pull requests para `develop` e `main`. A revisão editorial confere se a nota descreve a funcionalidade certa e se há outras entregas no mesmo pacote.

Testes, documentação, manutenção interna e refatorações que mantêm o comportamento dispensam nota. Quando houver alteração de código entregue ao usuário mas o efeito for interno, registre o motivo concreto no diário. No comando, use `--sem-impacto "motivo"`. No pull request, use uma linha com `Novidades dispensadas — motivo`. Para uma mudança relevante de backend, vincule o commit do catálogo e verifique o frontend que a acompanha.
