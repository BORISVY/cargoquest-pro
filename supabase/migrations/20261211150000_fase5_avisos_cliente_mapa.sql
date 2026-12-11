-- ============================================================================
-- Fase 5 — Avisos ao cliente + mapa de monitoramento
-- Projeto: cargoquest-pro (BORISVY/cargoquest-pro)
--
-- Avisos automáticos ao CLIENTE pelo WhatsApp, em 3 momentos, na MESMA fila
-- da Fase 1 (só enfileiramos aqui — o worker/GOWA do servidor envia):
--   cliente_inicio   — a carga entra em 'em_rota': avisa TODOS os clientes
--                       da carga (um aviso por entrega, para o contato
--                       WhatsApp cadastrado na entrega, Fase 3).
--   cliente_proximo  — uma entrega é concluída: avisa o cliente da PRÓXIMA
--                       entrega pendente da rota ("você é o próximo").
--   cliente_entregue — uma entrega é concluída: avisa o cliente DAQUELA
--                       entrega ("entrega realizada").
--
-- Os gatilhos são triggers no banco, então funcionam de qualquer caminho:
-- "Marcar em rota" na tela interna e "Iniciar percurso" no link do
-- motorista (Fase 4) passam pelo mesmo update de status; concluir pelo
-- link passa pelo mesmo update de entrega. Não há envio duplicado: cada
-- aviso tem uma chave de idempotência (evento:carga:entrega) com unique
-- index, e o insert usa on conflict do nothing.
--
-- Templates: linhas novas na whatsapp_templates (Fase 1), editáveis na
-- tela de WhatsApp como o template de carga carregada. Se o template
-- sumir, a função usa o texto padrão abaixo (igual ao do front).
--
-- Mapa: nenhum objeto novo no banco — a tela de Monitoramento lê cargas
-- em_rota + entregas e mostra a última posição conhecida do motorista
-- (última entrega concluída), a próxima parada e os tempos estimados.
-- Sem rastreio contínuo: o marcador é a última entrega concluída, nunca
-- uma posição ao vivo.
--
-- Idempotente: pode rodar mais de uma vez sem duplicar nada. Roda DEPOIS
-- da migration da Fase 4 (20261211140000).
-- NÃO altera o worker/GOWA (só usa a fila que ele já consome).
-- ============================================================================

-- 1) Chave de idempotência na fila (null nas linhas antigas).
alter table public.notificacoes_whatsapp_carga
  add column if not exists chave_idempotencia text;
create unique index if not exists notificacoes_chave_idempotencia_idx
  on public.notificacoes_whatsapp_carga (chave_idempotencia)
  where chave_idempotencia is not null;

-- 2) Templates dos 3 momentos (seed; on conflict do nothing nunca
--    sobrescreve uma edição feita na tela de WhatsApp).
insert into public.whatsapp_templates (chave, titulo, texto) values
(
  'cliente_inicio',
  'Cliente — início do percurso',
  E'🚛 *Sua entrega está a caminho!*\n\nOlá, {{cliente}}! A carga {{numero_carga}} saiu para entrega.\n🚚 Motorista: {{motorista}}\n📍 Seu endereço: {{endereco}} — {{cidade}}/{{estado}}\n\nVocê receberá outro aviso quando o motorista estiver chegando aí.\n\nEste aviso foi enviado automaticamente pelo sistema de cargas.'
),
(
  'cliente_proximo',
  'Cliente — você é o próximo',
  E'🚛 *Estamos chegando!*\n\nOlá, {{cliente}}! O motorista {{motorista}} concluiu a entrega anterior e você é o próximo da rota da carga {{numero_carga}}.\n📍 Seu endereço: {{endereco}} — {{cidade}}/{{estado}}\n⏱ Previsão: cerca de {{tempo_estimado}} a partir da última entrega.\n\nPor favor, deixe alguém disponível para receber.\n\nEste aviso foi enviado automaticamente pelo sistema de cargas.'
),
(
  'cliente_entregue',
  'Cliente — entrega realizada',
  E'✅ *Entrega realizada!*\n\nOlá, {{cliente}}! Sua entrega da carga {{numero_carga}} foi concluída em {{data_hora}}.\n📍 Endereço: {{endereco}} — {{cidade}}/{{estado}}\n\nObrigado pela preferência!'
)
on conflict (chave) do nothing;

