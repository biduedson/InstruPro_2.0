# InstruPro 2.0

Nova base do sistema de gestão de instrumentos e calibrações, construída com
Next.js, TypeScript e Tailwind CSS.

## Requisitos

- Node.js 20.9 ou superior
- npm

## Desenvolvimento

```bash
npm install
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000) para visualizar a aplicação.

## Aplicação e banco com Docker

É necessário ter Docker Desktop em execução. O Supabase CLI gerencia os
containers locais de Postgres e autenticação; o Docker Compose deste projeto
inicia a aplicação Next.js e aplica a migração inicial.

No PowerShell, na raiz do repositório, rode:

```powershell
.\scripts\start-docker.ps1
```

O script cria `.env` a partir de `.env.example` apenas se o arquivo ainda não
existir, inicia o Supabase local, atualiza a chave pública local e executa
`docker compose up --build --detach`, deixando os containers em execução sem
prender o terminal. A aplicação fica em
[http://localhost:3000](http://localhost:3000); o Supabase Studio fica em
[http://localhost:55323](http://localhost:55323).

Para acompanhar os logs da aplicação:

```powershell
docker compose --env-file .env logs --follow app
```

Para encerrar os containers e preservar os dados locais:

```powershell
.\scripts\stop-docker.ps1
```

O script usa `supabase stop` sem `--no-backup`; essa opção removeria os volumes
de dados locais.

O login Google precisa de credenciais próprias. Preencha o Client ID e o Client
Secret somente no `.env` local; não os envie nem os versione. Até isso ser
configurado, a aplicação e o banco sobem, mas o login Google não completa o
OAuth.

No Google Cloud Console, cadastre `http://127.0.0.1:55321/auth/v1/callback`
como URI de redirecionamento autorizado. O retorno do Supabase para a aplicação
é `http://localhost:3000/auth/callback`.

## Verificações

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## Estrutura inicial

- `src/app/`: rotas e layout usando o App Router do Next.js
- `src/app/globals.css`: entrada global do Tailwind CSS

O login Google, a proteção de rotas e o shell do workspace estão implementados.
Os módulos de gestão serão adicionados nas próximas etapas.

## Prisma e banco de dados

O schema em `prisma/schema.prisma` representa as tabelas `profiles`,
`instruments` e `calibrations` do inicializador Docker
`screenshot-perfect/init-scripts/01-init.sql`. O projeto original também tem
migrações Drizzle, mas o Compose não as executa e elas diferem do inicializador.

A migração Prisma inicial instala as políticas RLS e o trigger de calibração do
SQL original. `scripts/start-docker.ps1` aplica essa migração somente ao
Supabase local iniciado pelo CLI.

```bash
npm run db:validate
npm run db:generate
```

`npm run db:pull` lê a estrutura do banco conectado e atualiza
`prisma/schema.prisma`; ele não aplica alterações ao banco. Revise o resultado
antes de manter essa saída. Não use `prisma migrate` nem `db push` contra o banco
hospedado existente: políticas RLS, triggers de calibração e outras regras SQL
não são representadas completamente no schema Prisma. A migração deste projeto
é destinada somente à instância local do Supabase CLI.

**Atenção à autorização:** Prisma não configura automaticamente o contexto JWT
usado por `auth.uid()` e pelas políticas RLS do Supabase. Não faça consultas com
uma conexão privilegiada até que a autenticação e o isolamento por usuário
estejam implementados no servidor.