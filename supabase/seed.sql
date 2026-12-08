-- Dados de exemplo para desenvolvimento e testes. Nunca rodar em produção.
-- Duas clínicas para provar o isolamento: Bela Forma (Pinheiros) e Lumi.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000a001', 'ana@belaforma.test'),   -- dona da Bela Forma
  ('00000000-0000-0000-0000-00000000a002', 'rita@belaforma.test'),  -- recepção da Bela Forma
  ('00000000-0000-0000-0000-00000000a003', 'carla@belaforma.test'), -- profissional da Bela Forma
  ('00000000-0000-0000-0000-00000000b001', 'lia@lumi.test');        -- dona da Lumi

insert into public.clinicas (id, nome_fantasia, tipo_documento, documento, whatsapp, cidade, uf, sinal_percentual, online_ativo) values
  ('10000000-0000-0000-0000-000000000001', 'Clínica Bela Forma · Pinheiros', 'cnpj', '11222333000181', '11999990001', 'São Paulo', 'SP', 30, true),
  ('20000000-0000-0000-0000-000000000002', 'Lumi', 'cpf', '12345678909', '99999990002', 'Imperatriz', 'MA', 0, false);

insert into public.acessos (usuario_id, clinica_id, papel) values
  ('00000000-0000-0000-0000-00000000a001', '10000000-0000-0000-0000-000000000001', 'dono'),
  ('00000000-0000-0000-0000-00000000a002', '10000000-0000-0000-0000-000000000001', 'recepcao'),
  ('00000000-0000-0000-0000-00000000a003', '10000000-0000-0000-0000-000000000001', 'profissional'),
  ('00000000-0000-0000-0000-00000000b001', '20000000-0000-0000-0000-000000000002', 'dono');

-- Segunda a sábado, 8h às 19h, nas duas clínicas.
insert into public.horarios_funcionamento (clinica_id, dia_semana, turno, abre, fecha)
select c.id, d, 1, '08:00', '19:00'
from public.clinicas c cross join generate_series(1, 6) d;
