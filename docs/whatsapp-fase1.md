# WhatsApp administrável — Fase 1

Tela **WhatsApp** no sistema (menu lateral, só admin/especial):

- **Contatos** — adicionar/editar/excluir e ativar/desativar os números que
  recebem o aviso de carga carregada (`destinatarios_whatsapp`). Número pode
  ser digitado com DDD, com ou sem o 55; o sistema normaliza.
- **Mensagem** — editar o texto do aviso com variáveis clicáveis
  (`{{data_hora}}`, `{{numero_carga}}`, `{{motorista}}`, `{{regiao}}`,
  `{{cidade_destino}}`, `{{estado_destino}}`, `{{metros_cubicos}}`) e prévia.
- **Histórico** — últimos 100 avisos da fila
  (`notificacoes_whatsapp_carga`), filtro por status, mensagem montada e
  botão **Reenviar** (volta o aviso para `pendente`).

## Para ativar

1. Rodar no SQL Editor do Supabase:
   `supabase/migrations/20261210180000_whatsapp_fase1_templates.sql`
   (idempotente; cria `whatsapp_templates`, as colunas `mensagem`/`evento`
   na fila, registra as policies apertadas da fila e faz a trigger gravar a
   mensagem já montada a partir do template).
2. Publicar o código (sync Lovable).

Contatos e histórico funcionam mesmo antes do SQL (tabelas já existem);
a aba Mensagem avisa na tela enquanto o SQL não rodar.

## Worker no servidor: troca de 1 linha (quando quiser)

A fila e o worker **não mudam**: o worker atual ignora a coluna `mensagem`
e monta o texto fixo dele — ou seja, sem mexer no servidor, o envio continua
exatamente como hoje. Para o texto editado na tela ser o texto enviado,
troque **uma linha** no `worker/index.js` **do servidor** (pasta do
CargoQuest no Windows Server), dentro de `processarFila`:

```js
// antes
const mensagem = montarMensagem(notificacao);

// depois: usa a mensagem montada pelo template; linhas antigas (sem
// mensagem gravada) continuam com o texto fixo de sempre
const mensagem = notificacao.mensagem || montarMensagem(notificacao);
```

Depois reinicie as tarefas `CargoQuest WhatsApp GOWA` e `INICIAR` no
Agendador de Tarefas e teste com uma carga de teste. Se algo der errado,
voltar a linha restaura o comportamento atual — a fila não é afetada.
