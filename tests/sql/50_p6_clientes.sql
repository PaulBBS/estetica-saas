-- Testes do P6 Cadastro de clientes.
\set ON_ERROR_STOP on

\set ana   '00000000-0000-0000-0000-00000000a001'
\set rita  '00000000-0000-0000-0000-00000000a002'
\set carla '00000000-0000-0000-0000-00000000a003'
\set lia   '00000000-0000-0000-0000-00000000b001'
\set bela  '10000000-0000-0000-0000-000000000001'

\echo 'P6.1 Cada clínica só vê as próprias clientes e contatos'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
do $$ begin
  assert (select count(*) from clientes) = 2, 'Ana deveria ver 2 clientes';
  assert (select count(*) from clientes_contato) = 2, 'Ana deveria ver 2 contatos';
end $$;
select set_config('request.jwt.claim.sub', :'lia', true) as _sub \gset
do $$ begin
  assert (select count(*) from clientes) = 1, 'Lia deveria ver só a cliente da Lumi';
  assert (select count(*) from buscar_clientes('10000000-0000-0000-0000-000000000001')) = 0, 'Lia não pode listar clientes da Bela Forma';
  update clientes set nome = 'Invadida' where clinica_id = '10000000-0000-0000-0000-000000000001';
  begin
    perform salvar_cliente('10000000-0000-0000-0000-000000000001', null, '{"nome":"Intrusa","whatsapp":"11900000000"}');
    raise exception 'FALHOU: Lia cadastrou cliente na Bela Forma';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from clientes where nome = 'Invadida'), 'Cliente da Bela Forma foi alterada pela Lumi';
end $$;
rollback;

\echo 'P6.2 Recepção cadastra; busca acha sem acento e pelo celular com máscara'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
do $$
declare novo uuid;
begin
  novo := salvar_cliente('10000000-0000-0000-0000-000000000001', null,
    '{"nome":"Débora Antunes","whatsapp":"(99) 98123-4567","email":"DEB@exemplo.test","etiquetas":["Sensível a dor"]}');
  assert (select whatsapp from clientes_contato where cliente_id = novo) = '99981234567', 'WhatsApp deveria ficar só com dígitos';
  assert (select email from clientes_contato where cliente_id = novo) = 'deb@exemplo.test', 'E-mail deveria ficar minúsculo';
  assert (select count(*) from buscar_clientes('10000000-0000-0000-0000-000000000001', 'debora')) = 1, 'Busca sem acento falhou';
  assert (select count(*) from buscar_clientes('10000000-0000-0000-0000-000000000001', '98123-4567')) = 1, 'Busca por celular falhou';
  assert (select count(*) from buscar_clientes('10000000-0000-0000-0000-000000000001', 'sensivel')) = 1, 'Busca por etiqueta falhou';
  assert (select count(*) from buscar_clientes('10000000-0000-0000-0000-000000000001', 'angela')) = 1, 'Busca por "angela" deveria achar Maria Ângela';
  assert (select count(*) from buscar_clientes('10000000-0000-0000-0000-000000000001', '529.982')) = 1, 'Busca por CPF falhou';
end $$;
rollback;

\echo 'P6.3 WhatsApp e CPF não se repetem na mesma clínica, mas podem em outra'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
do $$ begin
  begin
    perform salvar_cliente('10000000-0000-0000-0000-000000000001', null, '{"nome":"Outra","whatsapp":"99988887777"}');
    raise exception 'FALHOU: WhatsApp repetido aceito';
  exception when unique_violation then
    assert sqlerrm = 'Já existe cliente com este WhatsApp nesta clínica.', sqlerrm;
  end;
  begin
    perform salvar_cliente('10000000-0000-0000-0000-000000000001', null, '{"nome":"Outra","whatsapp":"11955554444","cpf":"529.982.247-25"}');
    raise exception 'FALHOU: CPF repetido aceito';
  exception when unique_violation then
    assert sqlerrm = 'Já existe cliente com este CPF nesta clínica.', sqlerrm;
  end;
end $$;
rollback;

