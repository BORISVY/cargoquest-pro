-- ============================================================================
-- Fase 3 — Entregas e rotas (modelo novo, cadastro manual de paradas)
-- Projeto: cargoquest-pro (BORISVY/cargoquest-pro)
--
-- Idempotente: pode rodar mais de uma vez sem duplicar nada.
-- NÃO altera o worker/GOWA nem a fila de WhatsApp.
--
-- Semântica dos status de carga (confirmada pelo João em 2026-12-11):
--   aberta    = carga disponível; espaço ainda à venda.
--   fechada   = todo o espaço do caminhão foi vendido.
--   carregada = peças carregadas no caminhão; a viagem está começando.
--   em_rota   = NOVO — motorista saiu / viagem em andamento (o admin marca
--               na tela de Entregas quando a viagem começa).
--   finalizada = NOVO — todas as entregas da carga foram concluídas.
-- A tela da Fase 3 só permite marcar em_rota a partir de carregada e
-- finalizada quando não há mais entrega pendente.
--
-- Cadastro MANUAL de paradas: o ERP da empresa não exporta rota, então não
-- há importação de arquivo nesta fase. O admin digita cliente, endereço,
-- cidade/UF e contato do cliente; latitude/longitude vêm da geocodificação
-- (Nominatim/OSM, feita no navegador) ou podem ser digitadas à mão.
-- Distância/tempo por trecho são ESTIMATIVAS calculadas ao montar a rota
-- (OSRM público; se indisponível, estimativa em linha reta) — não é GPS
-- ao vivo e não há rastreio contínuo.
-- ============================================================================

-- 0) Novos valores no enum de status da carga.
alter type public.carga_status add value if not exists 'em_rota';
alter type public.carga_status add value if not exists 'finalizada';

-- 1) Motoristas (nome + telefone; o telefone ainda não existia no modelo —
--    a carga só tinha o nome do motorista como texto livre).
create table if not exists public.motoristas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  telefone text, -- só dígitos, com DDI (ex.: 5511999999999); null = sem telefone
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists motoristas_nome_idx on public.motoristas (nome);
alter table public.motoristas enable row level security;
grant select, insert, update, delete on public.motoristas to authenticated;
grant all on public.motoristas to service_role;

drop policy if exists "Aprovados veem motoristas" on public.motoristas;
create policy "Aprovados veem motoristas" on public.motoristas
  for select to authenticated using (public.is_aprovado(auth.uid()));
drop policy if exists "Admin gerencia motoristas" on public.motoristas;
create policy "Admin gerencia motoristas" on public.motoristas
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- 2) Entregas / paradas de uma carga, na ordem da rota.
create table if not exists public.entregas (
  id uuid primary key default gen_random_uuid(),
  carga_id uuid not null references public.cargas(id) on delete cascade,
  ordem integer not null check (ordem >= 1),
  cliente text not null,
  endereco text not null,
  cidade text,
  estado text, -- UF, 2 letras
  latitude double precision,
  longitude double precision,
  contato_whatsapp text, -- telefone do cliente, só dígitos com DDI
  status text not null default 'pendente' check (status in ('pendente', 'concluida')),
  concluida_em timestamptz,
  canhoto_path text, -- preenchido na Fase 4 (foto do canhoto no Storage)
  conclusao_latitude double precision,
  conclusao_longitude double precision,
  distancia_km numeric(10, 2), -- estimativa do trecho anterior até esta parada
  tempo_minutos integer, -- estimativa do trecho anterior até esta parada
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (carga_id, ordem)
);
create index if not exists entregas_carga_idx on public.entregas (carga_id, ordem);
create index if not exists entregas_status_idx on public.entregas (status);
alter table public.entregas enable row level security;
grant select, insert, update, delete on public.entregas to authenticated;
grant all on public.entregas to service_role;

drop policy if exists "Aprovados veem entregas" on public.entregas;
create policy "Aprovados veem entregas" on public.entregas
  for select to authenticated using (public.is_aprovado(auth.uid()));
drop policy if exists "Admin gerencia entregas" on public.entregas;
create policy "Admin gerencia entregas" on public.entregas
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- Nada é aberto para anon: sem acesso público às tabelas novas. O link do
-- motorista (Fase 4) vai acessar os dados só via função que valida o token.
