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

-- P6 Clientes: duas na Bela Forma e uma na Lumi (o contato entra junto, na mesma transação).
begin;
insert into public.clientes (id, clinica_id, nome, nascimento, etiquetas, origem) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'José da Silva', '1985-04-12', '{VIP}', 'instagram'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Maria Ângela Souza', '1992-11-30', '{Laser}', 'indicacao'),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 'Joana Lima', null, '{}', null);
insert into public.clientes_contato (cliente_id, clinica_id, whatsapp, email, cpf) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '99988887777', 'jose@exemplo.test', '52998224725'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '11977776666', null, null),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', '99988887777', null, '52998224725');
commit;

-- P3, P4 e P5: Carla (profissional) como esteticista na Bela Forma, duas salas e dois serviços.
insert into public.profissionais (id, clinica_id, usuario_id, nome_exibicao, profissao) values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a003', 'Carla', 'esteticista');
insert into public.salas (id, clinica_id, nome) values
  ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Cabine 1'),
  ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Cabine 2');
insert into public.servicos (id, clinica_id, nome, categoria, duracao_minutos, preco_centavos, registro) values
  ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Limpeza de pele', 'facial', 60, 18000, 'avaliacao'),
  ('60000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Drenagem linfática', 'corporal', 50, 15000, 'nenhum');
insert into public.servico_profissionais (clinica_id, servico_id, profissional_id) values
  ('10000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001');
insert into public.servico_salas (clinica_id, servico_id, sala_id) values
  ('10000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000002');
