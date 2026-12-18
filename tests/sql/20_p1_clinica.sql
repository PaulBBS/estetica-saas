-- Testes do P1 Clínica: edição pelo dono, bloqueio para os demais e regras do horário.
\set ON_ERROR_STOP on

\set ana   '00000000-0000-0000-0000-00000000a001'
\set rita  '00000000-0000-0000-0000-00000000a002'
\set carla '00000000-0000-0000-0000-00000000a003'
\set lia   '00000000-0000-0000-0000-00000000b001'
\set bela  '10000000-0000-0000-0000-000000000001'

\echo 'P1.1 O dono atualiza endereço, agendamento online e privacidade'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
update clinicas set cep = '05422000', logradouro = 'Rua dos Pinheiros', numero = '100', bairro = 'Pinheiros',
  cidade = 'São Paulo', uf = 'SP', sinal_percentual = 50, online_antecedencia_min_horas = 4,
  profissional_ve_contato = true
where id = :'bela';
do $$ begin
  assert (select sinal_percentual from clinicas) = 50, 'O sinal deveria ter mudado para 50%';
  assert (select profissional_ve_contato from clinicas), 'A privacidade deveria ter sido liberada';
end $$;
rollback;

\echo 'P1.2 Dados inválidos são recusados (UF, CEP, e-mail, sinal acima de 100%)'
begin;
do $$
declare t text;
begin
  foreach t in array array[
    $q$update clinicas set uf = 'XX' where id = '10000000-0000-0000-0000-000000000001'$q$,
    $q$update clinicas set cep = '1234' where id = '10000000-0000-0000-0000-000000000001'$q$,
    $q$update clinicas set email = 'sem-arroba' where id = '10000000-0000-0000-0000-000000000001'$q$,
    $q$update clinicas set sinal_percentual = 120 where id = '10000000-0000-0000-0000-000000000001'$q$
  ] loop
    begin
      execute t;
      raise exception 'FALHOU: aceitou dado inválido: %', t;
    exception when check_violation then null;
    end;
  end loop;
end $$;
rollback;

\echo 'P1.3 O dono salva a semana inteira de uma vez, com dois turnos no sábado'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
select salvar_horarios(:'bela', '[
  {"dia_semana":1,"turno":1,"abre":"09:00","fecha":"18:00"},
  {"dia_semana":2,"turno":1,"abre":"09:00","fecha":"18:00"},
  {"dia_semana":6,"turno":1,"abre":"08:00","fecha":"12:00"},
  {"dia_semana":6,"turno":2,"abre":"13:00","fecha":"16:00"}
]'::jsonb) as _ \gset
do $$ begin
  assert (select count(*) from horarios_funcionamento) = 4, 'Deveriam restar exatamente os 4 turnos salvos';
  assert (select count(*) from horarios_funcionamento where dia_semana = 6) = 2, 'Sábado deveria ter 2 turnos';
end $$;
rollback;

\echo 'P1.4 Turnos sobrepostos no mesmo dia são recusados'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
do $$ begin
  begin
    perform salvar_horarios('10000000-0000-0000-0000-000000000001', '[
      {"dia_semana":6,"turno":1,"abre":"08:00","fecha":"13:00"},
      {"dia_semana":6,"turno":2,"abre":"12:00","fecha":"16:00"}
    ]'::jsonb);
    raise exception 'FALHOU: turnos sobrepostos foram aceitos';
  exception when raise_exception then
    if sqlerrm not like 'Os turnos do mesmo dia%' then raise; end if;
  end;
end $$;
rollback;

\echo 'P1.5 Recepção e profissional veem o horário, mas não alteram'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
do $$ begin
  assert (select count(*) from horarios_funcionamento) = 6, 'A recepção deveria ver os 6 horários';
  begin
    perform salvar_horarios('10000000-0000-0000-0000-000000000001', '[]'::jsonb);
    raise exception 'FALHOU: a recepção alterou o horário';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', :'carla', true) as _sub \gset
delete from horarios_funcionamento;
reset role;
do $$ begin
  assert (select count(*) from horarios_funcionamento where clinica_id = '10000000-0000-0000-0000-000000000001') = 6,
    'A profissional não pode apagar horários';
end $$;
rollback;

\echo 'P1.6 Dia fechado de uma clínica não aparece para outra'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
insert into dias_fechados (clinica_id, data, motivo) values (:'bela', '2026-12-25', 'Natal');
select set_config('request.jwt.claim.sub', :'lia', true) as _sub \gset
do $$ begin
  assert (select count(*) from dias_fechados) = 0, 'A Lumi não pode ver os dias fechados da Bela Forma';
  begin
    perform salvar_horarios('10000000-0000-0000-0000-000000000001', '[]'::jsonb);
    raise exception 'FALHOU: a dona da Lumi alterou o horário da Bela Forma';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;

\echo 'Testes do P1 passaram.'
