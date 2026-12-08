# estetica-saas

SaaS de gestão para clínicas de estética, vendido por assinatura a várias clínicas (nome provisório). Dono do produto: Paul Bruno, que não é programador: explique mudanças em português simples, pelo que a clínica vê.

## Stack (aprovada em 08/12/2026, tudo em plano gratuito por enquanto)

- `app/`: React + TypeScript + Vite + Tailwind, instalável como PWA (web, tablet e celular).
- `supabase/`: Postgres, Auth, Storage e Edge Functions. Migrations numeradas em `supabase/migrations/`.
- Hospedagem das telas: Cloudflare (o plano gratuito da Vercel não permite uso comercial).
- Gateway de pagamento: ainda não escolhido. Toda chamada de pagamento passa por uma camada própria em `pagamentos/`, para trocar de gateway sem mexer no resto.

## Regras que não se quebram

1. **Toda tabela de dados de clínica tem `clinica_id` e RLS ligada.** O isolamento é feito no banco, nunca só na tela.
2. **Toda tabela nova entra no teste de isolamento** (`tests/sql/`), provando que a clínica A não lê nem altera a clínica B.
3. **Nada que já foi usado é apagado:** inativar. Dinheiro em centavos; correção é estorno.
4. **Toda tabela de cadastro tem o gatilho `registrar_alteracao`** (histórico de quem mudou o quê).
5. **Chaves e senhas** (Supabase service role, Asaas, Meta, Focus) só em variáveis secretas do servidor. Nunca no `app/`.
6. Textos da tela em português do Brasil.

## Como testar

- Banco: `DATABASE_URL=postgresql://... scripts/test-db.sh` (Postgres limpo; roda migrations, dados de exemplo e testes).
- App: `cd app && npm run build`.
- O GitHub Actions roda os dois a cada pull request.

## Forma de trabalhar

Cada formulário do plano é um pull request: especificação → tabelas e RLS → telas → testes. A ordem é a do plano por formulários (P1 a P7 primeiro). As especificações estão listadas em `docs/specs/README.md`.
