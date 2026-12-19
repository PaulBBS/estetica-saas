-- Testes da agenda v1.
\set ON_ERROR_STOP on

\set ana   '00000000-0000-0000-0000-00000000a001'
\set rita  '00000000-0000-0000-0000-00000000a002'
\set carla '00000000-0000-0000-0000-00000000a003'
\set lia   '00000000-0000-0000-0000-00000000b001'
\set bela  '10000000-0000-0000-0000-000000000001'
\set jose  '30000000-0000-0000-0000-000000000001'
\set maria '30000000-0000-0000-0000-000000000002'
\set joana '30000000-0000-0000-0000-000000000003'
\set carlap '40000000-0000-0000-0000-000000000001'
\set cab1  '50000000-0000-0000-0000-000000000001'
\set cab2  '50000000-0000-0000-0000-000000000002'
\set limpeza '60000000-0000-0000-0000-000000000001'
\set drenagem '60000000-0000-0000-0000-000000000002'

-- Segunda-feira daqui a duas semanas, horários no fuso da clínica.
select (date_trunc('week', current_date + 14)::date + time '09:00') at time zone 'America/Sao_Paulo' as seg9,
       (date_trunc('week', current_date + 14)::date + time '09:30') at time zone 'America/Sao_Paulo' as seg930,
       (date_trunc('week', current_date + 14)::date + time '10:00') at time zone 'America/Sao_Paulo' as seg10,
       (date_trunc('week', current_date + 14)::date + time '09:07') at time zone 'America/Sao_Paulo' as seg907,
       (date_trunc('week', current_date + 14)::date + time '18:30') at time zone 'America/Sao_Paulo' as seg1830,
       (date_trunc('week', current_date + 14)::date - 1 + time '10:00') at time zone 'America/Sao_Paulo' as dom10,
       date_trunc('week', current_date + 14)::date as segdia
\gset

\echo 'AG.1 Recepção marca: fim pela duração, ocupação com higienização, preço e política copiados'
begin;
update clinicas set higienizacao_minutos = 15 where id = :'bela';
set local role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
insert into agendamentos (clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio)
values (:'bela', :'jose', :'limpeza', :'carlap', :'cab1', :'seg9') returning set_config('teste.ag1', id::text, false) as _ag \gset
do $$ declare a agendamentos%rowtype; begin
  select * into a from agendamentos where id = current_setting('teste.ag1')::uuid;
  assert a.fim - a.inicio = interval '60 min', 'Fim deveria ser início + 60 min';
  assert a.fim_ocupacao - a.fim = interval '15 min', 'Ocupação deveria somar 15 min de higienização';
  assert a.preco_centavos = 18000, 'Preço deveria ser copiado do serviço';
  assert (a.politica ->> 'cancelamento_prazo_minutos')::int = 90, 'Política deveria ser copiada';
  assert a.status = 'agendado' and a.criado_por = '00000000-0000-0000-0000-00000000a002', 'Status ou autor errado';
end $$;
rollback;

\echo 'AG.2 Sem conflito: mesma profissional ou mesma sala no mesmo horário é recusado; higienização conta'
begin;
update clinicas set higienizacao_minutos = 15 where id = :'bela';
insert into profissionais (id, clinica_id, nome_exibicao, profissao) values ('40000000-0000-0000-0000-000000000002', :'bela', 'Duda', 'esteticista');
insert into servico_profissionais values (:'bela', :'limpeza', '40000000-0000-0000-0000-000000000002');
insert into servico_salas values (:'bela', :'limpeza', :'cab2');
insert into agendamentos (clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio)
values (:'bela', :'jose', :'limpeza', :'carlap', :'cab1', :'seg9');
select set_config('teste.seg930', :'seg930', false) as _a, set_config('teste.seg10', :'seg10', false) as _b \gset
do $$ begin
  begin
    insert into agendamentos (clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio)
    values ('10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000001',
            '40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002', current_setting('teste.seg930')::timestamptz);
    raise exception 'FALHOU: profissional em dois atendimentos ao mesmo tempo';
  exception when exclusion_violation then assert sqlerrm like '%profissional_livre%', sqlerrm;
  end;
  begin
    insert into agendamentos (clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio)
    values ('10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000001',
            '40000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001', current_setting('teste.seg930')::timestamptz);
    raise exception 'FALHOU: sala com dois atendimentos ao mesmo tempo';
  exception when exclusion_violation then assert sqlerrm like '%sala_livre%', sqlerrm;
  end;
  begin
    -- 09:00 + 60 min + 15 de higienização = livre só às 10:15; às 10:00 ainda está ocupada.
    insert into agendamentos (clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio)
    values ('10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000001',
            '40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002', current_setting('teste.seg10')::timestamptz);
    raise exception 'FALHOU: higienização não foi respeitada';
  exception when exclusion_violation then null;
  end;
  -- Outra profissional em outra sala no mesmo horário: pode.
  insert into agendamentos (clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio)
  values ('10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000001',
          '40000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000002', current_setting('teste.seg930')::timestamptz);