-- 3) Função que enfileira UM aviso ao cliente (idempotente).
--    Chamada pelos triggers abaixo; security definer porque a trigger roda
--    sem o contexto de permissão do usuário que clicou no botão.
create or replace function public.enfileirar_aviso_cliente(
  _carga_id uuid, _entrega_id uuid, _evento text
)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_entrega public.entregas%rowtype;
  v_carga public.cargas%rowtype;
  v_template text;
  v_mensagem text;
  v_chave text;
  v_linhas int;
begin
  if _evento not in ('cliente_inicio', 'cliente_proximo', 'cliente_entregue') then
    raise exception 'evento de aviso ao cliente invalido: %', _evento;
  end if;

  select * into v_entrega
  from public.entregas
  where id = _entrega_id and carga_id = _carga_id;
  if v_entrega.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'entrega_nao_encontrada');
  end if;
  -- Sem contato do cliente, não há para quem avisar (não é erro).
  if v_entrega.contato_whatsapp is null or btrim(v_entrega.contato_whatsapp) = '' then
    return jsonb_build_object('ok', false, 'motivo', 'sem_contato');
  end if;

  select * into v_carga from public.cargas where id = _carga_id;

  select texto into v_template
  from public.whatsapp_templates
  where chave = _evento;
  if v_template is null or btrim(v_template) = '' then
    v_template := case _evento
      when 'cliente_inicio' then E'🚛 *Sua entrega está a caminho!*\n\nOlá, {{cliente}}! A carga {{numero_carga}} saiu para entrega.\n🚚 Motorista: {{motorista}}\n📍 Seu endereço: {{endereco}} — {{cidade}}/{{estado}}\n\nVocê receberá outro aviso quando o motorista estiver chegando aí.\n\nEste aviso foi enviado automaticamente pelo sistema de cargas.'
      when 'cliente_proximo' then E'🚛 *Estamos chegando!*\n\nOlá, {{cliente}}! O motorista {{motorista}} concluiu a entrega anterior e você é o próximo da rota da carga {{numero_carga}}.\n📍 Seu endereço: {{endereco}} — {{cidade}}/{{estado}}\n⏱ Previsão: cerca de {{tempo_estimado}} a partir da última entrega.\n\nPor favor, deixe alguém disponível para receber.\n\nEste aviso foi enviado automaticamente pelo sistema de cargas.'
      else E'✅ *Entrega realizada!*\n\nOlá, {{cliente}}! Sua entrega da carga {{numero_carga}} foi concluída em {{data_hora}}.\n📍 Endereço: {{endereco}} — {{cidade}}/{{estado}}\n\nObrigado pela preferência!'
    end;
  end if;

  v_mensagem := v_template;
  v_mensagem := replace(v_mensagem, '{{cliente}}', v_entrega.cliente);
  v_mensagem := replace(v_mensagem, '{{numero_carga}}',
    coalesce(nullif(btrim(v_carga.numero), ''), 'Não informado'));
  v_mensagem := replace(v_mensagem, '{{motorista}}',
    coalesce(nullif(btrim(v_carga.motorista), ''), 'Não informado'));
  v_mensagem := replace(v_mensagem, '{{endereco}}', v_entrega.endereco);
  v_mensagem := replace(v_mensagem, '{{cidade}}',
    coalesce(v_entrega.cidade, 'Não informada'));
  v_mensagem := replace(v_mensagem, '{{estado}}',
    coalesce(v_entrega.estado, 'Não informado'));
  v_mensagem := replace(v_mensagem, '{{data_hora}}',
    to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY, HH24:MI'));
  v_mensagem := replace(v_mensagem, '{{tempo_estimado}}',
    case when v_entrega.tempo_minutos is null then 'não informada'
         else v_entrega.tempo_minutos::text || ' min' end);
  v_mensagem := replace(v_mensagem, '{{ordem}}', v_entrega.ordem::text);
  v_mensagem := replace(v_mensagem, '{{total_paradas}}',
    (select count(*)::text from public.entregas where carga_id = _carga_id));

  v_chave := _evento || ':' || _carga_id::text || ':' || _entrega_id::text;

  insert into public.notificacoes_whatsapp_carga
    (carga_id, numero, motorista, regiao, metragem_cubica, status, mensagem, evento, chave_idempotencia)
  values (
    _carga_id, v_entrega.contato_whatsapp, v_carga.motorista, v_carga.estado_destino,
    v_carga.metros_cubicos, 'pendente', v_mensagem, _evento, v_chave
  )
  on conflict (chave_idempotencia) do nothing;
  get diagnostics v_linhas = row_count;

  if v_linhas = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'ja_enviado');
  end if;
  return jsonb_build_object('ok', true, 'numero', v_entrega.contato_whatsapp);
