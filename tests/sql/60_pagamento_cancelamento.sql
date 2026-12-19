-- Testes das políticas de pagamento, cancelamento e falta.
\set ON_ERROR_STOP on

\set ana  '00000000-0000-0000-0000-00000000a001'
\set rita '00000000-0000-0000-0000-00000000a002'
\set lia  '00000000-0000-0000-0000-00000000b001'
\set bela '10000000-0000-0000-0000-000000000001'

\echo 'PC.1 Padrões: paga no atendimento e vende pacote, prazo de 1h30, sinal vira crédito, sem taxa de falta, taxa do cartão descontada no estorno tardio'
do $$ begin
  assert (select paga_no_atendimento and vende_pacote and cancelamento_prazo_minutos = 90
                 and cancelamento_tardio_sinal = 'credito' and falta_taxa_tipo is null and estorno_cartao_desconta_taxa
          from clinicas where id = '20000000-0000-0000-0000-000000000002'), 'Padrões errados';
end $$;

\echo 'PC.2 Regras coerentes: algum momento de pagamento, taxa de falta completa, prazo e opções válidas'
do $$ begin
  begin
    update clinicas set paga_no_atendimento = false, vende_pacote = false where id = '10000000-0000-0000-0000-000000000001';
    raise exception 'FALHOU: clínica sem nenhum momento de pagamento';
  exception when check_violation then null;
  end;
  begin
    update clinicas set falta_taxa_tipo = 'fixa' where id = '10000000-0000-0000-0000-000000000001';
    raise exception 'FALHOU: taxa fixa sem valor';
  exception when check_violation then null;
  end;
  begin
    update clinicas set falta_taxa_tipo = 'percentual', falta_taxa_percentual = 150 where id = '10000000-0000-0000-0000-000000000001';
    raise exception 'FALHOU: taxa acima de 100%%';
  exception when check_violation then null;
  end;
  begin
    update clinicas set cancelamento_tardio_sinal = 'metade' where id = '10000000-0000-0000-0000-000000000001';
    raise exception 'FALHOU: opção de sinal inexistente';
  exception when check_violation then null;
  end;
  begin
    update clinicas set cancelamento_prazo_minutos = -10 where id = '10000000-0000-0000-0000-000000000001';
    raise exception 'FALHOU: prazo negativo';
  exception when check_violation then null;
  end;
end $$;

\echo 'PC.3 Só o dono muda a política; a mudança vai para o histórico; outra clínica não lê'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
update clinicas set cancelamento_prazo_minutos = 0 where id = :'bela';
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
update clinicas set falta_taxa_tipo = 'fixa', falta_taxa_centavos = 5000, cancelamento_tardio_sinal = 'perde' where id = :'bela';
do $$ begin
  assert (select cancelamento_prazo_minutos from clinicas where id = '10000000-0000-0000-0000-000000000001') = 90,
    'Recepção não pode mudar a política';
  assert (politica_atual('10000000-0000-0000-0000-000000000001') ->> 'falta_taxa_centavos')::int = 5000, 'Retrato da política errado';
  assert (politica_atual('10000000-0000-0000-0000-000000000001') ->> 'cancelamento_tardio_sinal') = 'perde', 'Retrato da política errado';
  assert (politica_atual('10000000-0000-0000-0000-000000000001') ->> 'estorno_cartao_desconta_taxa')::boolean, 'Retrato sem a regra do cartão';
  assert exists (select 1 from log_alteracoes where tabela = 'clinicas' and depois ->> 'falta_taxa_centavos' = '5000'),
    'Mudança de política deveria ir para o histórico';
end $$;
select set_config('request.jwt.claim.sub', :'lia', true) as _sub \gset
do $$ begin
  assert politica_atual('10000000-0000-0000-0000-000000000001') is null, 'Outra clínica não pode ler a política';
  assert not has_function_privilege('anon', 'public.politica_atual(uuid)', 'execute'), 'anon executa politica_atual';
end $$;
rollback;

\echo 'Testes de pagamento e cancelamento passaram.'
