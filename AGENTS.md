# AGENTS.md

Instruções para agentes de IA (Copilot, Claude, Cursor, Codex etc.) que trabalham neste repositório.
Siga estas regras à risca. Em caso de dúvida, **pergunte antes de agir**.

---

## 1. Princípios gerais

- Código limpo, previsível e fácil de alterar. **Nada bagunçado.**
- Faça a **menor mudança possível** que resolve o problema. Não reformate, renomeie ou mova arquivos sem relação com a tarefa.
- Uma responsabilidade por arquivo, por função e por componente.
- Não adicione dependências sem necessidade. Prefira o que o projeto já usa.
- Use o gerenciador de pacotes já existente (respeite o lockfile). Nunca misture npm, yarn, pnpm e bun.
- Nunca commite segredos (`.env`, chaves, tokens). Variáveis novas entram documentadas no `.env.example`.
- Sem código morto: nada de `console.log` esquecido, código comentado ou imports não usados.
- **Documente tudo** em `INSTRUCOES_CONSTRUCAO_DA_APLICACAO.md`, conforme a seção 6. Essa regra vale para toda tarefa.

---

## 2. Commits

### 2.1 Regras

- Padrão **Conventional Commits**: `<tipo>(<escopo>): <verbo no imperativo> <descrição>`
- Mensagem em **inglês**, com o verbo no **imperativo**, como se completasse a frase "If applied, this commit will…".
- **Escopo = contexto**: a feature, página ou área alterada (`instrumentos`, `auth`, `ui`, `config`, `deps`).
- Título com até **72 caracteres**, em minúsculas, **sem ponto final**.
- **Um commit = uma mudança lógica e completa.** Nunca misture contextos (feature + refactor + formatação no mesmo commit).
- Cada commit deve **compilar, passar no typecheck e no lint** isoladamente.
- Separe por natureza: dependências/config, tipos e schemas, componentes, páginas, testes.
- Use `git add <arquivos>` ou `git add -p`. **Nunca** `git add .` às cegas.
- Corpo da mensagem (opcional): explique o **porquê**, não o quê, quando a mudança não for óbvia.
- Faça o commit ao concluir cada unidade lógica de trabalho.
- A atualização do `INSTRUCOES_CONSTRUCAO_DA_APLICACAO.md` referente à mudança entra **no mesmo commit** dela (seção 6).
- **Não** faça `push`, `commit --amend`, `rebase` nem `force push` sem pedido explícito.
- Proibido mensagens vagas: `wip`, `fix`, `ajustes`, `updates`, `misc`, `changes`.

### 2.2 Tipos

| Tipo       | Uso                                                        |
| ---------- | ---------------------------------------------------------- |
| `feat`     | Nova funcionalidade                                        |
| `fix`      | Correção de bug                                            |
| `refactor` | Reestruturação sem mudar comportamento                     |
| `perf`     | Melhoria de desempenho                                     |
| `style`    | Formatação (espaços, ponto e vírgula), sem mudar lógica    |
| `docs`     | Documentação                                               |
| `test`     | Testes                                                     |
| `build`    | Build, dependências, scripts de empacotamento              |
| `ci`       | Pipelines (GitHub Actions etc.)                            |
| `chore`    | Tarefas de manutenção que não se encaixam nas anteriores   |

### 2.3 Verbos aprovados

`add`, `create`, `implement`, `fix`, `correct`, `update`, `upgrade`, `refactor`, `extract`, `move`, `rename`, `remove`, `replace`, `simplify`, `optimize`, `document`, `configure`, `validate`, `handle`.

### 2.4 Exemplos

Bons:

```
feat(instrumentos): add instrument table component
fix(calibracao): correct error calculation for ascending cycle
refactor(ui): extract button into shared components
chore(deps): add zod for schema validation
docs(readme): document environment variables
```

Ruins:

```
ajustes
fix
feat: várias mudanças na tela e no banco
Updated files.
```

### 2.5 Exemplo de separação

Tarefa: "criar a tela de instrumentos". Resultado esperado, em commits separados:

```
1. chore(deps): add zod
2. feat(instrumentos): add instrument types and schemas
3. feat(instrumentos): add instrument table component
4. feat(instrumentos): implement instruments page
5. refactor(ui): extract button into shared components
```

---

## 3. TypeScript

