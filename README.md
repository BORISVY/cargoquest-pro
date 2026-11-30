# Aviso WhatsApp — Carga Carregada

Módulo para o projeto **cargoquest-pro** (BORISVY/cargoquest-pro). Envia um aviso via WhatsApp (GOWA/OpenWA rodando neste computador) para vários números cadastrados sempre que o **status de uma muda para "Carregada"**, sem alterar as telas existentes do sistema.

## O que faz

- Quando uma carga é salva com status `Carregada` (e não estava antes), o banco de dados (Supabase) cria automaticamente uma fila de notificações — uma para cada número cadastrado.
- Um **worker local** roda neste computador (onde o GOWA está instalado), lê essa fila e envia a mesma mensagem para todos os números via API do GOWA.
- A mensagem inclui: **data e hora, motorista, região de entrega e metragem cúbica do caminhão**.
- O aviso dispara **uma única vez**, na transição para `Carregada`. Não repete se você salvar a carga novamente já carregada.

## Estrutura

```
whatsapp-carga-aviso/
├── supabase/
│   └── migrations/
│       └── 20261130000000_whatsapp_carga_aviso.sql   # SQL para rodar no Supabase
├── worker/                                          # roda neste PC (onde está o GOWA)
│   ├── index.js
│   ├── package.json
│   ├── .env.example
│   └── .gitignore
├── .env.example
└── README.md
```

---

## Passo 1 — Suba estes arquivos no GitHub

O repositório do seu sistema é `https://github.com/BORISVY/cargoquest-pro`. Você pode adicionar esta pasta como um módulo separado dentro dele, ou criar um repositório à parte. Se quiser adicionar dentro do mesmo repo:

```bash
# Clone o repositório (se ainda não tiver)
git clone https://github.com/BORISVY/cargoquest-pro.git
cd cargoquest-pro

# Copie a pasta whatsapp-carga-aviso para dentro do repo (já está criada aqui)
# Ou crie os arquivos diretamente dentro do repo

git add whatsapp-carga-aviso/
git commit -m "feat: aviso WhatsApp quando carga fica Carregada"
git push origin main
```

---

## Passo 2 — Execute o SQL no Supabase

Acesse o **SQL Editor** do seu projeto Supabase e rode o arquivo:

```
whatsapp-carga-aviso/supabase/migrations/20261130000000_whatsapp_carga_aviso.sql
```

O script faz:
1. Adiciona `'carregada'` ao enum `public.carga_status` (o banco só tinha `aberta` e `fechada`)
2. Cria a tabela `destinatarios_whatsapp` (números que recebem o aviso)
3. Cria a tabela `notificacoes_whatsapp_carga` (fila de envios com status pendente/enviado/erro)
4. Cria uma **trigger** que dispara automaticamente quando o status da carga muda para `carregada`
5. Insere dois números de exemplo (edite ou apague depois)

Cadastre os números reais diretamente no Supabase (Table Editor ou SQL):

```sql
insert into public.destinatarios_whatsapp (numero, nome) values
  ('5511999999999', 'Motorista João'),
  ('5511988888888', 'Filial Centro')
on conflict (numero) do nothing;
```

Use o formato com DDD e código do país, sem o `+`. Exemplo: `5511999999999`.

---

## Passo 3 — Configure e rode o worker neste computador

O worker precisa rodar **nesta máquina** (onde o WhatsApp Business e o GOWA/OpenWA estão instalados), pois ele acessa a API local do GOWA (`http://localhost`).

### 3.1 Instale dependências

```bash
cd whatsapp-carga-aviso/worker
npm install
```

### 3.2 Configure o .env

Copie o exemplo e preencha com seus dados:

```bash
copy .env.example .env
```

Edite o arquivo `.env`:

```env
SUPABASE_URL=https://seu-projeto.supabase.co
SUPABASE_KEY=sua-chave-anon-ou-service-role-do-supabase
GOWA_BASE_URL=http://localhost:8080
GOWA_SEND_ENDPOINT=/api/send
POLL_INTERVAL=5000
```

- `SUPABASE_URL` e `SUPABASE_KEY`: pegue nas Configurações > API do seu projeto Supabase.
- `GOWA_BASE_URL`: endereço onde o GOWA está rodando neste PC (geralmente `http://localhost:8080`).
- `GOWA_SEND_ENDPOINT`: caminho do endpoint de envio do seu GOWA (`/api/send` é o padrão). Ajuste se sua versão usar outro caminho.
- `POLL_INTERVAL`: tempo entre verificações da fila, em ms (padrão 5000 = 5 segundos).

### 3.3 Rode o worker

```bash
npm start
```

O worker vai ficar rodando em segundo plano, consultando o Supabase a cada 5 segundos e enviando as mensagens pendentes via GOWA.

> **Dica:** se quiser que o worker inicie automaticamente com o Windows, crie um atalho na pasta de Inicialização ou use o PM2 / NSSM para rodá-lo como serviço.

---

## Passo 4 — Teste

1. Abre uma carga no seu sistema no Lovable.
2. Clique em "Editar", mude o campo **Status** para `Carregada` e salve.
3. O banco cria as linhas em `notificacoes_whatsapp_carga`.
4. O worker lê e envia via WhatsApp para todos os números cadastrados.
5. A mensagem recebida será algo como:

```
🚛 *Carga Carregada*

📅 Data/Hora: 30/11/2026 14:30
🚚 Motorista: João Silva
📍 Região de entrega: São Paulo - SP
📦 Metragem cúbica: 45.00 m³

Este aviso foi enviado automaticamente pelo sistema de cargas.
```

---

## Como funciona sem alterar suas telas

A lógica fica toda no **banco de dados (Supabase)** e no **worker local**. Nenhuma tela, botão ou função existente do seu sistema foi modificada. Você só adiciona:

- Duas tabelas novas no Supabase.
- Uma alteração no enum `carga_status` para incluir `carregada`.
- Uma trigger que dispara sozinha ao mudar o status.
- Um programa pequeno rodando neste PC para enviar via GOWA.

---

## Requisitos

- Supabase (já usado pelo projeto).
- GOWA ou OpenWA instalado e funcionando neste computador com o WhatsApp Business da empresa.
- Node.js instalado neste computador (para rodar o worker).
- Os números de destino precisam ter o WhatsApp ativo.
