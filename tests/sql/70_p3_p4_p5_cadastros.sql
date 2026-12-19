-- Testes de P3 Profissionais, P4 Salas, P5 Serviços e segmento da clínica.
\set ON_ERROR_STOP on

\set ana   '00000000-0000-0000-0000-00000000a001'
\set rita  '00000000-0000-0000-0000-00000000a002'
\set carla '00000000-0000-0000-0000-00000000a003'
\set lia   '00000000-0000-0000-0000-00000000b001'
\set bela  '10000000-0000-0000-0000-000000000001'
\set lumi  '20000000-0000-0000-0000-000000000002'

\echo 'CAD.1 Toda a equipe vê os cadastros da própria clínica; outra clínica não vê nem altera'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'carla', true) as _sub \gset
do $$ begin
  assert (select count(*) from servicos) = 2 and (select count(*) from salas) = 2 and (select count(*) from profissionais) = 1,
    'Profissional deveria ver serviços, salas e equipe';
end $$;
select set_config('request.jwt.claim.sub', :'lia', true) as _sub \gset
update servicos set preco_centavos = 1 where clinica_id = :'bela';
do $$ begin
  assert (select count(*) from servicos) = 0 and (select count(*) from salas) = 0 and (select count(*) from profissionais) = 0,
    'Lumi não pode ver cadastros da Bela Forma';
  begin
    insert into servicos (clinica_id, nome, categoria, duracao_minutos, preco_centavos)
    values ('10000000-0000-0000-0000-000000000001', 'Intruso', 'facial', 30, 100);
    raise exception 'FALHOU: Lumi cadastrou serviço na Bela Forma';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select min(preco_centavos) from servicos where clinica_id = '10000000-0000-0000-0000-000000000001') > 1, 'Preço alterado por outra clínica';
end $$;
rollback;

\echo 'CAD.2 Só o dono cadastra; recepção e profissional não'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
update servicos set preco_centavos = 1;
do $$ begin
  begin
    insert into salas (clinica_id, nome) values ('10000000-0000-0000-0000-000000000001', 'Sala da Rita');
    raise exception 'FALHOU: recepção cadastrou sala';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
do $$ begin
  assert (select min(preco_centavos) from servicos) > 1, 'Recepção não pode alterar preço';
  insert into salas (clinica_id, nome, tipo) values ('10000000-0000-0000-0000-000000000001', 'Consultório', 'consultorio');
  assert (select count(*) from salas) = 3, 'Dono deveria cadastrar sala';
end $$;
rollback;

\echo 'CAD.3 Profissão com conselho exige conselho certo, número e UF'
begin;
do $$ begin
  begin
    insert into profissionais (clinica_id, nome_exibicao, profissao) values ('10000000-0000-0000-0000-000000000001', 'Dra. Bia', 'medica');
    raise exception 'FALHOU: médica sem CRM';
  exception when check_violation then null;
  end;
  begin
    insert into profissionais (clinica_id, nome_exibicao, profissao, conselho, registro_numero, registro_uf)
    values ('10000000-0000-0000-0000-000000000001', 'Dra. Bia', 'medica', 'CRBM', '123', 'MA');
    raise exception 'FALHOU: médica com conselho errado';
  exception when check_violation then null;
  end;
  insert into profissionais (clinica_id, nome_exibicao, profissao, conselho, registro_numero, registro_uf)
  values ('10000000-0000-0000-0000-000000000001', 'Dra. Bia', 'medica', 'CRM', '12345', 'MA');
end $$;
rollback;

\echo 'CAD.4 Prontuário só em clínica de saúde e só com profissional com conselho; avaliação só em estética'
begin;
do $$ begin
  begin
    update servicos set registro = 'prontuario' where id = '60000000-0000-0000-0000-000000000002';
    raise exception 'FALHOU: prontuário em clínica só de estética';
  exception when raise_exception then assert sqlerrm like 'Prontuário é para clínicas de saúde%', sqlerrm;
  end;
  update clinicas set segmento = 'ambos' where id = '10000000-0000-0000-0000-000000000001';
  begin
    update servicos set registro = 'prontuario' where id = '60000000-0000-0000-0000-000000000002';
    raise exception 'FALHOU: prontuário com esteticista sem conselho';
  exception when raise_exception then assert sqlerrm like 'Serviço com prontuário só pode%', sqlerrm;
  end;
  begin
    update clinicas set segmento = 'saude' where id = '10000000-0000-0000-0000-000000000001';
    raise exception 'FALHOU: clínica virou só saúde com serviço de avaliação ativo';
  exception when raise_exception then assert sqlerrm like 'Há serviços ativos com ficha de avaliação%', sqlerrm;
  end;
end $$;
rollback;

\echo 'CAD.5 Vínculo serviço↔profissional/sala só dentro da mesma clínica; nada é apagado, só inativado'
begin;
insert into profissionais (id, clinica_id, nome_exibicao, profissao) values
  ('40000000-0000-0000-0000-0000000000b1', :'lumi', 'Lia', 'esteticista');
do $$ begin
  begin
    insert into servico_profissionais (clinica_id, servico_id, profissional_id)
    values ('10000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-0000000000b1');
    raise exception 'FALHOU: profissional da Lumi ligada a serviço da Bela Forma';
  exception when foreign_key_violation then null;
  end;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
delete from servicos;
delete from salas;
delete from profissionais;
do $$ begin
  assert (select count(*) from servicos) = 2 and (select count(*) from salas) = 2 and (select count(*) from profissionais) = 1,
    'Nada pode ser apagado';
  update servicos set ativo = false where id = '60000000-0000-0000-0000-000000000002';
  assert exists (select 1 from log_alteracoes where tabela = 'servicos' and acao = 'UPDATE'), 'Inativar deveria ir para o histórico';
end $$;
rollback;

\echo 'Testes de profissionais, salas e serviços passaram.'
