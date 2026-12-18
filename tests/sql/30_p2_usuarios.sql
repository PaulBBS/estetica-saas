-- Testes do P2 Usuários e perfis: convites, aceite, permissões e ajustes.
\set ON_ERROR_STOP on

\set ana   '00000000-0000-0000-0000-00000000a001'
\set rita  '00000000-0000-0000-0000-00000000a002'
\set carla '00000000-0000-0000-0000-00000000a003'
\set lia   '00000000-0000-0000-0000-00000000b001'
\set bela  '10000000-0000-0000-0000-000000000001'
\set novo  '00000000-0000-0000-0000-00000000c002'

\echo 'P2.1 O dono convida, o convidado aceita com o mesmo e-mail e ganha o papel'
begin;
insert into auth.users (id, email) values (:'novo', 'julia@belaforma.test');
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
insert into convites (clinica_id, email, papel) values (:'bela', ' Julia@BelaForma.test ', 'profissional')
returning set_config('teste.token', token::text, true) as _tk \gset
do $$ begin
  assert (select email from convites) = 'julia@belaforma.test', 'O e-mail deveria ser guardado em minúsculas';
  assert (select criado_por from convites) = '00000000-0000-0000-0000-00000000a001', 'Deveria registrar quem convidou';
end $$;
set local role anon;
do $$ begin
  assert (select situacao from ver_convite(current_setting('teste.token')::uuid)) = 'valido',
    'Quem tem o link deveria ver o convite como válido, mesmo sem login';
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'novo', true) as _sub \gset
do $$ begin
  perform aceitar_convite(current_setting('teste.token')::uuid);
  assert (select count(*) from clinicas) = 1, 'Quem aceitou deveria passar a ver a clínica';
  assert public.meu_papel('10000000-0000-0000-0000-000000000001') = 'profissional', 'Deveria entrar como profissional';
  begin
    perform aceitar_convite(current_setting('teste.token')::uuid);
    raise exception 'FALHOU: o convite foi usado duas vezes';
  exception when raise_exception then
    if sqlerrm not like 'Este convite já foi usado%' then raise; end if;
  end;
end $$;
rollback;

\echo 'P2.2 Convite enviado para outro e-mail não pode ser aceito'
begin;
insert into auth.users (id, email) values (:'novo', 'outra@pessoa.test');
insert into convites (clinica_id, email, papel) values (:'bela', 'julia@belaforma.test', 'recepcao')
returning set_config('teste.token', token::text, true) as _tk \gset
set local role authenticated;
select set_config('request.jwt.claim.sub', :'novo', true) as _sub \gset
do $$ begin
  begin
    perform aceitar_convite(current_setting('teste.token')::uuid);
    raise exception 'FALHOU: aceitou convite de outro e-mail';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from clinicas) = 0, 'Quem tem outro e-mail não pode entrar na clínica';
end $$;
rollback;

\echo 'P2.3 Convite expirado é recusado'
begin;
insert into auth.users (id, email) values (:'novo', 'julia@belaforma.test');
insert into convites (clinica_id, email, papel, expira_em)
values (:'bela', 'julia@belaforma.test', 'recepcao', now() - interval '1 hour')
returning set_config('teste.token', token::text, true) as _tk \gset
set local role authenticated;
select set_config('request.jwt.claim.sub', :'novo', true) as _sub \gset
do $$ begin
  begin
    perform aceitar_convite(current_setting('teste.token')::uuid);
    raise exception 'FALHOU: aceitou convite expirado';
  exception when raise_exception then
    if sqlerrm not like 'Este convite expirou%' then raise; end if;
  end;
  assert (select count(*) from clinicas) = 0, 'Convite expirado não pode dar acesso';
end $$;
rollback;

\echo 'P2.4 Só o dono convida; outra clínica não vê os convites'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
do $$ begin
  begin
    insert into convites (clinica_id, email, papel) values ('10000000-0000-0000-0000-000000000001', 'x@y.test', 'dono');
    raise exception 'FALHOU: a recepção criou um convite';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
insert into convites (clinica_id, email, papel) values (:'bela', 'x@y.test', 'recepcao');
select set_config('request.jwt.claim.sub', :'lia', true) as _sub \gset
do $$ begin assert (select count(*) from convites) = 0, 'A Lumi não pode ver convites da Bela Forma'; end $$;
rollback;

\echo 'P2.5 Não há dois convites pendentes para o mesmo e-mail na mesma clínica'
begin;
do $$ begin
  insert into convites (clinica_id, email, papel) values ('10000000-0000-0000-0000-000000000001', 'x@y.test', 'recepcao');
  begin
    insert into convites (clinica_id, email, papel) values ('10000000-0000-0000-0000-000000000001', 'X@Y.test', 'profissional');
    raise exception 'FALHOU: aceitou convite duplicado';
  exception when unique_violation then null;
  end;
end $$;
rollback;

\echo 'P2.6 A lista de acessos com e-mail é só do dono'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
do $$ begin
  assert (select count(*) from listar_acessos('10000000-0000-0000-0000-000000000001')) = 3, 'O dono deveria ver os 3 acessos';
  assert (select email from listar_acessos('10000000-0000-0000-0000-000000000001') where papel = 'recepcao') = 'rita@belaforma.test',
    'A lista deveria trazer o e-mail';
end $$;
select set_config('request.jwt.claim.sub', :'rita', true) as _sub \gset
do $$ begin
  begin
    perform listar_acessos('10000000-0000-0000-0000-000000000001');
    raise exception 'FALHOU: a recepção viu a lista de acessos';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;

\echo 'P2.7 O dono ajusta permissões, bloqueia e reativa; ajustes inválidos são recusados'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
update acessos set ajustes = '{"desconto_max": 5}' where usuario_id = :'rita';
update acessos set ajustes = '{"ve_agenda_colegas": true}', ativo = false where usuario_id = :'carla';
do $$ begin
  assert (select (ajustes ->> 'desconto_max')::int from acessos where usuario_id = '00000000-0000-0000-0000-00000000a002') = 5,
    'O limite de desconto da recepção deveria ser 5%';
  assert not (select ativo from acessos where usuario_id = '00000000-0000-0000-0000-00000000a003'), 'A profissional deveria estar bloqueada';
  begin
    update acessos set ajustes = '{"desconto_max": 150}' where usuario_id = '00000000-0000-0000-0000-00000000a002';
    raise exception 'FALHOU: aceitou desconto de 150%%';
  exception when check_violation then null;
  end;
  begin
    update acessos set ajustes = '{"ve_tudo": true}' where usuario_id = '00000000-0000-0000-0000-00000000a002';
    raise exception 'FALHOU: aceitou ajuste desconhecido';
  exception when check_violation then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', :'carla', true) as _sub \gset
do $$ begin assert (select count(*) from clinicas) = 0, 'Profissional bloqueada não pode ver a clínica'; end $$;
rollback;

\echo 'Testes do P2 passaram.'