end;
$$;
revoke execute on function public.enfileirar_aviso_cliente(uuid, uuid, text) from public, anon;
grant execute on function public.enfileirar_aviso_cliente(uuid, uuid, text) to authenticated;

-- 4) Trigger: conclusão de uma entrega → aviso "entregue" ao cliente dela
--    + aviso "próximo" ao cliente da próxima entrega pendente da rota.
create or replace function public.trg_avisos_cliente_conclusao()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_proxima public.entregas%rowtype;
begin
  if old.status is distinct from 'concluida' and new.status = 'concluida' then
    perform public.enfileirar_aviso_cliente(new.carga_id, new.id, 'cliente_entregue');

    select * into v_proxima
    from public.entregas
    where carga_id = new.carga_id
      and status <> 'concluida'
      and ordem > new.ordem
    order by ordem asc limit 1;
    if v_proxima.id is not null then
      perform public.enfileirar_aviso_cliente(new.carga_id, v_proxima.id, 'cliente_proximo');
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_avisos_cliente_conclusao on public.entregas;
create trigger trg_avisos_cliente_conclusao
after update on public.entregas
for each row
execute function public.trg_avisos_cliente_conclusao();

-- 5) Trigger: carga entra em em_rota → aviso "início" a todos os clientes
--    da carga (um por entrega, só para as que têm contato cadastrado).
create or replace function public.trg_avisos_cliente_inicio()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  rec record;
begin
  if old.status is distinct from 'em_rota' and new.status = 'em_rota' then
    for rec in
      select id from public.entregas where carga_id = new.id order by ordem asc
    loop
      perform public.enfileirar_aviso_cliente(new.id, rec.id, 'cliente_inicio');
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_avisos_cliente_inicio on public.cargas;
create trigger trg_avisos_cliente_inicio
after update on public.cargas
for each row
execute function public.trg_avisos_cliente_inicio();

-- ============================================================================
-- COMO TESTAR (depois de rodar no SQL Editor do Supabase):
-- 1. Monte uma carga de teste com 2 paradas, cada uma com o WhatsApp de
--    um cliente de teste (use o seu próprio número nas duas, para ver as
--    mensagens chegarem).
-- 2. Marque a carga em rota (ou inicie pelo link do motorista): os 2
--    clientes recebem o aviso "Sua entrega está a caminho!".
-- 3. Conclua a 1ª entrega pelo link: o cliente dela recebe "Entrega
--    realizada!" e o cliente da 2ª recebe "Estamos chegando!".
-- 4. Conclua a 2ª entrega: só o cliente dela recebe "Entrega realizada!"
--    (não há próxima — nenhum aviso "próximo" é gerado).
-- 5. No histórico do WhatsApp, confira os eventos cliente_inicio /
--    cliente_proximo / cliente_entregue. Rodar a conclusão duas vezes não
--    duplica: a trigger só dispara na TRANSIÇÃO para concluída e a chave
--    de idempotência barra a segunda inserção.
-- ============================================================================
