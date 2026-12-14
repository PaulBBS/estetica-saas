# Etapa 1 — Fundação, Clientes e Serviços: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Colocar no ar a base do estetica-saas (login, clínica, papéis, isolamento por clínica) com o cadastro de clientes e o catálogo de serviços e insumos, incluindo a ficha técnica e o custo e a margem de cada serviço.

**Architecture:** App Next.js (App Router) com Supabase (Auth + Postgres + RLS), no mesmo padrão do `stima`. Toda tabela de negócio tem `clinica_id`, e o isolamento entre clínicas e entre papéis é feito no banco por RLS, nunca só na tela. Regras de cálculo ficam em funções puras em `lib/`, testadas com `node:test` via `tsx`. As políticas RLS são testadas por um script que roda SQL contra um banco Supabase de **desenvolvimento** remoto (não há Docker na máquina, então não dá para usar Supabase local).

**Tech Stack:** Next.js 15.5, React 19.1, TypeScript 5.6, Tailwind 3.4, @supabase/ssr 0.5 + @supabase/supabase-js 2.50, postgres 3.4 (testes RLS), tsx 4.19 (testes), Node 22.x, Vercel.

**Spec:** `docs/superpowers/specs/2026-12-14-funcoes-primarias-design.md`

## Roteiro das etapas (cada uma terá seu plano)

1. **Esta:** fundação + clientes (ficha) + serviços, insumos, ficha técnica e custo/margem.
2. Agenda: grade de horários, agendamento, conflitos, status, WhatsApp e "realizado" (ainda sem efeitos colaterais).
3. Orçamento → pacote, contas a receber/pagar, caixa do dia e comissão (percentual/fixo por profissional e serviço, sobrepondo a comissão padrão do serviço; base rateada; liberação proporcional ao pago).
4. Prontuário: anamnese versionada, evolução, fotos privadas, termo assinado em PDF, log de acesso (depende da agenda para "clientes que atende").
5. Estoque (entradas, custo médio, baixa ajustável no "realizado", estorno pelo dono) + painel.

## Global Constraints

- Português do Brasil, moeda R$, fuso `America/Fortaleza`, datas `dd/mm/aaaa`.
- Toda tabela de negócio tem `clinica_id uuid not null references clinicas(id)` e RLS ligado; nenhuma tabela sem política.
- Papéis: `dono`, `recepcao`, `profissional`; um usuário pode ter mais de um (`papeis text[]`).
- Recepção e profissional **não veem custos, margem nem comissão** (garantido no banco).
- Usável no celular: telas de lista e formulário funcionam a partir de 360 px de largura.
- Dinheiro: `numeric(12,2)` no banco para preços e valores; custo unitário de insumo `numeric(12,4)`; quantidades `numeric(12,3)`. Em TS, calcular em reais e arredondar só no resultado final com `arredondar2`.
- Nomes de código, tabelas e colunas em português sem acento (`clientes`, `servicos`, `ficha_tecnica`).
- Node 22.x (`engines`), mesmas versões do `stima` listadas no Tech Stack.
- Segredos só em `.env.local` (fora do git); `.env.exemplo` com os nomes.

## Review Focus

1. **CPF com ou sem pontuação, ou repetido na mesma clínica:** normalizar para 11 dígitos, validar dígitos verificadores e recusar duplicado na mesma clínica com mensagem "Já existe cliente com este CPF" (em outra clínica é permitido). Testes: Task 3.
2. **Serviço com preço zero ou sem ficha técnica:** custo calcula normalmente; `margemPct` é `null` (tela mostra "—"), nunca `NaN`/`Infinity`. Teste: Task 5.
3. **Recepção ou profissional pedindo custos direto à API:** o banco devolve zero linhas de `servico_custos` e de `insumos`; não depende de a tela esconder. Teste RLS: Task 4.
4. **Usuário logado sem perfil em nenhuma clínica:** vai para `/sem-acesso` com explicação, sem erro 500. Teste: Task 2.
5. **Busca de cliente sem acento ou com celular mascarado:** "jose" acha "José", e "99 98888-7777" acha "(99) 98888-7777". Teste: Task 3.

---

