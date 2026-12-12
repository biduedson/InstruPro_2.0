# InstruPro 4.0

Use o [plano de recuperação](PLANO_RECUPERACAO.md) para preservar o banco e validar esta branch. O [status](STATUS_IMPLEMENTACAO.md) é o ponto de partida de cada sessão.

- O plano original de 11 etapas foi recuperado do histórico em `PLANO_IMPLEMENTACAO_INSTRUPRO_4.0.md`, na raiz. O [fluxo de evolução](../FLUXO_DE_EVOLUCAO_DO_SOFTWARE.md) registra o que foi entregue e onde parar.
- O README descreve como rodar a aplicação. A [configuração de ambiente](CONFIGURACAO_AMBIENTE.md) descreve as variáveis e a diferença entre o banco novo e o recuperado.
- O [catálogo de dispositivos](../CATALOGO_DE_EQUIPAMENTOS_DEVICE_BRIDGE.md) e os guias [BLE](../PREPARACAO_BLE_DEVICE_BRIDGE.md) e [Modbus TCP/HART](../PREPARACAO_MODBUS_TCP_HART_DEVICE_BRIDGE.md) registram modelos, protocolos e limites da validação simulada.

## Ordem de trabalho

1. Preservar o disco do Docker em outro meio e recuperar um dump se o PostgreSQL abrir na cópia.
2. Subir a branch com banco e credenciais de homologação exclusivos. Validar as migrations, o login e as permissões por conta e unidade.
3. Verificar o fluxo de calibração, importações, exportações e simuladores no navegador. Registrar o ambiente e o resultado por cenário.
4. Retomar a Etapa 8, item 1 quando a base estiver validada. A transferência do instrumento com calibrações ou rascunhos antigos exige decisão explícita sobre o histórico vinculado.
5. Planejar a evolução visual depois de estabilizar os contratos das telas. O projeto já usa componentes shadcn/ui em Next.js, React, Tailwind e Lucide. O MCP oficial do shadcn/ui respondeu à consulta do registro. Começar por uma rota piloto com Sidebar, Table e Chart, definir os tokens de tema e migrar uma família de telas por vez. Preservar navegação, formulários, estados de erro, carregamento, foco, responsividade e permissões. Manter a tela de bancada no fluxo atual até a validação funcional.

## Documentação restante

| Assunto | Onde fica agora | Quando ganha arquivo próprio |
| --- | --- | --- |
| Plano de evolução e roadmap | Plano original e fluxo | Criar `PLANO_EVOLUCAO.md` e `ROADMAP.md` se o detalhamento por entrega precisar de navegação própria |
| Arquitetura, banco e segurança | README, schema Prisma, migrations e plano de recuperação | Criar `ARQUITETURA.md`, `BANCO_DE_DADOS.md` e `SEGURANCA.md` após homologar o banco e as permissões |
| Testes | Scripts e plano de recuperação | Consolidar resultados reproduzíveis em `CHECKLIST_TESTES.md` |
| Design e Device Bridge | Componentes existentes, catálogo e guias por protocolo | Criar `DESIGN_SYSTEM.md` na rota piloto e `DEVICE_BRIDGE.md` ao homologar o contrato com um agente local ou equipamento |
| Histórico e regras | Fluxo e `AGENTS.md` | Criar `CHANGELOG.md` na primeira versão recuperada e homologada |

Antes de trabalhar, conferir a branch, o último commit e o primeiro item pendente no status. Atualizar o status e o fluxo junto com a entrega. Separar commits por contexto, usar verbo no imperativo e registrar o que cada integração comprovou. Publicar cada entrega validada mediante autorização e manter chaves e dumps fora do Git.
