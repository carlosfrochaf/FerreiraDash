-- SOMENTE no projeto de TESTE (FerreiraDash-teste). Nunca rodar no banco do escritório.
-- Cria public.recarregar_dados_exemplo(): apaga clientes, fichas, causas, intimações e o resto
-- e põe exemplos inventados do "Escritório Modelo", com datas a partir de hoje (Brasília),
-- para os avisos das 8h/19h terem o que mostrar.
-- Mantém usuários, categorias, mensagens, integrações e as inscrições de notificação dos celulares.
-- Os arquivos de documentos ficam no Storage e não são apagados por aqui.
-- Uso: select public.recarregar_dados_exemplo();

create or replace function public.recarregar_dados_exemplo()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  d date := (now() at time zone 'America/Sao_Paulo')::date;
  c1 text := gen_random_uuid()::text;
  c2 text := gen_random_uuid()::text;
  c3 text := gen_random_uuid()::text;
  c4 text := gen_random_uuid()::text;
  c5 text := gen_random_uuid()::text;
  c6 text := gen_random_uuid()::text;
  r1 text := gen_random_uuid()::text;
  r2 text := gen_random_uuid()::text;
  r3 text := gen_random_uuid()::text;
  cat_custo text := (select id from categorias where slug = 'CUSTO_OPERACIONAL');
  cat_salario text := (select id from categorias where slug = 'SALARIO');
  rec_aluguel text := gen_random_uuid()::text;
  rec_salario text := gen_random_uuid()::text;
