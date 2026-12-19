-- P3 Profissionais, P4 Salas e P5 Serviços (versão simples, para a agenda) e o segmento da clínica.
-- Decisões de 18/12/2026:
-- * O sistema atende estética e saúde (médicos, fisioterapia, nutrição, biomedicina e enfermagem estética).
-- * Saúde usa prontuário; estética usa ficha de avaliação. Quem decide: a clínica (segmento),
--   o serviço (que registro gera) e a profissional (prontuário só com registro em conselho).
-- * Custos, ficha técnica e variações de serviço ficam para depois da agenda.

alter table public.clinicas
  add column segmento text not null default 'estetica' check (segmento in ('estetica', 'saude', 'ambos'));

-- Profissão → conselho que a regula. Profissões fora da lista não têm conselho.
create or replace function public.conselho_da_profissao(p text)
returns text language sql immutable as $$
  select case p
    when 'medica' then 'CRM'
    when 'biomedica' then 'CRBM'
    when 'dentista' then 'CRO'
    when 'enfermeira' then 'COREN'
    when 'fisioterapeuta' then 'CREFITO'
    when 'nutricionista' then 'CRN'
  end;
$$;

create table public.profissionais (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  usuario_id uuid references auth.users (id),
  nome_exibicao text not null check (length(trim(nome_exibicao)) > 1),
  nome_completo text,
  whatsapp text check (whatsapp is null or whatsapp ~ '^\d{10,13}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  profissao text not null check (profissao in (
    'esteticista', 'biomedica', 'medica', 'dentista', 'enfermeira', 'fisioterapeuta', 'nutricionista',
    'cabeleireira', 'manicure', 'depiladora', 'maquiadora', 'outra')),
  conselho text,
  registro_numero text,
  registro_uf char(2),
  cor text not null default '#1e74c2' check (cor ~ '^#[0-9a-fA-F]{6}$'),
  ordem int not null default 0,
  ativa boolean not null default true,
  criada_em timestamptz not null default now(),
  unique (id, clinica_id),
  unique (clinica_id, usuario_id),
  -- Profissão com conselho exige o conselho certo, número e UF do registro.
  constraint registro_coerente check (
    (public.conselho_da_profissao(profissao) is null and conselho is null)
    or (conselho = public.conselho_da_profissao(profissao)
        and length(trim(coalesce(registro_numero, ''))) > 0
        and registro_uf in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB',
                            'PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'))
  )
);

create table public.salas (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  tipo text not null default 'cabine' check (tipo in ('cabine', 'consultorio', 'sala_procedimento', 'outra')),
  ativa boolean not null default true,
  unique (id, clinica_id),
  unique (clinica_id, nome)
);

create table public.servicos (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 1),
  categoria text not null check (categoria in (
    'facial', 'corporal', 'capilar', 'injetaveis', 'laser_depilacao', 'unhas', 'sobrancelha_cilios',
    'massagem', 'maquiagem', 'consulta', 'fisioterapia', 'nutricao', 'outros')),
  descricao text,
  duracao_minutos int not null check (duracao_minutos between 5 and 600 and duracao_minutos % 5 = 0),
  preco_centavos int not null check (preco_centavos >= 0),
  preco_a_partir boolean not null default false,
  -- Que registro o atendimento gera: nenhum, ficha de avaliação (estética) ou prontuário (saúde).
  registro text not null default 'nenhum' check (registro in ('nenhum', 'avaliacao', 'prontuario')),
  online boolean not null default false,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (id, clinica_id),
  unique (clinica_id, nome)
);

-- Quem faz cada serviço e em que salas. A chave composta garante que tudo é da mesma clínica.
create table public.servico_profissionais (
  clinica_id uuid not null,
  servico_id uuid not null,
  profissional_id uuid not null,
  primary key (servico_id, profissional_id),
  foreign key (servico_id, clinica_id) references public.servicos (id, clinica_id) on delete cascade,
  foreign key (profissional_id, clinica_id) references public.profissionais (id, clinica_id) on delete cascade
);

create table public.servico_salas (
  clinica_id uuid not null,
  servico_id uuid not null,
  sala_id uuid not null,
  primary key (servico_id, sala_id),
  foreign key (servico_id, clinica_id) references public.servicos (id, clinica_id) on delete cascade,
  foreign key (sala_id, clinica_id) references public.salas (id, clinica_id) on delete cascade
);

-- Registro do serviço precisa combinar com o segmento da clínica,
-- e serviço com prontuário só pode ser feito por profissional com conselho.
create or replace function public.conferir_registro_servico()
returns trigger language plpgsql set search_path = public as $$
declare
  seg text;
  reg text;
