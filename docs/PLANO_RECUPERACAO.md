# Recuperação do InstruPro 4.0

A recuperação parte do GitHub em `4373aad` e das edições registradas pelo Codex. O commit antigo `c81fbc8` serve como referência histórica. A branch `recovery/restore-instrupro` contém a reconstrução, com novos commits. O diário local foi reconstruído a partir dos fragmentos disponíveis.

## Banco

Em 12/12/2026, o responsável autorizou descartar os dados locais de desenvolvimento e limpar o Docker WSL 2. O ambiente agora usa um PostgreSQL novo. Os procedimentos de preservação e extração abaixo registram o plano original e servem de referência para uma futura recuperação.

- **Estrutura:** duas migrations da base e 23 recuperadas. O schema Prisma valida o modelo espelhado. A fonte de triggers, funções, políticas RLS e regras de migração é o SQL em `prisma/migrations`.
- **Dados:** o disco do Docker Desktop foi localizado e os registros antigos citam o volume `instrupro_20_db_data_v17`. A presença do disco comprova que existe uma fonte para investigação. A integridade das tabelas, usuários, anexos e calibrações ainda depende da abertura da cópia.
- **Preservação:** com o Docker fechado, copiar o VHDX para armazenamento separado com espaço acima do tamanho do arquivo. Registrar o SHA-256 da cópia e manter o original intacto. Na máquina de recuperação, o arquivo ocupa 47,3 GiB e o C: tinha 13,7 GiB livres na conferência. A cópia depende de armazenamento adicional. Abrir a cópia em ambiente isolado, verificar a versão do PostgreSQL e exportar dados, esquemas, histórico de migrations e papéis para um dump protegido.
- **Restauração:** importar o dump em outro ambiente e comparar contagens, vínculos, anexos e IDs do Auth. Se o dump for inviável, criar base vazia com as migrations recuperadas para testar a aplicação e registrar a situação dos dados históricos.
- O nome do volume principal está fixo em `compose.yaml`. Para homologar uma cópia com dados que precisam ser preservados, usar um override que configure volume e portas próprios e conferir a configuração efetiva antes de subir o Docker. Trocar somente o nome do projeto Compose mantém o volume antigo selecionado. O `.env` novo serve para uma base nova. Conferir a credencial histórica antes de conectar a uma cópia do banco anterior.

## Validação após preservar o disco

1. Aplicar as migrations em uma base isolada desde zero e verificar também a atualização de uma cópia dos dados recuperados.
2. Rodar os testes SQL de cadastro, permissões, calibração, RLS, vínculos históricos e anexos. Usar usuários de unidades diferentes para confirmar isolamento.
3. Percorrer cadastro, importação, calibração, decisão e certificado em navegador. Conferir os quatro estados de formulário, exportações, acessibilidade e telas pequenas.
4. Exercitar USB/Serial, BLE, HART e Modbus com os simuladores já identificados. Repetir em bancada física com modelo e firmware identificados para declarar compatibilidade.
5. Repetir lint, TypeScript, build e testes unitários. Registrar versão, conjunto de dados e resultados.

## Prevenção

Usar branch por entrega e commits por contexto. Publicar após a validação e conforme autorização. Usar GitHub Actions para lint, tipos, build, testes unitários e testes SQL em banco efêmero. Fazer backups criptografados do PostgreSQL fora do disco de trabalho, preservar segredos em cofre e testar a restauração. Registrar decisões duradouras junto da mudança e atualizar o [status](STATUS_IMPLEMENTACAO.md) com o próximo passo.
