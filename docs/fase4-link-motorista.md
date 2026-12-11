# Fase 4 — Link do motorista + foto do canhoto

## O que entrega

- **Link público por carga (`/entrega/:token`):** o motorista abre no celular,
  sem login, vê as paradas na ordem, abre a rota no app de mapas, tira a foto
  do canhoto e conclui cada entrega. Sem rastreio contínuo: a localização só
  é registrada no ato da conclusão — e só se ele permitir no navegador.
- **Token seguro:** aleatório longo (32 bytes), guardado no banco SÓ como hash
  SHA-256. O token em claro nunca é gravado: ele é gerado no navegador de quem
  cria o link e mostrado uma única vez. Validade de 30 dias, revogável. Quem
  tiver o link age como o motorista — trate como senha.
- **Foto do canhoto:** bucket privado `canhotos` (só JPG/PNG/WebP, até 10 MB).
  O motorista só faz upload; não lê nada. A conclusão só é aceita com um
  caminho dentro da pasta da carga (`<carga_id>/...`) que exista no bucket.
  Na tela interna, entregas concluídas mostram “Ver canhoto” (URL assinada).
- **Envio do link:** gerado na tela de Entregas (quem tem a permissão
  `entregas_rotas`) e enviado por WhatsApp ao telefone do motorista cadastrado
  — enfileirado na fila existente (evento `link_motorista`); o worker do
  servidor envia. Um link ativo por carga e um envio por carga (idempotente).
- **Iniciar percurso:** o motorista toca em “Iniciar percurso” no link; se a
  carga estava `carregada`, ela passa a `em_rota` (mesma regra da tela
  interna). Concluir a última entrega pendente finaliza a carga.

## Por que o envio não é por trigger no banco

O pedido original falava em enviar o link “quando a carga for
finalizada/fechada”, mas na semântica confirmada pelo João na Fase 3
`finalizada` é quando TODAS as entregas já foram concluídas — o motorista
precisaria do link no INÍCIO da viagem, não no fim. Além disso, um trigger no
banco não conheceria o token em claro para montar a mensagem. Por isso:

- O link é gerado na tela de Entregas (botão “Gerar link” no cartão “Link do
  motorista”, por carga, escolhendo o motorista cadastrado com telefone).
- O envio é enfileirado pelo botão “Enviar link por WhatsApp” ou
  **automaticamente ao “Marcar em rota”**, se o link já foi gerado naquela
  sessão. Sem link gerado, nada é enviado.
- O link em claro só aparece na sessão em que foi gerado. Se ele já foi
  enviado antes, a tela mostra o status (ativo até..., enviado em...,
  percurso iniciado em...) — para reenviar, revogue e gere um novo.

## Ativação

1. Rodar no SQL Editor do Supabase:
   `supabase/migrations/20261211140000_fase4_link_motorista.sql` (idempotente;
   roda depois das migrations da Fase 3, já aplicadas).
2. Publicar o código (sync Lovable).
3. Na tela **Entregas e Rotas**, escolher uma carga, ir ao cartão **Link do
   motorista**, escolher o motorista, **Gerar link** e **Enviar link por
   WhatsApp**. O link também pode ser copiado e enviado por outro meio.

## Teste sugerido (carga de teste + telefone de teste)

1. Cadastrar um motorista de teste com o seu próprio telefone.
2. Montar 2 paradas numa carga de teste e gerar o link.
3. Enviar o link por WhatsApp e abrir no celular.
4. Tocar em “Iniciar percurso” — a carga deve ir para `em_rota`.
5. Abrir a rota no mapa, tirar a foto do canhoto e concluir a 1ª entrega
   (permitindo a localização) — conferir `concluida_em`, o canhoto e a
   localização na tela interna.
6. Concluir a 2ª entrega sem permitir a localização — deve concluir mesmo
   assim, só com o endereço da parada.
7. Conferir que a carga virou `finalizada` após a última entrega.
8. Testar link revogado e link expirado: devem mostrar “Link indisponível”.
9. Testar um usuário sem a permissão de Entregas: não vê o cartão do link.

## Segurança

- **Nada aberto para `anon` nas tabelas.** O papel `anon` só executa as 3
  RPCs públicas (`validar_link_motorista`, `iniciar_percurso_motorista`,
  `concluir_entrega_motorista`), todas `security definer` e com validação do
  token antes de qualquer leitura/escrita. As RPCs internas (gerar/revogar/
  enfileirar) exigem a permissão individual `entregas_rotas`.
- **Dados mínimos no link:** a validação devolve número da carga, motorista,
  paradas e estimativas — NÃO devolve valor da carga nem o WhatsApp dos
  clientes.
- **Bucket privado:** `anon` só faz upload em `canhotos`; não lista nem lê.
  A leitura interna exige a permissão de Entregas (URL assinada de 1h).
- **Idempotência:** um link ativo por carga; um envio `link_motorista`
  pendente/enviado por carga; concluir duas vezes a mesma entrega é recusado
  (`ja_concluida`).

## Limites honestos

- **Sem rastreio contínuo:** a posição do motorista é a da última entrega
  concluída (ou nada, se ele não permitir a localização). O mapa de
  monitoramento em tempo real é a Fase 5.
- **Avisos ao cliente (início / “está chegando” / entregue) ainda não
  existem:** são a Fase 5, com templates próprios na mesma fila.
- **Link no WhatsApp depende do worker:** o envio usa a fila existente; se o
  GOWA/servidor estiver parado, o link fica `pendente` no histórico do
  WhatsApp (tela `/app/whatsapp`, com Reenviar).
- **Expiração:** o link vale 30 dias a partir da geração. Viagem mais longa
  que isso precisa de um novo link (revogar + gerar).
- **O `motorista` texto livre da carga continua existindo:** gerar o link
  preenche também `cargas.motorista_id` com o motorista cadastrado, mas o
  campo de texto não é apagado.
- **Correção do hash do token (2026-12-11):** a primeira versão chamava
  `digest(_token, 'sha256')` e o Supabase devolvia `ERROR 42883: function
  digest(text, unknown) does not exist`, porque o `digest()` do pgcrypto
  recebe `bytea`. Agora é `digest(convert_to(_token, 'UTF8'), 'sha256')`
  (os mesmos bytes UTF-8 que o navegador usa para gerar o hash) e o
  `search_path` da `viagem_por_token` inclui `extensions`, caso o pgcrypto
  esteja instalado nesse schema. Rode a versão corrigida do SQL.
- **SQL não executado em banco real:** a migration foi revisada manualmente
  (mesmo padrão das Fases 1 e 3); rode no SQL Editor e confira o resultado
  antes de publicar.
