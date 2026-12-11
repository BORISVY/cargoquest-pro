-- ============================================================================
-- Fase 4 — Link do motorista + foto do canhoto
-- Projeto: cargoquest-pro (BORISVY/cargoquest-pro)
--
-- Link público por carga: token aleatório longo, guardado SÓ como hash
-- SHA-256 no banco (o token em claro nunca é gravado — ele é gerado no
-- navegador de quem cria o link e mostrado uma única vez). O motorista abre
-- /entrega/<token> sem login e sem a permissão individual de Entregas; o
-- acesso aos dados passa SEMPRE pelas RPCs abaixo, que validam o token.
-- Nada é aberto para anon nas tabelas: anon só executa as 3 RPCs públicas
-- (validar / iniciar / concluir), que são security definer e só devolvem os
-- dados daquela viagem (sem valor da carga e sem o WhatsApp dos clientes).
--
-- Envio do link: NÃO há trigger automática. O link é gerado na tela de
-- Entregas (quem tem a permissão 'entregas_rotas') e enfileirado na fila de
-- WhatsApp existente (evento 'link_motorista') pelo botão "Enviar link" ou
-- automaticamente ao "Marcar em rota" — o worker do servidor envia; aqui só
-- enfileiramos. Idempotente: um link ativo por carga e um envio por carga
-- (reenvio só manual, após revogar/gerar novo link ou pelo botão Reenviar
-- do histórico). Motivo da escolha: o token em claro precisa existir para
-- montar a mensagem, e um trigger no banco não o conheceria — gerar o token
-- no banco e não ter como enviá-lo seria pior. O gatilho "finalizada" do
-- pedido original não serve: finalizada é quando TODAS as entregas já foram
-- concluídas; o motorista precisa do link no INÍCIO da viagem (carregada /
-- em_rota), não no fim.
--
-- Foto do canhoto: bucket privado 'canhotos' (só imagens, até 10 MB).
-- O motorista (anon) só consegue FAZER UPLOAD nesse bucket; não lê nada.
-- A RPC de conclusão só aceita um caminho dentro da pasta da carga
-- (<carga_id>/...) que realmente exista no bucket. A visualização interna
-- usa URL assinada (quem tem a permissão de Entregas).
--
-- Localização: só pontual, no ato da conclusão, com permissão do navegador
-- do motorista; sem permissão, registra só o endereço da parada. Não há
-- rastreio contínuo.
--
-- Idempotente: pode rodar mais de uma vez sem duplicar nada. Roda DEPOIS
-- das migrations da Fase 3 (20261211120000 e 20261211130000).
-- NÃO altera o worker/GOWA (só usa a fila que ele já consome).
-- ============================================================================

create extension if not exists pgcrypto;
-- (o digest() do pgcrypto recebe bytea: o token é convertido para UTF-8;
--  o search_path da viagem_por_token inclui 'extensions' caso o pgcrypto
--  esteja instalado nesse schema, como no Supabase.)

-- 1) Ligação carga ↔ motorista cadastrado (antes o motorista da carga era
--    só texto livre; o telefone para enviar o link vem do cadastro).
alter table public.cargas
  add column if not exists motorista_id uuid references public.motoristas(id) on delete set null;
create index if not exists cargas_motorista_id_idx on public.cargas (motorista_id);

-- 2) Viagem do motorista: um link ativo por carga.
create table if not exists public.viagens_motorista (
  id uuid primary key default gen_random_uuid(),
  carga_id uuid not null unique references public.cargas(id) on delete cascade,
  motorista_id uuid not null references public.motoristas(id) on delete restrict,
  token_hash text not null unique, -- hex SHA-256 do token; o token em claro nunca é gravado
  token_prefixo text not null, -- 8 primeiros caracteres, só para identificar o link no admin
  expira_em timestamptz not null default (now() + interval '30 days'),
  revogada boolean not null default false,
  revogada_em timestamptz,
  criado_por uuid references public.profiles(id) on delete set null,
  criado_em timestamptz not null default now(),
  enviado_em timestamptz, -- quando o link foi enfileirado no WhatsApp
  iniciado_em timestamptz -- quando o motorista clicou "Iniciar percurso"
);
create index if not exists viagens_motorista_carga_idx on public.viagens_motorista (carga_id);
create index if not exists viagens_motorista_token_hash_idx on public.viagens_motorista (token_hash);
alter table public.viagens_motorista enable row level security;
grant select, insert, update, delete on public.viagens_motorista to authenticated;
grant all on public.viagens_motorista to service_role;

-- Leitura/escrita interna: só quem tem a permissão individual de Entregas.
drop policy if exists "Permissao ve viagens" on public.viagens_motorista;
create policy "Permissao ve viagens" on public.viagens_motorista
  for select to authenticated
  using (public.has_feature_permission(auth.uid(), 'entregas_rotas'));

