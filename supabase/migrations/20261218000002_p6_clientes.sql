-- P6 Cadastro de clientes (v1, primeira parte): ficha, contato, busca e duplicidade.
-- Anamnese, consentimentos LGPD, registro de acessos, importação e mesclagem entram nas próximas partes.
--
-- Os dados de contato e documentos ficam numa tabela separada (clientes_contato) para que a regra
-- "profissional não vê telefone e e-mail, a menos que a clínica libere" seja garantida pelo banco.

-- A clínica decide se o CPF da cliente é obrigatório (decisão de 08/12: só quando emite nota fiscal).
alter table public.clinicas add column exige_cpf_cliente boolean not null default false;

-- Busca sem acento: "jose" encontra "José".
create or replace function public.sem_acento(t text)
returns text language sql immutable as $$
  select lower(translate(coalesce(t, ''),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
    'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn'));
$$;

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 1),
  nome_social text,
  nascimento date check (nascimento between date '1900-01-01' and current_date),
  genero text check (genero in ('feminino', 'masculino', 'nao_binario', 'prefere_nao_informar')),
  profissao text,
  origem text check (origem in ('instagram', 'indicacao', 'google', 'facebook', 'tiktok', 'passou_na_frente', 'parceria', 'outro')),
  indicada_por uuid references public.clientes (id),
  etiquetas text[] not null default '{}',
  observacoes text,
  ativa boolean not null default true,
  origem_cadastro text not null default 'recepcao' check (origem_cadastro in ('recepcao', 'online', 'importacao')),
  criada_em timestamptz not null default now(),
  busca text not null default ''
);

create index clientes_clinica on public.clientes (clinica_id, ativa, nome);

create table public.clientes_contato (
  cliente_id uuid primary key references public.clientes (id) on delete cascade,
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  whatsapp text not null check (whatsapp ~ '^\d{10,13}$'),
  telefone text check (telefone is null or telefone ~ '^\d{10,13}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  cpf text check (cpf is null or public.cpf_valido(cpf)),
  cep text check (cep is null or cep ~ '^\d{8}$'),
  logradouro text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  uf char(2) check (
    uf is null or uf in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB',
                         'PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO')
  ),
  responsavel_nome text,
  responsavel_telefone text check (responsavel_telefone is null or responsavel_telefone ~ '^\d{10,13}$'),
  responsavel_cpf text check (responsavel_cpf is null or public.cpf_valido(responsavel_cpf)),
  busca text not null default '',
  constraint whatsapp_unico unique (clinica_id, whatsapp),
  constraint cpf_unico unique (clinica_id, cpf)
);

comment on table public.clientes_contato is 'P6. Contato e documentos da cliente. Profissional só vê se a clínica liberar.';

-- Mantém os campos de busca: nome, nome social e etiquetas; e telefones, CPF e e-mail.
create or replace function public.preencher_busca_cliente()
returns trigger language plpgsql as $$
begin
  if tg_table_name = 'clientes' then
    new.busca := public.sem_acento(concat_ws(' ', new.nome, new.nome_social, array_to_string(new.etiquetas, ' ')));
  else
    new.busca := concat_ws(' ', new.whatsapp, new.telefone, new.cpf, lower(new.email));
  end if;
  return new;
end $$;

create trigger clientes_busca before insert or update on public.clientes
  for each row execute function public.preencher_busca_cliente();
create trigger contato_busca before insert or update on public.clientes_contato
  for each row execute function public.preencher_busca_cliente();

-- Regras que cruzam as duas tabelas, conferidas no fim da operação:
-- toda cliente tem WhatsApp; menor de 18 anos tem responsável; CPF quando a clínica exige;
-- quem indicou é cliente da mesma clínica; o contato pertence à mesma clínica da cliente.
create or replace function public.validar_cliente(p_cliente uuid)
returns void language plpgsql stable set search_path = public as $$
declare
  cli public.clientes%rowtype;
  con public.clientes_contato%rowtype;