### Task 1: Projeto Next.js, testes e formatação

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.mjs`, `tailwind.config.js`, `postcss.config.js`, `eslint.config.mjs`, `.gitignore`, `.env.exemplo`, `app/layout.tsx`, `app/globals.css`
- Create: `lib/format.ts`
- Test: `lib/format.test.ts`

**Interfaces:**
- Produces: `formatarMoeda(v: number): string`, `formatarData(iso: string): string`, `idade(nascimentoIso: string, hojeIso: string): number`, `arredondar2(v: number): number`, `hojeFortaleza(): string` (ISO `aaaa-mm-dd` no fuso America/Fortaleza).
- Script `npm run testes` = `tsx --test lib/**/*.test.ts`.

- [ ] **Step 1: Criar o projeto** com as dependências e versões do Tech Stack, `engines.node = "22.x"`, scripts `dev`, `build`, `start`, `testes`, `typecheck`, `lint`, `testar-rls` (`tsx scripts/testar-rls.ts`). `.gitignore` inclui `.env.local`, `.next`, `node_modules`. `.env.exemplo`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `DATABASE_URL_TESTE`. `app/layout.tsx` com `lang="pt-BR"`.

- [ ] **Step 2: Escrever o teste que falha**

```ts
// lib/format.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatarMoeda, formatarData, idade, arredondar2 } from './format';

test('moeda em R$', () => {
  assert.equal(formatarMoeda(1234.5).replace(/\s/g, ' '), 'R$ 1.234,50');
  assert.equal(formatarMoeda(0).replace(/\s/g, ' '), 'R$ 0,00');
});
test('data dd/mm/aaaa sem deslocar o dia por fuso', () => {
  assert.equal(formatarData('2026-03-01'), '01/03/2026');
});
test('idade considera se já fez aniversário', () => {
  assert.equal(idade('1990-12-15', '2026-12-14'), 35);
  assert.equal(idade('1990-12-14', '2026-12-14'), 36);
  assert.equal(idade('2000-02-29', '2026-02-28'), 25);
});
test('arredondar2 arredonda meio para cima', () => {
  assert.equal(arredondar2(0.125), 0.13);
  assert.equal(arredondar2(1.005), 1.01);
});
```

- [ ] **Step 3: Rodar e ver falhar** — `npm run testes` → FAIL (módulo `./format` não existe).

- [ ] **Step 4: Implementar `lib/format.ts`** — `Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'})`; `formatarData` faz split da string ISO (sem `new Date`, para não deslocar por fuso); `arredondar2` usa `Math.round((v + Number.EPSILON) * 100) / 100`; `hojeFortaleza` usa `Intl.DateTimeFormat('en-CA', {timeZone:'America/Fortaleza'})`.

- [ ] **Step 5: Rodar** — `npm run testes` → PASS; `npm run typecheck` e `npm run build` sem erros.

- [ ] **Step 6: Commit** — `git add -A && git commit -m "Projeto Next.js, testes e formatação"`

---

### Task 2: Banco base, papéis, login e "sem acesso"

**Pré-requisito manual (dono):** criar no Supabase o projeto **estetica-saas-dev** (região São Paulo) e preencher `.env.local` com URL, anon key e `DATABASE_URL_TESTE` (connection string do Postgres). O projeto de produção é criado na Task 6.

**Files:**
- Create: `supabase/migrations/20261215000000_base.sql`
- Create: `lib/supabase/servidor.ts`, `lib/supabase/navegador.ts`, `lib/papeis.ts`, `middleware.ts`
- Create: `app/entrar/page.tsx`, `app/sem-acesso/page.tsx`, `app/(app)/layout.tsx`, `app/(app)/page.tsx`
- Create: `scripts/testar-rls.ts`, `scripts/rls/base.ts`
- Test: `lib/papeis.test.ts`

**Interfaces:**
- Produces (SQL):
  - `clinicas(id uuid pk, nome text not null, aliquota_efetiva numeric(5,4) not null default 0, criado_em timestamptz default now())`
  - `perfis(usuario_id uuid references auth.users, clinica_id uuid references clinicas, nome text not null, papeis text[] not null check (papeis <@ array['dono','recepcao','profissional']) and cardinality(papeis) > 0, ativo bool default true, primary key (usuario_id, clinica_id))`
  - `minha_clinica() returns uuid` (security definer, stable): clínica do perfil ativo do `auth.uid()`; se tiver mais de uma, a primeira por `clinica_id` (seleção de clínica fica para quando houver mais de uma).
  - `tenho_papel(p text) returns bool` (security definer, stable).
  - RLS: `clinicas` select onde `id = minha_clinica()`, update só `tenho_papel('dono')`; `perfis` select da mesma clínica, insert/update/delete só dono.