drop policy if exists "Permissao gerencia viagens" on public.viagens_motorista;
create policy "Permissao gerencia viagens" on public.viagens_motorista
  for all to authenticated
  using (public.has_feature_permission(auth.uid(), 'entregas_rotas'))
  with check (public.has_feature_permission(auth.uid(), 'entregas_rotas'));

-- 3) Bucket privado dos canhotos (só imagens, até 10 MB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'canhotos', 'canhotos', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Motorista (anon): só faz upload nesse bucket, não lê nada.
drop policy if exists "Motorista envia canhoto" on storage.objects;
create policy "Motorista envia canhoto" on storage.objects
  for insert to anon
  with check (bucket_id = 'canhotos');

-- Interno: quem tem a permissão de Entregas vê os canhotos (URL assinada).
drop policy if exists "Permissao ve canhotos" on storage.objects;
create policy "Permissao ve canhotos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'canhotos'
    and public.has_feature_permission(auth.uid(), 'entregas_rotas')
  );

-- Interno: admin apaga canhotos órfãos/errados.
drop policy if exists "Admin apaga canhotos" on storage.objects;
create policy "Admin apaga canhotos" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'canhotos'
    and public.has_role(auth.uid(), 'admin')
  );

-- 4) Validação do token, interna às RPCs: devolve a viagem ativa ou null.
create or replace function public.viagem_por_token(_token text)
returns public.viagens_motorista
language sql stable security definer set search_path = public, extensions as $$
  select v.*
  from public.viagens_motorista v
  where v.token_hash = encode(digest(convert_to(_token, 'UTF8'), 'sha256'), 'hex')
    and not v.revogada
    and v.expira_em > now()
  limit 1
$$;
revoke execute on function public.viagem_por_token(text) from public, anon;
grant execute on function public.viagem_por_token(text) to authenticated;

-- 5) RPC interna: gerar (ou reaproveitar) o link da viagem.
--    _token_hash é o hex SHA-256 do token gerado no navegador; o token em
--    claro nunca chega ao banco. Um link ativo por carga (idempotente).
create or replace function public.gerar_link_motorista(
  _carga_id uuid, _motorista_id uuid, _token_hash text, _dias_validade int default 30
)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_motorista public.motoristas%rowtype;
  v_viagem public.viagens_motorista%rowtype;
  v_dias int;
begin
  if not public.has_feature_permission(auth.uid(), 'entregas_rotas') then
    raise exception 'acesso negado: exige a permissao individual Entregas e Rotas';
  end if;
  if _token_hash is null or _token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'token_hash invalido: esperado hex SHA-256 (64 caracteres)';
  end if;
  v_dias := greatest(1, least(coalesce(_dias_validade, 30), 30));

  select * into v_motorista from public.motoristas where id = _motorista_id;
  if v_motorista.id is null then
    raise exception 'motorista nao encontrado';
  end if;
  if not coalesce(v_motorista.ativo, false) then
    raise exception 'motorista inativo';
  end if;
  if v_motorista.telefone is null then
    raise exception 'motorista sem telefone: cadastre o WhatsApp antes de gerar o link';
  end if;
  if not exists (select 1 from public.cargas where id = _carga_id) then
    raise exception 'carga nao encontrada';
  end if;

  -- Já existe link ativo e válido? Reaproveita (o token em claro original
  -- já foi mostrado; gerar outro sem revogar criaria dois links válidos).
  select * into v_viagem
  from public.viagens_motorista
  where carga_id = _carga_id
    and not revogada
    and expira_em > now()
  order by criado_em desc limit 1;

  if v_viagem.id is not null then
    return jsonb_build_object(
      'criado', false,
      'viagem_id', v_viagem.id,
      'expira_em', v_viagem.expira_em,
      'token_prefixo', v_viagem.token_prefixo,
      'enviado_em', v_viagem.enviado_em
    );
  end if;

  insert into public.viagens_motorista
    (carga_id, motorista_id, token_hash, token_prefixo, expira_em, criado_por)
  values (
    _carga_id, _motorista_id, _token_hash, left(_token_hash, 8),
    now() + (v_dias || ' days')::interval, auth.uid()
  )
  returning * into v_viagem;

  -- Liga o motorista cadastrado à carga (o campo era texto livre).
  update public.cargas set motorista_id = _motorista_id where id = _carga_id;

  return jsonb_build_object(
    'criado', true,
    'viagem_id', v_viagem.id,
    'expira_em', v_viagem.expira_em,
    'token_prefixo', v_viagem.token_prefixo,
    'enviado_em', v_viagem.enviado_em
  );
