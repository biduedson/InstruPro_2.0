# Status da recuperação

A versão do GitHub em `4373aad` continha a base Next.js, autenticação Supabase, instrumentos, calibrações, certificados, planejamento e relatórios. A branch `recovery/restore-instrupro` recupera do histórico o trabalho local até **Etapa 8, item 1 — Calibrações por unidade**.

| Área | Situação na versão recuperada |
| --- | --- |
| Instrumentos, planejamento, certificados, relatórios e autenticação | Presentes na base do GitHub. O histórico acrescenta cadastro ampliado, eventos, inventário por unidade, ajustes de interface e regras de acesso. |
| As Found/As Left, erros, tolerância e incerteza | Base presente no GitHub. Validações, procedimentos versionados, cálculos e rascunhos foram recuperados. |
| Padrões e rastreabilidade | Cadastro, revisões, certificados PDF de referência, invalidação e impactos recuperados. |
| Importação e exportação | Exportações existentes. Prévia e confirmação de lotes de instrumentos e medições recuperadas. |
| Device Bridge | Contrato, adaptadores, tela, revisão de leituras e seis bancadas simuladas recuperados. Captação serial do CPG2500 implementada no agente Windows, com CSV, pacote assinado e rollback testados com chave efêmera e porta emulada. Publicação oficial e validação física continuam pendentes. |
| Empresas, unidades e permissões | Papéis, convites, inventário, transferência de instrumento pessoal e execução manual por unidade recuperados. Transferência explícita de certificados históricos e rascunhos implementada. O autor pode retomar na unidade os rascunhos com referências, procedimentos, importações e leituras já vinculados. |
| Revisão e aprovação | Política opcional por unidade, fila de decisão independente e trilha de envio, revisão, aprovação e rejeição implementadas. A trilha em Auditoria registra alterações críticas, acessos a documentos e preparação de exportações, com leitura por escopo e retenção sem expurgo automático. |
| Não conformidades | Bloqueio, avaliação de impacto, tratamento, encerramento com reteste e análise de reincidência, deriva e reprovações implementados por unidade. |
| Planejamento por unidade | Calendário mensal, lista e filtros por criticidade, área, situação e variável. A exportação do calendário segue o período e os filtros da tela. |
| Ordens de serviço | Abertura, atribuição, execução, aprovação independente, anexos privados e vínculo ao certificado por unidade implementados. |
| Alertas de vencimento | Política por unidade, caixa interna, repetição, escalonamento e histórico implementados. Canal de e-mail opcional validado com provedor simulado. |
| Emissão de certificados | Sequência controlada, revisões preservadas, assinatura autenticada, auditoria e checagem SHA-256 implementadas. Consulta pública opcional por revisão e identificação de revisões substituídas implementadas. |
| Relatórios e exportações | Prévia única para PDF e Excel, filtros por escopo, vencimentos, conformidade, histórico, tendências, padrões utilizados e ordens de serviço. |
| QR Code e isolamento | QR autenticado para ficha, próxima calibração e histórico. Validação local com organizações e unidades distintas, transferência e revogação de acesso. |
| Integrações externas | API v1 de leitura por unidade para instrumentos, calibrações liberadas e ordens de serviço, com emissão, revogação, cota e registro de chamadas. |
| Calibração offline | Fila criptografada por conta e inventário, retomada no navegador e sincronização por operação com revalidação e tratamento de conflitos. A tela precisa ser aberta com conexão. |
| Piloto técnico e recuperação | Restauração, login, cadastro, calibração, revisão independente, certificado e anexo validados com dados sintéticos. Retorno de versão com gravação e reativação da versão atual verificados. Política de backup definida para desenvolvimento e homologação. Dados autorizados, equipamento físico, destino externo das cópias e aceite dos responsáveis permanecem pendentes. |
| Banco local de desenvolvimento | Recriado vazio após a limpeza geral autorizada do Docker WSL 2. O banco anterior foi descartado. |

A implementação foi registrada localmente em `3d20150`. Passaram build, TypeScript, validação do Prisma e 75 testes unitários. O lint terminou com dois avisos de variáveis não usadas. Numa instância PostgreSQL em memória (PGlite), foram aplicadas as 25 migrations e executados 23 cenários dos 22 scripts SQL, com dados sintéticos e em ordem de migração. A homologação com a pilha Supabase completa, o navegador e a bancada física segue no [plano de recuperação](PLANO_RECUPERACAO.md). O tema e os layouts novos entram em fase própria depois da homologação. A validação histórica registrada no [fluxo](../FLUXO_DE_EVOLUCAO_DO_SOFTWARE.md) pertence à sessão original.

Em 12/12/2026, a pilha Docker do InstruPro subiu com um PostgreSQL novo. As 25 migrations foram aplicadas, o catálogo está presente na imagem e a página de login respondeu. O cadastro de usuários e o teste de ponta a ponta no navegador continuam como próximos passos.
