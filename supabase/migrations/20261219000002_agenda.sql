-- Agenda v1: agendamentos por profissional e sala, sem conflito de horário, com status
-- e o retrato da política de pagamento e cancelamento copiado em cada agendamento.
-- Pendentes: horário próprio de cada profissional, bloqueios (férias, curso), equipamentos,
-- agendamento online, lembretes por WhatsApp, pacotes e cobrança (caixa).

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

alter table public.clientes add constraint clientes_id_clinica unique (id, clinica_id);

-- Profissional ligada ao usuário logado nesta clínica.
create or replace function public.meu_profissional(c uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select p.id from public.profissionais p
  where p.clinica_id = c and p.usuario_id = auth.uid() and p.ativa
    and public.meu_papel(c) is not null;
$$;

-- Profissional que pode ver a agenda das colegas (ajuste do P2).
create or replace function public.vejo_agenda_colegas(c uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (a.ajustes ->> 've_agenda_colegas')::boolean from public.acessos a
                   where a.clinica_id = c and a.usuario_id = auth.uid() and a.ativo), false);
$$;

create table public.agendamentos (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  cliente_id uuid not null,
  servico_id uuid not null,
  profissional_id uuid not null,
  sala_id uuid not null,
  inicio timestamptz not null,
  fim timestamptz not null,
  -- Fim + higienização: é até aqui que a profissional e a sala ficam ocupadas.
  fim_ocupacao timestamptz not null,
  status text not null default 'agendado'
    check (status in ('agendado', 'confirmado', 'em_atendimento', 'realizado', 'cancelado', 'faltou')),
  preco_centavos int not null check (preco_centavos >= 0),
  politica jsonb not null,
  observacoes text,
  cancelado_em timestamptz,
  cancelado_tardio boolean,
  motivo_cancelamento text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  foreign key (cliente_id, clinica_id) references public.clientes (id, clinica_id),
  foreign key (servico_id, clinica_id) references public.servicos (id, clinica_id),
  foreign key (profissional_id, clinica_id) references public.profissionais (id, clinica_id),
  foreign key (sala_id, clinica_id) references public.salas (id, clinica_id),
  check (fim > inicio and fim_ocupacao >= fim),
  constraint profissional_livre exclude using gist (profissional_id with =, tstzrange(inicio, fim_ocupacao) with &&)
    where (status <> 'cancelado'),
  constraint sala_livre exclude using gist (sala_id with =, tstzrange(inicio, fim_ocupacao) with &&)
    where (status <> 'cancelado')
);

create index agendamentos_dia on public.agendamentos (clinica_id, inicio);
create index agendamentos_cliente on public.agendamentos (cliente_id, inicio desc);

comment on table public.agendamentos is 'Agenda v1. Nunca apagar: cancelar. politica = retrato da política da clínica no momento em que foi marcado.';

-- Confere e completa o agendamento: serviço, profissional, sala e cliente ativos e compatíveis;
-- horário encaixado na grade, dentro do funcionamento e fora de dia fechado; fim calculado.
create or replace function public.preparar_agendamento()
returns trigger language plpgsql set search_path = public as $$
declare
  c public.clinicas%rowtype;
  s public.servicos%rowtype;
  ini_local timestamp;
  fim_local timestamp;
  mexeu_horario boolean;
begin
  if tg_op = 'UPDATE' then
    mexeu_horario := (new.inicio, new.servico_id, new.profissional_id, new.sala_id, new.cliente_id)
                     is distinct from (old.inicio, old.servico_id, old.profissional_id, old.sala_id, old.cliente_id);
    if mexeu_horario and old.status not in ('agendado', 'confirmado') then
      raise exception 'Só dá para remarcar atendimento agendado ou confirmado.' using errcode = 'P0001';
    end if;
    if not mexeu_horario then return new; end if;
  end if;

  -- Quem não marca atendimento recebe a mensagem certa antes de qualquer outra conferência.
  -- (Sem usuário logado, como nos dados de exemplo e no suporte, a conferência não se aplica.)
  if auth.uid() is not null and not public.cuido_de_clientes(new.clinica_id) then
    raise exception 'Só o dono e a recepção marcam e remarcam atendimentos.' using errcode = '42501';
  end if;

  select * into c from public.clinicas where id = new.clinica_id;
  select * into s from public.servicos where id = new.servico_id and clinica_id = new.clinica_id;
  if not found or not s.ativo then
    raise exception 'Serviço inativo ou inexistente.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profissionais where id = new.profissional_id and ativa) then
    raise exception 'Profissional inativa.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.servico_profissionais where servico_id = s.id and profissional_id = new.profissional_id) then
    raise exception 'Esta profissional não faz este serviço.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.servico_salas ss join public.salas sa on sa.id = ss.sala_id
                 where ss.servico_id = s.id and ss.sala_id = new.sala_id and sa.ativa) then
    raise exception 'Este serviço não pode ser feito nesta sala.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.clientes where id = new.cliente_id and ativa) then
    raise exception 'Cliente inativa.' using errcode = 'P0001';
  end if;

  new.fim := new.inicio + make_interval(mins => s.duracao_minutos);
  new.fim_ocupacao := new.fim + make_interval(mins => c.higienizacao_minutos);
  ini_local := new.inicio at time zone c.fuso;
  fim_local := new.fim at time zone c.fuso;

  if (extract(hour from ini_local) * 60 + extract(minute from ini_local))::int % c.grade_minutos <> 0
     or extract(second from ini_local) <> 0 then
    raise exception 'O horário precisa seguir a grade da agenda (de % em % minutos).', c.grade_minutos, c.grade_minutos using errcode = 'P0001';
  end if;
  if exists (select 1 from public.dias_fechados where clinica_id = c.id and data = ini_local::date) then
    raise exception 'A clínica está fechada neste dia.' using errcode = 'P0001';
  end if;
  if fim_local::date <> ini_local::date or not exists (
    select 1 from public.horarios_funcionamento h
    where h.clinica_id = c.id and h.dia_semana = extract(dow from ini_local)::int
      and h.abre <= ini_local::time and h.fecha >= fim_local::time) then
    raise exception 'Fora do horário de funcionamento da clínica.' using errcode = 'P0001';
  end if;

  if tg_op = 'INSERT' then
    new.status := 'agendado';
    new.preco_centavos := s.preco_centavos;
    new.politica := public.politica_atual(c.id);
    new.criado_por := auth.uid();
  end if;
  return new;
