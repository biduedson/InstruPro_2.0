# AGENTS.md

Regras para agentes de IA neste repositório. Se houver dúvida, pergunte uma vez antes de agir. Responda em 2 a 3 linhas ao concluir, com decisões ou pontos de atenção, sem recapitular a tarefa nem repetir código.

## Escopo e leitura

- Faça a menor mudança possível. Preserve a formatação, os nomes e os caminhos fora do escopo. Mantenha uma responsabilidade por arquivo, função e componente. Remova `console.log`, código comentado e imports sem uso.
- Adicione dependências só quando necessário e use o gerenciador do lockfile existente. Mantenha segredos fora do Git e declare novas variáveis em `.env.example`, sem valores secretos.
- Prefira buscas por texto e padrão de arquivo e leia só o trecho necessário. Evite listar pastas grandes ou reler arquivos recém-editados. Pule `node_modules/`, `.next/`, `dist/`, lockfiles e arquivos gerados. Para trabalhar com uma API do Next.js, leia antes apenas o guia correspondente em `node_modules/next/dist/docs/` e siga os avisos de depreciação.

## Commits

- **Separe os commits por contexto. Cada commit deve conter uma única mudança lógica, compilar e passar no lint e na checagem de tipos.** Ordem típica de dependência: dependências e configuração → tipos e esquemas → componentes → página → testes.
- Use `<tipo>(<escopo>): <verbo no imperativo> <descrição>`. O escopo identifica o contexto, como `instrumentos`, `auth`, `ui` ou `deps`. Escreva em inglês, em minúsculas, com até 72 caracteres e sem ponto final.
- **Escolha um verbo no imperativo que descreva a ação real.** Use `add` para acrescentar, `fix` para corrigir, `remove` para remover ou `extract` para extrair. Exemplos: `fix(auth): validate expired sessions` e `refactor(ui): extract instrument filters`. Mensagens vagas como `wip`, `fix`, `ajustes`, `updates` e `misc` são proibidas.
- Use os tipos `feat`, `fix`, `refactor`, `perf`, `style`, `docs`, `test`, `build`, `ci` e `chore`. Inclua a entrada do diário no commit correspondente e adicione os arquivos explicitamente com `git add <arquivos>`, sem usar `git add .`. Push, amend, rebase e force push exigem pedido explícito.

## TypeScript

- Use `strict: true`, sem `any`. Prefira tipos, genéricos ou `unknown` com refinamento de tipo e evite `as` e `!`. Declare tipos em funções exportadas, props e retornos públicos. Use inferência no restante.
- Prefira uniões literais e `as const` a `enum`. Modele estados com uniões discriminadas e use `import type` para tipos. Valide formulários, APIs, parâmetros de URL e variáveis de ambiente com Zod e derive os tipos com `z.infer`.
- Use `PascalCase` em tipos e componentes, `camelCase` em variáveis e funções, `UPPER_SNAKE_CASE` em constantes globais e `kebab-case` em arquivos. Use o alias `@/` e exports nomeados. Reserve `export default` para exigências do Next.js e não use arquivos de reexportação em pastas grandes.

## Next.js e estrutura

- Use apenas o App Router (`app/`) e Server Components por padrão. Coloque `'use client'` o mais baixo possível, apenas onde houver estado, efeitos, eventos ou APIs do navegador.
- Busque dados em Server Components, Route Handlers ou Server Actions, sem usar `useEffect` para isso. Em Server Actions, valide entradas com Zod, verifique autenticação e autorização e trate erros. Mantenha segredos no servidor e exponha ao navegador apenas variáveis `NEXT_PUBLIC_*`.
- Use `loading.tsx`, `error.tsx`, `not-found.tsx` e `metadata` quando fizer sentido. Use `next/image`, `next/link` e `next/font`. Priorize HTML semântico, `label`, `alt` e foco visível. Comece com `useState` ou estado na URL e use estado global só quando necessário.
- Procure componentes existentes antes de criar. Use um componente por arquivo, até cerca de 150 linhas, com props tipadas (`type Props`). Coloque componentes locais em `_components/` na rota e use `_hooks/`, `_actions/`, `_types/` e `_lib/` da mesma forma. Não crie `misc/`, `helpers/` ou `utils/` nas rotas.
- Coloque componentes de uso geral em `src/components/` (`ui/`, `layout/`). Ao passar a usar um componente local em dois ou mais contextos, mova-o para lá em um commit separado de `refactor`.
- Siga os avisos de atualização do Next.js em `next dev` ou `next build` e respeite pedidos do usuário para manter a versão atual.

## Diário e conclusão

- Acrescente ao fim de `INSTRUCOES_CONSTRUCAO_DA_APLICACAO.md` uma entrada por tarefa, em português simples, com até cerca de 12 linhas. Use `### N — título`, **Por quê** (uma linha), **Comandos** (bloco com a pasta), **Arquivos** (caminhos), **Config/env** (sem segredos), **Verificar** (uma linha), **Problema → solução** (erro exato, se houve) e **Commit**.
- Preserve as entradas anteriores e evite reler o arquivo inteiro. Cite caminhos e commits em vez de copiar código versionado. Inclua trechos de até cerca de 15 linhas só para configurações ou comandos pouco óbvios. Se mudar uma decisão, acrescente uma entrada com `Mudança: substitui #N`. Quando for pedido um tutorial completo, use o diário e o histórico do Git.
- Divida a implementação em entregas pequenas e verificáveis. Em cada entrega, rode os testes dos fluxos afetados. Faça a homologação completa de ponta a ponta quando as mudanças estiverem integradas, antes de uma liberação ou quando a tarefa exigir essa cobertura.
- Antes de concluir, rode lint e `tsc --noEmit`, corrija as falhas introduzidas e mostre só as linhas de erro dos comandos. Rode build apenas se mexeu em configuração ou rotas, ou se for pedido. Confira o diff, a entrada do diário e a divisão dos commits por contexto.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
