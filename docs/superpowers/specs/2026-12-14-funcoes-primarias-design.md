# estetica-saas — Funções primárias (design)

Data: 2026-12-14 · Status: aprovado em 2026-12-14

## 1. Intenção

Sistema de gestão para clínicas de estética. A referência real é a clínica **Anne Lenine Estética** (Imperatriz/MA), que hoje funciona com planilhas: tabela de procedimentos e preços, orçamento com parcelamento, termo de responsabilidade, levantamento de custo por procedimento e enquadramento no Simples Nacional (pasta `Trabalho/Anne Lenine Estética` no Drive).

O objetivo é trocar essas planilhas por um sistema único que cubra o dia a dia da clínica: agendar, atender, registrar, cobrar, controlar insumos e enxergar os números.

**Sucesso:** a clínica da Anne roda a operação inteira (agenda, atendimento, caixa) no sistema, sem voltar às planilhas, e o dono vê em uma tela quanto faturou, quanto a agenda está ocupada e quem parou de vir.

## 2. Escopo: as seis funções primárias

### 2.1 Agenda
- Agenda por **profissional** e por **sala/equipamento**, em visão de dia e de semana.
- O agendamento liga cliente, serviço (ou sessão de um pacote), profissional, sala, início e duração. A duração padrão vem do serviço.
- Impede conflito: o mesmo profissional ou a mesma sala não podem ter dois horários sobrepostos.
- Status: agendado → confirmado → realizado | faltou | cancelado.
- **Confirmação pelo WhatsApp:** na primeira versão, um botão abre o WhatsApp com a mensagem pronta (link `wa.me`). O envio automático fica para depois (ver §4).
- Faltas ficam registradas na ficha da cliente e contam no painel. **Falta ou cancelamento nunca desconta sessão do pacote** nem gera cobrança; a sessão volta para o saldo e é remarcada.
- Marcar como "realizado" dispara: baixa da sessão do pacote (2.3), baixa de insumos (2.5) e lançamento da comissão (2.4).

### 2.2 Clientes e prontuário
- Ficha com nome, CPF, RG, data de nascimento (idade calculada), sexo, celular/WhatsApp, telefone, endereço e cidade/UF, os mesmos campos dos "DADOS PESSOAIS" da planilha atual.
- **Anamnese:** um questionário por cliente, com histórico de versões e data de cada uma.
- **Registro de atendimento:** por sessão realizada, uma evolução em texto livre feita pelo profissional.
- **Fotos de antes e depois:** ligadas a um atendimento, guardadas em armazenamento privado e vistas somente dentro do sistema.
- **Termo de consentimento/responsabilidade:** modelo por serviço, gerado com os dados da cliente e aceito por assinatura na tela (desenho com o dedo ou o mouse), com data, hora e IP gravados. O termo assinado fica guardado em PDF.
- LGPD: o prontuário é dado sensível. Acesso por papel (§3), registro de quem visualizou e quem alterou, nada público.

### 2.3 Serviços e pacotes
- **Catálogo de serviços:** nome, categoria (corporal, facial, injetável...), duração, preço e quantidade padrão de sessões. Exemplos atuais: drenagem linfática, criofrequência, limpeza de pele profunda, botox, peeling de diamante etc.
- **Ficha técnica** do serviço: quais insumos e quanto de cada um são usados por aplicação (como o "Levantamento de custos" de hoje). Alimenta a baixa de estoque e o custo do serviço.
- **Custo e margem do serviço:** materiais (da ficha técnica) + energia + aluguel de máquina + comissão + impostos, comparados com o preço, para mostrar a margem. São os mesmos componentes da planilha atual.
- **Orçamento → Pacote:** o orçamento lista serviços × sessões × preço, aplica desconto e define a forma de pagamento (entrada, número de parcelas, intervalo e primeiro vencimento). Quando a cliente aprova, ele vira um **pacote** com saldo de sessões por serviço e gera as parcelas a receber (2.4).
- O saldo do pacote ("faltam X de Y sessões") aparece na agenda e na ficha da cliente.

