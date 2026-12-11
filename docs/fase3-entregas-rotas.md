# Fase 3 — Entregas e rotas

## O que entrega

- **Tabelas novas:** `motoristas` (nome + telefone) e `entregas` (paradas de
  uma carga, na ordem da rota).
- **Tela `/app/entregas` (permissão individual):** escolher uma carga, cadastrar as
  paradas **manualmente** (cliente, endereço, cidade/UF, WhatsApp do
  cliente), ordenar com subir/descer, localizar o endereço no mapa
  (Nominatim/OSM), calcular distâncias e tempos estimados por trecho (OSRM
  público, com queda para linha reta) e ver a rota no mapa gratuito
  Leaflet + OpenStreetMap.
- **Permissão individual “Entregas e Rotas” (ajuste de 2026-12-11, a pedido
  do João):** o acesso NÃO segue o papel (admin/especial/padrão). Cada
  usuário precisa receber a permissão `entregas_rotas` para ver e usar a
  tela — inclusive administradores. A concessão é feita por um admin na
  tela **`/app/permissoes`** (só admin), que lista os usuários aprovados e
  concede/revoga por usuário, com busca. A regra vale também no banco
  (RLS): sem a concessão, o usuário não lê nem escreve motoristas/entregas.

## Ativação

1. Rodar no SQL Editor do Supabase, nesta ordem:
   `supabase/migrations/20261211120000_fase3_entregas_rotas.sql` (já rodado
   pelo João em 2026-12-11) e depois
   `supabase/migrations/20261211130000_fase3_permissao_individual_entregas.sql`
   (novo — idempotente, pode rodar de novo sem duplicar).
2. Publicar o código (sync Lovable).
3. **Conceder a permissão:** entrar em **Permissões** (menu, só admin) e
   conceder “Entregas e Rotas” a cada usuário que deve usar a tela —
   **inclusive a si mesmo**: sem a concessão, nem o admin vê o item
   “Entregas e rotas” no menu nem entra na tela.
- **Aba Motoristas:** cadastro de motoristas com telefone (o telefone será
  usado na Fase 4 para enviar o link da viagem por WhatsApp).
- **Novos status de carga:** `em_rota` e `finalizada`.
  - `aberta` = disponível, espaço à venda.
  - `fechada` = espaço todo vendido.
  - `carregada` = peças no caminhão, viagem começando.
  - `em_rota` = motorista saiu / viagem em andamento (o admin marca na
    tela de Entregas; só a partir de `carregada`).
  - `finalizada` = todas as entregas concluídas (só quando não há mais
    entrega pendente).

## Ativação

1. Rodar no SQL Editor do Supabase, nesta ordem:
   `supabase/migrations/20261211120000_fase3_entregas_rotas.sql` (já rodado
   pelo João em 2026-12-11) e depois
   `supabase/migrations/20261211130000_fase3_permissao_individual_entregas.sql`
   (novo — idempotente, pode rodar de novo sem duplicar).
2. Publicar o código (sync Lovable).
3. **Conceder a permissão:** entrar em **Permissões** (menu, só admin) e
   conceder “Entregas e Rotas” a cada usuário que deve usar a tela —
   **inclusive a si mesmo**: sem a concessão, nem o admin vê o item
   “Entregas e rotas” no menu nem entra na tela.
4. Testar com um usuário **com** a permissão (entra na tela, cadastra
   parada/motorista) e um **sem** (não vê o item no menu; abrindo a URL
   direto, vê o aviso de acesso restrito).

## Limites honestos

- **Sem importação de rota:** o ERP da empresa não exporta o arquivo da
  rota, então as paradas são digitadas à mão nesta fase.
- **Estimativas, não GPS ao vivo:** distância/tempo por trecho são
  calculados ao montar a rota (OSRM; se indisponível, linha reta a 60 km/h).
  Não há rastreio contínuo do motorista — isso continua sendo a posição da
  última entrega concluída (Fases 4/5).
- **Geocodificação:** Nominatim (OSM) é gratuito e tem limite de uso justo;
  se um endereço não for encontrado, digite latitude/longitude à mão.
- **Canhoto:** a coluna `canhoto_path` já existe na tabela, mas o upload da
  foto e o link do motorista só chegam na **Fase 4** (Storage + token) —
  implementados em `docs/fase4-link-motorista.md`.
- **RLS:** motoristas/entregas exigem a permissão individual
  `entregas_rotas` (e aprovação do usuário); a tabela de concessões só é
  gerenciada por admin, e cada usuário vê só a própria concessão. Nada é
  aberto para `anon`.
- **Status da carga:** os botões “Marcar em rota” e “Finalizar carga”
  alteram a tabela `cargas`, cujas policies continuam exigindo
  `can_edit_cargas` (admin/especial). Quem tem só a permissão de Entregas
  monta a rota e cadastra motoristas, mas esses botões ficam desabilitados
  para ele — mudar o status continua sendo de quem edita cargas.
- O `motorista` da carga continua sendo texto livre; o cadastro de
  motoristas é um cadastro à parte (a ligação carga ↔ motorista cadastrado
  pode ser feita numa fase seguinte, se o João quiser).
