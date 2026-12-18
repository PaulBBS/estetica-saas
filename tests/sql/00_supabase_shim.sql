-- Imita o mínimo do Supabase para rodar os testes num Postgres comum.
-- Não faz parte das migrations: no Supabase real, isso já existe.

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key,
  email text
);

create or replace function auth.uid()
returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

-- auth.jwt() do Supabase devolve o token da sessão. Aqui ele é montado a partir de
-- request.jwt.claim.sub e de teste.aal (padrão aal2, ou seja, segundo fator confirmado).
create or replace function auth.jwt()
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'sub', current_setting('request.jwt.claim.sub', true),
    'aal', coalesce(nullif(current_setting('teste.aal', true), ''), 'aal2')
  );
$$;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
end $$;

grant usage on schema public, auth to authenticated, anon;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, anon;
alter default privileges in schema public grant usage, select on sequences to authenticated, anon;
