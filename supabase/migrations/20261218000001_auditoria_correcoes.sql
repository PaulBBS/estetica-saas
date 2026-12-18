-- Correções da auditoria de 18/12/2026 (baixo risco, comprovadas por teste).

-- A-01 (alto): a verificação em duas etapas do dono passa a valer também no banco.
-- Antes, só o app exigia o segundo fator; quem tivesse a senha do dono podia
-- chamar a API direto e alterar a clínica sem o código do autenticador.
create or replace function public.segundo_fator_ok()
returns boolean language sql stable as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

-- "Sou dono" agora significa: dono ativo E com o segundo fator confirmado nesta sessão.
-- Todas as regras de escrita do dono (clínica, horários, dias fechados, acessos,
-- convites, histórico, salvar_horarios, listar_acessos) passam por esta função.
create or replace function public.sou_dono(c uuid)
returns boolean language sql stable as $$
  select coalesce(public.meu_papel(c) = 'dono', false) and public.segundo_fator_ok();
$$;

-- A-02 (médio): CNPJ/CPF e o tipo de documento não mudam depois do cadastro.
-- Troca de titularidade passa pelo suporte (sem usuário logado, como service role).
create or replace function public.proteger_documento()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null
     and (new.documento is distinct from old.documento or new.tipo_documento is distinct from old.tipo_documento) then
    raise exception 'O CNPJ ou CPF da clínica não pode ser alterado. Fale com o suporte.' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger documento_fixo before update on public.clinicas
  for each row execute function public.proteger_documento();

-- A-03 (baixo): funções internas deixam de ser executáveis por visitantes sem login.
revoke execute on function public.tem_acesso(uuid) from public, anon;
revoke execute on function public.meu_papel(uuid) from public, anon;
revoke execute on function public.sou_dono(uuid) from public, anon;
revoke execute on function public.segundo_fator_ok() from public, anon;
revoke execute on function public.salvar_horarios(uuid, jsonb) from public, anon;
revoke execute on function public.registrar_alteracao() from public, anon;
revoke execute on function public.proteger_ultimo_dono() from public, anon;
revoke execute on function public.validar_turnos() from public, anon;
revoke execute on function public.preencher_convite() from public, anon;
revoke execute on function public.proteger_documento() from public, anon;
grant execute on function public.tem_acesso(uuid), public.meu_papel(uuid), public.sou_dono(uuid),
  public.segundo_fator_ok(), public.salvar_horarios(uuid, jsonb) to authenticated;

-- A-04 (baixo): índice para as consultas de acesso por clínica (usadas em toda regra RLS).
create index if not exists acessos_clinica on public.acessos (clinica_id) where ativo;