begin
  select * into cli from public.clientes where id = p_cliente;
  if not found then return; end if;
  select * into con from public.clientes_contato where cliente_id = cli.id;

  if not found then
    raise exception 'Informe o WhatsApp da cliente.' using errcode = 'P0001';
  end if;
  if con.clinica_id <> cli.clinica_id then
    raise exception 'Contato e cliente precisam ser da mesma clínica.' using errcode = 'P0001';
  end if;
  if cli.nascimento > current_date - interval '18 years'
     and (con.responsavel_nome is null or con.responsavel_telefone is null) then
    raise exception 'Cliente menor de 18 anos: informe o nome e o telefone do responsável.' using errcode = 'P0001';
  end if;
  if con.cpf is null and (select exige_cpf_cliente from public.clinicas where id = cli.clinica_id) then
    raise exception 'Esta clínica exige o CPF da cliente.' using errcode = 'P0001';
  end if;
  if cli.indicada_por is not null
     and not exists (select 1 from public.clientes i where i.id = cli.indicada_por and i.clinica_id = cli.clinica_id) then
    raise exception 'A cliente que indicou precisa ser desta clínica.' using errcode = 'P0001';
  end if;
end $$;

create or replace function public.conferir_cliente()
returns trigger language plpgsql as $$
begin
  perform public.validar_cliente(case when tg_table_name = 'clientes' then (to_jsonb(new) ->> 'id')::uuid
                                      else (to_jsonb(new) ->> 'cliente_id')::uuid end);
  return null;
end $$;

create constraint trigger cliente_completa after insert or update on public.clientes
  deferrable initially deferred for each row execute function public.conferir_cliente();
create constraint trigger contato_completo after insert or update on public.clientes_contato
  deferrable initially deferred for each row execute function public.conferir_cliente();

create trigger log_clientes after insert or update or delete on public.clientes
  for each row execute function public.registrar_alteracao();
create trigger log_clientes_contato after insert or update or delete on public.clientes_contato
  for each row execute function public.registrar_alteracao();

-- ---------------------------------------------------------------------------
-- Quem vê e quem cadastra
-- ---------------------------------------------------------------------------

-- Dono (com o segundo fator) e recepção cadastram e veem todas as clientes.
create or replace function public.cuido_de_clientes(c uuid)
returns boolean language sql stable as $$
  select public.sou_dono(c) or coalesce(public.meu_papel(c) = 'recepcao', false);
$$;

-- Profissional vê só as clientes que atendeu ou que têm horário com ela. Como a agenda ainda
-- não existe, hoje a profissional não vê nenhuma cliente; esta função ganha essa regra com a agenda.
create or replace function public.vejo_cliente(c uuid, cliente uuid)
returns boolean language sql stable as $$
  select public.cuido_de_clientes(c);
$$;

alter table public.clientes enable row level security;
alter table public.clientes_contato enable row level security;

create policy cliente_ver on public.clientes for select to authenticated
  using (public.vejo_cliente(clinica_id, id));
create policy cliente_criar on public.clientes for insert to authenticated
  with check (public.cuido_de_clientes(clinica_id));
create policy cliente_editar on public.clientes for update to authenticated
  using (public.cuido_de_clientes(clinica_id)) with check (public.cuido_de_clientes(clinica_id));
-- Sem regra de exclusão: cliente com histórico nunca é apagada, é inativada (e, a pedido, anonimizada).

-- Contato: dono e recepção; profissional só se a clínica liberar e se ela puder ver a cliente.
create policy contato_ver on public.clientes_contato for select to authenticated
  using (
    public.cuido_de_clientes(clinica_id)
    or (public.vejo_cliente(clinica_id, cliente_id)
        and (select profissional_ve_contato from public.clinicas where id = clinica_id))
  );
create policy contato_criar on public.clientes_contato for insert to authenticated
  with check (public.cuido_de_clientes(clinica_id));
create policy contato_editar on public.clientes_contato for update to authenticated
  using (public.cuido_de_clientes(clinica_id)) with check (public.cuido_de_clientes(clinica_id));

