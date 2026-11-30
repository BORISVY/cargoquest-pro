# Carga Certa

Sistema de Gestão e Controle de Cargas e Viagens

Objetivo

Desenvolver um sistema web responsivo para substituir uma planilha de controle de cargas utilizada pela empresa.

O sistema deverá possuir controle de usuários, permissões de acesso, cadastro e acompanhamento de cargas, visualização em calendário, dashboard gerencial e filtros avançados.

-Tecnologias

Criar uma aplicação moderna, responsiva e profissional.

-Requisitos técnicos

 Sistema Web

 Responsivo para computador, tablet e celular

 Banco de dados relacional

 Autenticação por e-mail e senha

 Controle de permissões

 Dashboard interativo

 Calendário integrado

 Interface moderna e intuitiva

 Tema profissional corporativo

-Controle de Usuários

Cadastro

O sistema deverá possuir:

 Tela de Login

 Tela de Cadastro

 Recuperação de Senha

Primeiro Usuário

O primeiro usuário cadastrado no sistema será automaticamente definido como:

Administrador Master

Permissões:

 Acesso total ao sistema

 Cadastro de usuários

 Aprovação de usuários

 Alteração de permissões

 Exclusão de usuários

 Visualização de valores financeiros

 Acesso a todas as telas e relatórios

Aprovação de Usuários

Quando um novo usuário realizar cadastro:

Status inicial:

 Pendente

Enquanto estiver pendente:

 Não poderá acessar o sistema

Ao tentar acessar:

Mensagem:

"Seu cadastro está aguardando aprovação do administrador."

Notificação ao Administrador

Sempre que um novo usuário se cadastrar:

O administrador receberá uma notificação informando:

 Nome do usuário

 E-mail

 Data de cadastro

Com botões:

 Aprovar

 Rejeitar

Tipos de Permissão

1. Administrador

Pode:

 Fazer tudo no sistema

 Gerenciar usuários

 Ver valores financeiros

 Editar permissões

2. Usuário Especial

Pode:

 Cadastrar cargas

 Editar cargas

 Excluir cargas

 Visualizar valores financeiros

 Utilizar calendário

 Utilizar dashboard

Não pode:

 Gerenciar usuários

3. Usuário Padrão

Pode:

 Apenas visualizar informações

Não pode:

 Criar cargas

 Editar cargas

 Excluir cargas

 Ver valores financeiros

 Gerenciar usuários

O campo "Valor da Carga" deve ficar completamente oculto para usuários padrão.

Módulo de Cargas

Criar tela chamada:

Cargas

Listagem completa das cargas cadastradas.

Campos da Carga

Identificação

 Número da Carga (único), inserido pelo usuário

Dados da Viagem

 Estado de Destino

 Cidade de Destino (opcional)

 Motorista

 Data Programada de Saída

 Data Efetiva de Saída (opcional)

Status

 Aberta

 Fechada

Percentual de Completação

Campo percentual:

Exemplos:

 0%

 25%

 50%

 75%

 100%

Exibir também em barra de progresso visual.

Volume

 Quantidade de m³

Financeiro

 Valor da Carga

⚠️ Campo visível apenas para Administrador e Usuário Especial.

Observações

Campo de texto livre.

Sem limite pequeno de caracteres.

Permitir múltiplas linhas.

Agendamentos

Campo de texto livre.

Usado para:

 Entregas futuras

 Reagendamentos

 Programações

Permitir múltiplas linhas.

Histórico

Toda edição deverá gerar histórico:

Registrar:

 Usuário

 Data

 Hora

 Alteração realizada

Exemplo:

"João alterou o status da carga 2503 de Aberta para Fechada."

Tela de Listagem

Exibir tabela com:

 Número da Carga

 Estado

 Motorista

 Status

 Percentual

 m³

 Data Programada

 Valor (apenas usuários autorizados)

 Agendamento resumido

Filtros

Filtros rápidos:

 Apenas cargas abertas (padrão ao abrir a tela)

 Apenas cargas fechadas

 Todas

Outros filtros:

 Número da carga

 Motorista

 Estado

 Período

 Faixa de valor

 Percentual

 Status

Ordenação

Permitir ordenar por:

 Data

 Motorista

 Estado

 Valor

 Número da carga

Calendário

Criar uma tela exclusiva chamada:

Calendário de Cargas

Visualização mensal.

Exibir todas as cargas em seus respectivos dias programados.

Funcionalidades

Ao clicar em uma carga:

Abrir modal com:

 Número da carga

 Estado

 Motorista

 Status

 Percentual

 m³

 Valor (se autorizado)

 Observações

 Agendamentos

Permitir:

 Editar diretamente pelo calendário

 Alterar status

 Alterar percentual

 Alterar datas

Cores

Sugestão:

 Verde = Fechada

 Amarelo = Em andamento

 Vermelho = Atrasada

 Azul = Agendada

Dashboard

Criar dashboard executivo.

Permitir filtros por:

 Dia

 Semana

 Mês

 Ano

 Período personalizado

 Motorista

 Estado

Indicadores

Cards superiores:

Financeiro

 Valor total das cargas

 Valor médio por carga

 Valor por período

Operacional

 Total de cargas abertas

 Total de cargas fechadas

 Total de cargas em andamento

 Percentual concluído

Motoristas

 Quantidade de cargas por motorista

 Ranking de motoristas

Estados

 Quantidade de cargas por estado

 Ranking de estados

Tempo

 Cargas por dia

 Cargas por semana

 Cargas por mês

Gráficos

Criar gráficos:

 Barras

 Pizza

 Linha temporal

Notificações

Criar central de notificações.

Exemplos:

 Nova carga cadastrada

 Carga próxima da data de saída

 Novo usuário aguardando aprovação

 Alteração de status

Auditoria

Criar tela de auditoria.

Registrar:

 Login

 Logout

 Criação

 Alteração

 Exclusão

Informar:

 Usuário

 Data

 Hora

 Ação realizada

Exportação

Permitir exportar:

 Excel (.xlsx)

 PDF

Com aplicação dos filtros utilizados.

Segurança

 Senhas criptografadas

 Controle de sessão

 Logs de acesso

 Controle de permissões por perfil

Diferenciais Desejados

 Busca instantânea

 Interface semelhante a sistemas ERP modernos

 Atualização em tempo real

 Dashboard visual e intuitivo

 Performance para milhares de cargas cadastradas

 Layout profissional para ambiente corporativo

Observação importante: O sistema substituirá uma planilha operacional utilizada diariamente pela empresa para controle de cargas e viagens. Portanto, a velocidade de consulta, facilidade de edição e visualização rápida das cargas em aberto devem ser priorizadas na experiência do usuário.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://cargoquest-pro.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/ec29491c-a2af-4520-9d5e-54f1228cc639).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
