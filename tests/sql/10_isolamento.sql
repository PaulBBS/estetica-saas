-- Testes de isolamento entre clínicas e de permissões por papel.
-- Cada teste roda numa transação desfeita no fim. Qualquer falha interrompe o script.
\set ON_ERROR_STOP on

-- Ana = dona da Bela Forma · Rita = recepção da Bela Forma · Carla = profissional da Bela Forma · Lia = dona da Lumi
\set ana   '00000000-0000-0000-0000-00000000a001'
\set rita  '00000000-0000-0000-0000-00000000a002'
\set carla '00000000-0000-0000-0000-00000000a003'
\set lia   '00000000-0000-0000-0000-00000000b001'
\set bela  '10000000-0000-0000-0000-000000000001'
\set lumi  '20000000-0000-0000-0000-000000000002'

\echo '1. A dona da Bela Forma só enxerga a própria clínica'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
do $$ begin
  assert (select count(*) from clinicas) = 1, 'Ana deveria ver 1 clínica';
  assert (select nome_fantasia from clinicas) like 'Clínica Bela Forma%', 'Ana deveria ver a Bela Forma';
  assert (select count(*) from horarios_funcionamento) = 6, 'Ana deveria ver só os 6 horários da Bela Forma';
end $$;
rollback;

\echo '2. A dona da Bela Forma não consegue alterar a Lumi'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
update clinicas set nome_fantasia = 'Invadida' where id = :'lumi';
reset role;
do $$ begin
  assert (select nome_fantasia from clinicas where id = '20000000-0000-0000-0000-000000000002') = 'Lumi',
    'A Lumi não pode ter sido alterada pela dona da Bela Forma';
end $$;
rollback;

\echo '3. A dona da Bela Forma não consegue se dar acesso à Lumi'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
do $$ begin
  begin
    insert into acessos (usuario_id, clinica_id, papel)
    values ('00000000-0000-0000-0000-00000000a001', '20000000-0000-0000-0000-000000000002', 'dono');
    raise exception 'FALHOU: Ana conseguiu se dar acesso à Lumi';
  exception when insufficient_privilege then null; -- esperado: bloqueado pela RLS
  end;
end $$;
rollback;

\echo '4. A recepção vê a clínica, mas não altera os dados dela'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
update clinicas set sinal_percentual = 0 where id = :'bela';
reset role;
do $$ begin
  assert (select sinal_percentual from clinicas where id = '10000000-0000-0000-0000-000000000001') = 30,
    'A recepção não pode mudar o % do sinal';
end $$;
rollback;

\echo '5. A recepção e a profissional só veem o próprio acesso; a dona vê todos'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
do $$ begin assert (select count(*) from acessos) = 1, 'Rita deveria ver só o próprio acesso'; end $$;
select set_config('request.jwt.claim.sub', :'carla', true) as _sub \gset
do $$ begin assert (select count(*) from acessos) = 1, 'Carla deveria ver só o próprio acesso'; end $$;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
do $$ begin assert (select count(*) from acessos) = 3, 'Ana deveria ver os 3 acessos da Bela Forma'; end $$;
rollback;

\echo '6. A profissional não lê o histórico de alterações'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'carla', true) as _sub \gset
do $$ begin assert (select count(*) from log_alteracoes) = 0, 'Profissional não pode ver o histórico'; end $$;
rollback;

\echo '7. Visitante sem login não vê nada'
begin;
set local role anon;
do $$ begin
  assert (select count(*) from clinicas) = 0, 'Visitante não pode ver clínicas';
  assert (select count(*) from acessos) = 0, 'Visitante não pode ver acessos';
end $$;
rollback;

\echo '8. O último dono ativo não pode ser removido nem rebaixado'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'lia', true) as _sub \gset
do $$ begin
  begin
    update acessos set papel = 'recepcao' where usuario_id = '00000000-0000-0000-0000-00000000b001';
    raise exception 'FALHOU: o último dono foi rebaixado';
  exception when raise_exception then
    if sqlerrm not like 'A clínica precisa de pelo menos um dono%' then raise; end if;
  end;
end $$;
rollback;

\echo '9. CNPJ e CPF inválidos são recusados'
begin;
do $$ begin
  begin
    insert into clinicas (nome_fantasia, tipo_documento, documento, whatsapp)
    values ('Teste', 'cnpj', '11222333000180', '11999990000');
    raise exception 'FALHOU: CNPJ inválido aceito';
  exception when check_violation then null;
  end;
  begin
    insert into clinicas (nome_fantasia, tipo_documento, documento, whatsapp)
    values ('Teste', 'cpf', '11111111111', '11999990000');
    raise exception 'FALHOU: CPF inválido aceito';
  exception when check_violation then null;
  end;
end $$;
rollback;

\echo '10. Criar clínica dá o papel de dono a quem criou, e fica no histórico'
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000c001', 'nova@teste.test');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c001', true) as _sub \gset
select criar_clinica('Studio Nova', 'cpf', '529.982.247-25', '(99) 98888-0000') as nova \gset
do $$ begin
  assert (select count(*) from clinicas) = 1, 'Quem criou deveria ver a clínica nova';
  assert public.meu_papel((select id from clinicas)) = 'dono', 'Quem criou deveria ser dono';
  assert (select count(*) from log_alteracoes where tabela = 'clinicas') = 1, 'A criação deveria estar no histórico';
end $$;
rollback;

\echo 'Todos os testes passaram.'