- Produces (TS): `type Papel = 'dono'|'recepcao'|'profissional'`; `pode(papeis: Papel[], acao: 'ver_custos'|'editar_catalogo'|'editar_clientes'|'gerir_equipe'): boolean`; `obterSessao(): Promise<{ usuarioId: string; clinicaId: string; nome: string; papeis: Papel[] } | null>` em `lib/supabase/servidor.ts` (null = logado sem perfil ativo).
- Produces (teste RLS): `scripts/testar-rls.ts` conecta em `DATABASE_URL_TESTE`, cria em transação duas clínicas e usuários em `auth.users`, roda cada verificação com `set local role authenticated; select set_config('request.jwt.claims', '{"sub":"<uuid>"}', true)` e faz **rollback** ao final; imprime `OK`/`FALHOU` por verificação e sai com código 1 se alguma falhar. Cada arquivo em `scripts/rls/*.ts` exporta `verificacoes: { nome: string; rodar: (sql) => Promise<void> }[]`.

- [ ] **Step 1: Teste de `pode`**

```ts
// lib/papeis.test.ts
test('só o dono vê custos e gere a equipe', () => {
  assert.equal(pode(['dono'], 'ver_custos'), true);
  assert.equal(pode(['recepcao'], 'ver_custos'), false);
  assert.equal(pode(['profissional'], 'ver_custos'), false);
  assert.equal(pode(['profissional', 'dono'], 'gerir_equipe'), true);
});
test('recepção e dono editam clientes; profissional não', () => {
  assert.equal(pode(['recepcao'], 'editar_clientes'), true);
  assert.equal(pode(['profissional'], 'editar_clientes'), false);
});
test('só o dono edita o catálogo', () => {
  assert.equal(pode(['recepcao'], 'editar_catalogo'), false);
  assert.equal(pode(['dono'], 'editar_catalogo'), true);
});
```

- [ ] **Step 2: Rodar** `npm run testes` → FAIL; implementar `lib/papeis.ts`; rodar → PASS.

- [ ] **Step 3: Verificações RLS (`scripts/rls/base.ts`) que falham antes da migration**
  - usuário da clínica A não vê a clínica B (`select count(*) from clinicas` = 1);
  - recepção não consegue `update clinicas set aliquota_efetiva = 0.1` (0 linhas afetadas);
  - usuário sem perfil: `minha_clinica()` é `null` e `select count(*) from clinicas` = 0.

  Rodar `npm run testar-rls` → FALHOU (tabelas não existem).

- [ ] **Step 4: Escrever a migration** `20261215000000_base.sql` conforme Interfaces e aplicar no projeto dev (SQL editor ou `psql "$DATABASE_URL_TESTE" -f`).

- [ ] **Step 5: Rodar** `npm run testar-rls` → todas `OK`.

- [ ] **Step 6: Login e roteamento** — `middleware.ts` no padrão do `stima` (renova sessão; sem usuário → `/entrar`; livres `/entrar`, `/auth/`, `/sem-acesso`). `app/(app)/layout.tsx` chama `obterSessao()`: `null` → `redirect('/sem-acesso')`. `/sem-acesso` mostra "Seu usuário ainda não foi liberado em nenhuma clínica. Peça ao responsável pela clínica para te cadastrar." e botão Sair. `/entrar`: e-mail + senha (Supabase Auth). Menu do layout mostra só os itens que `pode()` libera.

- [ ] **Step 7: Verificar manualmente** — `npm run dev`; usuário sem perfil cai em `/sem-acesso` (Review Focus 4); usuário dono vê a página inicial com o nome da clínica.

- [ ] **Step 8: Commit** — `git commit -m "Banco base com clínicas, perfis e RLS; login e sem-acesso"`

---

### Task 3: Clientes

