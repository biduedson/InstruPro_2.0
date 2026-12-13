# CalibSys

Base do sistema de gestão de instrumentos e calibrações, construída com
Next.js, TypeScript, Tailwind CSS e Supabase local.

## Recuperação do projeto

Consulte o [plano master](docs/PLANO_MASTER.md), o [status](docs/STATUS_IMPLEMENTACAO.md) e a [configuração do ambiente](docs/CONFIGURACAO_AMBIENTE.md). Se houver um banco histórico nesta máquina, preserve o disco do Docker e confira o [plano de recuperação](docs/PLANO_RECUPERACAO.md) antes de iniciar o Compose.

## Requisitos

- Node.js 20.9 ou superior e npm.
- Docker Desktop em execução.

## Aplicação e serviços com Docker Compose

O arquivo `compose.yaml` declara os serviços individualmente. No PowerShell,
na raiz do projeto, inicie tudo com:

```powershell
.\scripts\start-docker.ps1
```

Na primeira execução, o script cria `.env` se necessário e gera senhas e chaves
locais. Os valores ficam somente no `.env`, que é ignorado pelo Git. Em seguida,
o Compose constrói a aplicação, inicia o banco e os serviços Supabase, aplica a
migração Prisma e inicia o Next.js. As versões do Postgres, Auth e REST estão
alinhadas com a configuração self-hosted atual do Supabase.

| Serviço | Função | Acesso no computador |
| --- | --- | --- |
| `db` | PostgreSQL persistido no volume `db_data` (`instrupro_20_db_data_v17`) | `localhost:55322` |
| `auth` | Login e callback OAuth | interno pela API |
| `rest` | API REST do PostgreSQL | interno pela API |
| `meta` | Metadados usados pelo Studio | interno |
| `kong` | Gateway para Auth e REST | `http://localhost:8000` |
| `studio` | Painel administrativo do Supabase | `http://localhost:3001` |
| `migrate` | Aplica migrações Prisma ao iniciar | tarefa de execução única |
| `app` | Aplicação Next.js | `http://localhost:3000` |

Para conferir todos os containers:

```powershell
docker compose --env-file .env ps
```

Para acompanhar os logs de um serviço:

```powershell
docker compose --env-file .env logs --follow app
docker compose --env-file .env logs --follow db
```

Para parar os serviços sem apagar o banco:

```powershell
.\scripts\stop-docker.ps1
```

O script executa `docker compose down` sem a opção `-v`; o volume
`instrupro_20_db_data_v17` continua guardando os dados. Não execute
`docker compose down -v` se quiser preservá-los. A configuração é para
desenvolvimento local; o Caddy e o HTTPS do Compose original não são iniciados
aqui.

### Login Google

O serviço Auth aceita configuração de OAuth. A interface recuperada usa login por e-mail e senha. A ativação do Google depende de uma ação de login OAuth, da rota `/auth/callback` e de credenciais do Google Cloud. Consulte a [configuração de ambiente](docs/CONFIGURACAO_AMBIENTE.md).

## Desenvolvimento sem Docker

```powershell
npm install
npm run dev
```

Abra `http://localhost:3000`. Para desenvolvimento local com banco, inicie os
serviços Docker e use a URL de host `DATABASE_URL` do `.env`.

## Verificações

```powershell
npm run db:validate
npm run lint
npx tsc --noEmit
npm run build
```

## Device Bridge

O [manual do agente Windows](docs/DEVICE_BRIDGE.md) explica como instalar, testar, atualizar e capturar uma leitura serial do CPG2500.

## Piloto e recuperação

O [roteiro do piloto](docs/PILOTO_OPERACIONAL.md) descreve como reproduzir o ensaio de restauração e preparar o aceite operacional.

## Prisma e banco de dados

O schema Prisma representa `profiles`, `instruments` e `calibrations`. A
migração inicial instala as políticas RLS e o trigger de calibração. O serviço
`migrate` aplica as migrações ao banco local antes de liberar o serviço `app`.

`npm run db:pull` lê a estrutura do banco conectado e atualiza
`prisma/schema.prisma`; revise o resultado antes de mantê-lo. Não use
`prisma migrate` nem `db push` contra o banco hospedado existente: políticas
RLS, triggers de calibração e outras regras SQL não são completamente
representadas pelo schema Prisma.

Prisma não configura automaticamente o contexto JWT usado por `auth.uid()` e
pelas políticas RLS do Supabase. Não faça consultas com uma conexão privilegiada
até que a autenticação e o isolamento por usuário estejam implementados no
servidor.
