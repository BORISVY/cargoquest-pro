-- ============================================================================
-- Fase 3 (ajuste) — Permissão INDIVIDUAL para Entregas e Rotas
-- Projeto: cargoquest-pro (BORISVY/cargoquest-pro)
--
-- Pedido do João em 2026-12-11: a tela de Entregas e Rotas NÃO segue a
-- permissão por papel (admin/especial/padrão) nem é "só admin". Cada usuário
-- precisa receber, individualmente, a permissão 'entregas_rotas' para ver e
-- usar Entregas e Rotas (inclui a aba Motoristas, que faz parte da tela).
--
-- Regra decidida e documentada:
--   * O ACESSO a motoristas/entregas exige a permissão individual
--     'entregas_rotas' — inclusive para admin. Não há acesso implícito por
--     papel: um admin sem a concessão não entra na tela nem vê os dados.
--   * A CONCESSÃO é gerenciada só por admin, numa tela própria
--     (/app/permissoes). O admin concede/revoga sem precisar ter a
--     permissão para si — é assim que a primeira concessão é feita.
--   * Usuário pendente/rejeitado nunca tem acesso: as policies exigem
--     também is_aprovado() (na prática, quem concede só vê aprovados na
--     tela de gestão, e a função has_feature_permission exige aprovação).
--
-- Idempotente: pode rodar mais de uma vez sem duplicar nada. Roda DEPOIS
-- da migration da Fase 3 (20261211120000), que o João já rodou.
-- NÃO altera o worker/GOWA nem a fila de WhatsApp.
-- ============================================================================

-- 1) Tabela de permissões individuais por funcionalidade.
create table if not exists public.user_feature_permissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  feature text not null check (feature in ('entregas_rotas')),
  granted_by uuid references public.profiles(id) on delete set null,
  granted_at timestamptz not null default now(),
  unique (user_id, feature)
);
create index if not exists user_feature_permissions_user_idx
  on public.user_feature_permissions (user_id);
create index if not exists user_feature_permissions_feature_idx
  on public.user_feature_permissions (feature);
alter table public.user_feature_permissions enable row level security;
grant select, insert, update, delete on public.user_feature_permissions to authenticated;
grant all on public.user_feature_permissions to service_role;

-- 2) Função security definer: o usuário tem a permissão E está aprovado.
create or replace function public.has_feature_permission(_user_id uuid, _feature text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_aprovado(_user_id)
    and exists (
      select 1 from public.user_feature_permissions
      where user_id = _user_id and feature = _feature
    )
$$;
revoke execute on function public.has_feature_permission(uuid, text) from public, anon;
grant execute on function public.has_feature_permission(uuid, text) to authenticated;

-- 3) Policies da tabela de permissões.
--    Admin vê e gerencia todas as concessões; cada usuário vê só a própria.
drop policy if exists "Admin gerencia permissoes" on public.user_feature_permissions;
create policy "Admin gerencia permissoes" on public.user_feature_permissions
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "Usuario ve propria permissao" on public.user_feature_permissions;
create policy "Usuario ve propria permissao" on public.user_feature_permissions
  for select to authenticated using (user_id = auth.uid());

-- 4) Motoristas e entregas passam a exigir a permissão individual.
--    Leitura: aprovado + permissão. Escrita: permissão (qualquer papel,
--    desde que aprovado e com a concessão — é o ponto do pedido do João:
--    quem tem a permissão gerencia as rotas, seja admin, especial ou padrão).
drop policy if exists "Aprovados veem motoristas" on public.motoristas;
create policy "Aprovados veem motoristas" on public.motoristas
  for select to authenticated
  using (public.has_feature_permission(auth.uid(), 'entregas_rotas'));

drop policy if exists "Admin gerencia motoristas" on public.motoristas;
create policy "Permissao gerencia motoristas" on public.motoristas
  for all to authenticated
  using (public.has_feature_permission(auth.uid(), 'entregas_rotas'))
  with check (public.has_feature_permission(auth.uid(), 'entregas_rotas'));

drop policy if exists "Aprovados veem entregas" on public.entregas;
create policy "Aprovados veem entregas" on public.entregas
  for select to authenticated
  using (public.has_feature_permission(auth.uid(), 'entregas_rotas'));

drop policy if exists "Admin gerencia entregas" on public.entregas;
create policy "Permissao gerencia entregas" on public.entregas
  for all to authenticated
  using (public.has_feature_permission(auth.uid(), 'entregas_rotas'))
  with check (public.has_feature_permission(auth.uid(), 'entregas_rotas'));

-- Nada é aberto para anon. Atenção: os botões "Marcar em rota" e
-- "Finalizar carga" da tela alteram o status na tabela cargas, cujas
-- policies continuam exigindo can_edit_cargas (admin/especial) — quem tem
-- só a permissão de Entregas monta a rota, mas não muda o status da carga.
-- A tela desabilita esses botões para quem não pode editar cargas.
