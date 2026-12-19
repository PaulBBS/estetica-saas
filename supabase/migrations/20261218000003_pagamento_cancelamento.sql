-- Políticas de pagamento, cancelamento e falta da clínica (decisões de 18/12/2026).
-- Ficam guardadas na clínica agora; a agenda e o caixa passam a aplicá-las quando existirem.
-- Cada agendamento vai copiar a política vigente no momento em que for marcado
-- (mudança na política vale só para agendamentos novos).

alter table public.clinicas
  -- Momentos em que a cliente paga. O sinal já existe: sinal_percentual > 0 liga a cobrança.
  -- "Ficar devendo" não é oferecido: atendimento só fecha pago.
  add column paga_no_atendimento boolean not null default true,
  add column vende_pacote boolean not null default true,
  -- Cancelar ou remarcar sem perder nada até este tempo antes do horário (padrão 1h30).
  add column cancelamento_prazo_minutos int not null default 90
    check (cancelamento_prazo_minutos between 0 and 4320),
  -- Cancelamento fora do prazo: o que acontece com o sinal pago.
  add column cancelamento_tardio_sinal text not null default 'credito'
    check (cancelamento_tardio_sinal in ('perde', 'credito', 'devolve')),
  -- Falta sem aviso: a falta é sempre registrada; a clínica escolhe o que mais acontece.
  add column falta_perde_sinal boolean not null default true,
  add column falta_desconta_pacote boolean not null default true,
  add column falta_taxa_tipo text check (falta_taxa_tipo in ('fixa', 'percentual')),
  add column falta_taxa_centavos int check (falta_taxa_centavos > 0),
  add column falta_taxa_percentual numeric(5, 2) check (falta_taxa_percentual > 0 and falta_taxa_percentual <= 100),
  -- Pagamento no cartão devolvido depois do prazo de cancelamento da administradora:
  -- a taxa que a administradora cobrou não volta para a clínica, então sai do valor devolvido
  -- (regra do dono, 18/12). O prazo e a taxa de cada pagamento vêm do gateway, quando for escolhido.
  add column estorno_cartao_desconta_taxa boolean not null default true,
  add constraint algum_momento_de_pagamento check (paga_no_atendimento or vende_pacote),
  add constraint taxa_de_falta_coerente check (
    (falta_taxa_tipo is null and falta_taxa_centavos is null and falta_taxa_percentual is null)
    or (falta_taxa_tipo = 'fixa' and falta_taxa_centavos is not null and falta_taxa_percentual is null)
    or (falta_taxa_tipo = 'percentual' and falta_taxa_percentual is not null and falta_taxa_centavos is null)
  );

comment on column public.clinicas.politica_cancelamento is 'Observações extras da clínica sobre cancelamento, mostradas junto com as regras.';

-- Retrato da política vigente, para a agenda copiar em cada agendamento.
create or replace function public.politica_atual(p_clinica uuid)
returns jsonb language sql stable security invoker set search_path = public as $$
  select jsonb_build_object(
    'sinal_percentual', sinal_percentual,
    'sinal_prazo_minutos', sinal_prazo_minutos,
    'paga_no_atendimento', paga_no_atendimento,
    'vende_pacote', vende_pacote,
    'cancelamento_prazo_minutos', cancelamento_prazo_minutos,
    'cancelamento_tardio_sinal', cancelamento_tardio_sinal,
    'falta_perde_sinal', falta_perde_sinal,
    'falta_desconta_pacote', falta_desconta_pacote,
    'falta_taxa_tipo', falta_taxa_tipo,
    'falta_taxa_centavos', falta_taxa_centavos,
    'falta_taxa_percentual', falta_taxa_percentual,
    'estorno_cartao_desconta_taxa', estorno_cartao_desconta_taxa,
    'observacoes', politica_cancelamento
  )
  from public.clinicas where id = p_clinica;
$$;

revoke execute on function public.politica_atual(uuid) from public, anon;
grant execute on function public.politica_atual(uuid) to authenticated;
