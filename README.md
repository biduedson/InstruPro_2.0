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

## Verificações

```bash
npm run lint
npm run build
```

## Estrutura inicial

- `src/app/`: rotas e layout usando o App Router do Next.js
- `src/app/globals.css`: entrada global do Tailwind CSS

Os módulos de negócio, autenticação e integração com banco ainda serão
implementados nas próximas etapas.

## Prisma e banco de dados

O schema em `prisma/schema.prisma` representa as tabelas `profiles`,
`instruments` e `calibrations` do inicializador Docker
`screenshot-perfect/init-scripts/01-init.sql`. O projeto original também tem
migrações Drizzle, mas o Compose não as executa e elas diferem do inicializador.

Configure `DATABASE_URL` no arquivo local `.env`, usando uma conexão PostgreSQL
direta alcançável por esta aplicação. Use `.env.example` como referência e não
commite credenciais.

```bash
npm run db:validate
npm run db:generate
```

`npm run db:pull` lê a estrutura do banco conectado e atualiza
`prisma/schema.prisma`; ele não aplica alterações ao banco. Revise o resultado
antes de manter essa saída. Não use `prisma migrate` nem `db push` contra o banco
existente: políticas RLS, triggers de calibração e outras regras SQL não são
representadas completamente no schema Prisma.

**Atenção à autorização:** Prisma não configura automaticamente o contexto JWT
usado por `auth.uid()` e pelas políticas RLS do Supabase. Não faça consultas com
uma conexão privilegiada até que a autenticação e o isolamento por usuário
estejam implementados no servidor.