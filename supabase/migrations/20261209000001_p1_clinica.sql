-- P1 Clínica: validações dos dados e regras do horário de funcionamento.

-- Dados da clínica
alter table public.clinicas
  add constraint uf_valida check (
    uf is null or uf in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB',
                         'PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO')
  ),
  add constraint cep_valido check (cep is null or cep ~ '^\d{8}$'),
  add constraint email_valido check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add constraint antecedencia_coerente check (online_antecedencia_max_dias * 24 > online_antecedencia_min_horas);

-- Os dois turnos de um mesmo dia não podem se sobrepor.
create or replace function public.validar_turnos()
returns trigger language plpgsql as $$
begin
  if exists (
    select 1 from public.horarios_funcionamento h
    where h.clinica_id = new.clinica_id
      and h.dia_semana = new.dia_semana
      and h.id <> new.id
      and new.abre < h.fecha and new.fecha > h.abre
  ) then
    raise exception 'Os turnos do mesmo dia não podem se sobrepor.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger turnos_sem_sobreposicao before insert or update on public.horarios_funcionamento
  for each row execute function public.validar_turnos();

-- Salva a semana inteira de uma vez: apaga os horários atuais e grava os novos.
-- Roda com as permissões de quem chama, então a RLS garante que só o dono consegue.
-- p_horarios: [{"dia_semana":1,"turno":1,"abre":"08:00","fecha":"12:00"}, ...]
create or replace function public.salvar_horarios(p_clinica uuid, p_horarios jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if not public.sou_dono(p_clinica) then
    raise exception 'Só o dono pode alterar o horário de funcionamento.' using errcode = '42501';
  end if;
  delete from public.horarios_funcionamento where clinica_id = p_clinica;
  insert into public.horarios_funcionamento (clinica_id, dia_semana, turno, abre, fecha)
  select p_clinica, h.dia_semana, h.turno, h.abre, h.fecha
  from jsonb_to_recordset(p_horarios) as h(dia_semana smallint, turno smallint, abre time, fecha time);
end $$;

grant execute on function public.salvar_horarios(uuid, jsonb) to authenticated;
revoke all on function public.salvar_horarios(uuid, jsonb) from anon;

-- Avisos de conflito com agendamentos já marcados entram junto com a agenda (I1),
-- quando a tabela de agendamentos existir.