-- ---------------------------------------------------------------------------
-- Funções usadas pelas telas
-- ---------------------------------------------------------------------------

-- Lista e busca. Roda com as permissões de quem chama: o contato só aparece para quem pode vê-lo.
create or replace function public.buscar_clientes(p_clinica uuid, p_termo text default '', p_inativas boolean default false)
returns table (
  id uuid, nome text, nome_social text, nascimento date, etiquetas text[], ativa boolean,
  whatsapp text, email text, criada_em timestamptz
)
language sql stable security invoker set search_path = public as $$
  with t as (
    select public.sem_acento(trim(coalesce(p_termo, ''))) as texto,
           regexp_replace(coalesce(p_termo, ''), '\D', '', 'g') as digitos
  )
  select c.id, c.nome, c.nome_social, c.nascimento, c.etiquetas, c.ativa, k.whatsapp, k.email, c.criada_em
  from public.clientes c
  left join public.clientes_contato k on k.cliente_id = c.id
  cross join t
  where c.clinica_id = p_clinica
    and (p_inativas or c.ativa)
    and (
      t.texto = ''
      or c.busca like '%' || t.texto || '%'
      or k.busca like '%' || t.texto || '%'
      or (length(t.digitos) >= 3 and k.busca like '%' || t.digitos || '%')
    )
  order by c.nome
  limit 200;
$$;

-- Cria ou altera a cliente e o contato numa operação só.
-- p: {"nome":..., "whatsapp":..., "cpf":..., ...}; p_id nulo cria uma nova.
create or replace function public.salvar_cliente(p_clinica uuid, p_id uuid, p jsonb)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid := p_id;
  so_digitos constant text := '\D';
begin
  if not public.cuido_de_clientes(p_clinica) then
    raise exception 'Só o dono e a recepção cadastram clientes.' using errcode = '42501';
  end if;

  if v_id is null then
    insert into public.clientes (clinica_id, nome, nome_social, nascimento, genero, profissao, origem,
                                 indicada_por, etiquetas, observacoes)
    values (p_clinica, trim(p ->> 'nome'), nullif(trim(p ->> 'nome_social'), ''), nullif(p ->> 'nascimento', '')::date,
            nullif(p ->> 'genero', ''), nullif(trim(p ->> 'profissao'), ''), nullif(p ->> 'origem', ''),
            nullif(p ->> 'indicada_por', '')::uuid,
            coalesce(array(select trim(e) from jsonb_array_elements_text(coalesce(p -> 'etiquetas', '[]')) e where trim(e) <> ''), '{}'),
            nullif(trim(p ->> 'observacoes'), ''))
    returning id into v_id;
  else
    update public.clientes set
      nome = trim(p ->> 'nome'),
      nome_social = nullif(trim(p ->> 'nome_social'), ''),
      nascimento = nullif(p ->> 'nascimento', '')::date,
      genero = nullif(p ->> 'genero', ''),
      profissao = nullif(trim(p ->> 'profissao'), ''),
      origem = nullif(p ->> 'origem', ''),
      indicada_por = nullif(p ->> 'indicada_por', '')::uuid,
      etiquetas = coalesce(array(select trim(e) from jsonb_array_elements_text(coalesce(p -> 'etiquetas', '[]')) e where trim(e) <> ''), '{}'),
      observacoes = nullif(trim(p ->> 'observacoes'), '')
    where id = v_id and clinica_id = p_clinica;
    if not found then raise exception 'Cliente não encontrada.' using errcode = 'P0002'; end if;
  end if;

  insert into public.clientes_contato as k (cliente_id, clinica_id, whatsapp, telefone, email, cpf, cep, logradouro, numero,
                                            complemento, bairro, cidade, uf, responsavel_nome, responsavel_telefone, responsavel_cpf)
  values (v_id, p_clinica,
          regexp_replace(coalesce(p ->> 'whatsapp', ''), so_digitos, '', 'g'),
          nullif(regexp_replace(coalesce(p ->> 'telefone', ''), so_digitos, '', 'g'), ''),
          nullif(lower(trim(p ->> 'email')), ''),
          nullif(regexp_replace(coalesce(p ->> 'cpf', ''), so_digitos, '', 'g'), ''),
          nullif(regexp_replace(coalesce(p ->> 'cep', ''), so_digitos, '', 'g'), ''),
          nullif(trim(p ->> 'logradouro'), ''), nullif(trim(p ->> 'numero'), ''), nullif(trim(p ->> 'complemento'), ''),
          nullif(trim(p ->> 'bairro'), ''), nullif(trim(p ->> 'cidade'), ''), nullif(upper(trim(p ->> 'uf')), ''),
          nullif(trim(p ->> 'responsavel_nome'), ''),
          nullif(regexp_replace(coalesce(p ->> 'responsavel_telefone', ''), so_digitos, '', 'g'), ''),
          nullif(regexp_replace(coalesce(p ->> 'responsavel_cpf', ''), so_digitos, '', 'g'), ''))
  on conflict (cliente_id) do update set
    whatsapp = excluded.whatsapp, telefone = excluded.telefone, email = excluded.email, cpf = excluded.cpf,
    cep = excluded.cep, logradouro = excluded.logradouro, numero = excluded.numero, complemento = excluded.complemento,
    bairro = excluded.bairro, cidade = excluded.cidade, uf = excluded.uf, responsavel_nome = excluded.responsavel_nome,
    responsavel_telefone = excluded.responsavel_telefone, responsavel_cpf = excluded.responsavel_cpf;

  -- Confere já as regras entre as tabelas, para a tela receber a mensagem certa.
  perform public.validar_cliente(v_id);
  return v_id;
