-- Testes das correções da auditoria de 18/12/2026.
\set ON_ERROR_STOP on

\set ana  '00000000-0000-0000-0000-00000000a001'
\set lia  '00000000-0000-0000-0000-00000000b001'
\set bela '10000000-0000-0000-0000-000000000001'

\echo 'A-01 Dono sem o segundo fator confirmado vê a clínica, mas não altera nada'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
select set_config('teste.aal', 'aal1', true) as _aal \gset
update clinicas set sinal_percentual = 0 where id = :'bela';
do $$ begin
  assert (select count(*) from clinicas) = 1, 'Sem o segundo fator o dono ainda deve ver a clínica (para o app pedir o código)';
  assert (select count(*) from acessos) = 1, 'Sem o segundo fator o dono vê só o próprio acesso';
  assert (select count(*) from log_alteracoes) = 0, 'Sem o segundo fator o dono não lê o histórico';
  begin
    perform salvar_horarios('10000000-0000-0000-0000-000000000001', '[]'::jsonb);
    raise exception 'FALHOU: salvou horários sem o segundo fator';
  exception when insufficient_privilege then null;
  end;
  begin
    perform listar_acessos('10000000-0000-0000-0000-000000000001');
    raise exception 'FALHOU: listou acessos sem o segundo fator';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into convites (clinica_id, email, papel) values ('10000000-0000-0000-0000-000000000001', 'x@y.test', 'dono');
    raise exception 'FALHOU: convidou sem o segundo fator';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select sinal_percentual from clinicas where id = '10000000-0000-0000-0000-000000000001') = 30,
    'O sinal não pode ter mudado sem o segundo fator';
end $$;
rollback;

\echo 'A-01 Quem acabou de criar conta cria a clínica antes de cadastrar o segundo fator'
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000c009', 'nova@dona.test');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000c009', true) as _sub \gset
select set_config('teste.aal', 'aal1', true) as _aal \gset
do $$ begin
  perform criar_clinica('Studio Nova', 'cpf', '52998224725', '99988880000');
  assert (select count(*) from clinicas) = 1, 'A clínica nova deveria existir';
end $$;
rollback;

\echo 'A-02 O CNPJ/CPF da clínica não muda depois do cadastro'
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'ana', true) as _sub \gset
do $$ begin
  begin
    update clinicas set tipo_documento = 'cpf', documento = '52998224725' where id = '10000000-0000-0000-0000-000000000001';
    raise exception 'FALHOU: o documento da clínica foi trocado';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;

\echo 'A-03 Visitante sem login não executa funções internas'
do $$ begin
  assert not has_function_privilege('anon', 'public.salvar_horarios(uuid, jsonb)', 'execute'), 'anon executa salvar_horarios';
  assert not has_function_privilege('anon', 'public.sou_dono(uuid)', 'execute'), 'anon executa sou_dono';
  assert not has_function_privilege('anon', 'public.meu_papel(uuid)', 'execute'), 'anon executa meu_papel';
  assert has_function_privilege('anon', 'public.ver_convite(uuid)', 'execute'), 'anon precisa abrir o link do convite';
end $$;

\echo 'Testes da auditoria passaram.'
