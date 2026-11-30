-- ============================================================================
-- Aviso WhatsApp quando status da carga muda para "Carregada"
-- Rode este script no SQL Editor do seu projeto Supabase.
-- ============================================================================

-- 1) Tabela de destinatários (números que receberão o aviso)
create table if not exists destinatarios_whatsapp (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  nome text,
  ativo boolean default true,
  criado_em timestamptz default now()
);

-- 2) Fila de notificações (uma linha por destinatário por carga)
create table if not exists notificacoes_whatsapp_carga (
  id uuid primary key default gen_random_uuid(),
  carga_id uuid not null,
  numero text not null,
  motorista text,
  regiao text,
  metragem_cubica numeric,
  status text check (status in ('pendente','enviado','erro')) default 'pendente',
  erro text,
  criado_em timestamptz default now(),
  enviado_em timestamptz
);

create index if not exists idx_notificacoes_status
  on notificacoes_whatsapp_carga(status);

create index if not exists idx_notificacoes_carga
  on notificacoes_whatsapp_carga(carga_id);

-- 3) Função que dispara a fila quando a carga entra em "Carregada"
--    AJUSTE: se sua tabela de cargas não se chama "cargas", mude o nome abaixo.
--    AJUSTE: se as colunas se chamam diferente de motorista/regiao/metragem_cubica,
--    mude NEW.motorista, NEW.regiao, NEW.metragem_cubica abaixo.
create or replace function fila_whatsapp_carga_carregada()
returns trigger
language plpgsql
as $$
declare
  rec record;
begin
  -- Dispara somente ao entrar em 'Carregada' (não repete em salvamentos posteriores)
  if new.status = 'Carregada'
     and (old.status is distinct from new.status) then

    for rec in
      select numero from destinatarios_whatsapp where ativo = true
    loop
      insert into notificacoes_whatsapp_carga
        (carga_id, numero, motorista, regiao, metragem_cubica, status)
      values
        (new.id, rec.numero, new.motorista, new.regiao, new.metragem_cubica, 'pendente');
    end loop;
  end if;

  return new;
end;
$$;

-- 4) Dispara a trigger após atualizar a tabela de cargas
--    AJUSTE: mude 'cargas' se a sua tabela tiver outro nome.
drop trigger if exists trg_carga_whatsapp on cargas;
create trigger trg_carga_whatsapp
after update on cargas
for each row
execute function fila_whatsapp_carga_carregada();

-- 5) Exemplo: cadastre aqui os números que devem receber o aviso
--    Use o formato com DDD e código do país, sem o '+'.
--    Exemplo: '5511999999999'
insert into destinatarios_whatsapp (numero, nome) values
  ('5511999999999', 'Frota 1'),
  ('5511988888888', 'Frota 2')
on conflict (numero) do nothing;

-- ============================================================================
-- COMO TESTAR:
-- 1. Abra uma carga no seu sistema, clique em "Editar", mude Status para "Carregada" e salve.
-- 2. O banco cria automaticamente as linhas em notificacoes_whatsapp_carga.
-- 3. O worker local (index.js) lê essas linhas e envia via GOWA.
-- ============================================================================
