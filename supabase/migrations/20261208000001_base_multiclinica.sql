-- Base multi-clínica: clínicas (P1), acessos e convites (P2) e histórico de alterações.
-- Regra de ouro: toda tabela tem clinica_id e o isolamento é feito por RLS no banco.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Validação de documentos
-- ---------------------------------------------------------------------------

create or replace function public.cpf_valido(doc text)
returns boolean language plpgsql immutable as $$
declare
  d text := regexp_replace(coalesce(doc, ''), '\D', '', 'g');
  soma int; resto int; i int;
begin
  if length(d) <> 11 or d ~ '^(\d)\1{10}$' then return false; end if;
  soma := 0;
  for i in 1..9 loop soma := soma + substr(d, i, 1)::int * (11 - i); end loop;
  resto := (soma * 10) % 11; if resto = 10 then resto := 0; end if;
  if resto <> substr(d, 10, 1)::int then return false; end if;
  soma := 0;
  for i in 1..10 loop soma := soma + substr(d, i, 1)::int * (12 - i); end loop;
  resto := (soma * 10) % 11; if resto = 10 then resto := 0; end if;
  return resto = substr(d, 11, 1)::int;
end $$;

create or replace function public.cnpj_valido(doc text)
returns boolean language plpgsql immutable as $$
declare
  d text := regexp_replace(coalesce(doc, ''), '\D', '', 'g');
  pesos1 int[] := array[5,4,3,2,9,8,7,6,5,4,3,2];
  pesos2 int[] := array[6,5,4,3,2,9,8,7,6,5,4,3,2];
  soma int; resto int; dv1 int; dv2 int; i int;
begin
  if length(d) <> 14 or d ~ '^(\d)\1{13}$' then return false; end if;
  soma := 0;
  for i in 1..12 loop soma := soma + substr(d, i, 1)::int * pesos1[i]; end loop;
  resto := soma % 11; dv1 := case when resto < 2 then 0 else 11 - resto end;
  soma := 0;
  for i in 1..13 loop soma := soma + substr(d, i, 1)::int * pesos2[i]; end loop;
  resto := soma % 11; dv2 := case when resto < 2 then 0 else 11 - resto end;
  return dv1 = substr(d, 13, 1)::int and dv2 = substr(d, 14, 1)::int;
end $$;

-- ---------------------------------------------------------------------------
-- P1 Clínica
-- ---------------------------------------------------------------------------

create type public.papel as enum ('dono', 'recepcao', 'profissional');

create table public.clinicas (
  id uuid primary key default gen_random_uuid(),
  nome_fantasia text not null check (length(trim(nome_fantasia)) > 0),
  razao_social text,
  tipo_documento text not null check (tipo_documento in ('cnpj', 'cpf')),
  documento text not null unique,
  inscricao_municipal text,
  logo_url text,
  -- contato
  whatsapp text not null check (length(regexp_replace(whatsapp, '\D', '', 'g')) between 10 and 13),
  telefone text,
  email text,
  instagram text,
  site text,
  -- endereço
  cep text,
  logradouro text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  uf char(2),
  codigo_ibge text,
  -- país e região
  pais char(2) not null default 'BR',
  moeda char(3) not null default 'BRL',
  fuso text not null default 'America/Sao_Paulo',
  idioma text not null default 'pt-BR',
  -- funcionamento
  grade_minutos int not null default 15 check (grade_minutos in (5, 10, 15, 30)),
  higienizacao_minutos int not null default 0 check (higienizacao_minutos between 0 and 120),
  -- agendamento online
  online_ativo boolean not null default false,
  online_antecedencia_min_horas int not null default 2 check (online_antecedencia_min_horas >= 0),
  online_antecedencia_max_dias int not null default 60 check (online_antecedencia_max_dias > 0),
  sinal_percentual numeric(5, 2) not null default 0 check (sinal_percentual between 0 and 100),
  sinal_prazo_minutos int not null default 30 check (sinal_prazo_minutos > 0),
  politica_cancelamento text,
  -- privacidade (decisão de 08/12: oculto por padrão, a clínica pode liberar)
  profissional_ve_contato boolean not null default false,
  ativa boolean not null default true,
  criada_em timestamptz not null default now(),
  constraint documento_valido check (
    (tipo_documento = 'cnpj' and public.cnpj_valido(documento))
    or (tipo_documento = 'cpf' and public.cpf_valido(documento))
  ),
  constraint documento_so_digitos check (documento ~ '^\d+$')
);

comment on table public.clinicas is 'P1 Clínica. Aceita CNPJ ou CPF (autônoma), decisão de 08/12.';

create table public.horarios_funcionamento (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  dia_semana smallint not null check (dia_semana between 0 and 6), -- 0 = domingo
  turno smallint not null check (turno in (1, 2)),
  abre time not null,
  fecha time not null,
  check (fecha > abre),
  unique (clinica_id, dia_semana, turno)
);

create table public.dias_fechados (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  data date not null,
  motivo text,
  unique (clinica_id, data)
);

-- ---------------------------------------------------------------------------
-- P2 Usuários e perfis
-- ---------------------------------------------------------------------------

create table public.acessos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users (id) on delete cascade,
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  papel public.papel not null,
  ativo boolean not null default true,
  ajustes jsonb not null default '{}'::jsonb, -- ex.: {"desconto_max": 10, "ve_agenda_colegas": true}
  criado_em timestamptz not null default now(),
  unique (usuario_id, clinica_id)
);