end;
$$;
revoke execute on function public.gerar_link_motorista(uuid, uuid, text, int) from public, anon;
grant execute on function public.gerar_link_motorista(uuid, uuid, text, int) to authenticated;

-- 6) RPC interna: revogar o link da viagem (o link antigo para de funcionar).
create or replace function public.revogar_link_motorista(_carga_id uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_atualizadas int;
begin
  if not public.has_feature_permission(auth.uid(), 'entregas_rotas') then
    raise exception 'acesso negado: exige a permissao individual Entregas e Rotas';
  end if;
  update public.viagens_motorista
  set revogada = true, revogada_em = now()
  where carga_id = _carga_id and not revogada;
  get diagnostics v_atualizadas = row_count;
  return v_atualizadas > 0;
end;
$$;
revoke execute on function public.revogar_link_motorista(uuid) from public, anon;
grant execute on function public.revogar_link_motorista(uuid) to authenticated;

-- 7) RPC interna: enfileirar o link no WhatsApp do motorista.
--    A mensagem (com a URL) é montada no navegador e passada pronta —
--    igual ao padrão da Fase 1, em que a fila guarda a mensagem montada.
--    Idempotente: se já existe envio pendente/enviado desse evento para a
--    carga, não duplica (reenvio é manual, pelo histórico do WhatsApp).
create or replace function public.enfileirar_link_motorista(_carga_id uuid, _mensagem text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_viagem public.viagens_motorista%rowtype;
  v_motorista public.motoristas%rowtype;
  v_carga public.cargas%rowtype;
  v_ja_enviado boolean;
begin
  if not public.has_feature_permission(auth.uid(), 'entregas_rotas') then
    raise exception 'acesso negado: exige a permissao individual Entregas e Rotas';
  end if;
  if _mensagem is null or length(trim(_mensagem)) = 0 then
    raise exception 'mensagem vazia';
  end if;

  select * into v_viagem
  from public.viagens_motorista
  where carga_id = _carga_id and not revogada and expira_em > now()
  order by criado_em desc limit 1;
  if v_viagem.id is null then
    raise exception 'nenhum link ativo para esta carga: gere o link antes de enviar';
  end if;

  select * into v_motorista from public.motoristas where id = v_viagem.motorista_id;
  if v_motorista.telefone is null then
    raise exception 'motorista sem telefone';
  end if;

  select * into v_carga from public.cargas where id = _carga_id;

  select exists (
    select 1 from public.notificacoes_whatsapp_carga
    where carga_id = _carga_id
      and evento = 'link_motorista'
      and status in ('pendente', 'enviado')
  ) into v_ja_enviado;
  if v_ja_enviado then
    return jsonb_build_object('ok', false, 'motivo', 'ja_enviado');
  end if;

  insert into public.notificacoes_whatsapp_carga
    (carga_id, numero, motorista, regiao, metragem_cubica, status, mensagem, evento)
  values (
    _carga_id, v_motorista.telefone, v_motorista.nome,
    v_carga.estado_destino, v_carga.metros_cubicos, 'pendente', _mensagem, 'link_motorista'
  );

  update public.viagens_motorista set enviado_em = now() where id = v_viagem.id;

  return jsonb_build_object('ok', true, 'numero', v_motorista.telefone);
end;
$$;
revoke execute on function public.enfileirar_link_motorista(uuid, text) from public, anon;
grant execute on function public.enfileirar_link_motorista(uuid, text) to authenticated;

-- 8) RPC pública: validar o token e devolver a viagem (sem valor da carga
--    e sem o WhatsApp dos clientes — o motorista não precisa desses dados).
create or replace function public.validar_link_motorista(_token text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_viagem public.viagens_motorista%rowtype;
  v_carga public.cargas%rowtype;
  v_motorista public.motoristas%rowtype;
begin
  if _token is null or length(trim(_token)) < 20 then
    return jsonb_build_object('valido', false, 'motivo', 'link_invalido');
  end if;

  select * into v_viagem from public.viagem_por_token(_token);
  if v_viagem.id is null then
    return jsonb_build_object('valido', false, 'motivo', 'link_invalido');
  end if;

  select * into v_carga from public.cargas where id = v_viagem.carga_id;
  select * into v_motorista from public.motoristas where id = v_viagem.motorista_id;

  return jsonb_build_object(
    'valido', true,
    'viagem_id', v_viagem.id,
    'carga_id', v_viagem.carga_id,
    'carga_numero', v_carga.numero,
    'carga_status', v_carga.status,
    'motorista_nome', v_motorista.nome,
    'iniciado_em', v_viagem.iniciado_em,
    'expira_em', v_viagem.expira_em,
    'entregas', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', e.id,
          'ordem', e.ordem,
          'cliente', e.cliente,
          'endereco', e.endereco,
          'cidade', e.cidade,
          'estado', e.estado,
          'latitude', e.latitude,
          'longitude', e.longitude,
          'status', e.status,
          'concluida_em', e.concluida_em,
          'distancia_km', e.distancia_km,
          'tempo_minutos', e.tempo_minutos,
          'observacoes', e.observacoes
        ) order by e.ordem
      )
      from public.entregas e where e.carga_id = v_viagem.carga_id
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.validar_link_motorista(text) from public;
grant execute on function public.validar_link_motorista(text) to anon, authenticated;

