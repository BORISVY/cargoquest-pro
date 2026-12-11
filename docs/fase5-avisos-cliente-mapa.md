# Fase 5 — Avisos ao cliente + mapa de monitoramento

## O que entrega

- **Avisos automáticos ao cliente, em 3 momentos, pela mesma fila de
  WhatsApp (só enfileiramos — o worker do servidor envia):**
  1. **Início do percurso** — a carga entra em `em_rota`: TODOS os clientes
     da carga recebem “Sua entrega está a caminho!” (um aviso por entrega,
     para o contato WhatsApp cadastrado na entrega).
  2. **Você é o próximo** — uma entrega é concluída: o cliente da PRÓXIMA
     entrega pendente da rota recebe “Estamos chegando!”.
  3. **Entrega realizada** — uma entrega é concluída: o cliente DAQUELA
     entrega recebe “Entrega realizada!”.
- **Templates editáveis:** os 3 textos ficam na tabela `whatsapp_templates`
  (mesma da Fase 1) e são editados na tela **WhatsApp → Mensagem**, com
  seletor de mensagem e prévia — sem mexer no SQL. Variáveis novas:
  `{{cliente}}`, `{{endereco}}`, `{{cidade}}`, `{{estado}}`,
  `{{tempo_estimado}}`, `{{ordem}}`, `{{total_paradas}}`.
- **Idempotência:** cada aviso tem a chave `evento:carga:entrega`
  (`chave_idempotencia`, unique index) e o insert usa `on conflict do
  nothing`. Além disso, os triggers só disparam na TRANSIÇÃO
  (carga → `em_rota`; entrega → `concluida`), então concluir duas vezes
  ou salvar a carga de novo não duplica.
- **Mapa interno `/app/monitoramento`** (permissão individual
  `entregas_rotas`, mesmo padrão da Fase 3): cargas em rota no mapa
  gratuito Leaflet + OpenStreetMap, marcador verde do caminhão na última
  entrega concluída, próxima parada em azul, demais pendentes em cinza,
  progresso e tempo estimado restante por carga. Atualiza sozinho a cada
  15 s (polling) e por Realtime nas tabelas `entregas`/`cargas`.

## Por que triggers no banco (e não no front)

Os dois caminhos que mudam o status passam pelo banco: “Marcar em rota”
na tela interna e “Iniciar percurso” no link do motorista (Fase 4), assim
como concluir a entrega pelo link. Com triggers, o aviso sai em qualquer
caminho — e nunca duas vezes. O front não enfileira nada nesta fase.

## Ativação

1. Rodar no SQL Editor do Supabase:
   `supabase/migrations/20261211150000_fase5_avisos_cliente_mapa.sql`
   (idempotente; roda depois da migration da Fase 4, já aplicada).
2. Publicar o código (sync Lovable).
3. A permissão de Monitoramento é a mesma de Entregas e Rotas
   (`entregas_rotas`, concedida em **Permissões**) — não há concessão nova.

## Teste sugerido (carga + clientes de teste)

1. Monte uma carga de teste com 2 paradas, cada uma com o WhatsApp de um
   cliente de teste (use o seu próprio número nas duas, para ver as
   mensagens chegarem).
2. Marque a carga em rota: os 2 clientes recebem “Sua entrega está a
   caminho!”.
3. Conclua a 1ª entrega pelo link do motorista: o cliente dela recebe
   “Entrega realizada!” e o cliente da 2ª recebe “Estamos chegando!”.
4. Conclua a 2ª entrega: só o cliente dela recebe “Entrega realizada!”
   (não há próxima — nenhum aviso “próximo” é gerado).
5. No histórico do WhatsApp, confira os eventos `cliente_inicio` /
   `cliente_proximo` / `cliente_entregue` e as mensagens montadas.
6. Abra **Monitoramento**: a carga aparece em rota, com o caminhão na
   última entrega concluída, a próxima parada em azul e o tempo restante.
7. Edite um dos 3 textos em **WhatsApp → Mensagem** e repita o teste numa
   carga nova: o texto novo é o que vai na fila.

## Limites honestos

- **Sem rastreio contínuo:** o marcador do motorista é a última entrega
  concluída (coordenadas da conclusão, se ele permitir no celular, ou o
  endereço cadastrado da parada). Entre uma entrega e outra, o mapa não
  sabe onde ele está — e os tempos são estimativas da Fase 3, não previsão
  ao vivo.
- **Sem contato, sem aviso:** entrega sem WhatsApp do cliente cadastrado
  não gera aviso (registrado como `sem_contato` na função; não é erro).
- **Envio depende do worker:** os avisos ficam `pendente` na fila até o
  GOWA/servidor enviar; se ele estiver parado, nada chega — confira no
  histórico do WhatsApp, que tem Reenviar.
- **SQL não executado em banco real:** a migration foi revisada
  manualmente (mesmo padrão das fases anteriores); rode no SQL Editor e
  confira o resultado antes de publicar.
