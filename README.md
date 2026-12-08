# InstruPro 2.0

Base do sistema de gestão de instrumentos e calibrações, construída com
Next.js, TypeScript, Tailwind CSS e Supabase local.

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

Edite somente o `.env` local e configure:

- `GOOGLE_AUTH_ENABLED="true"`
- `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`
- `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`

No Google Cloud Console, cadastre
`http://localhost:8000/auth/v1/callback` como URI de redirecionamento autorizado.
O Supabase redireciona a sessão de volta para
`http://localhost:3000/auth/callback`. Reinicie os serviços após alterar as
credenciais:

```powershell
docker compose --env-file .env up --detach --force-recreate auth
```

Nunca compartilhe nem versione o `.env`.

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