**Files:**
- Create: `lib/cpf.ts`, `lib/busca.ts`, `supabase/migrations/20261215000100_clientes.sql`, `scripts/rls/clientes.ts`
- Create: `app/(app)/clientes/page.tsx` (lista + busca), `app/(app)/clientes/novo/page.tsx`, `app/(app)/clientes/[id]/page.tsx`, `app/(app)/clientes/acoes.ts` (server actions), `components/clientes/FormCliente.tsx`
- Test: `lib/cpf.test.ts`, `lib/busca.test.ts`

**Interfaces:**
- Consumes: `obterSessao`, `pode`, `idade`, `hojeFortaleza`, `formatarData`.
- Produces (TS): `normalizarCpf(s: string): string` (só dígitos); `cpfValido(s: string): boolean`; `formatarCpf(s: string): string` (`000.000.000-00`); `normalizarBusca(s: string): string` (minúsculas, sem acento, sem pontuação, espaços colapsados); `soDigitos(s: string): string`.
- Produces (SQL): `clientes(id uuid pk, clinica_id, nome text not null, cpf char(11) null, rg text, nascimento date, sexo text check in ('F','M','O'), celular text, telefone text, endereco text, cidade text, uf char(2), busca text generated/trigger = normalizarBusca(nome)||' '||dígitos(celular)||' '||cpf, criado_em, atualizado_em)`; `unique (clinica_id, cpf)` (nulos permitidos); extensão `unaccent` para o campo `busca` (trigger com `lower(unaccent(...))` + `regexp_replace` só dígitos para celular). RLS: select para qualquer papel da clínica; insert/update para `dono` ou `recepcao`; delete só `dono`.
- Server actions: `salvarCliente(form: FormData): Promise<{ ok: true; id: string } | { ok: false; erro: string }>`.

- [ ] **Step 1: Testes que falham**

```ts
// lib/cpf.test.ts
test('normaliza e valida CPF com ou sem pontuação', () => {
  assert.equal(normalizarCpf('529.982.247-25'), '52998224725');
  assert.equal(cpfValido('529.982.247-25'), true);
  assert.equal(cpfValido('52998224725'), true);
  assert.equal(cpfValido('529.982.247-24'), false);
  assert.equal(cpfValido('111.111.111-11'), false);
  assert.equal(cpfValido('123'), false);
  assert.equal(formatarCpf('52998224725'), '529.982.247-25');
});
// lib/busca.test.ts
test('busca ignora acento, caixa e máscara', () => {
  assert.equal(normalizarBusca('José  da SILVA'), 'jose da silva');
  assert.equal(soDigitos('(99) 98888-7777'), '99988887777');
  assert.equal(soDigitos('99 98888-7777'), '99988887777');
});
```

- [ ] **Step 2: Rodar** → FAIL; implementar `lib/cpf.ts` e `lib/busca.ts`; rodar → PASS.

- [ ] **Step 3: Verificações RLS (`scripts/rls/clientes.ts`)** — clínica A não vê cliente da B; profissional não insere cliente; mesmo CPF em A duas vezes → erro de unicidade; mesmo CPF em A e em B → permitido; busca `where busca like '%jose%'` acha "José"; `like '%99988887777%'` acha celular `(99) 98888-7777` (Review Focus 5). Rodar → FALHOU.

- [ ] **Step 4: Migration** `20261215000100_clientes.sql`; aplicar no dev; `npm run testar-rls` → OK.

- [ ] **Step 5: Telas** — lista com campo de busca (aplica `normalizarBusca`/`soDigitos` ao termo e filtra por `busca ilike`), mostra nome, celular, idade; botão WhatsApp abre `https://wa.me/55<dígitos>`. Formulário com os campos da ficha; CPF opcional, mas se preenchido deve ser válido ("CPF inválido"); erro de unicidade vira "Já existe cliente com este CPF" (Review Focus 1). Botões de editar só aparecem para quem `pode(..., 'editar_clientes')`.

- [ ] **Step 6: Verificar no celular** (DevTools 360 px): cadastrar, buscar "jose", editar.

- [ ] **Step 7: Commit** — `git commit -m "Cadastro e busca de clientes"`

---

### Task 4: Catálogo — serviços, insumos e ficha técnica

**Files:**
- Create: `supabase/migrations/20261215000200_catalogo.sql`, `scripts/rls/catalogo.ts`
- Create: `app/(app)/servicos/page.tsx`, `app/(app)/servicos/[id]/page.tsx`, `app/(app)/servicos/acoes.ts`, `app/(app)/insumos/page.tsx`, `app/(app)/insumos/acoes.ts`, `components/servicos/FichaTecnica.tsx`