### 2.4 Caixa e financeiro
- **Contas a receber:** parcelas geradas pelos pacotes e cobranças avulsas de atendimentos sem pacote. Formas: dinheiro, Pix, cartão de débito e cartão de crédito parcelado.
- **Caixa do dia:** recebimentos por forma de pagamento, com abertura e fechamento.
- **Contas a pagar:** fornecedor, categoria, vencimento, valor e situação (aberta/paga).
- **Comissão:** percentual ou valor fixo por profissional e por serviço. **Só é devida sobre o que a cliente efetivamente pagou.**
  - *Base de cada sessão* (decisão do Claude): valor do pacote depois do desconto, rateado entre os serviços proporcionalmente ao preço de tabela, ÷ sessões de cada serviço. Atendimento avulso: o valor cobrado.
  - *Liberação* (decisão do Claude): a comissão de uma sessão realizada é gerada como "a liberar" e vai sendo liberada na mesma proporção do que o pacote já recebeu. Exemplo: 40% do pacote pago → 40% da comissão das sessões realizadas liberada. Avulso: liberada quando a cobrança é paga.
  - Relatório do período mostra a comissão liberada (a pagar) e a comissão a liberar.
  - O mesmo valor por sessão alimenta o faturamento por serviço, o ticket médio e a margem no painel.
- Situação de cada parcela: em aberto, paga ou vencida.

### 2.5 Estoque de insumos
- Cadastro de insumos com unidade (unid., ml, par, m...), custo unitário e estoque mínimo.
- Entradas por compra (atualizam o custo médio).
- **Baixa automática** ao marcar um atendimento como realizado, conforme a ficha técnica do serviço.
- Ajuste manual com motivo (perda, vencimento, contagem).
- Alerta de estoque abaixo do mínimo.

### 2.6 Painel
- Período escolhido (padrão: mês atual), comparado ao período anterior.
- **Faturamento** (recebido e a receber), **ticket médio** por atendimento.
- **Ocupação da agenda:** horas agendadas ÷ horas disponíveis, por profissional.
- **Faltas:** quantidade e taxa.
- **Clientes sumidas:** sem atendimento há mais de N dias (padrão: 60) e sem horário marcado, em lista com botão de WhatsApp.
- Serviços que mais faturam e margem por serviço.
- Alertas: parcelas vencidas e insumos abaixo do mínimo.

## 3. Usuários e papéis

| Papel | Pode |
|---|---|
| **Dono(a)** | tudo, incluindo financeiro, comissões, custos e painel |
| **Recepção** | agenda, cadastro de clientes, orçamentos/pacotes, caixa do dia; não vê custos, margem nem comissão dos outros |
| **Profissional** | a própria agenda, prontuário **completo** (inclusive o registrado por colegas: anamnese, evolução, fotos, termo) das clientes que já atendeu ou que têm horário marcado com ela, e a própria comissão |

Um mesmo usuário pode acumular papéis (ver §9).

## 4. Fora do escopo agora (não-metas)
- Emissão de nota fiscal (NFS-e).
- Marketing: campanhas, disparo em massa, fidelidade.
- Aplicativo ou portal para a cliente, agendamento online pela cliente.
- Envio automático de WhatsApp pela API oficial; na v1 é link manual.
- Cobrança integrada (boleto/Pix automático, maquininha).
- Cálculo de impostos (Simples Nacional) e contabilidade. Entra só a alíquota efetiva informada à mão, para o custo do serviço.
- Venda de produtos no balcão (o CNAE de comércio de cosméticos existe, mas fica para depois).
- **Migração das planilhas:** o sistema começa só com o que for vendido a partir da implantação; os pacotes antigos terminam na planilha. O critério de sucesso (§1) vale para o que é novo.

