# Especificações

Documentos de produto que guiam o código. Os links abrem na conta do Paul.

| Documento | O que define |
|---|---|
| [Formulários primários P1 a P5 e P7](https://claude.ai/artifact/VTWuUU8XgbbtD3dPYvoAe1) | Clínica, usuários e perfis, profissionais, salas, serviços, formas de pagamento |
| [Cadastro de clientes (P6)](https://claude.ai/artifact/H8Lf5dabVSnRBm6GCdHMvN) | Ficha, LGPD, duplicidade, importação |
| [Módulo financeiro](https://claude.ai/artifact/TJfZB5n53VKwK3TXRoHMwk) | Caixa, contas, comissões, pacotes, recebimento integrado |
| [Mapa de módulos](https://claude.ai/artifact/QuoD7c7HfGVqYP1hBsppp1) | Núcleo, opcionais, planos e ordem de construção |
| [Plano de desenvolvimento](https://claude.ai/artifact/YD6o8EFqnms8S1ppE3PuZp) | Ordem dos 33 formulários e marcos |
| [Stack técnica](https://claude.ai/artifact/ESRVxzNmPLESURLSKzs7XN) | Ferramentas, arquitetura, custo e estrutura do repositório |

## Decisões de 08/12/2026 já refletidas no código

- Clínica pode assinar com CNPJ ou CPF (autônoma).
- Telefone e e-mail da cliente ocultos para o profissional por padrão (`clinicas.profissional_ve_contato`).
- A clínica sempre tem pelo menos um dono ativo.
- P1 Clínica completo: dados e contato, endereço com busca de CEP, horário por dia com até 2 turnos sem sobreposição, feriados, grade da agenda, higienização, agendamento online com sinal e política de cancelamento, privacidade. Só o dono altera.
- Pendente do P1: aviso de conflito com agendamentos já marcados, que entra junto com a agenda (I1).
- P2 Usuários e perfis: lista da equipe com papel, limite de desconto da recepção, profissional que vê a agenda das colegas, bloquear e reativar; convites de 72 horas por link (copiar ou WhatsApp), com aceite só pelo e-mail convidado; criação de conta; verificação em duas etapas obrigatória para o dono.
- Pendente do P2: envio automático do convite por e-mail (entra com o Resend) e trava de duas etapas também no banco (entra com o Supabase ligado). Na hospedagem, o endereço /convite/... precisa abrir o app (configuração de página única).

## P6 Cadastro de clientes, primeira parte (18/12/2026)

- Ficha com identificação, contato, endereço (CEP pelo ViaCEP), responsável legal, origem, etiquetas e observações. Cadastro pede só nome e WhatsApp.
- Contato e documentos ficam em `clientes_contato`: profissional só vê se a clínica liberar (`clinicas.profissional_ve_contato`).
- Profissional vê só as clientes que atendeu ou tem horário. Até a agenda existir, não vê nenhuma (regra em `vejo_cliente`).
- WhatsApp e CPF não se repetem na mesma clínica. Menor de 18 anos exige responsável. CPF obrigatório só se a clínica ligar `exige_cpf_cliente`.
- Busca sem acento por nome, nome social, etiqueta, telefone, CPF e e-mail.
- Cliente nunca é apagada: inativar e reativar. Toda alteração vai para o histórico.
- Pendente do P6: anamnese e alertas de saúde, consentimentos LGPD e termo, registro de acessos à ficha, exportar e anonimizar, importação de planilha, aviso e mesclagem de duplicados por nome ou e-mail, indicadores e filtros da lista.

## Pagamento, cancelamento e falta (decisões de 18/12/2026)

- Momentos de pagamento que a clínica liga ou desliga: sinal ao reservar (% e prazo), no atendimento, pacote antecipado. Pelo menos um entre "no atendimento" e "pacote".
- "Ficar devendo" não é oferecido: o atendimento só fecha pago.
- Cancelar ou remarcar sem custo até um prazo antes do horário; padrão 1h30, cada clínica muda.
- Cancelamento depois do prazo: a clínica escolhe se o sinal vira crédito (padrão), é devolvido ou fica com a clínica.
- Falta sem aviso: sempre registrada; a clínica escolhe se o sinal fica com ela, se a sessão do pacote é descontada e se cobra taxa (valor fixo em centavos ou % do serviço, cobrada no próximo atendimento).
- Pagamento no cartão devolvido depois do prazo de cancelamento da administradora: a taxa do cartão sai do valor devolvido (regra do dono). Prazo e taxa de cada pagamento virão do gateway.
- Cada agendamento vai copiar a política vigente (`politica_atual`) quando for marcado: mudanças valem só para agendamentos novos.
- A aplicação das regras (cobrar, devolver, gerar crédito) entra com a agenda e o caixa.
- Ainda em aberto: cancelamento tardio de sessão de pacote desconta a sessão? Remarcação tardia conta como cancelamento?

## Estética e saúde; P3, P4 e P5 simples (decisões de 18/12/2026)

- O sistema atende estética e saúde: médicos (dermato, cirurgião), fisioterapia, nutrição, biomedicina e enfermagem estética.
- Saúde usa prontuário; estética usa ficha de avaliação (queixa e objetivo, análise da pele, medidas corporais, fotos e plano de tratamento).
- Quem decide o registro: a clínica (`segmento`: estética, saúde ou ambos), o serviço (`registro`: nenhum, avaliação ou prontuário) e a profissional (prontuário só com registro em conselho: CRM, CRBM, CRO, COREN, CREFITO, CRN, com número e UF).
- Próxima etapa é a agenda, com serviços simples: nome, categoria, duração, preço, quem faz e em que salas. Custos, ficha técnica e variações ficam para depois.
- Toda a equipe vê profissionais, salas e serviços; só o dono cadastra e altera. Nada é apagado: inativar.

## Agenda v1 (18/12/2026)

- Tela Agenda: um dia por vez, uma coluna por profissional, linhas pela grade da clínica, só dentro do horário de funcionamento; dias fechados avisam.
- Dono e recepção marcam clicando num horário livre (cliente, serviço que a profissional faz, sala permitida para o serviço, início) e remarcam.
- O banco garante: sem dois atendimentos da mesma profissional ou da mesma sala no mesmo período, contando a higienização; início na grade; dentro do funcionamento; fora de dia fechado; serviço, profissional, sala e cliente ativos e da mesma clínica.
- Cada agendamento guarda o preço e o retrato da política de pagamento e cancelamento do momento em que foi marcado.
- Status: agendado → confirmado → em atendimento → realizado; agendado ou confirmado → cancelado (com motivo; marca se foi fora do prazo) ou faltou (só depois do horário). Nada é apagado.
- A profissional vê os próprios atendimentos (e os das colegas, se o dono liberar em Usuários), inicia e conclui; não marca nem cancela. Passa a ver a ficha das clientes que atende; o contato segue a regra da clínica.
- Pendentes: horário próprio e bloqueios de cada profissional, equipamentos, visão da semana, agendamento online, lembretes por WhatsApp, cobrança do sinal, taxa de falta e baixa de pacote (com o caixa), ficha de avaliação e prontuário a partir do atendimento.