begin
  delete from intimacoes;
  delete from oabs_acompanhadas;
  delete from documentos;
  delete from fichas;
  delete from transacoes;
  delete from despesas_recorrentes;
  delete from repasses;
  delete from parcelas;
  delete from recebimentos;
  delete from audiencias;
  delete from peticoes;
  delete from processos;
  delete from contatos;
  delete from clientes;
  delete from advogados;

  insert into advogados (id, nome, chave, pix, updated_at) values
    (gen_random_uuid()::text, 'Dra. Exemplo', 'dra. exemplo', 'dra.exemplo@example.com', now()),
    (gen_random_uuid()::text, 'Dr. Modelo', 'dr. modelo', 'dr.modelo@example.com', now());

  -- Clientes inventados (sem CPF, telefones de mentira).
  insert into clientes (id, nome, telefone, email, endereco, cep, cidade_uf, estado_civil, origem, pix, data_nascimento, updated_at) values
    (c1, 'Mariana Teste Souza', '(31) 90000-0001', 'mariana.teste@example.com', 'Rua das Flores, 100', '30000-001', 'Belo Horizonte/MG', 'Casado(a)', 'Indicação', 'mariana.teste@example.com', '1990-03-12', now()),
    (c2, 'João Fictício Lima', '(31) 90000-0002', 'joao.ficticio@example.com', 'Av. Central, 2000, ap. 31', '30000-002', 'Contagem/MG', 'Solteiro(a)', 'Instagram', 'joao.ficticio@example.com', '1985-07-25', now()),
    (c3, 'Ana Demo Pereira', '(31) 90000-0003', null, 'Rua Ipê, 45', '30000-003', 'Betim/MG', 'Divorciado(a)', 'Google', null, '1978-11-02', now()),
    (c4, 'Pedro Exemplo Alves', '(31) 90000-0004', null, 'Rua do Comércio, 7', '30000-004', 'Belo Horizonte/MG', 'União Estável', 'Meta Ads', null, '1995-01-30', now()),
    (c5, 'Luiza Modelo Costa', '(31) 90000-0005', 'luiza.modelo@example.com', null, null, 'Nova Lima/MG', 'Solteiro(a)', 'Indicação', null, null, now()),
    (c6, 'Rafael Amostra Dias', '(31) 90000-0006', null, null, null, null, null, 'Meta Ads', null, null, now());

  -- Causa 1: R$ 8.000 em 2x; 1ª vence HOJE.
  insert into recebimentos (id, cliente_id, processo_numero, cliente_nome, cliente_pix, reclamada, valor_total, percentual_escritorio,
    numero_parcelas, data_primeiro_vencimento, dia_vencimento, observacoes, updated_at)
  values (r1, c1, '0000001-11.2026.5.03.0001', 'Mariana Teste Souza', 'mariana.teste@example.com', 'Construtora Exemplo Ltda',
    8000, 30, 2, d, extract(day from d), 'Dados de exemplo', now());
  insert into parcelas (id, recebimento_id, numero, vencimento, valor_parcela, valor_escritorio, valor_cliente, updated_at) values
    (gen_random_uuid()::text, r1, 1, d, 4000, 2000, 2000, now()),
    (gen_random_uuid()::text, r1, 2, d + 30, 4000, 400, 3600, now());

  -- Causa 2: R$ 10.000 em 5x; 1ª já recebida e pronta para repassar; 2ª vence AMANHÃ.
  insert into recebimentos (id, cliente_id, processo_numero, cliente_nome, cliente_pix, reclamada, valor_total, percentual_escritorio,
    numero_parcelas, data_primeiro_vencimento, dia_vencimento, observacoes, updated_at)
  values (r2, c2, '0000002-22.2026.5.03.0002', 'João Fictício Lima', 'joao.ficticio@example.com', 'Transportes Modelo S.A.',
    10000, 30, 5, d - 30, extract(day from d - 30), 'Dados de exemplo', now());
  insert into parcelas (id, recebimento_id, numero, vencimento, valor_parcela, valor_escritorio, valor_cliente,
    status_recebimento, data_recebimento, updated_at) values
    (gen_random_uuid()::text, r2, 1, d - 30, 2000, 1000, 1000, 'RECEBIDO', d - 29, now()),
    (gen_random_uuid()::text, r2, 2, d + 1, 2000, 1000, 1000, 'PENDENTE', null, now()),
    (gen_random_uuid()::text, r2, 3, d + 31, 2000, 1000, 1000, 'PENDENTE', null, now()),
    (gen_random_uuid()::text, r2, 4, d + 61, 2000, 0, 2000, 'PENDENTE', null, now()),
    (gen_random_uuid()::text, r2, 5, d + 91, 2000, 0, 2000, 'PENDENTE', null, now());

  -- Causa 3: R$ 6.000 em 3x; 1ª ATRASADA (venceu há 10 dias).
  insert into recebimentos (id, cliente_id, processo_numero, cliente_nome, cliente_pix, reclamada, valor_total, percentual_escritorio,
    numero_parcelas, data_primeiro_vencimento, dia_vencimento, observacoes, updated_at)
  values (r3, c3, '0000003-33.2026.5.03.0003', 'Ana Demo Pereira', null, 'Mercado Ilustrativo ME',
    6000, 30, 3, d - 10, extract(day from d - 10), 'Dados de exemplo', now());
  insert into parcelas (id, recebimento_id, numero, vencimento, valor_parcela, valor_escritorio, valor_cliente, updated_at) values
    (gen_random_uuid()::text, r3, 1, d - 10, 2000, 1000, 1000, now()),
    (gen_random_uuid()::text, r3, 2, d + 20, 2000, 800, 1200, now()),
    (gen_random_uuid()::text, r3, 3, d + 50, 2000, 0, 2000, now());

  -- Fichas: duas enviadas (viraram causa), duas em andamento, uma recém-aberta.
  insert into fichas (id, cliente_id, advogado_chave, empresa, situacao, dados, recebimento_id, enviada_em, updated_at) values
    (gen_random_uuid()::text, c1, 'dra. exemplo', 'Construtora Exemplo Ltda', 'ENVIADA',
      jsonb_build_object(
        'dataAtendimento', to_char(d - 60, 'YYYY-MM-DD'),
        'empresa', jsonb_build_object('nomeFantasia', 'Construtora Exemplo', 'endereco', 'Av. das Obras, 500, Belo Horizonte/MG'),
        'contrato', jsonb_build_object('admissao', '2021-02-01', 'demissao', to_char(d - 75, 'YYYY-MM-DD'), 'funcaoInicial', 'Servente',
          'funcaoFinal', 'Pedreira', 'ultimoSalario', '2.400,00', 'formaContratacao', 'CLT', 'motivoDesligamento', 'DEMISSÃO S/ JUSTA CAUSA',
          'registroCtps', true, 'avisoPrevio', 'INDENIZADO', 'mudancaFuncao', true),
        'jornada', jsonb_build_object('entrada', '07:00', 'saida', '18:00', 'intervalo', '30 minutos', 'horasExtras', true,
          'horasExtrasPagas', 'PARCIALMENTE', 'controlePonto', 'MANUAL', 'dias', jsonb_build_array('seg','ter','qua','qui','sex','sab')),
        'ambiente', jsonb_build_object('epis', 'INSUFICIENTES', 'insalubridade', true),
        'verbas', jsonb_build_object('recebeu', 'PARCIALMENTE', 'recebeuTrct', true, 'seguroDesemprego', true, 'sacouFgts', true),
        'teses', jsonb_build_array('HORAS EXTRAS', 'INSALUBRIDADE', 'ACÚMULO DE FUNÇÃO'),
        'relato', 'Exemplo: trabalhava das 7h às 18h com 30 minutos de almoço e recebia só parte das horas extras.'),
      r1, now() - interval '50 days', now()),
    (gen_random_uuid()::text, c2, 'dr. modelo', 'Transportes Modelo S.A.', 'ENVIADA',
      jsonb_build_object(
        'dataAtendimento', to_char(d - 90, 'YYYY-MM-DD'),
        'contrato', jsonb_build_object('admissao', '2019-05-10', 'demissao', to_char(d - 100, 'YYYY-MM-DD'), 'funcaoInicial', 'Motorista',
          'ultimoSalario', '3.100,00', 'formaContratacao', 'CLT', 'motivoDesligamento', 'RESCISÃO INDIRETA', 'registroCtps', true),
        'jornada', jsonb_build_object('entrada', '05:00', 'saida', '19:00', 'trabalhoNoturno', true, 'horasExtras', true, 'horasExtrasPagas', 'NÃO'),
        'teses', jsonb_build_array('RESCISÃO INDIRETA', 'HORAS EXTRAS', 'ADICIONAL NOTURNO')),
      r2, now() - interval '80 days', now()),
    (gen_random_uuid()::text, c4, 'dra. exemplo', 'Padaria Fictícia Ltda', 'RASCUNHO',
      jsonb_build_object(
        'dataAtendimento', to_char(d - 3, 'YYYY-MM-DD'),
        'empresa', jsonb_build_object('nomeFantasia', 'Padaria Fictícia'),
        'contrato', jsonb_build_object('admissao', '2023-08-01', 'funcaoInicial', 'Atendente', 'formaContratacao', 'OUTRO', 'registroCtps', false),
        'teses', jsonb_build_array('RECONHECIMENTO DE VÍNCULO'),
        'relato', 'Exemplo: trabalhou mais de um ano sem carteira assinada.'),
      null, null, now()),
    (gen_random_uuid()::text, c5, 'dr. modelo', 'Loja Demonstração ME', 'RASCUNHO',
      jsonb_build_object(
        'dataAtendimento', to_char(d - 1, 'YYYY-MM-DD'),
        'contrato', jsonb_build_object('funcaoInicial', 'Vendedora', 'comissoes', true, 'valorMedioComissoes', '800,00'),
        'ambiente', jsonb_build_object('assedio', true),
        'teses', jsonb_build_array('ASSÉDIO MORAL')),
      null, null, now()),
    (gen_random_uuid()::text, c6, null, null, 'RASCUNHO', jsonb_build_object('dataAtendimento', to_char(d, 'YYYY-MM-DD')), null, null, now());

  -- Audiências: uma amanhã, uma já feita e não paga.
  insert into audiencias (id, cliente_id, data, hora, advogado_nome, cliente_nome, reclamada, processo_numero, valor, updated_at) values
    (gen_random_uuid()::text, c1, d + 1, '10:00', 'Dra. Exemplo', 'Mariana Teste Souza', 'Construtora Exemplo Ltda', '0000001-11.2026.5.03.0001', 150, now()),
    (gen_random_uuid()::text, c2, d - 5, '14:30', 'Dr. Modelo', 'João Fictício Lima', 'Transportes Modelo S.A.', '0000002-22.2026.5.03.0002', 200, now());

  -- Petições a pagar.
  insert into peticoes (id, cliente_id, advogado_nome, cliente_nome, reclamada, descricao, data_entrega, valor, updated_at) values
    (gen_random_uuid()::text, c3, 'Dra. Exemplo', 'Ana Demo Pereira', 'Mercado Ilustrativo ME', 'Petição inicial', d - 3, 300, now()),
    (gen_random_uuid()::text, c1, 'Dr. Modelo', 'Mariana Teste Souza', 'Construtora Exemplo Ltda', 'Manifestação', d - 1, 350, now());

  -- Despesas recorrentes do mês: aluguel (vence dia 10) e salário (mês de referência).
  insert into despesas_recorrentes (id, nome, valor, dia_vencimento, categoria_id, ultimo_mes, updated_at) values
    (rec_aluguel, 'Aluguel (exemplo)', 1500, 10, cat_custo, to_char(d, 'YYYY-MM'), now()),
    (rec_salario, 'Funcionário Teste', 2000, 1, cat_salario, to_char(d, 'YYYY-MM'), now());
  insert into transacoes (id, tipo, valor, data_competencia, status, descricao, categoria_id, recorrencia_id, updated_at) values
    (gen_random_uuid()::text, 'SAIDA', 1500, make_date(extract(year from d)::int, extract(month from d)::int, 10), 'PENDENTE',
      'Aluguel (exemplo)', cat_custo, rec_aluguel, now()),
    (gen_random_uuid()::text, 'SAIDA', 2000, date_trunc('month', d)::date, 'PENDENTE',
      'Funcionário Teste', cat_salario, rec_salario, now());

  return 'Dados de exemplo recarregados para ' || to_char(d, 'DD/MM/YYYY');
end;
$$;

revoke all on function public.recarregar_dados_exemplo() from public, anon, authenticated;