- `strict: true` sempre ligado. Não afrouxe o `tsconfig` para "fazer passar".
- **Proibido `any`.** Use tipos corretos, genéricos ou `unknown` com *type narrowing*.
- Evite `as` (type assertion) e o operador `!` (non-null). Trate o caso nulo de verdade.
- Prefira **inferência** em variáveis locais. Declare tipos explícitos em **funções exportadas, props e retornos públicos**.
- Use `type` para uniões e composição; use `interface` para formas de objeto que possam ser estendidas.
- Prefira **uniões literais** e `as const` a `enum`.
- Modele estados com **uniões discriminadas** (ex.: `{ status: 'loading' } | { status: 'ok'; data: T }`).
- Use `import type { ... }` para imports só de tipo.
- **Valide dados externos** (formulários, APIs, query params, variáveis de ambiente) com **Zod** e derive o tipo com `z.infer`.
- Funções pequenas, puras sempre que possível, com nomes que dizem o que fazem.
- Nomes: `PascalCase` para tipos e componentes, `camelCase` para variáveis e funções, `UPPER_SNAKE_CASE` para constantes globais, `kebab-case` para nomes de arquivos.
- Use o alias `@/` para imports absolutos. Evite `../../../`.
- **Named exports** por padrão. `export default` só onde o Next.js exige (`page.tsx`, `layout.tsx`, `loading.tsx` etc.).
- Evite *barrel files* (`index.ts` que reexporta tudo) em pastas grandes. Importe direto do arquivo.

---

## 4. Next.js (App Router)

- Use o **App Router** (`app/`). Não crie código novo em `pages/`.
- **Server Components por padrão.** Use `'use client'` apenas quando precisar de estado, efeitos, eventos ou APIs do navegador.
- Mantenha o `'use client'` o mais **baixo possível na árvore** (componentes pequenos), nunca em páginas inteiras sem necessidade.
- Busque dados no **servidor** (Server Components, Route Handlers ou Server Actions). Não use `useEffect` para buscar dados quando o servidor resolve.
- **Server Actions**: sempre valide a entrada com Zod, verifique autenticação/autorização e trate erros.
- Segredos **só no servidor**. Apenas variáveis com prefixo `NEXT_PUBLIC_` podem ir ao navegador, e nunca chaves secretas.
- Cada rota deve ter, quando fizer sentido: `loading.tsx`, `error.tsx` e `not-found.tsx`.
- Use `next/image`, `next/link` e `next/font`. Nada de `<img>` e `<a>` para navegação interna.
- Defina `metadata` (ou `generateMetadata`) por página.
- Use `dynamic()` / `React.lazy` para componentes pesados que não são necessários no primeiro carregamento.
- Acessibilidade: HTML semântico, `label` em inputs, `alt` em imagens, foco visível, navegação por teclado.
- Estado: comece pelo mais simples (`useState`, estado na URL). Só adicione biblioteca de estado global se houver necessidade comprovada.

---

## 5. Estrutura de pastas e componentes

**Regra de ouro:** nada de componentes misturados. Cada componente fica **perto de quem o usa**.

- Componente **de uso geral** (usado em várias páginas): `src/components/`.
- Componente **específico de uma página ou contexto**: dentro da pasta daquela rota, em `_components/`.
- O prefixo `_` faz o Next.js ignorar a pasta no roteamento.
- Se um componente específico passar a ser usado em **2 ou mais contextos**, **mova-o para `src/components/`** (commit separado, tipo `refactor`).
- Mesma lógica para o que é só daquela rota: `_hooks/`, `_actions/`, `_types/`, `_lib/`.

### Exemplo

```
src/
├── app/
│   ├── layout.tsx
│   ├── page.tsx
│   ├── instrumentos/
│   │   ├── page.tsx
│   │   ├── loading.tsx
│   │   ├── _components/            # só da página de instrumentos
│   │   │   ├── instrument-table.tsx
│   │   │   ├── instrument-filters.tsx
│   │   │   └── instrument-form.tsx
│   │   ├── _actions/
│   │   │   └── create-instrument.ts
│   │   ├── _types/
│   │   │   └── instrument.ts
│   │   └── [id]/
│   │       ├── page.tsx
│   │       └── _components/        # só da página de detalhe
│   │           └── calibration-table.tsx
│   └── clientes/
│       ├── page.tsx
│       └── _components/
├── components/                     # uso geral na aplicação
│   ├── ui/                         # botão, input, modal, badge, tabela base
│   └── layout/                     # header, sidebar, footer
├── hooks/                          # hooks reutilizáveis
├── lib/                            # utilitários, clientes (supabase, api), constantes
└── types/                          # tipos compartilhados entre contextos
```