end $$;
rollback;

\echo 'AG.3 Grade, funcionamento, dia fechado, profissional e sala do serviço'
begin;
select set_config('teste.seg907', :'seg907', false) as _a, set_config('teste.seg1830', :'seg1830', false) as _b,
       set_config('teste.dom10', :'dom10', false) as _c, set_config('teste.seg9', :'seg9', false) as _d \gset
insert into dias_fechados (clinica_id, data, motivo) values (:'bela', :'segdia'::date + 1, 'Feriado');
select set_config('teste.ter9', ((:'segdia'::date + 1 + time '09:00') at time zone 'America/Sao_Paulo')::text, false) as _e \gset
do $$
declare
  casos text[][] := array[
    array[current_setting('teste.seg907'), '60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'O horário precisa seguir a grade%'],
    array[current_setting('teste.seg1830'), '60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'Fora do horário%'],
    array[current_setting('teste.dom10'), '60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'Fora do horário%'],
    array[current_setting('teste.ter9'), '60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'A clínica está fechada%'],
    array[current_setting('teste.seg9'), '60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002', 'Este serviço não pode ser feito nesta sala%']
  ];
  i int;
begin
  for i in 1 .. array_length(casos, 1) loop
    begin
      insert into agendamentos (clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio)
      values ('10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', casos[i][2]::uuid,
              '40000000-0000-0000-0000-000000000001', casos[i][3]::uuid, casos[i][1]::timestamptz);
      raise exception 'FALHOU caso %', i;
    exception when raise_exception then
      if sqlerrm like 'FALHOU%' then raise; end if;
      assert sqlerrm like casos[i][4], format('caso %s: %s', i, sqlerrm);
    end;
  end loop;
end $$;
insert into profissionais (id, clinica_id, nome_exibicao, profissao) values ('40000000-0000-0000-0000-000000000003', :'bela', 'Nova', 'esteticista');
do $$ begin
  insert into agendamentos (clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio)
  values ('10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001',
          '40000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', current_setting('teste.seg9')::timestamptz);
  raise exception 'FALHOU: profissional que não faz o serviço';
exception when raise_exception then
  assert sqlerrm = 'Esta profissional não faz este serviço.', sqlerrm;
end $$;
rollback;

\echo 'AG.4 Outra clínica não vê nem marca; cliente de outra clínica não entra'
begin;
insert into agendamentos (id, clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio)
values ('70000000-0000-0000-0000-000000000001', :'bela', :'jose', :'limpeza', :'carlap', :'cab1', :'seg9');
set local role authenticated;
select set_config('request.jwt.claim.sub', :'lia', true) as _sub \gset
do $$ begin
  assert (select count(*) from agendamentos) = 0, 'Lumi não pode ver a agenda da Bela Forma';
  assert (select count(*) from agenda_do_dia('10000000-0000-0000-0000-000000000001', current_date + 30)) = 0;
end $$;
reset role;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
select set_config('teste.seg10', :'seg10', false) as _a \gset
do $$ begin
  insert into agendamentos (clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio)
  values ('10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000001',
          '40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', current_setting('teste.seg10')::timestamptz);
  raise exception 'FALHOU: cliente da Lumi em agendamento da Bela Forma';
exception when foreign_key_violation then null;
end $$;
rollback;

\echo 'AG.5 Profissional vê o próprio atendimento e a cliente dele; inicia e conclui; não marca nem cancela'
begin;
insert into agendamentos (id, clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio)
values ('70000000-0000-0000-0000-000000000001', :'bela', :'jose', :'limpeza', :'carlap', :'cab1', :'seg9');
set local role authenticated;
select set_config('request.jwt.claim.sub', :'carla', true) as _sub \gset
select set_config('teste.seg10', :'seg10', false) as _a \gset
do $$ begin
  assert (select count(*) from agendamentos) = 1, 'Carla deveria ver o próprio atendimento';
  assert (select count(*) from clientes) = 1, 'Carla deveria ver só o José';
  assert (select nome from clientes) = 'José da Silva', 'Cliente errada';
  assert (select count(*) from clientes_contato) = 0, 'Contato continua oculto (clínica não liberou)';
  begin
    insert into agendamentos (clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio)
    values ('10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000002',
            '40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002', current_setting('teste.seg10')::timestamptz);
    raise exception 'FALHOU: profissional marcou atendimento';
  exception when insufficient_privilege then null;
  end;
  begin
    perform mudar_status_agendamento('70000000-0000-0000-0000-000000000001', 'cancelado');
    raise exception 'FALHOU: profissional cancelou';
  exception when insufficient_privilege then null;
  end;
  perform mudar_status_agendamento('70000000-0000-0000-0000-000000000001', 'em_atendimento');
  perform mudar_status_agendamento('70000000-0000-0000-0000-000000000001', 'realizado');
  assert (select status from agendamentos) = 'realizado', 'Status deveria ser realizado';
end $$;
reset role;
do $$ begin
  begin
    update agendamentos set inicio = inicio + interval '1 day' where id = '70000000-0000-0000-0000-000000000001';
    raise exception 'FALHOU: remarcou atendimento realizado';
  exception when raise_exception then assert sqlerrm like 'Só dá para remarcar%', sqlerrm;
  end;
end $$;
rollback;

\echo 'AG.6 Cancelar: dentro e fora do prazo; cancelado libera o horário; falta só depois do horário; nada é apagado'
begin;
insert into agendamentos (id, clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio) values
  ('70000000-0000-0000-0000-000000000001', :'bela', :'jose', :'limpeza', :'carlap', :'cab1', :'seg9');
set local role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
do $$ begin
  begin
    perform mudar_status_agendamento('70000000-0000-0000-0000-000000000001', 'faltou');
    raise exception 'FALHOU: falta antes do horário';
  exception when raise_exception then assert sqlerrm like 'Só dá para marcar falta%', sqlerrm;
  end;
  perform mudar_status_agendamento('70000000-0000-0000-0000-000000000001', 'cancelado', 'Viagem');
  assert (select not cancelado_tardio and motivo_cancelamento = 'Viagem' from agendamentos
          where id = '70000000-0000-0000-0000-000000000001'), 'Cancelamento com 2 semanas não é tardio';
end $$;
insert into agendamentos (id, clinica_id, cliente_id, servico_id, profissional_id, sala_id, inicio) values
  ('70000000-0000-0000-0000-000000000002', :'bela', :'maria', :'limpeza', :'carlap', :'cab1', :'seg9');
reset role;
update agendamentos set politica = jsonb_set(politica, '{cancelamento_prazo_minutos}', '100000')
where id = '70000000-0000-0000-0000-000000000002';
set role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
do $$ begin
  perform mudar_status_agendamento('70000000-0000-0000-0000-000000000002', 'cancelado');
  assert (select cancelado_tardio from agendamentos where id = '70000000-0000-0000-0000-000000000002'),
    'Cancelamento dentro do prazo da política deveria ser tardio';
end $$;
delete from agendamentos;
do $$ begin
  assert (select count(*) from agendamentos) = 2, 'Agendamento nunca é apagado';
  assert (select count(*) from log_alteracoes where tabela = 'agendamentos') = 0, 'Recepção não lê histórico';
end $$;
reset role;
rollback;

\echo 'AG.7 Visitante sem login não vê agenda'
do $$ begin
  assert not has_function_privilege('anon', 'public.agenda_do_dia(uuid, date)', 'execute');
  assert not has_function_privilege('anon', 'public.mudar_status_agendamento(uuid, text, text)', 'execute');
end $$;

\echo 'Testes da agenda passaram.'