\echo 'P6.4 Validações: CPF inválido, menor sem responsável, CPF exigido pela clínica, sem WhatsApp'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
do $$ begin
  begin
    perform salvar_cliente('10000000-0000-0000-0000-000000000001', null, '{"nome":"Cpf Errado","whatsapp":"11955554444","cpf":"52998224724"}');
    raise exception 'FALHOU: CPF inválido aceito';
  exception when check_violation then assert sqlerrm = 'CPF inválido. Confira os números.', sqlerrm;
  end;
  begin
    perform salvar_cliente('10000000-0000-0000-0000-000000000001', null,
      format('{"nome":"Menina","whatsapp":"11955554444","nascimento":"%s"}', (current_date - interval '15 years')::date)::jsonb);
    raise exception 'FALHOU: menor sem responsável aceita';
  exception when raise_exception then assert sqlerrm like 'Cliente menor de 18 anos%', sqlerrm;
  end;
  perform salvar_cliente('10000000-0000-0000-0000-000000000001', null,
    format('{"nome":"Menina","whatsapp":"11955554444","nascimento":"%s","responsavel_nome":"Mãe","responsavel_telefone":"11944443333"}',
           (current_date - interval '15 years')::date)::jsonb);
  begin
    perform salvar_cliente('10000000-0000-0000-0000-000000000001', null, '{"nome":"Sem Zap","whatsapp":""}');
    raise exception 'FALHOU: cliente sem WhatsApp aceita';
  exception when check_violation then assert sqlerrm = 'Telefone inválido: use DDD e número.', sqlerrm;
  end;
end $$;
reset role;
update clinicas set exige_cpf_cliente = true where id = :'bela';
set role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
do $$ begin
  begin
    perform salvar_cliente('10000000-0000-0000-0000-000000000001', null, '{"nome":"Sem Cpf","whatsapp":"11922221111"}');
    raise exception 'FALHOU: CPF exigido não foi cobrado';
  exception when raise_exception then assert sqlerrm = 'Esta clínica exige o CPF da cliente.', sqlerrm;
  end;
end $$;
reset role;
rollback;

\echo 'P6.5 Cliente direto na tabela, sem contato, é recusada no fim da operação'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
insert into clientes (clinica_id, nome) values (:'bela', 'Sem Contato');
do $$ begin
  set constraints all immediate;
  raise exception 'FALHOU: cliente sem contato aceita';
exception when raise_exception then
  assert sqlerrm = 'Informe o WhatsApp da cliente.', sqlerrm;
end $$;
rollback;

\echo 'P6.6 Profissional não vê clientes (até a agenda existir) nem contatos; ninguém apaga cliente'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'carla', true) as _sub \gset
do $$ begin
  assert (select count(*) from clientes) = 0, 'Profissional não deveria ver clientes ainda';
  assert (select count(*) from clientes_contato) = 0, 'Profissional não deveria ver contatos';
  begin
    perform salvar_cliente('10000000-0000-0000-0000-000000000001', null, '{"nome":"X","whatsapp":"11900000000"}');
    raise exception 'FALHOU: profissional cadastrou cliente';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
delete from clientes where clinica_id = :'bela';
do $$ begin
  assert (select count(*) from clientes) = 2, 'Nenhuma cliente pode ser apagada';
end $$;
rollback;

\echo 'P6.7 Dono sem o segundo fator não mexe em clientes; inativar tira da lista; alteração vai para o histórico'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
select set_config('teste.aal', 'aal1', true) as _aal \gset
do $$ begin
  assert (select count(*) from clientes) = 0, 'Sem o segundo fator o dono não vê clientes';
end $$;
select set_config('teste.aal', 'aal2', true) as _aal \gset
do $$ begin
  perform ativar_cliente('30000000-0000-0000-0000-000000000002', false);
  assert (select count(*) from buscar_clientes('10000000-0000-0000-0000-000000000001')) = 1, 'Inativa não deveria aparecer na lista';
  assert (select count(*) from buscar_clientes('10000000-0000-0000-0000-000000000001', '', true)) = 2, 'Com inativas deveria listar 2';
  assert exists (select 1 from log_alteracoes where tabela = 'clientes' and acao = 'UPDATE'), 'Alteração deveria estar no histórico';
end $$;
rollback;

\echo 'P6.8 Visitante sem login não lista nem cadastra clientes'
do $$ begin
  assert not has_function_privilege('anon', 'public.buscar_clientes(uuid, text, boolean)', 'execute'), 'anon executa buscar_clientes';
  assert not has_function_privilege('anon', 'public.salvar_cliente(uuid, uuid, jsonb)', 'execute'), 'anon executa salvar_cliente';
end $$;
begin;
set local role anon;
do $$ begin
  assert (select count(*) from clientes) = 0, 'anon não pode ver clientes';
  assert (select count(*) from clientes_contato) = 0, 'anon não pode ver contatos';
end $$;
rollback;

\echo 'Testes do P6 passaram.'