exception
  when unique_violation then
    if sqlerrm like '%whatsapp_unico%' then
      raise exception 'Já existe cliente com este WhatsApp nesta clínica.' using errcode = '23505';
    elsif sqlerrm like '%cpf_unico%' then
      raise exception 'Já existe cliente com este CPF nesta clínica.' using errcode = '23505';
    end if;
    raise;
  when check_violation then
    if sqlerrm like '%responsavel_cpf%' then
      raise exception 'CPF do responsável inválido. Confira os números.' using errcode = '23514';
    elsif sqlerrm like '%cpf%' then
      raise exception 'CPF inválido. Confira os números.' using errcode = '23514';
    elsif sqlerrm like '%whatsapp%' or sqlerrm like '%telefone%' then
      raise exception 'Telefone inválido: use DDD e número.' using errcode = '23514';
    elsif sqlerrm like '%email%' then
      raise exception 'E-mail inválido.' using errcode = '23514';
    elsif sqlerrm like '%nome%' then
      raise exception 'Informe o nome da cliente.' using errcode = '23514';
    end if;
    raise;
end $$;

-- Inativar e reativar (nunca apagar).
create or replace function public.ativar_cliente(p_cliente uuid, p_ativa boolean)
returns void language plpgsql security invoker set search_path = public as $$
begin
  update public.clientes set ativa = p_ativa where id = p_cliente;
  if not found then raise exception 'Cliente não encontrada.' using errcode = 'P0002'; end if;
end $$;

revoke execute on function public.buscar_clientes(uuid, text, boolean) from public, anon;
revoke execute on function public.salvar_cliente(uuid, uuid, jsonb) from public, anon;
revoke execute on function public.ativar_cliente(uuid, boolean) from public, anon;
revoke execute on function public.cuido_de_clientes(uuid) from public, anon;
revoke execute on function public.vejo_cliente(uuid, uuid) from public, anon;
revoke execute on function public.conferir_cliente() from public, anon;
revoke execute on function public.validar_cliente(uuid) from public, anon;
revoke execute on function public.preencher_busca_cliente() from public, anon;
grant execute on function public.buscar_clientes(uuid, text, boolean), public.salvar_cliente(uuid, uuid, jsonb),
  public.ativar_cliente(uuid, boolean), public.cuido_de_clientes(uuid), public.vejo_cliente(uuid, uuid),
  public.validar_cliente(uuid) to authenticated;