end $$;

create trigger agendamento_preparar before insert or update on public.agendamentos
  for each row execute function public.preparar_agendamento();
create trigger log_agendamentos after insert or update or delete on public.agendamentos
  for each row execute function public.registrar_alteracao();

-- Status. Dono e recepção mudam qualquer status permitido; a profissional só inicia e conclui os seus.
-- Caminhos: agendado → confirmado → em atendimento → realizado; agendado/confirmado → cancelado ou faltou.
create or replace function public.mudar_status_agendamento(p_id uuid, p_status text, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  a public.agendamentos%rowtype;
  permitido boolean;
begin
  select * into a from public.agendamentos where id = p_id for update;
  if not found then raise exception 'Agendamento não encontrado.' using errcode = 'P0002'; end if;

  if not (public.cuido_de_clientes(a.clinica_id)
          or (p_status in ('em_atendimento', 'realizado') and a.profissional_id = public.meu_profissional(a.clinica_id))) then
    raise exception 'Você não pode mudar este atendimento.' using errcode = '42501';
  end if;

  permitido := case a.status
    when 'agendado' then p_status in ('confirmado', 'em_atendimento', 'cancelado', 'faltou')
    when 'confirmado' then p_status in ('em_atendimento', 'cancelado', 'faltou')
    when 'em_atendimento' then p_status = 'realizado'
    else false
  end;
  if not permitido then
    raise exception 'Não é possível passar de "%" para "%".', a.status, p_status using errcode = 'P0001';
  end if;
  if p_status = 'faltou' and now() < a.inicio then
    raise exception 'Só dá para marcar falta depois do horário marcado.' using errcode = 'P0001';
  end if;

  if p_status = 'cancelado' then
    update public.agendamentos set status = 'cancelado', cancelado_em = now(), motivo_cancelamento = nullif(trim(p_motivo), ''),
      cancelado_tardio = now() > a.inicio - make_interval(mins => coalesce((a.politica ->> 'cancelamento_prazo_minutos')::int, 0))
    where id = p_id;
  else
    update public.agendamentos set status = p_status where id = p_id;
  end if;
end $$;

-- Agenda do dia para a tela: o nome da cliente só aparece para quem pode ver a cliente.
create or replace function public.agenda_do_dia(p_clinica uuid, p_dia date)
returns table (
  id uuid, inicio timestamptz, fim timestamptz, fim_ocupacao timestamptz, status text, profissional_id uuid, sala_id uuid,
  servico_id uuid, servico text, cliente_id uuid, cliente text, preco_centavos int, cancelado_tardio boolean, observacoes text
)
language sql stable security invoker set search_path = public as $$
  select a.id, a.inicio, a.fim, a.fim_ocupacao, a.status, a.profissional_id, a.sala_id, a.servico_id, s.nome,
         a.cliente_id, coalesce(cl.nome_social, cl.nome), a.preco_centavos, a.cancelado_tardio, a.observacoes
  from public.agendamentos a
  join public.clinicas c on c.id = a.clinica_id
  join public.servicos s on s.id = a.servico_id
  left join public.clientes cl on cl.id = a.cliente_id
  where a.clinica_id = p_clinica
    and (a.inicio at time zone c.fuso)::date = p_dia
  order by a.inicio;
$$;

-- A profissional passa a ver as clientes que atendeu ou que têm horário com ela.
create or replace function public.vejo_cliente(c uuid, cliente uuid)
returns boolean language sql stable as $$
  select public.cuido_de_clientes(c) or exists (
    select 1 from public.agendamentos a
    where a.clinica_id = c and a.cliente_id = cliente and a.status <> 'cancelado'
      and a.profissional_id = public.meu_profissional(c));
$$;

alter table public.agendamentos enable row level security;

create policy agendamento_ver on public.agendamentos for select to authenticated using (
  public.cuido_de_clientes(clinica_id)
  or profissional_id = public.meu_profissional(clinica_id)
  or (public.meu_papel(clinica_id) = 'profissional' and public.vejo_agenda_colegas(clinica_id))
);
create policy agendamento_criar on public.agendamentos for insert to authenticated
  with check (public.cuido_de_clientes(clinica_id));
create policy agendamento_remarcar on public.agendamentos for update to authenticated
  using (public.cuido_de_clientes(clinica_id)) with check (public.cuido_de_clientes(clinica_id));
-- Sem exclusão: agendamento é cancelado, nunca apagado.

revoke execute on function public.meu_profissional(uuid) from public, anon;
revoke execute on function public.vejo_agenda_colegas(uuid) from public, anon;
revoke execute on function public.preparar_agendamento() from public, anon;
revoke execute on function public.mudar_status_agendamento(uuid, text, text) from public, anon;
revoke execute on function public.agenda_do_dia(uuid, date) from public, anon;
grant execute on function public.meu_profissional(uuid), public.vejo_agenda_colegas(uuid),
  public.mudar_status_agendamento(uuid, text, text), public.agenda_do_dia(uuid, date) to authenticated;
