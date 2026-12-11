-- ============================================================================
-- Fase 1 WhatsApp administrável: template editável + mensagem montada na fila
-- Projeto: cargoquest-pro (BORISVY/cargoquest-pro)
--
-- Idempotente: pode rodar mais de uma vez sem duplicar nada.
-- NÃO altera o worker/GOWA: a fila continua a mesma (status pendente ->
-- enviado/erro). A única mudança de comportamento é que cada linha nova da
-- fila já nasce com a coluna `mensagem` montada a partir do template.
-- O worker atual ignora essa coluna e monta o texto fixo dele; para o
-- template editado na tela valer no envio, basta a troca de 1 linha no
-- worker do servidor descrita em docs/whatsapp-fase1.md.
-- ============================================================================

-- 1) Tabela de templates (uma linha por evento; hoje só carga_carregada)
create table if not exists public.whatsapp_templates (
  chave text primary key,
  titulo text not null,
  texto text not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid
);
alter table public.whatsapp_templates enable row level security;

-- Só quem pode editar cargas (admin/especial) vê e edita templates.
drop policy if exists "Editores gerenciam templates whatsapp" on public.whatsapp_templates;
create policy "Editores gerenciam templates whatsapp" on public.whatsapp_templates
  for all to authenticated
  using (public.can_edit_cargas(auth.uid()))
  with check (public.can_edit_cargas(auth.uid()));

grant select, insert, update, delete on public.whatsapp_templates to authenticated;
grant all on public.whatsapp_templates to service_role;

-- Seed: texto atual do worker, com variáveis {{...}}.
-- on conflict do nothing: rodar de novo nunca sobrescreve edição feita na tela.
insert into public.whatsapp_templates (chave, titulo, texto) values (
  'carga_carregada',
  'Carga carregada',
  E'🚛 *Carga Carregada*\n\n📅 Data/Hora: {{data_hora}}\n🚚 Motorista: {{motorista}}\n📍 Região de entrega: {{regiao}}\n📦 Metragem cúbica: {{metros_cubicos}} m³\n\nEste aviso foi enviado automaticamente pelo sistema de cargas.'
)
on conflict (chave) do nothing;

-- 2) Fila ganha a mensagem já montada e o evento de origem.
--    Linhas antigas ficam com mensagem null (worker usa o texto fixo dele).
alter table public.notificacoes_whatsapp_carga
  add column if not exists mensagem text,
  add column if not exists evento text not null default 'carga_carregada';

-- 3) Registra no repo as policies apertadas da fila (hoje só existem no
--    banco real / drizzle). Remove as permissivas antigas e garante as de
--    editor, sem duplicar se já existirem.
drop policy if exists "Sistema insere notificacoes" on public.notificacoes_whatsapp_carga;
drop policy if exists "Sistema atualiza notificacoes" on public.notificacoes_whatsapp_carga;
drop policy if exists "Worker atualizar notificacoes" on public.notificacoes_whatsapp_carga;
drop policy if exists "Worker ler notificacoes" on public.notificacoes_whatsapp_carga;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'notificacoes_whatsapp_carga'
      and policyname = 'Editores inserem notificacoes'
  ) then
    create policy "Editores inserem notificacoes" on public.notificacoes_whatsapp_carga
      for insert to authenticated
      with check (public.can_edit_cargas(auth.uid()));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'notificacoes_whatsapp_carga'
      and policyname = 'Editores atualizam notificacoes'
  ) then
    create policy "Editores atualizam notificacoes" on public.notificacoes_whatsapp_carga
      for update to authenticated
      using (public.can_edit_cargas(auth.uid()))
      with check (public.can_edit_cargas(auth.uid()));
  end if;
end $$;

-- 4) Trigger passa a montar a mensagem a partir do template.
--    Mesmo disparo de antes: só na transição para 'carregada', uma linha
--    por destinatário ativo. Se o template sumir, usa o texto padrão.
create or replace function public.fila_whatsapp_carga_carregada()
returns trigger
language plpgsql
as $$
declare
  rec record;
  v_template text;
  v_mensagem text;
begin
  if new.status = 'carregada'
     and (old.status is distinct from new.status) then

    select texto into v_template
      from public.whatsapp_templates
     where chave = 'carga_carregada';

    if v_template is null or btrim(v_template) = '' then
      v_template := E'🚛 *Carga Carregada*\n\n📅 Data/Hora: {{data_hora}}\n🚚 Motorista: {{motorista}}\n📍 Região de entrega: {{regiao}}\n📦 Metragem cúbica: {{metros_cubicos}} m³\n\nEste aviso foi enviado automaticamente pelo sistema de cargas.';
    end if;

    v_mensagem := v_template;
    v_mensagem := replace(v_mensagem, '{{data_hora}}',
      to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY, HH24:MI'));
    v_mensagem := replace(v_mensagem, '{{numero_carga}}',
      coalesce(nullif(btrim(new.numero), ''), 'Não informado'));
    v_mensagem := replace(v_mensagem, '{{motorista}}',
      coalesce(nullif(btrim(new.motorista), ''), 'Não informado'));
    v_mensagem := replace(v_mensagem, '{{regiao}}',
      coalesce(nullif(btrim(new.estado_destino), ''), 'Não informado'));
    v_mensagem := replace(v_mensagem, '{{cidade_destino}}',
      coalesce(nullif(btrim(new.cidade_destino), ''), 'Não informado'));
    v_mensagem := replace(v_mensagem, '{{estado_destino}}',
      coalesce(nullif(btrim(new.estado_destino), ''), 'Não informado'));
    v_mensagem := replace(v_mensagem, '{{metros_cubicos}}',
      case when new.metros_cubicos is null then 'Não informado'
           else trim_scale(new.metros_cubicos)::text end);

    for rec in
      select numero from public.destinatarios_whatsapp where ativo = true
    loop
      insert into public.notificacoes_whatsapp_carga
        (carga_id, numero, motorista, regiao, metragem_cubica, status, mensagem, evento)
      values
        (new.id, rec.numero, new.motorista, new.estado_destino,
         new.metros_cubicos, 'pendente', v_mensagem, 'carga_carregada');
    end loop;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_carga_whatsapp on public.cargas;
create trigger trg_carga_whatsapp
after update on public.cargas
for each row
execute function public.fila_whatsapp_carga_carregada();

-- ============================================================================
-- COMO TESTAR (depois de rodar no SQL Editor do Supabase):
-- 1. Abra a tela WhatsApp no sistema: contatos, mensagem e histórico.
-- 2. Edite o texto do template e salve.
-- 3. Mude uma carga de teste para "Carregada": a linha nova no histórico
--    já mostra a mensagem montada com o texto novo.
-- 4. Para essa mensagem ser a enviada (e não o texto fixo do worker),
--    aplique a troca de 1 linha no worker do servidor (docs/whatsapp-fase1.md)
--    e reinicie as tarefas do Agendador. Sem isso, o envio continua igual
--    ao de hoje — nada quebra.
-- ============================================================================