**Interfaces:**
- Consumes: `obterSessao`, `pode`, `formatarMoeda`.
- Produces (SQL):
  - `servicos(id, clinica_id, nome text not null, categoria text not null check in ('corporal','facial','injetavel','outro'), duracao_min int not null check > 0, preco numeric(12,2) not null check >= 0, sessoes_padrao int not null default 1 check > 0, ativo bool default true, unique (clinica_id, nome))` — visível a todos os papéis da clínica; escrita só dono.
  - `servico_custos(servico_id uuid pk references servicos on delete cascade, clinica_id, energia numeric(12,2) default 0, maquina numeric(12,2) default 0, comissao_tipo text check in ('percentual','fixo') default 'percentual', comissao_valor numeric(12,4) default 0)` — **todas** as operações só para dono.
  - `insumos(id, clinica_id, nome text not null, unidade text not null check in ('unid','ml','g','par','m','aplic'), custo_unitario numeric(12,4) not null default 0, estoque_minimo numeric(12,3) default 0, ativo bool default true, unique (clinica_id, nome))` — **todas** as operações só para dono nesta etapa (a baixa por profissional vem na Etapa 5).
  - `ficha_tecnica(servico_id references servicos on delete cascade, insumo_id references insumos on delete restrict, clinica_id, quantidade numeric(12,3) not null check > 0, primary key (servico_id, insumo_id))` — só dono.
  - Trigger: ao criar um serviço, cria a linha de `servico_custos` com zeros.
- Desativar (não apagar) insumo usado em ficha técnica: a tela oferece "Desativar"; apagar mostra "Este insumo está na ficha técnica de: <serviços>".

- [ ] **Step 1: Verificações RLS que falham (`scripts/rls/catalogo.ts`)**
  - recepção vê `servicos` (count > 0) mas **0 linhas** em `servico_custos`, `insumos`, `ficha_tecnica` (Review Focus 3);
  - profissional idem;
  - recepção não insere serviço;
  - dono de A não vê serviços de B;
  - apagar insumo presente em ficha técnica → erro de FK;
  - criar serviço gera linha em `servico_custos`.

  Rodar → FALHOU.

- [ ] **Step 2: Migration** e aplicar; `npm run testar-rls` → OK.

- [ ] **Step 3: Telas** — lista de serviços por categoria (nome, duração, preço, sessões); página do serviço com dados básicos e, **só para dono**, a ficha técnica (adicionar insumo + quantidade, remover) e os campos de energia, máquina e comissão padrão. Lista de insumos (só dono) com unidade, custo unitário e mínimo; mensagem de insumo em uso como em Interfaces.

- [ ] **Step 4: Verificar** — logado como recepção, abrir `/insumos` → redireciona para `/`; página do serviço não mostra ficha nem custos.

- [ ] **Step 5: Commit** — `git commit -m "Catálogo de serviços, insumos e ficha técnica"`

---

### Task 5: Custo e margem do serviço

**Files:**
- Create: `lib/custo-servico.ts`, `components/servicos/CustoMargem.tsx`
- Modify: `app/(app)/servicos/[id]/page.tsx` (mostra o quadro para o dono), `app/(app)/servicos/page.tsx` (coluna "Margem" para o dono)
- Test: `lib/custo-servico.test.ts`

**Interfaces:**
- Consumes: `arredondar2`; dados de `servicos`, `servico_custos`, `ficha_tecnica`+`insumos`, `clinicas.aliquota_efetiva`.
- Produces:

```ts
export type EntradaCusto = {
  preco: number;
  itens: { quantidade: number; custoUnitario: number }[];
  energia: number;
  maquina: number;
  comissao: { tipo: 'percentual' | 'fixo'; valor: number }; // percentual como fração: 0.3 = 30%
  aliquotaEfetiva: number; // fração: 0.06 = 6%
};
export type ResultadoCusto = {
  materiais: number; energia: number; maquina: number; comissao: number; impostos: number;
  total: number; margem: number; margemPct: number | null;
};
export function calcularCustoServico(e: EntradaCusto): ResultadoCusto;
```

  Regras: `materiais = Σ quantidade × custoUnitario`; `comissao = tipo === 'percentual' ? preco × valor : valor`; `impostos = preco × aliquotaEfetiva`; `total = soma`; `margem = preco − total`; `margemPct = preco > 0 ? margem / preco : null`. Cada parcela arredondada com `arredondar2` antes de somar; `margemPct` arredondado a 4 casas.

