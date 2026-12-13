# Piloto operacional e recuperação do InstruPro

## Ensaio técnico

Com Docker Desktop em execução, rode na raiz do repositório:

```powershell
.\scripts\verify-pilot-recovery.ps1
```

O script cria dois PostgreSQL 17 descartáveis na imagem versionada do projeto. Aplica o SQL das migrations a uma base sintética, carrega dados de teste, gera um arquivo em formato customizado e apaga o contêiner de origem. Depois restaura em um banco vazio, compara contagens, hashes dos registros e dos anexos e a sequência de certificados. Em seguida, exercita permissões e escrita no banco restaurado. A autenticação do ensaio usa identidades SQL fictícias. O ensaio mede a recuperação do banco, com o arquivo já disponível no mesmo computador.

Em 13/12/2026, o ensaio aplicou 40 migrations, restaurou 11 identidades sintéticas, 8 calibrações, 3 revisões de certificado, 1 anexo, 29 eventos de auditoria e 2 recibos offline. A cópia de 413.372 bytes foi restaurada e conferida em 7,8 s. Passaram sete verificações pós-restauração. Entre elas, o operador recuperou o anexo original e uma conta externa à unidade teve o acesso bloqueado. Esse tempo mede o cenário local sintético, com o backup já disponível.

## Homologação no navegador e retorno da aplicação

A pilha descartável usou Docker Compose com volume próprio, PostgreSQL sem porta publicada e aplicação e gateway acessíveis apenas no loopback. O app e o banco de desenvolvimento foram conferidos antes e depois. Os contêineres, as imagens, o volume e as credenciais descartáveis da homologação foram removidos após o teste.

| Caso | Resultado |
| --- | --- |
| Cadastro e execução | O técnico cadastrou o instrumento pela interface e enviou 20 medições, em As Found e As Left, nos sentidos ascendente e descendente. |
| Separação de funções | O técnico não tinha ação de decisão sobre a própria execução. Um revisor e um aprovador distintos registraram as decisões. |
| Certificado e anexo | O aprovador assinou a revisão 1. O navegador abriu a revisão e mostrou as duas fases. Uma ordem com anexo fictício foi preparada por RPC. A conta da unidade recebeu o arquivo com os bytes esperados. A conta da outra unidade recebeu 404 no anexo e ficou sem a revisão do certificado. |
| Aplicação sobre o backup restaurado | A cópia foi restaurada em uma base vazia dentro da pilha isolada. A base recuperou cinco contas do Auth, 40 migrations do Prisma, a calibração, a edição assinada e o anexo. GoTrue e PostgREST passaram a usar a cópia. Um novo login abriu o certificado e o anexo. |
| Retorno de versão | O serviço da aplicação foi interrompido de propósito. O commit `89ddd36`, anterior ao modo offline, foi carregado sobre a base restaurada, com as 40 migrations nos seus lugares. A página de login voltou a responder em 5,2 s, com a imagem já disponível. Um novo login abriu o certificado e o anexo e gravou um instrumento e um rascunho. |
| Reativação da versão atual | A imagem de `e1d1bef` voltou a ler o instrumento e o rascunho criados durante o retorno de versão. A consulta SQL confirmou que ambos existem somente na base restaurada. |

O resultado cobre a combinação de versões testada com dados fictícios. O tempo de 5,2 s mede a retomada do endereço de login nesse cenário local. O aceite com dados autorizados, equipamento físico e prazos de retenção continua pendente.

## Backup e retorno à operação

