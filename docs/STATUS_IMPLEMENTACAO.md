# Status da recuperação

A versão do GitHub em `4373aad` continha a base Next.js, autenticação Supabase, instrumentos, calibrações, certificados, planejamento e relatórios. A branch `recovery/restore-instrupro` recupera do histórico o trabalho local até **Etapa 8, item 1 — Calibrações por unidade**.

| Área | Situação na versão recuperada |
| --- | --- |
| Instrumentos, planejamento, certificados, relatórios e autenticação | Presentes na base do GitHub. O histórico acrescenta cadastro ampliado, eventos, inventário por unidade, ajustes de interface e regras de acesso. |
| As Found/As Left, erros, tolerância e incerteza | Base presente no GitHub. Validações, procedimentos versionados, cálculos e rascunhos foram recuperados. |
| Padrões e rastreabilidade | Cadastro, revisões, certificados PDF de referência, invalidação e impactos recuperados. |
| Importação e exportação | Exportações existentes. Prévia e confirmação de lotes de instrumentos e medições recuperadas. |
| Device Bridge | Contrato, adaptadores, tela, revisão de leituras e seis bancadas simuladas recuperados. Validação USB/Serial, BLE, Modbus e HART em equipamento real permanece pendente. |
| Empresas, unidades e permissões | Papéis, convites, inventário, transferência de instrumento pessoal e execução manual por unidade recuperados. Histórico de calibrações e rascunhos vinculados continua como próximo bloco. |
| Ordens de serviço, não conformidades, QR Code, integrações externas | Abrangência prevista no plano. A homologação da reconstrução deve confirmar o estágio de cada fluxo antes de retomar essas entregas. |
| Dados de clientes e calibrações do banco antigo | Pendente de cópia do disco virtual, abertura e verificação do PostgreSQL. |

A implementação foi registrada localmente em `3d20150`. Passaram build, TypeScript, validação do Prisma e 75 testes unitários. O lint terminou com dois avisos de variáveis não usadas. Numa instância PostgreSQL em memória (PGlite), foram aplicadas as 25 migrations e executados 23 cenários dos 22 scripts SQL, com dados sintéticos e em ordem de migração. A homologação com a pilha Supabase completa, o navegador e a bancada física segue no [plano de recuperação](PLANO_RECUPERACAO.md). O tema e os layouts novos entram em fase própria depois da homologação. A validação histórica registrada no [fluxo](../FLUXO_DE_EVOLUCAO_DO_SOFTWARE.md) pertence à sessão original.