- [ ] **Step 1: Testes que falham**

```ts
test('calcula custo e margem como a planilha', () => {
  const r = calcularCustoServico({
    preco: 150,
    itens: [{ quantidade: 30, custoUnitario: 0.05 }, { quantidade: 2, custoUnitario: 1.2 }],
    energia: 3.5, maquina: 10,
    comissao: { tipo: 'percentual', valor: 0.3 },
    aliquotaEfetiva: 0.06,
  });
  assert.deepEqual(r, {
    materiais: 3.9, energia: 3.5, maquina: 10, comissao: 45, impostos: 9,
    total: 71.4, margem: 78.6, margemPct: 0.524,
  });
});
test('comissão fixa', () => {
  const r = calcularCustoServico({ preco: 100, itens: [], energia: 0, maquina: 0,
    comissao: { tipo: 'fixo', valor: 25 }, aliquotaEfetiva: 0 });
  assert.equal(r.comissao, 25);
  assert.equal(r.margem, 75);
});
test('preço zero e sem ficha técnica não gera NaN', () => {
  const r = calcularCustoServico({ preco: 0, itens: [], energia: 0, maquina: 0,
    comissao: { tipo: 'percentual', valor: 0.3 }, aliquotaEfetiva: 0.06 });
  assert.equal(r.total, 0);
  assert.equal(r.margemPct, null);
});
test('margem negativa aparece negativa', () => {
  const r = calcularCustoServico({ preco: 50, itens: [{ quantidade: 1, custoUnitario: 80 }],
    energia: 0, maquina: 0, comissao: { tipo: 'fixo', valor: 0 }, aliquotaEfetiva: 0 });
  assert.equal(r.margem, -30);
  assert.equal(r.margemPct, -0.6);
});
```

- [ ] **Step 2: Rodar** → FAIL; implementar; rodar → PASS.

- [ ] **Step 3: Tela** — quadro "Custo por aplicação": materiais, energia, máquina, comissão, impostos, total, preço, margem (R$ e %). `margemPct` null → "—"; margem negativa em vermelho. Alíquota efetiva editável pelo dono em `/configuracoes` (campo % que grava fração em `clinicas.aliquota_efetiva`).

- [ ] **Step 4: Verificar** — `npm run testes`, `npm run typecheck`, `npm run lint` sem erros.

- [ ] **Step 5: Commit** — `git commit -m "Custo e margem por serviço"`

---

### Task 6: Publicação e carga da clínica

**Pré-requisito manual (dono):** criar o projeto Supabase **estetica-saas** (produção, região São Paulo) e o projeto Vercel ligado ao repositório `PaulBBS/estetica-saas`, com as variáveis `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

**Files:**
- Create: `supabase/migrations/20261215000300_carga_anne.sql` (clínica "Anne Lenine Estética" e os serviços da planilha atual: detox corporal, drenagem linfática, massagem modeladora, criofrequência, ultracavitação, corrente aussie, body slim, radiofrequência, eletroterapia, endermoterapia, massagem relaxante, limpeza de pele profunda, clareamento de axilas, clareamento de virilha, mesoterapia, botox, peeling de diamante, reduti efficient, lipo de papada; preços e durações em branco = 0, para a dona preencher)
- Create: `README.md` (como rodar, testar e publicar)

- [ ] **Step 1:** aplicar todas as migrations no projeto de produção, na ordem.
- [ ] **Step 2:** criar o usuário da Anne no Supabase Auth e o perfil `papeis = {dono, profissional}` na clínica (SQL manual, **não** versionado, porque contém e-mail).
- [ ] **Step 3:** publicar na Vercel; abrir a URL, entrar como Anne, conferir clientes, serviços e custo.
- [ ] **Step 4:** `npm run testar-rls` contra o dev → todas OK.
- [ ] **Step 5: Commit** — `git commit -m "Carga inicial da clínica e instruções de publicação"`