1. **Inventariar o ponto de recuperação.** Registre data UTC, commit e imagem do app, versão do PostgreSQL, última migration e versão do agente. Preserve a imagem anterior e a configuração em cofre. Inclua políticas e funções SQL, dados do Auth, papéis necessários, configuração local, chaves de assinatura e referências de integrações no plano.
2. **Gerar e guardar a cópia.** No Supabase hospedado, use os backups ou PITR do ambiente e valide o procedimento de exportação suportado. No Docker próprio, use `pg_dump -Fc` para a base completa e preserve os papéis próprios separadamente. Transfira o arquivo binário sem conversão para texto, registre SHA-256 e mantenha a cópia criptografada fora do disco de trabalho. Controle acesso, teste a leitura e mantenha as chaves no cofre. [PostgreSQL pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) · [Papéis com pg_dumpall](https://www.postgresql.org/docs/17/app-pg-dumpall.html) · [Backups Supabase](https://supabase.com/docs/guides/platform/backups)
3. **Conferir arquivos.** As ordens de serviço e os PDFs de referência atuais guardam conteúdo binário no banco. Se o ambiente usar buckets do Supabase Storage, copie também os objetos e preserve o inventário de caminhos, tamanhos e hashes. Compare os objetos com os metadados da restauração. Cópias offline ainda pendentes ficam no navegador do operador. [Objetos do Storage e metadados](https://supabase.com/docs/guides/storage/management/download-objects)
4. **Restaurar em instância separada.** Use versão compatível, papéis e extensões requeridos, e preferencialmente o mesmo serviço de Auth. Para arquivo customizado do PostgreSQL, rode `pg_restore --exit-on-error --single-transaction` em banco vazio, depois verifique a tabela de migrations, login, RLS, anexos, auditoria, assinaturas de certificados e uma nova gravação de teste. Mantenha e-mail e integrações externas desativados durante o ensaio. [PostgreSQL pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)
5. **Escolher o retorno.** Se só a versão do app falhou e o esquema for compatível, restaure a imagem anterior com a mesma base. Se houve perda de dados ou incompatibilidade, preserve a base afetada, suspenda a escrita, restaure outra instância e compare lançamentos posteriores ao backup antes da troca. Registre quem autoriza a troca e o plano de reconciliação. Para o agente, siga o rollback do gerenciador. [Manual do agente](DEVICE_BRIDGE.md)

## Política de backup e retenção para desenvolvimento e homologação

| Item | Regra |
| --- | --- |
| Frequência | Uma cópia diária quando houver lançamentos a preservar e uma cópia antes de cada migration ou troca de versão. A pessoa responsável pelo ambiente executa a rotina e registra seu resultado. |
| Retenção de cópias | Manter as 7 cópias diárias e as 4 semanais mais recentes, criptografadas, em armazenamento separado do disco de trabalho. Preservar a cópia pré-mudança até o aceite da entrega. Só descartar cópias antigas depois de confirmar que há uma substituta verificável. |
| Metas iniciais | RPO de até 24 horas, medido pelo intervalo entre a última cópia válida e a falha. RTO de até 2 horas, medido desde a declaração do incidente até a validação de login, consulta e gravação. São metas para homologação. |
| Verificação | Conferir a integridade e registrar data, versão, tamanho e local após cada cópia. Restaurar em ambiente isolado uma vez por mês e antes de uma liberação. Registrar resultado, tempo de recuperação e quem fez a conferência. |
| Certificados, trilha e anexos | Preservar integralmente nesta fase. O responsável técnico define o prazo aplicável com base no procedimento, contrato e norma antes de autorizar descarte. |
| Leituras e rascunhos offline | Preservar a evidência normalizada conforme o fluxo. O operador sincroniza ou descarta explicitamente as cópias locais pendentes. Metrologia define se é necessário preservar dados brutos e por quanto tempo. |

A rotina começa manualmente. Para automatizá-la, o responsável configura e valida o destino externo, o acesso ao cofre e o registro das falhas. Antes de operar com dados reais, os responsáveis por operação e metrologia confirmam as metas e a retenção. O ensaio local com dados fictícios fornece um procedimento de teste para essas metas.

## Liberação do piloto real

- Indique o responsável técnico, o operador e alguém de qualidade ou operação. Autorize os dados da amostra e os equipamentos, registrando modelo, firmware, driver e padrões utilizados.
- Em homologação, rode cadastro e QR, calibrações As Found e As Left, revisão independente, certificado revisado, ordem com anexo, vencimentos e exportações. Confira o acesso com contas de duas unidades. Reproduza uma queda de rede e valide a retomada offline. Faça a captura no equipamento disponível e compare o valor e a unidade com o visor conforme o critério do laboratório.
- Registre evidências, falhas, perdas simuladas, tempo de retomada e aceite. Valide o login e uma operação completa na instância recuperada antes de trocar a URL de trabalho.
- Revise com metrologia a ISO/IEC 17025:2017 para atividades de laboratório e a ISO 10012:2026 para gestão de medições, além das exigências contratuais, internas e do setor. A aplicação apoia o fluxo. O aceite técnico e a acreditação seguem seus próprios processos. [ISO/IEC 17025](https://www.iso.org/standard/66912.html) · [ISO 10012](https://www.iso.org/standard/10012)