create table public.convites (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  email text not null,
  papel public.papel not null,
  token uuid not null default gen_random_uuid() unique,
  expira_em timestamptz not null default now() + interval '72 hours',
  aceito_em timestamptz,
  criado_por uuid references auth.users (id),
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Histórico de alterações (comum a todos os formulários)
-- ---------------------------------------------------------------------------

create table public.log_alteracoes (
  id bigint generated always as identity primary key,
  clinica_id uuid not null,
  tabela text not null,
  registro_id uuid,
  acao text not null check (acao in ('INSERT', 'UPDATE', 'DELETE')),
  antes jsonb,
  depois jsonb,
  usuario_id uuid,
  feito_em timestamptz not null default now()
);

create index on public.log_alteracoes (clinica_id, feito_em desc);

create or replace function public.registrar_alteracao()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  linha jsonb := to_jsonb(coalesce(new, old));
  clinica uuid := coalesce((linha ->> 'clinica_id')::uuid, (linha ->> 'id')::uuid);
begin
  insert into public.log_alteracoes (clinica_id, tabela, registro_id, acao, antes, depois, usuario_id)
  values (
    clinica,
    tg_table_name,
    (linha ->> 'id')::uuid,
    tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    auth.uid()
  );
  return coalesce(new, old);
end $$;

create trigger log_clinicas after insert or update or delete on public.clinicas
  for each row execute function public.registrar_alteracao();
create trigger log_horarios after insert or update or delete on public.horarios_funcionamento
  for each row execute function public.registrar_alteracao();
create trigger log_dias_fechados after insert or update or delete on public.dias_fechados
  for each row execute function public.registrar_alteracao();
create trigger log_acessos after insert or update or delete on public.acessos
  for each row execute function public.registrar_alteracao();

-- ---------------------------------------------------------------------------
-- Funções de acesso (usadas pelas regras de RLS)
-- ---------------------------------------------------------------------------

create or replace function public.tem_acesso(c uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.acessos a
    where a.clinica_id = c and a.usuario_id = auth.uid() and a.ativo
  );
$$;

create or replace function public.meu_papel(c uuid)
returns public.papel language sql stable security definer set search_path = public as $$
  select a.papel from public.acessos a
  where a.clinica_id = c and a.usuario_id = auth.uid() and a.ativo;
$$;

create or replace function public.sou_dono(c uuid)
returns boolean language sql stable as $$
  select coalesce(public.meu_papel(c) = 'dono', false);
$$;

-- A clínica precisa de pelo menos um dono ativo.
create or replace function public.proteger_ultimo_dono()
returns trigger language plpgsql as $$
begin
  if old.papel = 'dono' and old.ativo
     and (tg_op = 'DELETE' or not new.ativo or new.papel <> 'dono')
     and not exists (
       select 1 from public.acessos a
       where a.clinica_id = old.clinica_id and a.id <> old.id and a.papel = 'dono' and a.ativo
     )
  then
    raise exception 'A clínica precisa de pelo menos um dono ativo.' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end $$;

create trigger ultimo_dono before update or delete on public.acessos
  for each row execute function public.proteger_ultimo_dono();

-- Cria a clínica e dá ao usuário logado o papel de dono, numa operação só.
create or replace function public.criar_clinica(
  p_nome_fantasia text,
  p_tipo_documento text,
  p_documento text,
  p_whatsapp text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  nova uuid;
begin
  if auth.uid() is null then
    raise exception 'É preciso estar logado para criar uma clínica.';
  end if;
  insert into public.clinicas (nome_fantasia, tipo_documento, documento, whatsapp)
  values (p_nome_fantasia, p_tipo_documento, regexp_replace(p_documento, '\D', '', 'g'), p_whatsapp)
  returning id into nova;
  insert into public.acessos (usuario_id, clinica_id, papel) values (auth.uid(), nova, 'dono');
  return nova;
end $$;

-- ---------------------------------------------------------------------------
-- Regras de acesso por linha (RLS)
-- ---------------------------------------------------------------------------

alter table public.clinicas enable row level security;
alter table public.horarios_funcionamento enable row level security;
alter table public.dias_fechados enable row level security;
alter table public.acessos enable row level security;
alter table public.convites enable row level security;
alter table public.log_alteracoes enable row level security;

-- Clínica: quem tem acesso vê; só o dono altera. Criação só pela função criar_clinica.
create policy clinica_ver on public.clinicas for select to authenticated
  using (public.tem_acesso(id));
create policy clinica_editar on public.clinicas for update to authenticated
  using (public.sou_dono(id)) with check (public.sou_dono(id));

-- Horários e dias fechados: todos da clínica veem; só o dono altera.
create policy horario_ver on public.horarios_funcionamento for select to authenticated
  using (public.tem_acesso(clinica_id));
create policy horario_dono on public.horarios_funcionamento for all to authenticated
  using (public.sou_dono(clinica_id)) with check (public.sou_dono(clinica_id));

create policy fechado_ver on public.dias_fechados for select to authenticated
  using (public.tem_acesso(clinica_id));
create policy fechado_dono on public.dias_fechados for all to authenticated
  using (public.sou_dono(clinica_id)) with check (public.sou_dono(clinica_id));

-- Acessos: cada um vê o próprio; o dono vê e gerencia todos da clínica.
create policy acesso_ver on public.acessos for select to authenticated
  using (usuario_id = auth.uid() or public.sou_dono(clinica_id));
create policy acesso_dono on public.acessos for all to authenticated
  using (public.sou_dono(clinica_id)) with check (public.sou_dono(clinica_id));

-- Convites e histórico: só o dono.
create policy convite_dono on public.convites for all to authenticated
  using (public.sou_dono(clinica_id)) with check (public.sou_dono(clinica_id));
create policy log_dono on public.log_alteracoes for select to authenticated
  using (public.sou_dono(clinica_id));

revoke all on function public.criar_clinica(text, text, text, text) from public, anon;
grant execute on function public.criar_clinica(text, text, text, text) to authenticated;