## 5. Anti-metas (o que faria disso um fracasso, mesmo funcionando)
- Recepção levar mais tempo para marcar um horário do que no papel/WhatsApp. Marcar um horário deve levar menos de 30 segundos.
- Prontuário ou fotos acessíveis a quem não deveria (vazamento de dado sensível).
- Saldo de pacote ou estoque que não bate com a realidade. Se a baixa automática errar, a equipe deixa de confiar e volta à planilha.
- Precisar de computador: a agenda e o atendimento precisam funcionar bem no celular.

## 6. Restrições
- Português do Brasil, moeda R$, fuso America/Fortaleza (Imperatriz/MA), datas dd/mm/aaaa.
- LGPD: prontuário e fotos são dados sensíveis de saúde.
- Usável no celular (recepção e profissionais) e no computador (dono/financeiro).

## 7. Abordagens consideradas

| Abordagem | Prós | Contras |
|---|---|---|
| **A. Next.js + Supabase, mesma base do `stima`** *(escolhida)* | O dono já opera e publica nessa stack (Vercel, Supabase); auth, banco Postgres, storage privado e RLS prontos; reaproveita padrões dos outros projetos | É desenvolvimento sob medida, mais trabalho que no-code |
| B. Estender o `sistema-gestao` | Já tem financeiro e estoque | É voltado a outro negócio (agro/comercial); misturar domínios complica os dois |
| C. No-code (Bubble/Glide) | Primeira versão mais rápida | Limita regras como baixa automática, conflito de agenda e RLS; fica preso à plataforma; ruim para virar produto |

**Escolha:** A. *Decisão do Claude*, porque é a stack que o dono já usa em `stima`.

## 8. Decisões já tomadas
- Funções primárias = as seis da §2 (aprovado pelo dono em 2026-12-14).
- Fora do escopo = §4 (aprovado junto).
- Comissão só sobre o que a cliente pagou.
- Falta/cancelamento nunca desconta sessão.
- Sem migração: começa só com o novo.
- Profissional vê o prontuário completo das clientes que atende ou atendeu.

## 9. Decisões do Claude (podem ser corrigidas)
- **Pronto para várias clínicas, operando com uma:** toda tabela leva `clinica_id`, com isolamento por RLS, mas não há cadastro self-service de clínicas nem cobrança de assinatura. A primeira clínica é a da Anne. Assim, virar produto depois não exige refazer o banco.
- WhatsApp por link `wa.me` na v1.
- Assinatura do termo na tela, sem certificado digital.
- "Cliente sumida" = 60 dias sem atendimento e sem horário futuro (ajustável).
- **Horário de trabalho:** a clínica tem horário de funcionamento e cada profissional tem sua grade semanal (dias, horários e intervalos), com folgas e bloqueios pontuais. A agenda só oferece horários dentro dessa grade (o dono pode forçar um encaixe), e a ocupação do painel usa essa grade como horas disponíveis.
- **Baixa de insumos ajustável:** ao marcar "realizado", as quantidades da ficha técnica vêm preenchidas e o profissional pode alterá-las (ex.: unidades de toxina). Desfazer um "realizado" é só para o dono, e estorna junto a sessão do pacote, o estoque e a comissão, tudo registrado.
- **Um usuário pode ter mais de um papel** (ex.: a Anne é dono e profissional).
- **Energia e aluguel de máquina** entram no custo do serviço como valor por aplicação informado à mão no serviço, como na planilha atual, sem rateio automático.
- **Infraestrutura:** projeto Supabase próprio, separado do `stima`, e publicação na Vercel.

## 10. Deixado para quem for construir
- Modelo de dados detalhado, nomes de tabelas e telas.
- Componentes de UI e biblioteca de calendário.
- Formato do questionário de anamnese (pode ser um modelo editável por clínica).
- Ordem de entrega dos módulos (sugestão: 2.2 + 2.3 → 2.1 → 2.4 → 2.5 → 2.6).