-- 9) RPC pública: motorista inicia o percurso. Se a carga estava
--    carregada, ela passa a em_rota (mesma regra da tela interna).
create or replace function public.iniciar_percurso_motorista(_token text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_viagem public.viagens_motorista%rowtype;
  v_carga_status public.carga_status;
begin
  select * into v_viagem from public.viagem_por_token(_token);
  if v_viagem.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'link_invalido');
  end if;

  select status into v_carga_status from public.cargas where id = v_viagem.carga_id;
  if v_carga_status = 'finalizada' then
    return jsonb_build_object('ok', false, 'motivo', 'viagem_finalizada');
  end if;

  update public.viagens_motorista
  set iniciado_em = coalesce(iniciado_em, now())
  where id = v_viagem.id;

  if v_carga_status = 'carregada' then
    update public.cargas set status = 'em_rota' where id = v_viagem.carga_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'ja_iniciado', v_viagem.iniciado_em is not null
  );
end;
$$;
revoke execute on function public.iniciar_percurso_motorista(text) from public;
grant execute on function public.iniciar_percurso_motorista(text) to anon, authenticated;

-- 10) RPC pública: concluir uma entrega com foto do canhoto.
--     O caminho do canhoto precisa estar dentro da pasta da carga
--     (<carga_id>/...) e existir no bucket — sem isso, a conclusão é
--     recusada (evita concluir sem foto ou com caminho de outra carga).
--     Latitude/longitude são opcionais (só com permissão do navegador).
create or replace function public.concluir_entrega_motorista(
  _token text, _entrega_id uuid, _canhoto_path text,
  _latitude double precision default null, _longitude double precision default null
)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_viagem public.viagens_motorista%rowtype;
  v_entrega public.entregas%rowtype;
  v_pendentes int;
begin
  select * into v_viagem from public.viagem_por_token(_token);
  if v_viagem.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'link_invalido');
  end if;

  select * into v_entrega
  from public.entregas
  where id = _entrega_id and carga_id = v_viagem.carga_id;
  if v_entrega.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'entrega_nao_encontrada');
  end if;
  if v_entrega.status = 'concluida' then
    return jsonb_build_object('ok', false, 'motivo', 'ja_concluida');
  end if;

  if _canhoto_path is null or length(trim(_canhoto_path)) = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'canhoto_obrigatorio');
  end if;
  if _canhoto_path !~ ('^' || v_viagem.carga_id::text || '/') then
    return jsonb_build_object('ok', false, 'motivo', 'canhoto_invalido');
  end if;
  if not exists (
    select 1 from storage.objects
    where bucket_id = 'canhotos' and name = _canhoto_path
  ) then
    return jsonb_build_object('ok', false, 'motivo', 'canhoto_nao_encontrado');
  end if;

  if (_latitude is null) <> (_longitude is null) then
    return jsonb_build_object('ok', false, 'motivo', 'coordenadas_incompletas');
  end if;
  if _latitude is not null and (_latitude < -90 or _latitude > 90) then
    return jsonb_build_object('ok', false, 'motivo', 'latitude_invalida');
  end if;
  if _longitude is not null and (_longitude < -180 or _longitude > 180) then
    return jsonb_build_object('ok', false, 'motivo', 'longitude_invalida');
  end if;

  update public.entregas
  set status = 'concluida',
      concluida_em = now(),
      canhoto_path = _canhoto_path,
      conclusao_latitude = _latitude,
      conclusao_longitude = _longitude
  where id = _entrega_id;

  -- Última pendente concluída: a carga vira finalizada (regra da Fase 3).
  select count(*) into v_pendentes
  from public.entregas
  where carga_id = v_viagem.carga_id and status <> 'concluida';
  if v_pendentes = 0 then
    update public.cargas set status = 'finalizada' where id = v_viagem.carga_id;
  end if;

  return jsonb_build_object('ok', true, 'carga_finalizada', v_pendentes = 0);
end;
$$;
revoke execute on function public.concluir_entrega_motorista(text, uuid, text, double precision, double precision) from public;
grant execute on function public.concluir_entrega_motorista(text, uuid, text, double precision, double precision) to anon, authenticated;

-- Nada é aberto para anon nas tabelas: anon só executa as 3 RPCs públicas
-- acima, que validam o token antes de devolver ou alterar qualquer dado.
