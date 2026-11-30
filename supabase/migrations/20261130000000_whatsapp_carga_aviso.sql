-- ============================================================================
-- Migração: Aviso WhatsApp quando carga fica "Carregada"
-- Projeto: cargoquest-pro (BORISVY/cargoquest-pro)
-- ============================================================================

-- 1) Adicionar 'carregada' ao enum de status de carga
--    O enum atual só tem 'aberta' e 'fechada'. Precisamos incluir 'carregada'.
alter type public.carga_status add value if not exists 'carregada';

-- 2) Tabela de destinatários (números que receberão o aviso WhatsApp)
create table if not exists public.destinatarios_whatsapp (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  nome text,
  ativo boolean default true,
  criado_em timestamptz not null default now()
);
alter table public.destinatarios_whatsapp enable row level security;

create policy "Aprovados veem destinatarios" on public.destinatarios_whatsapp
  for select to authenticated using (public.is_aprovado(auth.uid()));
create policy "Admin/ESPECIAL gerenciam destinatarios" on public.destinatarios_whatsapp
  for all to authenticated using (public.can_edit_cargas(auth.uid())) with check (public.can_edit_cargas(auth.uid()));

grant select, insert, update, delete on public.destinatarios_whatsapp to authenticated;
grant all on public.destinatarios_whatsapp to service_role;

-- 3) Fila de notificações WhatsApp (uma linha por destinatário por carga)
create table if not exists public.notificacoes_whatsapp_carga (
  id uuid primary key default gen_random_uuid(),
  carga_id uuid not null references public.cargas(id) on delete cascade,
  numero text not null,
  motorista text,
  regiao text,
  metragem_cubica numeric(10,2),
  status text check (status in ('pendente','enviado','erro')) not null default 'pendente',
  erro text,
  criado_em timestamptz not null default now(),
  enviado_em timestamptz
);
alter table public.notificacoes_whatsapp_carga enable row level security;

create policy "Aprovados veem notificacoes" on public.notificacoes_whatsapp_carga
  for select to authenticated using (public.is_aprovado(auth.uid()));
create policy "Sistema insere notificacoes" on public.notificacoes_whatsapp_carga
  for insert to authenticated with check (auth.uid() is not null);
create policy "Sistema atualiza notificacoes" on public.notificacoes_whatsapp_carga
  for update to authenticated using (auth.uid() is not null);

create index if not exists idx_notif_whatsapp_status
  on public.notificacoes_whatsapp_carga(status);
create index if not exists idx_notif_whatsapp_carga
  on public.notificacoes_whatsapp_carga(carga_id);

grant select, insert, update, delete on public.notificacoes_whatsapp_carga to authenticated;
grant all on public.notificacoes_whatsapp_carga to service_role;

-- 4) Função que dispara a fila quando a carga entra em 'carregada'
create or replace function public.fila_whatsapp_carga_carregada()
returns trigger
language plpgsql
as $$
declare
  rec record;
begin
  -- Dispara somente ao entrar em 'carregada' (não repete em salvamentos posteriores)
  if new.status = 'carregada'
     and (old.status is distinct from new.status) then

    for rec in
      select numero from public.destinatarios_whatsapp where ativo = true
    loop
      insert into public.notificacoes_whatsapp_carga
        (carga_id, numero, motorista, regiao, metragem_cubica, status)
      values
        (new.id, rec.numero, new.motorista, new.estado_destino, new.metros_cubicos, 'pendente');
    end loop;
  end if;

  return new;
end;
$$;

-- 5) Dispara a trigger após atualizar a tabela de cargas
drop trigger if exists trg_carga_whatsapp on public.cargas;
create trigger trg_carga_whatsapp
after update on public.cargas
for each row
execute function public.fila_whatsapp_carga_carregada();

-- 6) Exemplo: cadastre aqui os números que devem receber o aviso
--    Use o formato com DDD e código do país, SEM o '+'.
--    Exemplo: '5511999999999'
insert into public.destinatarios_whatsapp (numero, nome) values
  ('5511999999999', 'Frota 1'),
  ('5511988888888', 'Frota 2')
on conflict (numero) do nothing;

-- ============================================================================
-- COMO TESTAR:
-- 1. Rode este SQL no SQL Editor do Supabase.
-- 2. No sistema, edite uma carga e mude o Status para "Carregada" e salve.
-- 3. O banco cria automaticamente as linhas em notificacoes_whatsapp_carga.
-- 4. O worker local (roda no PC com GOWA) lê e envia via WhatsApp.
-- ============================================================================
