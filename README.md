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