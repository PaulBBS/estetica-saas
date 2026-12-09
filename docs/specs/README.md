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