begin
  if tg_table_name = 'servicos' then
    select segmento into seg from public.clinicas where id = new.clinica_id;
    if new.registro = 'prontuario' and seg = 'estetica' then
      raise exception 'Prontuário é para clínicas de saúde. Mude o segmento da clínica para "Saúde" ou "Estética e saúde".' using errcode = 'P0001';
    end if;
    if new.registro = 'avaliacao' and seg = 'saude' then
      raise exception 'Ficha de avaliação é para estética. Mude o segmento da clínica para "Estética" ou "Estética e saúde".' using errcode = 'P0001';
    end if;
    reg := new.registro;
    if reg = 'prontuario' and exists (
      select 1 from public.servico_profissionais sp join public.profissionais p on p.id = sp.profissional_id
      where sp.servico_id = new.id and p.conselho is null) then
      raise exception 'Serviço com prontuário só pode ser feito por profissional com registro em conselho.' using errcode = 'P0001';
    end if;
  else
    select registro into reg from public.servicos where id = new.servico_id;
    if reg = 'prontuario' and (select conselho from public.profissionais where id = new.profissional_id) is null then
      raise exception 'Serviço com prontuário só pode ser feito por profissional com registro em conselho.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

create trigger servico_registro before insert or update on public.servicos
  for each row execute function public.conferir_registro_servico();
create trigger servico_profissional_registro before insert or update on public.servico_profissionais
  for each row execute function public.conferir_registro_servico();

-- Ao mudar profissão de quem faz serviço com prontuário para uma sem conselho.
create or replace function public.conferir_profissional_prontuario()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.conselho is null and exists (
    select 1 from public.servico_profissionais sp join public.servicos s on s.id = sp.servico_id
    where sp.profissional_id = new.id and s.registro = 'prontuario') then
    raise exception 'Esta profissional faz serviços com prontuário: ela precisa de registro em conselho.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger profissional_prontuario before update on public.profissionais
  for each row execute function public.conferir_profissional_prontuario();

-- Ao mudar o segmento da clínica, os serviços já cadastrados precisam continuar coerentes.
create or replace function public.conferir_segmento()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.segmento = 'estetica' and exists (select 1 from public.servicos where clinica_id = new.id and registro = 'prontuario' and ativo) then
    raise exception 'Há serviços ativos com prontuário. Mude esses serviços antes de deixar a clínica só como estética.' using errcode = 'P0001';
  end if;
  if new.segmento = 'saude' and exists (select 1 from public.servicos where clinica_id = new.id and registro = 'avaliacao' and ativo) then
    raise exception 'Há serviços ativos com ficha de avaliação. Mude esses serviços antes de deixar a clínica só como saúde.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger clinica_segmento before update of segmento on public.clinicas
  for each row execute function public.conferir_segmento();

create trigger log_profissionais after insert or update or delete on public.profissionais
  for each row execute function public.registrar_alteracao();
create trigger log_salas after insert or update or delete on public.salas
  for each row execute function public.registrar_alteracao();
create trigger log_servicos after insert or update or delete on public.servicos
  for each row execute function public.registrar_alteracao();

-- Acesso: toda a equipe vê os cadastros (a agenda precisa deles); só o dono cadastra e altera.
-- Sem exclusão de profissional, sala ou serviço: inativar. Os vínculos serviço↔profissional/sala podem ser desfeitos.
alter table public.profissionais enable row level security;
alter table public.salas enable row level security;
alter table public.servicos enable row level security;
alter table public.servico_profissionais enable row level security;
alter table public.servico_salas enable row level security;

create policy profissional_ver on public.profissionais for select to authenticated using (public.tem_acesso(clinica_id));
create policy profissional_criar on public.profissionais for insert to authenticated with check (public.sou_dono(clinica_id));
create policy profissional_editar on public.profissionais for update to authenticated
  using (public.sou_dono(clinica_id)) with check (public.sou_dono(clinica_id));

create policy sala_ver on public.salas for select to authenticated using (public.tem_acesso(clinica_id));
create policy sala_criar on public.salas for insert to authenticated with check (public.sou_dono(clinica_id));
create policy sala_editar on public.salas for update to authenticated
  using (public.sou_dono(clinica_id)) with check (public.sou_dono(clinica_id));

create policy servico_ver on public.servicos for select to authenticated using (public.tem_acesso(clinica_id));
create policy servico_criar on public.servicos for insert to authenticated with check (public.sou_dono(clinica_id));
create policy servico_editar on public.servicos for update to authenticated
  using (public.sou_dono(clinica_id)) with check (public.sou_dono(clinica_id));

create policy sp_ver on public.servico_profissionais for select to authenticated using (public.tem_acesso(clinica_id));
create policy sp_dono on public.servico_profissionais for all to authenticated
  using (public.sou_dono(clinica_id)) with check (public.sou_dono(clinica_id));
create policy ss_ver on public.servico_salas for select to authenticated using (public.tem_acesso(clinica_id));
create policy ss_dono on public.servico_salas for all to authenticated
  using (public.sou_dono(clinica_id)) with check (public.sou_dono(clinica_id));

revoke execute on function public.conferir_registro_servico() from public, anon;
revoke execute on function public.conferir_profissional_prontuario() from public, anon;
revoke execute on function public.conferir_segmento() from public, anon;
