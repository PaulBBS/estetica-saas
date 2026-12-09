-- P2 Usuários e perfis: ajustes de permissão, convites e lista de acessos.

-- Ajustes finos por pessoa. Só estas chaves são aceitas.
--   desconto_max: até quantos % de desconto a pessoa pode dar (0 a 100)
--   ve_agenda_colegas: profissional vê a agenda das colegas, sem detalhes
create or replace function public.ajustes_validos(a jsonb)
returns boolean language sql immutable as $$
  select jsonb_typeof(a) = 'object'
    and not exists (
      select 1 from jsonb_object_keys(a) k where k not in ('desconto_max', 've_agenda_colegas')
    )
    and (not a ? 'desconto_max'
         or (jsonb_typeof(a -> 'desconto_max') = 'number' and (a ->> 'desconto_max')::numeric between 0 and 100))
    and (not a ? 've_agenda_colegas' or jsonb_typeof(a -> 've_agenda_colegas') = 'boolean');
$$;

alter table public.acessos add constraint ajustes_validos check (public.ajustes_validos(ajustes));
alter table public.convites
  add constraint convite_email_valido check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- Um convite pendente por e-mail em cada clínica.
create unique index convite_pendente_unico on public.convites (clinica_id, lower(email)) where aceito_em is null;

create trigger log_convites after insert or update or delete on public.convites
  for each row execute function public.registrar_alteracao();

-- Quem cria o convite fica registrado automaticamente.
create or replace function public.preencher_convite()
returns trigger language plpgsql as $$
begin
  new.email := lower(trim(new.email));
  new.criado_por := coalesce(new.criado_por, auth.uid());
  return new;
end $$;

create trigger convite_preencher before insert on public.convites
  for each row execute function public.preencher_convite();

-- Lista os acessos da clínica com o e-mail de cada pessoa. Só para o dono.
create or replace function public.listar_acessos(p_clinica uuid)
returns table (id uuid, usuario_id uuid, email text, papel public.papel, ativo boolean, ajustes jsonb, criado_em timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.sou_dono(p_clinica) then
    raise exception 'Só o dono vê a lista de acessos.' using errcode = '42501';
  end if;
  return query
    select a.id, a.usuario_id, u.email::text, a.papel, a.ativo, a.ajustes, a.criado_em
    from public.acessos a join auth.users u on u.id = a.usuario_id
    where a.clinica_id = p_clinica
    order by a.ativo desc, a.papel, u.email;
end $$;

-- Mostra a quem abre o link do convite para qual clínica e papel ele é.
-- Liberado sem login: quem tem o link (um código aleatório) pode ver só isto.
create or replace function public.ver_convite(p_token uuid)
returns table (clinica text, papel public.papel, email text, situacao text)
language sql stable security definer set search_path = public as $$
  select c.nome_fantasia, v.papel, v.email,
         case when v.aceito_em is not null then 'aceito'
              when v.expira_em < now() then 'expirado'
              else 'valido' end
  from public.convites v join public.clinicas c on c.id = v.clinica_id
  where v.token = p_token;
$$;

-- Aceita o convite: a pessoa logada precisa ter o mesmo e-mail do convite.
create or replace function public.aceitar_convite(p_token uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v public.convites%rowtype;
  meu_email text;
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para aceitar o convite.' using errcode = '42501';
  end if;
  select * into v from public.convites where token = p_token for update;
  if not found then raise exception 'Convite não encontrado.' using errcode = 'P0002'; end if;
  if v.aceito_em is not null then raise exception 'Este convite já foi usado.' using errcode = 'P0001'; end if;
  if v.expira_em < now() then raise exception 'Este convite expirou. Peça um novo ao dono da clínica.' using errcode = 'P0001'; end if;
  select lower(email) into meu_email from auth.users where id = auth.uid();
  if meu_email is distinct from v.email then
    raise exception 'Este convite foi enviado para outro e-mail.' using errcode = '42501';
  end if;

  insert into public.acessos (usuario_id, clinica_id, papel, ativo)
  values (auth.uid(), v.clinica_id, v.papel, true)
  on conflict (usuario_id, clinica_id) do update set papel = excluded.papel, ativo = true;

  update public.convites set aceito_em = now() where id = v.id;
  return v.clinica_id;
end $$;

revoke all on function public.listar_acessos(uuid) from public, anon;
revoke all on function public.aceitar_convite(uuid) from public, anon;
grant execute on function public.listar_acessos(uuid) to authenticated;
grant execute on function public.aceitar_convite(uuid) to authenticated;
grant execute on function public.ver_convite(uuid) to anon, authenticated;

-- Verificação em duas etapas obrigatória para o dono (decisão de 08/12):
-- o app exige o segundo fator antes de abrir qualquer tela para quem é dono.
-- A trava equivalente no banco (exigir aal2 nas regras do dono) entra quando o
-- projeto Supabase estiver ligado, porque depende do Auth real.
