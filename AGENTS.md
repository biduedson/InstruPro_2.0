# AGENTS.md

Regras para agentes de IA neste repositório. Em dúvida, **pergunte uma vez** antes de agir. Respostas curtas: sem recapitular, sem repetir código já escrito.

## Economia de tokens

- Não leia `node_modules/`, `.next/`, `dist/`, lockfiles nem arquivos gerados. Prefira `grep`/`glob` e leia só o trecho necessário (offset/limit).
- Não releia arquivo que acabou de editar nem liste pastas grandes.
- Next.js: leia só o guia da API que vai usar em `node_modules/next/dist/docs/`, nunca a pasta inteira.
- Ao fim da tarefa rode lint e `tsc --noEmit`; build só se mexeu em config/rotas ou se pedido. Mostre só as linhas de erro.

## Princípios

- Menor mudança possível; não reformate, renomeie ou mova o que não é da tarefa. Sem código morto (`console.log`, comentado, import não usado).
- Uma responsabilidade por arquivo, função e componente.
- Sem dependência nova sem necessidade; use o gerenciador do lockfile existente (nunca misture npm, yarn, pnpm, bun).
- Nunca commite segredos; variáveis novas entram no `.env.example`.

## Commits

- `<tipo>(<escopo>): <verbo imperativo> <descrição>`, em **inglês**, até 72 caracteres, minúsculas, sem ponto final. Escopo = contexto (`instrumentos`, `auth`, `ui`, `deps`).
- Tipos: feat, fix, refactor, perf, style, docs, test, build, ci, chore. Verbos: add, create, implement, fix, correct, update, remove, rename, move, extract, replace, simplify, optimize, configure, validate, handle.
- **Um commit = uma mudança lógica**, que compila e passa em lint/typecheck. Nunca misture contextos. Ordem típica: deps/config → tipos/schemas → componentes → página → testes.
- `git add <arquivos>`, nunca `git add .`. A nota do diário (abaixo) vai no mesmo commit.
- Sem `push`, `--amend`, `rebase` ou `force push` sem pedido. Proibido: `wip`, `fix`, `ajustes`, `updates`, `misc`.

## TypeScript

- `strict: true` sempre. **Sem `any`** (use tipos, genéricos ou `unknown` com narrowing); evite `as` e `!`.
- Tipos explícitos em funções exportadas, props e retornos públicos; inferência no resto.
- Uniões literais e `as const` em vez de `enum`; estados como uniões discriminadas; `import type` para tipos.
- **Valide dados externos** (formulários, APIs, query params, env) com **Zod** e derive o tipo com `z.infer`.
- Nomes: `PascalCase` (tipos, componentes), `camelCase` (variáveis, funções), `UPPER_SNAKE_CASE` (constantes globais), `kebab-case` (arquivos).
- Alias `@/`; **named exports** (`export default` só onde o Next exige); sem *barrel files* em pastas grandes.

## Next.js (App Router)

- Só `app/`; **Server Components por padrão**. `'use client'` apenas com estado, efeitos, eventos ou APIs do navegador, o mais baixo possível na árvore.
- Dados no servidor (Server Components, Route Handlers, Server Actions), não com `useEffect`.
- Server Actions: valide com Zod, verifique autenticação/autorização, trate erros.
- Segredos só no servidor; só `NEXT_PUBLIC_*` vai ao navegador.
- Por rota, quando fizer sentido: `loading.tsx`, `error.tsx`, `not-found.tsx`, `metadata`. Use `next/image`, `next/link`, `next/font`.
- Acessibilidade: HTML semântico, `label`, `alt`, foco visível. Estado: comece com `useState`/URL; global só se necessário.

## Estrutura

Cada componente fica **perto de quem o usa**:

- Uso geral: `src/components/` (`ui/`, `layout/`).
- Específico de uma página: `_components/` dentro da rota (o `_` tira do roteamento). Idem `_hooks/`, `_actions/`, `_types/`, `_lib/`. Ex.: `app/instrumentos/_components/instrument-table.tsx`.
- Usado em 2+ contextos? Mova para `src/components/` (commit `refactor` separado).
- Um componente por arquivo, até ~150 linhas, props tipadas (`type Props`). Procure se já existe antes de criar. Sem pastas `misc/`, `helpers/`, `utils/` dentro de rotas.

## Diário de construção

Arquivo `INSTRUCOES_CONSTRUCAO_DA_APLICACAO.md` (raiz), para o dono conseguir recriar o app do zero. Para gastar pouco:

- **Só acrescente no fim** do arquivo; nunca releia nem reescreva o arquivo inteiro.
- **Uma entrada curta por tarefa** (até ~12 linhas), em português simples: `### N — título`, **Por quê** (1 linha), **Comandos** (bloco, com a pasta), **Arquivos** (caminhos), **Config/env** (sem segredos), **Verificar** (1 linha), **Problema → solução** (erro exato, só se houve), **Commit**.
- **Não copie código** que já está no git: cite caminho e commit. Inclua trecho só para config ou comando não óbvio (até ~15 linhas).
- Mudou uma decisão? Nova entrada "Mudança: substitui #N"; não apague a antiga.
- Se eu pedir "gerar tutorial completo", compile a partir das entradas e do histórico do git.

## Antes de concluir

1. Lint e `tsc --noEmit`; corrija o que quebrou. 2. Diff só com o que foi pedido, sem sobras. 3. Entrada no diário. 4. Commits por contexto. 5. Resumo de 2 a 3 linhas com decisões ou pontos de atenção.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