### Regras de componentes

- **Um componente por arquivo**, com nome do arquivo em `kebab-case` e o componente em `PascalCase`.
- Mantenha componentes **pequenos** (referência: até ~150 linhas). Passou disso, divida.
- Props **sempre tipadas** (`type Props = { ... }`). Nada de `props: any`.
- Separe **apresentação** (JSX) de **lógica** (hooks, funções utilitárias) quando a lógica crescer.
- Não duplique componentes: antes de criar um novo, procure se já existe um em `src/components/`.
- Não crie pastas genéricas como `misc/`, `helpers/` ou `utils/` dentro de rotas. Dê nome pelo que a pasta contém.

---

## 6. Documentação da construção (OBRIGATÓRIO)

**Objetivo:** o dono do projeto deve conseguir **recriar a aplicação do zero, na mão**, apenas seguindo o arquivo `INSTRUCOES_CONSTRUCAO_DA_APLICACAO.md`, na raiz do repositório.

### 6.1 Regras

- **Tudo** que você fizer ou corrigir (criar, instalar, configurar, refatorar, consertar) deve ser registrado nesse arquivo **antes de dar a tarefa por concluída**. Sem exceção.
- Se o arquivo não existir, crie com a estrutura da seção 6.3.
- Escreva como **tutorial passo a passo**, em ordem cronológica e numerada. Seguindo do passo 1 ao último, a aplicação deve ser reconstruída.
- Idioma: **português do Brasil**, linguagem simples, explicando como para quem está aprendendo.
- **Nunca resuma.** Não escreva "instale as dependências": escreva o comando exato. Não escreva "configure o banco": mostre a configuração exata.
- **Nunca coloque segredos reais.** Use placeholders (`SUA_CHAVE_AQUI`) e documente as variáveis no `.env.example`.
- A entrada de documentação vai **no mesmo commit** da mudança que ela descreve.

### 6.2 O que cada passo deve conter

1. **Título:** o que foi feito.
2. **Por quê:** o motivo da decisão e, quando relevante, as alternativas descartadas.
3. **Comandos:** todos os comandos usados, em ordem, em bloco de código, informando **de qual pasta** rodar e **o que cada comando faz**.
4. **Arquivos:** caminho completo de cada arquivo criado ou alterado.
5. **Código:** o código **completo** (ou o trecho completo alterado), com comentários explicando o porquê. Não use `...` para omitir partes essenciais.
6. **Configuração:** variáveis de ambiente, arquivos de configuração e valores usados (sem segredos reais).
7. **Como verificar:** comando ou ação para confirmar que funcionou e qual resultado esperar.
8. **Problemas encontrados e solução:** a **mensagem de erro exata**, a causa e o que resolveu. Se não houve problema, omita esta parte.
9. **Commit:** a mensagem do commit relacionado.

### 6.3 Estrutura do arquivo

```markdown
# Instruções de Construção da Aplicação

## Visão geral
O que é o projeto e qual é o resultado final.

## Pré-requisitos
Versões de Node, ferramentas e contas necessárias.

## Passo a passo
### Passo 1 — Título
(conteúdo conforme a seção 6.2)

### Passo 2 — Título
...

## Problemas e soluções
Índice de todos os erros encontrados, com link para o passo onde foram resolvidos.

## Histórico de mudanças
Lista de alterações em decisões anteriores e o motivo.
```

### 6.4 Mudanças em algo já documentado

- **Não apague** passos antigos.
- Adicione um novo passo marcado como **"Mudança"**, explicando o que substitui e por quê.
- No passo antigo, acrescente a nota **"Substituído no Passo N"**.
- Registre a alteração em "Histórico de mudanças".

---

## 7. Antes de dar a tarefa por concluída

1. Rode o lint, o typecheck (`tsc --noEmit`) e o build do projeto. Corrija o que quebrou.
2. Revise o diff: só entra o que a tarefa pediu.
3. Confirme que não ficou nenhum `console.log`, código comentado, import não usado ou segredo.
4. Atualize o `INSTRUCOES_CONSTRUCAO_DA_APLICACAO.md` conforme a seção 6.
5. Faça os commits separados por contexto, conforme a seção 2.
6. Resuma ao final o que foi feito e aponte qualquer decisão ou ponto de atenção.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
