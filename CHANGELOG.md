# 📋 CHANGELOG

Todas as mudanças notáveis neste projeto serão documentadas neste ficheiro.

---

## [4.2.2] - 2026-12-27

- À espera da base de dados, o bot deixa de mandar avisos para o Discord: ficam só nos logs. A troca para
  a reserva continua a avisar.
- Enquanto espera, tenta de minuto a minuto, para a Railway não o adormecer.

---

## [4.2.1] - 2026-12-27

- **Base de dados errada deixa de passar despercebida**: se `DATABASE_URL` chegar vazia (na Railway, uma
  referência que não foi resolvida), o bot avisa que está a usar a variável antiga; e se a principal e a
  reserva forem a mesma base, avisa que está sem reserva.
- As mensagens de espera dizem o endereço de cada base (sem utilizador nem palavra-passe).

---

## [4.2.0] - 2026-12-27

### 🛟 Base de dados de reserva

- **`DATABASE_URL_BACKUP`** (opcional): uma segunda base de dados recebe cópias da principal e entra ao
  serviço se ela falhar — por exemplo, quando acaba a quota do plano grátis da Neon, que deitou o bot
  abaixo em dezembro. Quando a principal volta, os dados novos são copiados de volta.
- **Mudar de base de dados sem trabalho manual**: com a base nova em `DATABASE_URL` e a antiga em
  `DATABASE_URL_BACKUP`, o primeiro arranque copia os dados.
- **Sem base de dados, o bot espera** e arranca sozinho quando ela voltar, em vez de se desligar.
- **Falhas no arranque saem com código de erro**: antes a Railway dava o bot por "Completed" e não o
  reiniciava.
- Ligação à rede privada da Railway (`*.railway.internal`) sem configurar TLS.

---

## [4.1.0] - 2026-12-01

### 💘 `/ship` renovado

- **Votos guardados na BD**: já não se perdem a cada deploy, nem fecham ao fim de 24 h.
  A mensagem é atualizada a partir dela própria (sem guardar 500 containers em memória).
- **Química real**: o ship mostra o tempo juntos em voz e as respostas/menções de um ao outro nos
  últimos 2 meses (dados do Wrapped) e dá um bónus pequeno por isso (até +10%).
- **`forcar` dura até à meia-noite**: quem voltar a fazer o ship do par vê o mesmo valor. Com valor
  forçado, as notas com números (+10% amigos, −15% "traição") deixam de aparecer. Quem não é da
  administração e usa `forcar` recebe um aviso só para si.
- **Par do dia**: `/ship` sem ninguém escolhido encontra o teu melhor par entre quem tem andado ativo.
- **Botões novos**: 💍 Pedir em casamento (a partir de 90%, se nenhum for casado) e 🤝 Pedir amizade.
- **Botão direito → Apps → Ship comigo**.
- **`/casais`**: `ranking` (casais mais aprovados nos votos), `do-dia` e `privacidade` (quem não quer
  entrar em ships dos outros fica de fora — também do casal do dia e do par do dia).
- **Casal do dia**: publicado à meia-noite num canal à escolha em `/config` → Mini-jogos.
- **Conquistas**: 💘 Cupido (25 ships) e 💯 Match perfeito (100% com alguém).
- Cooldown de 15 s por pessoa; a imagem fica em cache por par e por dia e o PNG é codificado fora da
  thread principal (também no Wrapped).
- Nomes só com emojis já não dão "??" no nome do casal; a "Previsão para" usa o ano de Lisboa.

### 🛟 Apostas nunca se perdem num reinício

- Blackjack, minas, galo, 4 em linha e PPT: a aposta fica registada em `game_escrow` enquanto o
  jogo dura. Ao encerrar, o bot devolve as apostas dos jogos a meio (e deixa de aceitar cliques); se
  for morto antes disso, devolve-as no arranque seguinte. A mensagem do jogo passa a dizer
  "Jogo interrompido" com o que foi devolvido a cada um.

### 🔧 Base

- **CI no GitHub Actions**: tipos, lint, testes e build em cada push e PR.
- **Erros no Discord**: `WEBHOOK_LOGS_URL` passa a receber cada `logger.error` (com limites e sem
  segredos).
- Pedidos de amizade e de casamento num módulo partilhado (`/amigos`, `/casamento` e o `/ship`).
- Base de dados: `game_escrow`, `ship_polls`, `ship_votes`, `ship_overrides`, `ship_optouts`,
  `ship_stats` e `ship_daily`.

---

## [4.0.0] - 2026-11-05

### 🚀 Dez sistemas novos

**Moderação**
- **Trancar e destrancar** (`/trancar canal|servidor|estado`, `/destrancar`): com duração, aviso no
  canal e reposição exata das permissões (guardadas em `channel_locks`). O anti-raid pode trancar o
  servidor sozinho durante X minutos. `/config` → Trancas e horário de silêncio.
- **Horário de silêncio**: até 8 regras de canais que fecham ou ficam em slowmode a certas horas
  (Lisboa), em todos os dias ou só em alguns, mesmo atravessando a meia-noite.
- **Ficha do membro** (botão direito e `/mod ficha`): conta, convite, atividade, casos, denúncias,
  apelos, equipa, notas da equipa (`/mod nota`) e selo de risco, com ações rápidas.
- **Denúncias** (botão direito → Reportar mensagem): motivo, detalhes e capturas; cartão para a
  equipa com cópia, imagens guardadas, histórico do autor e menu "Resolver"; denúncias juntam-se;
  esconder automaticamente com N denúncias; `/mod denuncias`.

**Comunidade**
- **Procurar grupo** (`/grupo criar|lista`): vagas, lista de espera, sala de voz, lembretes,
  expiração; jogos importados dos auto-cargos.
- **Equipas** (`/equipa …`): cargo e canais próprios, oficiais, convites, banco e guerra semanal
  alimentada pelo XP.
- **Previsões** (`/previsao`): apostas parimutuel em EPA Coins, fecho automático, taxa opcional.
- **Contagem**: contas seguras, recordes por ronda, vidas, prémios, marcos e cargo da vergonha;
  avisa quando o último número é apagado ou editado.
- **Confissões anónimas** (`/confissao`): texto e imagem, revisão, respostas num fio, bloqueio
  sem revelar e revelação só pela administração (fica na auditoria).
- **Jogos grátis**: Epic (API oficial) + GamerPower, sem repetir, com resumo à quinta.
- **Adivinha a música** (`/musica quiz`): amostras do Deezer, 13 categorias ou um artista,
  palpites tolerantes a erros, dicas e moedas; aparece no `/jogos`.
- **EPA Wrapped** (`/wrapped`): retrospetiva em imagem do membro e do servidor (este mês, o
  passado, o ano), com publicação automática no dia 1.

**Base**
- `/config` com dois menus (gestão e comunidade) — já não cabia tudo num só.
- Campos novos nos modais: escolhas, canais, cargos e envio de ficheiros.
- Base de dados: `channel_locks`, `member_staff_notes`, `message_reports`, `counting_state`,
  `counting_members`, `confessions`, `lfg_groups`, `free_game_posts`, `predictions`,
  `prediction_bets`, `teams`, `team_members`, `team_invites`, `team_weekly`, `wrapped_counts`,
  `voice_pairs` e 9 tabelas de definições.

---

## [3.6.0] - 2026-11-05

### 🧹 `/limpar` — limpeza de mensagens completa

Substitui o `/mod limpar` (que só fazia as últimas 100 ou um intervalo de 500, sem filtros).

- **5 modos**: `recentes` (as últimas N, até 1000) · `desde` (a partir de uma mensagem, inclusive,
  até à mais recente) · `intervalo` (entre duas, as duas inclusive, por qualquer ordem) · `periodo`
  (os últimos 15m/2h/1d…, até 30 dias) · `membro` (as mensagens de alguém, neste canal ou em **todos
  os canais** — também com o ID de quem já saiu).
- **Filtros** em todos: membro, só bots / só pessoas, tipo (links, convites, ficheiros, imagens e
  vídeos, embeds, stickers, menções, só texto, mensagens do sistema), "contém o texto" e fixadas
  (por defeito ficam). Opção `canal` para limpar outro canal sem lá ir.
- Aceita **link da mensagem, ID, ou o "canal-mensagem"** do Shift + Copiar ID; se o link for de
  outro canal, limpa nesse canal.
- **Pré-visualização** a partir de 20 mensagens: quantas, quem escreveu, onde, de quando a quando,
  filtros, fixadas que ficam e as que têm mais de 14 dias. Botões **Apagar**, **Apagar + antigas**
  (o Discord só as deixa apagar uma a uma — até 100), **Só as de X** e **Cancelar**.
- **Cópia HTML** das mensagens apagadas, com as imagens até 1 MB embutidas (depois de apagadas, os
  links do Discord deixam de abrir), anexada ao caso no registo de moderação — ou entregue a quem
  limpou, se não houver canal de registo. Cada limpeza fica como caso numerado.
- **Botão direito → Apps**: **Limpar a partir daqui** (numa mensagem), **Limpar intervalo** (1.º
  clique marca o início, 2.º clique noutra mensagem limpa entre as duas) e **Limpar mensagens 24h**
  (num membro: tudo o que escreveu nas últimas 24 h, em todos os canais — para raids e spam).
- As antigas apagadas uma a uma já não enchem o registo de mensagens com entradas soltas.
- Proteções: uma limpeza de cada vez por canal; o bot confirma as permissões dele e se quem pede
  vê o canal; os pedidos expiram ao fim de 5 minutos.

---

## [3.5.0] - 2026-11-04

### 🏷️ Auto-cargos do bot antigo

- Os 3 painéis do `/setup_autoroles` antigo voltam como predefinições em `/config` → **Auto-cargos**,
  já com o canal #「👷🏻」cargos, os mesmos cargos e os textos: **Jogos** (15), **Plataformas** (4) e
  **Preferências de DM** (3). Entram uma vez no arranque (migração `2026-11-04-legacy-role-panels`),
  sem mexer em painéis que já existam. Falta só carregar em **Publicar** em cada um.
- **Escolha única nos botões**: com "Máx. cargos" = 1, carregar numa opção tira as outras do painel
  (as preferências de DM vêm assim — o bot antigo só o dizia no texto).

---

## [3.4.0] - 2026-11-04

### 🧾 Revisão de bans por DM, sem servidor de apelos

Em vez de um servidor de apelos, quem é banido **adiciona o bot à própria conta** (User Install —
só comandos, sem permissões). A partir daí o Discord já lhe entrega o `/apelo` e os botões na DM com
o bot, mesmo sem partilharem nenhum servidor.

- DM do ban: **1)** "Adicionar o bot à minha conta" (link) e **2)** "Pedir revisão do ban" / `/apelo`.
- `/apelo` aceita a instalação de servidor e a de utilizador (contexto: DM com o bot).
- O `/apelo` mostra tudo: estado, **perguntas da equipa** com botão para responder, decisão e o
  **convite de regresso** — as DMs do bot a quem já não está no servidor podem não chegar.
- Base de dados: `ban_appeals.staff_questions` e `ban_appeals.return_invite`.
- `/config` → Revisão de bans mostra se a instalação na conta está ligada (e como ligar).
- Sai o servidor de apelos da 3.3.0. Ficam os trabalhos periódicos limitados aos servidores do EPA.

---

## [3.3.0] - 2026-11-04

### 🧾 Revisão de bans pelo servidor de apelos

O diagnóstico da 3.2.2 confirmou: o clique no botão da DM nem chegava ao bot. O Discord não entrega
ao bot os cliques nem os comandos de quem já não partilha nenhum servidor com ele — e quem é banido
deixa de partilhar o servidor principal. (Pelo mesmo motivo, o bot também não lhe consegue mandar DMs.)

- **Servidor de apelos**: um servidor pequeno onde o bot também está. Configura-se em `/config` →
  Revisão de bans (ID do servidor + link para adicionar o bot). O bot cria um convite permanente e
  publica lá um painel com o botão do pedido.
- A DM do ban leva agora o **convite para o servidor de apelos** (botão-link) em vez do botão que
  não funcionava. Ao entrar, quem está banido recebe logo por DM o estado do pedido e o botão.
- `/apelo` funciona no servidor de apelos e em DM (enquanto a pessoa lá estiver).
- No servidor de apelos só funciona a revisão de bans; os outros sistemas (alertas, XP de voz,
  convites, tickets, estatísticas, modmail) correm só nos servidores do EPA.
- Pedido aprovado: depois da DM com o convite de regresso, a pessoa sai do servidor de apelos.
- O diagnóstico das interações em DM (3.2.2) fica ativo.

---

## [3.2.2] - 2026-11-04

### 🔎 Diagnóstico das interações em mensagem privada

- Cada clique/comando em DM fica registado (log e `audit_log`, ações `diag.dm.*`): quando chega ao
  bot, quantos ms depois do clique, se encontrou rota, e como acabou o botão **Pedir revisão do ban**.
- O formulário de revisão abre ao fim de no máximo 1,2 s de verificação (antes 1,8 s).

---

## [3.2.1] - 2026-11-04

### 🐛 "A aplicação não respondeu" no `/mod` e no pedido de revisão

O ban era feito (ficava registado o caso), mas a resposta chegava depois dos 3 s que o Discord dá.

- `/mod` adia a resposta logo no início (DM ao membro + ação + registo do caso já não contam para
  o limite).
- Botão **Pedir revisão do ban** (DM): a verificação corre em paralelo e, se demorar, o formulário abre
  na mesma (a verificação completa repete-se ao enviar).
- Envio do pedido, respostas do membro, votos, histórico, aprovar, recusar e perguntas da equipa
  adiam a resposta antes de ir à base de dados. `/apelo` também.
- Base de dados: as ligações ficam abertas 5 minutos (antes fechavam aos 10 s parados e cada comando
  pagava uma ligação nova ao Neon). O arranque mostra o ping à BD e a região da Railway.

---

## [3.2.0] - 2026-11-04

### 💘 /ship renovado

- **Imagem gerada**: os dois avatares em círculo, coração com a percentagem ao meio (partido abaixo
  dos 30%), nome do casal em cima, corações a flutuar e cores que mudam com o resultado.
- **Nome do casal** feito com os nomes dos dois (ex.: "Lord dos Chatos" + "Lorda das Pipas" → *Chapas*).
- **Análise detalhada** com 7 barras: química, atração, humor, conversa, confiança, futuro e ciúmes.
- **Veredito, previsão para o próximo ano, primeiro encontro ideal, música do casal e dica do bot**,
  com várias variantes por nível (de "Zona de perigo" a "Material de casamento").
- **O amor muda à meia-noite**: o resultado de um par é fixo durante o dia (hora de Lisboa) e muda
  no dia seguinte — nada de repetir até dar 100%.
- **O bot sabe da vossa vida**: casados no EPA têm pelo menos 95%, amigos ganham +10%, e quem é casado
  com outra pessoa leva −15% (traição? 👀). Easter eggs no 69, 42, 13 e 100, ship consigo próprio e
  com bots.
- **Votação do servidor**: botões 💖 Aprovo / 💔 Recuso com contagem (carregar outra vez retira o voto)
  e 📊 Ver votos com quem votou, percentagem do povo e se o povo concorda com o bot. Dura 24 horas.
- A administração continua a poder forçar a percentagem com `forcar`.

---

## [3.1.1] - 2026-11-04

### 🔒 Hierarquia de cargos em todo o lado

O bot está no topo dos cargos, por isso nunca faz por alguém o que essa pessoa não podia fazer à mão.

- `/cargotemp` só dá e tira cargos abaixo do cargo mais alto de quem usa o comando, e só a membros
  abaixo dele; cargos com permissões de moderação só por administradores.
- `/mod avisar` e `/mod tirar-castigo` passam a respeitar a hierarquia, como o resto do `/mod`.
- O cargo pessoal nunca fica acima do cargo mais alto de quem o compra, e é criado sem permissões.
- Cargos dados automaticamente (loja, recompensas de nível, verificação, boas-vindas, auto-cargos,
  cargo de quem abre ticket) não podem ter permissões de moderação/administração — nem ao configurar,
  nem na hora de dar.
- `/anuncio` só menciona cargos não mencionáveis se quem o agenda os puder mencionar.

---

## [3.1.0] - 2026-11-03

### ♻️ Tudo o que o bot antigo tinha, de volta

Revisão comando a comando do bot em Python: o que tinha ficado de fora na v3.0 voltou.

- **Revisão de bans (novo, completo)**: botão na DM do ban e `/apelo` em mensagem privada,
  pedido com perguntas configuráveis, cartão para a equipa com motivo do ban e histórico,
  thread de discussão, votos, perguntas ao membro por DM, aprovar (desbane + convite) ou recusar
  (motivo + espera), limites de pedidos e de tempo.
- **Anúncios agendados**: `/anuncio agendar` a uma hora certa ou daqui a X minutos, com título,
  imagem, menção e repetição diária/semanal; `/anuncio lista` e `cancelar`.
- **Proteção**: filtro de palavras, links de conteúdo adulto, anti-raid e slowmode automático.
- **Moderação**: `/mod limpar` também por intervalo (a partir de uma mensagem, ou entre duas).
- **Utilidades**: `/lembrete`, `/nota`, `/afk`, `/timestamp`, `/emoji`, starboard.
- **Boas-vindas e despedidas** com texto próprio, DM e cargos automáticos.
- **Economia**: `/cargopessoal`, `/troca`, `/evento` (happy hour, super sorte, chuva de ouro,
  diário especial).
- **Social**: `/editarperfil`, `/conquistas`, `/amigos`, `/casamento` (anéis e mesversários),
  `/atividade`, `/sequencias`, aniversários anunciados.
- **Música**: `/musica` (tocar, fila, pular/votar, pausar, parar, repetir, baralhar, remover, letra)
  e `/playlist`; a imagem Docker traz o ffmpeg e o yt-dlp.
- **Logs sem pings**: as menções nos logs (servidor, tickets, entradas/saídas, anti-spam, avisos de
  tickets parados, avaliações e modmail) aparecem como texto, sem notificar ninguém.

---

## [3.0.0] - 2026-11-03

### 🚀 Reescrita completa (Python → TypeScript)

O EPA BOTCHI passou a ser um bot de gestão completo, com a base e o visual do PixelTickets, em
versão privada (sem licenças, sem painel web, sem venda).

- **Tecnologia**: TypeScript + discord.js 14.28 sobre `@constatic/base`, Node 24/26, PostgreSQL,
  testes com vitest, build com tsup e Docker (Node 26 + PostgreSQL 18). Continua na Railway (agora pelo Dockerfile).
- **Visual**: tudo em Components V2 (containers) e com os emojis próprios da aplicação, enviados
  automaticamente no arranque.
- **Gestão**: tickets (com transcript em ficheiro HTML em vez de página web), verificação por
  captcha de figuras, moderação com casos numerados e castigos automáticos, anti-spam, logs,
  entradas/saídas, convites, modmail, sugestões, sorteios, auto-cargos, cargos temporários, voz
  temporária, canais de estatísticas, alertas sociais e publicação automática.
- **Comunidade**: níveis por mensagens e por tempo em voz, economia (diário com sequência,
  trabalho, transferências, loja de cargos, extrato), perfil, reputação e rankings.
- **Mini-jogos melhorados**: galo e 4 em linha contra o bot com IA e 3 dificuldades, desafios com
  apostas e desforra, PPT, forca (sozinho ou aberta), quiz multijogador com ~100 perguntas,
  termo do dia, blackjack com dobrar, minas, moeda/dados/slots/roleta e ship.
- **Configuração do zero** em `/config`. As tabelas do bot antigo passam para o esquema
  `epa_legacy` e o progresso (XP, voz, moedas, reputação, jogos) é importado.
- **Ficaram para a 3.1.0**: música, casamentos, trocas, starboard e outras funções do bot antigo.

---

## [2.9.0] - 2025-11-27

### ⚡ Otimização de Comandos

**Consolidação de Comandos em Grupos**

- 🔄 **Redução de 122 → 94 comandos** para cumprir limite do Discord (100)
- ✅ **Grupo `/setup`** - Consolidação de 10 comandos de configuração:

  - `/setup modlogs` - Logs de moderação
  - `/setup wordfilter` - Ativar/desativar filtro de palavras
  - `/setup quarantine` - Sistema de quarentena
  - `/setup antispam` - Anti-spam com whitelist
  - `/setup antiraid` - Proteção anti-raid
  - `/setup nsfw` - Detecção de NSFW
  - `/setup appeals` - Sistema de appeals
  - `/setup linkfilter` - Filtro de links maliciosos
  - `/setup strikes` - Sistema de strikes
  - `/setup mentionspam` - Proteção contra mention spam
  - `/setup slowmode` - Auto-slowmode
  - `/setup rolebackup` - Backup/restauro de roles

- ✅ **Grupo `/wordfilter`** - Gestão de palavras proibidas:

  - `/wordfilter add <palavra>` - Adicionar palavra
  - `/wordfilter remove <palavra>` - Remover palavra
  - `/wordfilter list` - Listar palavras

- ✅ **Grupo `/nota`** - Notas pessoais:

  - `/nota add` - Adicionar nota
  - `/nota list` - Listar notas
  - `/nota view` - Ver nota
  - `/nota delete` - Deletar nota

- ✅ **Grupo `/voz`** - Voice tracking:

  - `/voz stats` - Estatísticas de voz
  - `/voz leaderboard` - Top 10 tempo de voz

- ✅ **Grupo `/sugestao`** - Sistema de sugestões:

  - `/sugestao enviar` - Criar sugestão
  - `/sugestao aprovar` - Aprovar sugestão
  - `/sugestao negar` - Recusar sugestão

- ✅ **Grupo `/playlist`** - Playlists de música:
  - `/playlist create` - Criar playlist
  - `/playlist add` - Adicionar música
  - `/playlist play` - Tocar playlist
  - `/playlist list` - Listar playlists

**Comandos Removidos/Comentados**

- 🗑️ Removidos 13 comandos debug/redundantes (test_url, test_ffmpeg, voice_debug, etc.)
- 📉 Resultado: 94 comandos totais (6 abaixo do limite)

---

## [2.8.0] - 2025-11-27

### 🔧 Sistema de Utilidades - Expansão Completa

**Sistema de Sugestões da Comunidade**

- ✅ **Sugestões com Upvote/Downvote**

  - Comando `/suggest <sugestão>` para criar sugestões
  - Sistema automático de reações (👍/👎)
  - Canal dedicado para sugestões
  - Status: Pendente, Aprovada, Recusada
  - Notificações em DM para autores

- ✅ **Gestão de Sugestões (Moderadores)**
  - `/approve_suggestion <id> [nota]` - Aprovar sugestão
  - `/deny_suggestion <id> <razão>` - Recusar sugestão
  - `/setup_suggestions <canal>` - Configurar sistema
  - Histórico completo em base de dados

**Sistema de Giveaways Automatizado**

- ✅ **Giveaways com Requisitos**

  - `/giveaway <duração> <vencedores> <prêmio> [requisitos]`
  - Seleção automática de vencedores aleatórios
  - Reação 🎉 para participar
  - Contagem regressiva com timestamps do Discord
  - Requisitos personalizáveis opcionais
  - Anúncio automático dos vencedores

- ✅ **Funcionalidades Avançadas**
  - Múltiplos vencedores possíveis
  - Término automático após duração
  - Notificações para vencedores
  - Histórico de giveaways em database

**Comandos de Timestamp**

- ✅ **Gerador de Timestamps do Discord**
  - `/timestamp <data_hora> [estilo]` - Gerar timestamp
  - 7 estilos disponíveis:
    - Data e Hora Curta (16:20)
    - Data e Hora Longa (16:20:30)
    - Data Curta (20/04/2021)
    - Data Longa (20 Abril 2021)
    - Relativo (há 2 meses)
    - Data e Hora Completa
    - Dia da Semana, Data
  - Formato: DD/MM/YYYY HH:MM
  - Preview automático do resultado

**Sistema de Notas Pessoais**

- ✅ **Notas Privadas por Usuário**
  - `/note_add <título> <conteúdo> [tags]` - Criar nota
  - `/notes [tag]` - Listar notas (filtro por tag opcional)
  - `/note_view <id>` - Ver nota completa
  - `/note_delete <id>` - Apagar nota
  - Sistema de tags para organização
  - Notas privadas (apenas visível para o autor)
  - Suporte para notas fixadas (pin)

**Contador de Membros em Voz**

- ✅ **Voice Tracker Completo**

  - Rastreamento automático de tempo em canais de voz
  - Estatísticas por usuário:
    - Tempo total em voz
    - Número de sessões
    - Média por sessão
    - Última sessão
  - Histórico de sessões por data
  - Tempo mínimo configurável (padrão: 60s)
  - Mudanças de canal rastreadas separadamente

- ✅ **Comandos de Estatísticas**
  - `/voicestats [membro]` - Ver estatísticas individuais
  - `/voiceleaderboard` - Top 10 usuários por tempo
  - Dados persistentes em database
  - Formato legível (horas, minutos)

**Starboard (Hall da Fama)**

- ✅ **Sistema de Mensagens Favoritas**

  - Mensagens com X⭐ vão para canal especial
  - Threshold configurável (padrão: 3 reações)
  - Emoji personalizável
  - Contador de stars atualizado em tempo real
  - Preservação de imagens e anexos
  - Link direto para mensagem original

- ✅ **Configuração do Starboard**
  - `/setup_starboard <canal> [threshold] [emoji] [self_star]`
  - Permitir/bloquear self-starring
  - Atualização automática de contadores
  - Embeds bonitos no canal starboard

**Sistema AFK**

- ✅ **Status AFK Automático**
  - `/afk [razão]` - Definir status AFK
  - Auto-resposta quando mencionado
  - Remoção automática ao enviar mensagem
  - Contagem de tempo AFK
  - Notificações temporárias (auto-delete)
  - Razão personalizada opcional

### 🗄️ Base de Dados - Novas Tabelas

- `suggestions` - Sugestões da comunidade
- `suggestion_votes` - Votos em sugestões
- `giveaways` - Giveaways ativos/terminados
- `giveaway_entries` - Participantes em giveaways
- `personal_notes` - Notas pessoais privadas
- `voice_stats` - Histórico de sessões de voz
- `voice_totals` - Totais agregados de voz
- `starboard` - Mensagens no starboard
- `starboard_stars` - Reações de star individuais
- `starboard_config` - Configuração do starboard
- `afk_status` - Status AFK dos usuários

### 📊 Índices de Performance

- `idx_suggestions_guild` - Busca rápida por servidor
- `idx_suggestions_user` - Busca por autor
- `idx_giveaways_status` - Filtro por status/data
- `idx_notes_user` - Notas por usuário
- `idx_voice_user` - Estatísticas de voz
- `idx_voice_date` - Histórico por data
- `idx_starboard_guild` - Starboard por servidor
- `idx_starboard_msg` - Busca por mensagem
- `idx_afk_guild` - Status AFK por servidor

### 📝 Novos Comandos (23 no total)

**Sugestões:**

- `/suggest` - Criar sugestão
- `/approve_suggestion` - Aprovar (mod)
- `/deny_suggestion` - Recusar (mod)
- `/setup_suggestions` - Configurar canal

**Giveaways:**

- `/giveaway` - Criar giveaway (mod)

**Timestamps:**

- `/timestamp` - Gerar timestamp formatado

**Notas:**

- `/note_add` - Adicionar nota
- `/notes` - Listar notas
- `/note_view` - Ver nota completa
- `/note_delete` - Apagar nota

**Voz:**

- `/voicestats` - Ver estatísticas
- `/voiceleaderboard` - Top 10

**Starboard:**

- `/setup_starboard` - Configurar starboard

**AFK:**

- `/afk` - Definir status AFK

### 🎯 Event Listeners Adicionados

- `on_message` - Sistema AFK (detecção e remoção)
- `on_raw_reaction_add` - Starboard (contagem de stars)
- `on_voice_state_update` - Voice Tracker (join/leave/switch)

### ⏱️ Tasks em Background

- `check_giveaways` - Verificar término de giveaways (1 min)

### 🔧 Ficheiros de Configuração

**`config/utilities_config.json` - Novas Secções:**

```json
{
  "suggestions": {
    "channel_id": 0,
    "review_role_id": 0,
    "auto_approve": false,
    "min_upvotes_auto_approve": 10
  },
  "starboard": {
    "channel_id": 0,
    "star_threshold": 3,
    "emoji": "⭐",
    "enabled": false,
    "self_star": false
  },
  "giveaways": {
    "default_duration": 86400,
    "ping_role_id": 0
  },
  "voice_tracker": {
    "enabled": true,
    "leaderboard_channel": 0,
    "min_session_time": 60
  }
}
```

---

## [2.7.2] - 2025-11-27

### 🛡️ Sistema de Moderação - Extensões Avançadas

**Filtro de Links Maliciosos**

- ✅ **Deteção de Links Perigosos**

  - Bloqueio de convites do Discord (discord.gg, discord.com/invite)
  - Deteção de domínios de phishing conhecidos
  - Whitelist/blacklist de domínios personalizável
  - Whitelist de canais onde links são permitidos
  - Ações configuráveis: delete, warn, timeout, kick
  - Integração com sistema de strikes

- ✅ **Configuração de Links**
  - Comando `/setup_linkfilter` para gestão
  - Adicionar/remover canais da whitelist
  - Ativar/desativar bloqueio de convites
  - Ativar/desativar bloqueio de phishing

**Sistema de Strikes (3 Strikes = Ban)**

- ✅ **Gestão de Infrações Progressivas**

  - Strike automático em violações (links maliciosos, mention spam)
  - Strike manual com comando `/strike <user> <reason>`
  - 3 strikes = ban automático
  - Expiração automática de strikes (padrão: 30 dias)
  - Histórico completo de strikes por usuário

- ✅ **Ações Progressivas**

  - Strike 1: Aviso em DM
  - Strike 2: Timeout de 24 horas
  - Strike 3: Ban automático permanente

- ✅ **Comandos de Gestão**
  - `/strike <membro> <motivo>` - Adicionar strike manualmente
  - `/strikes [membro]` - Ver strikes (próprios ou de outro usuário)
  - `/clearstrikes <membro>` - Limpar todos os strikes (admin)
  - `/setup_strikes` - Configurar sistema (threshold, expiração)

**Proteção Contra Mention Spam**

- ✅ **Limites de Menções**

  - Máximo de menções de usuários (padrão: 5)
  - Máximo de menções de roles (padrão: 2)
  - Bloqueio de @everyone/@here não autorizados
  - Auto-delete de mensagens violadoras
  - Bypass para moderadores

- ✅ **Ações Automáticas**
  - Timeout automático (padrão: 10 minutos)
  - Integração com sistema de strikes
  - Logs detalhados de violações
  - Comando `/setup_mentionspam` para configuração

**Auto-Slowmode durante Raids**

- ✅ **Ativação Inteligente**

  - Threshold de mensagens configurável (padrão: 20 mensagens em 10s)
  - Duração de slowmode ajustável (padrão: 10s)
  - Tempo de slowmode configurável (padrão: 5 minutos)
  - Remoção automática após expiração
  - Tracking por canal individual

- ✅ **Configuração**
  - Comando `/setup_slowmode` para ajustes
  - Notificação automática no canal
  - Logs de ativação/desativação

**Backup de Roles em Bans**

- ✅ **Preservação de Roles**

  - Backup automático de roles ao banir usuário
  - Restauração automática ao desbanir (configurável)
  - Restauração manual disponível
  - Verificação de hierarquia de roles
  - Suporte para múltiplos bans/unbans

- ✅ **Comandos Atualizados**
  - `/ban` agora faz backup de roles automaticamente
  - `/unban` restaura roles se configurado
  - `/setup_rolebackup` para ativar/desativar sistema

### 🗄️ Base de Dados

**Novas Tabelas**

- `moderation_strikes` - Armazenamento de strikes com expiração
- `role_backups` - Backup de roles JSON para restauração

**Índices para Performance**

- `idx_strikes_user` - Busca rápida de strikes por usuário
- `idx_strikes_active` - Filtragem eficiente de strikes ativos
- `idx_role_backups_user` - Busca rápida de backups de roles

---

## [2.7.1] - 2025-11-26

### 🛡️ Sistema de Moderação Avançado

**Anti-Spam com Whitelist de Canais**

- ✅ **Deteção Inteligente de Spam**

  - Limite de mensagens por intervalo de tempo (configurável)
  - Deteção de mensagens duplicadas/idênticas
  - Sistema de warnings acumulativos
  - Auto-delete de mensagens de spam
  - Bypass automático para moderadores

- ✅ **Whitelist de Canais**
  - Adicionar/remover canais onde spam é permitido
  - Comando `/setup_antispam` com ações: add, remove, list
  - Configuração por canal (não global)

**Anti-Raid Protection**

- ✅ **Monitoramento de Joins Suspeitos**

  - Threshold configurável (X membros em Y segundos)
  - Ação automática quando raid é detetado (kick por padrão)
  - Logs detalhados com timestamps dos joins
  - Limpeza automática da lista após deteção

- ✅ **Configuração Flexível**
  - Comando `/setup_antiraid` para ajustar thresholds
  - Intervalo de tempo personalizável
  - Sistema ativa automaticamente ao detetar padrões

**NSFW Detection**

- ✅ **Análise de Imagens com IA**

  - Integração com DeepAI API
  - Confidence threshold ajustável (0.0-1.0)
  - Suporte para: PNG, JPG, JPEG, GIF, WEBP
  - Ações automáticas: delete, warn, timeout, kick

- ✅ **Whitelist de Canais NSFW**
  - Permitir conteúdo NSFW em canais específicos
  - Comando `/setup_nsfw` com gestão de whitelist
  - API key configurável via comando

**Comandos Adicionados**

- `/setup_antispam [enable] [channel] [action]` - Configurar anti-spam e whitelist
- `/setup_antiraid [enable] [threshold] [interval]` - Configurar proteção anti-raid
- `/setup_nsfw [enable] [channel] [action] [api_key]` - Configurar deteção NSFW

**Melhorias na Configuração**

- ✅ Config JSON expandido com novas opções:

  - `anti_spam`: message_threshold, time_window, duplicate_threshold, whitelisted_channels
  - `anti_raid`: join_threshold, time_window, action, lockdown_duration
  - `nsfw_detection`: api_key, confidence_threshold, whitelisted_channels, action

- ✅ Todas as features suportam configuração por canal
- ✅ Logs detalhados enviados para canal de moderação
- ✅ Sistema integrado nos listeners `on_message` e `on_member_join`

### 🌍 Tradução para Inglês

- ✅ Todos os novos comandos traduzidos no branch `en`
- ✅ Descrições e mensagens em inglês
- ✅ Help atualizado em ambas as versões (PT e EN)

---

## [2.7.0] - 2025-11-24

### 🌍 Internacionalização

**Nova Branch: `en` (English)**

- ✅ Sistema completo de tradução implementado

  - Branch `main` = Português de Portugal (padrão)
  - Branch `en` = English
  - Infraestrutura i18n completa em `config/i18n.py`

- ✅ Versão em inglês disponível
  - Todos os comandos traduzidos
  - Documentação em inglês (README.md no branch en)
  - Sistema de configuração de idioma

**Como usar:**

- Para Português: `git checkout main`
- Para English: `git checkout en`

> Ver branch [en](https://github.com/Droppers02/Discord-Community-Bot/tree/en) para versão em inglês

---

## [2.6.1] - 2025-11-24

### ✨ Novos Comandos de Emoji

**Comandos de Utilidades**

- ✅ **`/emoji <emoji>`** - Ampliar emoji customizado

  - Mostra emoji em tamanho grande (até 1024x1024)
  - Suporta emojis animados (GIF) e estáticos (PNG)
  - Links para download em múltiplos tamanhos
  - Deteta automaticamente tipo de emoji

- ✅ **`/emojiinfo <emoji>`** - Informações técnicas do emoji
  - ID, nome e tipo do emoji
  - Data de criação e criador (se disponível)
  - Status de disponibilidade e gestão
  - Roles com acesso (se restrito)
  - URL direto e markdown para copiar
  - Thumbnail com preview do emoji

**Melhorias**

- Validação automática de emojis customizados
- Suporte completo para emojis animados
- Interface intuitiva com embeds informativos
- Links diretos para CDN do Discord

### 🐛 Correções de Bugs

- ✅ **Blackjack desaparecido** - Corrigido erro de sintaxe que impedia o carregamento do comando `/blackjack`
  - Removido bloco `try` duplicado no comando `/quiz`
  - Todos os comandos de jogos agora carregam corretamente

---

## [2.6.0] - 2025-11-20

### 💰 Sistema de Economia Avançado

**Nova Base de Dados (9 tabelas adicionadas)**

- ✅ **Custom Roles** (`custom_roles`)

  - Roles personalizadas compradas por utilizadores
  - Suporte para cores customizadas (hex ou nomes)
  - Uma role por utilizador, editável a qualquer momento

- ✅ **Trading P2P** (`trades`, `auction_bids`)

  - Sistema completo de trocas entre utilizadores
  - Propostas com botões interativos (Aceitar/Recusar)
  - Histórico de trades pendentes e completos

- ✅ **Achievements** (`achievements`, `user_achievements`)

  - 7 conquistas pré-definidas com recompensas
  - Sistema de unlock automático baseado em ações
  - Rewards: 10k-50k coins por achievement

- ✅ **Leilões** (`auctions`, `auction_bids`)

  - Criar leilões de itens raros
  - Sistema de lances competitivo
  - Preço de "Compra Já" opcional
  - Duração configurável (1-168h)

- ✅ **Eventos Especiais** (`active_events`)

  - 4 tipos: Happy Hour, Super Sorte, Chuva de Ouro, Dailies Especiais
  - Multiplicadores de coins customizáveis
  - Administradores podem ativar eventos temporários

- ✅ **Inventário de Itens** (`inventory_items`)
  - Sistema de itens raros colecionáveis
  - 6 raridades: Comum, Incomum, Raro, Épico, Lendário, Mítico
  - Itens tradeáveis vs não-tradeáveis

**Novos Comandos de Economia (16 total)**

- ✅ `/trabalho` - Trabalhar por coins (cooldown 1h)

  - 8 profissões diferentes com recompensas variadas (300-650 coins)
  - 10% chance de bónus aleatório (100-300 coins)
  - Cooldown visual com barra de progresso

- ✅ `/crime` - Crimes arriscados (cooldown 2h)
  - 5 tipos de crime com riscos/recompensas diferentes
  - Taxas de sucesso: 40-55%
  - Ganhos: 500-1800 coins (sucesso) ou multas: 250-1000 coins (falha)
  - 5% chance de jackpot (500-1000 coins extra)

**Custom Roles:**

- ✅ `/comprar_role <nome> <cor>` - Comprar role personalizada (50,000 coins)
- ✅ `/editar_role [nome] [cor]` - Editar role existente (grátis)
- ✅ `/remover_role` - Remover role permanentemente

**Trading:**

- ✅ `/propor_trade <@user> <tuas_coins> <pedes_coins>` - Propor troca
- ✅ `/trades_pendentes` - Ver trades pendentes (enviados e recebidos)

**Achievements:**

- ✅ `/conquistas [@user]` - Ver conquistas desbloqueadas
- Conquistas disponíveis:
  - 💰 Primeiro Milhão (1M coins) - 50k reward
  - 💸 Grande Gastador (500k gastos) - 25k reward
  - 🍀 Sorte 7 (7 apostas seguidas) - 10k reward
  - 🎒 Colecionador (50 itens) - 30k reward
  - 🤝 Trader Pro (20 trades) - 15k reward
  - 🔨 Mestre dos Leilões (10 vitórias) - 20k reward
  - ⚔️ Guerreiro Diário (30 dias streak) - 40k reward

**Leilões:**

- ✅ `/criar_leilao <item> <desc> <lance> [compra_ja] [horas]` - Criar leilão
- ✅ `/leiloes` - Ver leilões ativos
- ✅ `/dar_lance <id> <valor>` - Dar lance
- Sistema de lance mínimo: 5% do lance atual ou 100 coins

**Eventos (Admin):**

- ✅ `/criar_evento <tipo> <horas> [multiplicador]` - Ativar evento
- ✅ `/eventos_ativos` - Ver eventos em curso

**Melhorias no Sistema Existente**

- ✅ **Cooldowns Visuais Avançados**

  - Barras de progresso `[████░░░░░░]` com percentagem
  - Timestamps Discord `<t:timestamp:R>` (formato relativo)
  - Display de tempo restante em HH:MM:SS

- ✅ **22 Novos Métodos na Database** (`utils/database.py`)
  - `create_custom_role()`, `get_custom_role()`, `delete_custom_role()`
  - `create_trade()`, `get_trade()`, `update_trade_status()`, `get_pending_trades()`
  - `add_achievement()`, `unlock_achievement()`, `get_user_achievements()`, `claim_achievement_reward()`
  - `create_auction()`, `place_bid()`, `get_auction()`, `get_active_auctions()`, `complete_auction()`
  - `create_event()`, `get_active_events()`
  - `add_inventory_item()`, `get_user_inventory()`, `remove_inventory_item()`

**Documentação**

- ✅ Atualizado `/help` com comandos de economia avançada
- ✅ Atualizado `README.md` com todas as features
- ✅ Atualizado `TODO.md` marcando 6 tarefas completas
- ✅ Novo ficheiro: `cogs/economy_advanced.py` (1000+ linhas)

**Estatísticas da Versão**

- **1,436 linhas** de código adicionadas
- **5 ficheiros** modificados
- **9 tabelas** de database
- **16 comandos** novos
- **22 métodos** de database

---

## [2.5.0] - 2025-11-20

### 🎮 Sistema de Jogos v2 - Completo Overhaul

**Correções**

- ✅ **Jogo do Galo**: Corrigido bug "this application did not respond" (timeout error)
  - Adicionado proper `interaction.response` handling nas callbacks
  - Jogo agora responde instantaneamente sem timeouts

**Novos Jogos**

- ✅ **4 em Linha** (`/4emlinha`)

  - Jogo clássico Connect Four com IA bot
  - Tabuleiro 6x7 interativo com botões
  - Bot AI com estratégia: ganhar > bloquear > centro > aleatório
  - Detecção automática de vitória (horizontal, vertical, diagonal)

- ✅ **Mini-Jogos de Reação** (3 novos jogos):
  - `/reacao` - Clica no emoji correto o mais rápido possível (10s)
  - `/matematica` - Resolve cálculos simples (+, -, ×) contra o tempo (15s)
  - `/memoria` - Jogo de memória com pares de emojis (30s)
  - Recompensas dinâmicas baseadas na velocidade de reação
  - Sistema de múltipla escolha com botões

**Melhorias em Jogos Existentes**

- ✅ **Forca** (`/forca`)
  - Interface completamente redesenhada com botões
  - 26 botões alfabéticos em grid 5x5+1
  - 20 palavras novas com sistema de dicas
  - Display visual do boneco da forca (ASCII art)
  - UX muito melhorada vs sistema antigo de texto

**Sistema de Estatísticas**

- ✅ **Base de Dados de Stats** (`utils/database.py`)

  - Nova tabela `game_stats`: tracking completo por jogo e utilizador
  - Campos: wins, losses, draws, total_games, total_earnings, best_streak, current_streak
  - Nova tabela `tournaments` (estrutura pronta para futuro)
  - Métodos: `update_game_stats()`, `get_game_stats()`, `get_game_leaderboard()`
  - Indexes otimizados para performance

- ✅ **Comandos de Estatísticas**:
  - `/gamestats [@user] [jogo]` - Ver stats detalhadas
    - Win rate, total de jogos, earnings, streaks
    - Filtro por jogo específico ou visão geral
  - `/gameleaderboard <jogo>` - Top 10 rankings
    - Leaderboards por tipo de jogo
    - Medals (🥇🥈🥉) para top 3
    - Jogos suportados: galo, 4emlinha, forca, quiz, blackjack, reacao, matematica, memoria

**Documentação**

- ✅ Atualizado `/help` com 3 seções de jogos (Principais, Mini-Jogos, Estatísticas)
- ✅ Atualizado `README.md` com todos os novos comandos
- ✅ Atualizado `TODO.md` marcando features completas

**Resumo**

- **9 jogos** totais disponíveis (4 clássicos + 2 aposta + 3 mini-jogos)
- **Sistema completo de stats** com tracking automático
- **Leaderboards** competitivos por jogo
- **Todas as features** do TODO completadas (exceto Poker/Torneios)

---

## [2.4.0] - 2025-11-20

### 🛡️ Sistema de Moderação Avançado

**Logs Detalhados de Moderação**

- ✅ Comando `/setup modlogs` para configurar canal de logs
- ✅ Logs automáticos para todas as ações (kick, ban, timeout, warn, unban)
- ✅ Embeds formatados com informações completas (usuário, moderador, motivo, timestamp)
- ✅ Logs de filtro de palavras e sistema de quarentena
- ✅ Thumbnails com avatar do usuário afetado

**Filtro de Palavras Proibidas**

- ✅ `/setup wordfilter` - Ativar/desativar e configurar ação
- ✅ `/wordfilter add` - Adicionar palavras à lista proibida
- ✅ `/wordfilter remove` - Remover palavras da lista
- ✅ `/wordfilter list` - Listar palavras (com spoiler)
- ✅ Detecção automática em mensagens (regex boundary)
- ✅ Ações configuráveis: warn, timeout (10min), kick, ban
- ✅ Moderadores têm bypass automático
- ✅ Logs detalhados de violações

**Sistema de Quarentena para Novos Membros**

- ✅ `/setup_quarantine` - Configurar sistema
- ✅ Role automática aplicada ao entrar no servidor
- ✅ Duração configurável em minutos (padrão: 10min)
- ✅ Remoção automática via task periódica
- ✅ Logs de aplicação e remoção
- ✅ Sistema de tracking interno

**Sistema de Appeals**

- ✅ `/setup_appeals` - Configurar canal de appeals
- ✅ `/appeal` - Comando em DM para pedir unban
- ✅ Validação de servidor e permissões
- ✅ Embeds formatados enviados para canal de moderação
- ✅ Prevenção de spam de appeals

**Timeout com Presets**

- ✅ Comando `/timeout` reformulado com presets rápidos
- ✅ 10 presets: 1m, 5m, 10m, 30m, 1h, 6h, 12h, 1d, 3d, 1w
- ✅ Select menu integrado para escolha fácil
- ✅ Formatação automática de duração
- ✅ Logs com duração formatada

**Configuração**

- 📝 Novo arquivo `config/moderation_config.json`
- 📝 Configurações centralizadas (logs, filtro, quarentena, appeals, presets)
- 📝 Fácil personalização sem modificar código

**Melhorias nos Comandos Existentes**

- 🔧 Logs adicionados aos comandos kick e ban
- 🔧 Melhor formatação de embeds
- 🔧 Validações aprimoradas

### 📝 Documentação

- 📖 README atualizado com todos os novos comandos de moderação
- 📖 Seção expandida com exemplos e explicações
- 📖 TODO.md atualizado com tarefas concluídas

---

## [2.3.1] - 2025-11-20

### 🔒 Sistema de Verificação 2FA - Melhorias e Correções

**Sistema de Configuração JSON**

- ✅ Novo ficheiro `config/utilities_config.json` para personalização de IDs
- ✅ Suporte para configurar todas as roles e canais sem modificar código
- ✅ Ficheiro commitado no git para fácil deploy
- ✅ Documentação integrada no README.md

**Correções Críticas do 2FA**

- 🐛 **Fix**: Role de membro agora removida ao iniciar verificação (evita bypass do Discord Onboarding)
- 🐛 **Fix**: Corrigido erro "Something went wrong" no modal matemático
- 🐛 **Fix**: Erro 400 ao enviar DM com código resolvido (timestamp removido)
- 🐛 **Fix**: Modal dentro de modal substituído por botão intermediário
- 🐛 **Fix**: Ordem correta de operações (modal → DM em vez de DM → modal)

**Melhorias no Fluxo de Verificação**

- 🎯 Nova UI com botão "🔐 Inserir Código" após fase matemática
- 🔍 Logs detalhados em cada etapa do processo
- ✅ Verificação de permissões do bot antes de remover/adicionar roles
- 📊 Confirmação visual de atribuição de role com fetch_member()
- ⚠️ Error handlers para melhor tratamento de exceções

**Melhorias Técnicas**

- 🔧 `VerificationView` agora recebe config como parâmetro
- 🔧 Auto-criação de utilities_config.json a partir do exemplo (removido posteriormente)
- 🔧 Remoção de código duplicado e mal indentado em `cogs/help.py`
- 🔧 Logs DEBUG removidos após resolução dos problemas

### 📝 Documentação

- 📖 Instruções de configuração consolidadas no README.md
- 📖 Seção "Configuração de IDs Personalizados" adicionada
- 📖 Guia passo-a-passo para obter IDs do Discord

---

## [2.3.0] - 2025-11-19

### 🎉 Sistema Avançado de Utilidades

- **Novo Cog** - `utilities_advanced.py` com 6 sistemas integrados

### 📌 Lembretes Inteligentes

- **Lembretes Simples e Recorrentes** - Suporte para s, m, h, d
- **Comando /lembrete** - Criar lembretes com tempo customizado
- **Comando /meus_lembretes** - Ver todos os lembretes ativos
- **Sistema Automático** - Verificação periódica e envio automático
- **Persistência** - Dados guardados em JSON

### 📊 Sistema de Polls/Votações

- **Polls Interativas** - Até 5 opções por votação
- **Interface com Botões** - Votar com um clique
- **Estatísticas em Tempo Real** - Percentagens e barras visuais
- **Prevenção de Duplicados** - Um voto por utilizador
- **Comando /poll** - Criar polls facilmente

### 📢 Anúncios Agendados

- **Agendar Anúncios** - Envio futuro ou imediato
- **Comando /anuncio** - Apenas para administradores
- **Verificação Automática** - Sistema de tasks periódicas
- **Múltiplos Canais** - Agendar para qualquer canal

### 🎮 Auto-Roles em 3 Painéis (30 Roles!)

- **3 Painéis Separados** - Melhor organização visual
- **Painel 1: Jogos (Azul)** - 15 roles de jogos populares
  - Gacha, CSGO, Valorant, Overwatch, LoL, Anime, Ark, Runeterra
  - GTA V RP, Rocket League, Marvel Rivals, Minecraft, DBD, Fortnite, Roblox
- **Painel 2: Plataformas (Verde)** - 4 plataformas de gaming
  - PlayStation, Xbox, PC, Mobile
- **Painel 3: DM (Laranja)** - 3 preferências de mensagens
  - Podem enviar DM, Perguntar para DM, Não enviar DM
- **Botões Cinzentos** - Estilo secondary em todos os botões
- **Toggle Automático** - Adicionar/Remover com um clique
- **Persistent Views** - Botões funcionam após restart
- **Comando /setup_autoroles** - Cria os 3 painéis automaticamente
- **IDs Configurados** - Canal recomendado: 869989783856877618

### ✅ Sistema de Verificação 2FA

- **Verificação em 2 Fases** - Segurança contra bots
- **Fase 1: Desafio Matemático** - Conta aleatória (soma ou subtração)
- **Fase 2: Código DM** - Código de 8 dígitos enviado por mensagem privada
- **Role Automática** - ID: 870001773648171178
- **Welcome Message** - Mensagem personalizada após verificação completa
- **Logs Detalhados** - Rastreio de cada fase do processo
- **Proteção de DM** - Aviso se utilizador tem DMs desativadas
- **Comando /setup_verificacao** - Configuração com embed informativo
- **Comando /setup_verificacao** - Configuração instantânea
- **Canal Dedicado** - ID: 688416170998497347

### 🚀 Deploy & Hosting

- **Suporte Railway.app** - Configuração completa
- **Arquivos Criados** - railway.json, Procfile, runtime.txt, nixpacks.toml
- **FFmpeg Incluído** - Comandos de música funcionam
- **512MB RAM** - 5x mais que Discloud
- **Deploy Automático** - Via GitHub
- **Região Europa** - Menor latência para Portugal

### 🔧 Melhorias Técnicas

- **Views Persistentes** - Botões funcionam após restart
- **Tasks Periódicas** - Verificação automática de lembretes e anúncios
- **Error Handling** - Tratamento completo de erros
- **Logs Detalhados** - Registo de todas as ações
- **Persistência JSON** - Dados guardados automaticamente

### 🐛 Correções

- **Level Up Duplicado** - Corrigido envio de 2 embeds ao subir de nível
- **Nixpacks.toml** - Formato corrigido para Railway
- **Cache Python** - Sistema de limpeza implementado

### 📚 Documentação

- **README Atualizado** - Instruções de deploy Railway
- **Help Command** - Novos comandos documentados
- **TODO.md** - Tarefas marcadas como concluídas

---

## [2.2.0] - 2025-11-16

### 🎫 Sistema de Tickets Profissional

- **Refatoração Completa** - Sistema de tickets totalmente reconstruído do zero
- **Painel com Categorias** - Dropdown com 5 categorias (Suporte Técnico, Dúvidas, Reports, Sugestões, Outros)
- **Formato Melhorado** - Tickets agora seguem formato `🎫┃username-0001` com ID sequencial
- **Limite de Tickets** - Utilizadores limitados a 1 ticket aberto por vez
- **Comando /rename** - Staff pode renomear tickets facilmente
- **Embeds Personalizados** - Cada categoria tem embed único com dicas específicas
- **Otimização** - Sistema ultrarrápido sem timeouts, usando defer() e criação assíncrona

### 🔧 Melhorias Técnicas

- **Configuração via .env** - `TICKET_CATEGORY_ID` movido para variáveis de ambiente
- **Sistema de IDs** - Contador sequencial por servidor para tickets organizados
- **Validação** - Verificação automática de tickets duplicados por utilizador
- **Logs Detalhados** - Registo completo de criação, renomeação e fecho de tickets

### 🐛 Correções

- Corrigido import do config nos tickets
- Removido cache Python que causava erros
- Otimizada criação de canais (sem overwrites iniciais)

---

## [2.1.0] - 2025-11-16

### 🚀 Lançamento Público

- **Repositório Público** - Bot publicado no GitHub como open-source
- **Documentação Completa** - README.md expandido com instruções detalhadas de instalação
- **Limpeza de Código** - Remoção de referências a versões e branding "profissional"
- **Sanitização de Dados** - Remoção de IDs e dados sensíveis do código

### 🎮 Novos Comandos

- `/shipadm` - Comando admin para trollar com percentagens customizadas de ship

### 🔧 Melhorias

- **Ship Command** - Agora totalmente aleatório (removido seed por IDs)
- **Timeouts Fixes** - Adicionado `defer()` nos comandos ship para evitar timeouts
- **Português de Portugal** - Toda a documentação convertida para PT-PT
- **FFmpeg External** - Binários do FFmpeg removidos do repositório (utilizadores instalam manualmente)

### 🧹 Código Limpo

- Removidas referências a "v2.0" e "Profissional" de todos os ficheiros
- Simplificados docstrings e comentários
- `__version__` removido dos módulos `__init__.py`
- Pasta `backup_v1/` excluída do repositório

### 📚 Documentação

- **README.md** - Instruções completas de instalação, configuração e troubleshooting
- **TODO.md** - Ficheiro de tarefas futuras adicionado
- **CHANGELOG.md** - Histórico de versões atualizado
- **.gitignore** - Configurado para proteger dados sensíveis e backups

### 🛡️ Segurança

- IDs hardcoded removidos (SERVER_ID, MOD_ROLE_ID)
- Configuração 100% via `.env`
- Disclaimers legais adicionados
- Avisos sobre conhecimentos necessários

---

## [2.0.0] - 2024-12

### 🎉 Principais Mudanças

Esta é uma **reescrita completa** do bot com foco em escalabilidade e manutenibilidade.

### ✨ Novos Sistemas

#### 💾 Database & Storage

- **SQLite Database** - Migração completa de JSON para SQLite
- **Migração Automática** - Sistema de migração de dados JSON antigos
- **Backup Automático** - Backups automáticos a cada 24h com retenção de 7 dias
- **Async I/O** - Operações de ficheiros assíncronas com aiofiles

#### 🛡️ Moderação Completa

- `/kick` - Expulsar membros com razão e notificação
- `/ban` - Banir membros com logging completo
- `/unban` - Desbanir utilizadores
- `/timeout` - Aplicar timeout temporário
- `/untimeout` - Remover timeout
- `/warn` - Sistema de avisos com histórico
- `/warnings` - Ver avisos de utilizadores
- `/clear` - Limpeza de mensagens em massa

#### 📊 Monitoramento

- `/status` - Status completo do bot (uptime, CPU, RAM, latência)
- `/ping` - Verificação de latência
- `/serverinfo` - Informações detalhadas do servidor
- `/userinfo` - Informações de utilizadores

#### 🎫 Sistema de Tickets

- **Categorias** - 5 categorias (Técnico, Geral, Report, Sugestão, Outros)
- **Limite de Tickets** - 3 tickets ativos por utilizador
- **Transcrições HTML** - Geração de transcrições completas
- **Database** - Armazenamento em SQLite
- **Botões Interativos** - Interface moderna com Discord UI
- **Auto-arquivamento** - Tickets fechados são arquivados automaticamente

#### 🎨 Interface & UX

- **EmbedBuilder** - Sistema padronizado de embeds com cores consistentes
- **Paginação** - Sistema de paginação com botões para listas longas
- **Error Handling** - Gestão centralizada de erros
- **Views Persistentes** - Buttons e selects que persistem após restart

#### 📝 Logging Avançado

- **RotatingFileHandler** - Rotação automática de logs (5MB, 5 backups)
- **Níveis de Log** - INFO, WARNING, ERROR, CRITICAL
- **Formatação** - Logs formatados com timestamp e contexto
- **Cores no Console** - Logs coloridos para melhor leitura

### 🔄 Melhorias em Sistemas Existentes

#### 💰 Economia

- Migração para database SQLite
- Sistema de backup ao salvar
- Error handling melhorado
- Preparação para uso de embeds padronizados

#### ⭐ Social (XP & Níveis)

- Integração com EmbedBuilder
- Mensagens de level up aprimoradas
- Sistema de reputação
- Leaderboards melhorados

#### 🎮 Jogos

- Validações aprimoradas
- Mensagens de erro consistentes
- Melhor feedback visual

#### 🎵 Música

- Estrutura mantida
- Preparação para melhorias futuras

### 🔧 Infraestrutura

#### Configuração

- **Variáveis de Ambiente** - Configuração via .env
- **Config Class** - Classe centralizada de configuração
- **Validação** - Validação de configurações na inicialização
- **.env.example** - Template de configuração

#### Segurança

- **.gitignore** - Proteção de dados sensíveis
- **Sanitização de IDs** - Remoção de IDs hardcoded
- **Token Protection** - Token apenas em .env

#### Scripts

- **install.bat** - Instalação automática (Windows)
- **start.bat** - Início rápido do bot

### 📚 Documentação

#### Novos Documentos

- **README.md** - Documentação completa
- **CHANGELOG.md** - Este ficheiro
- **Disclaimers** - Avisos sobre conhecimentos necessários
- **Licença MIT** - Termos de uso claros

#### Guias Removidos

- INSTALL.md (consolidado no README)
- TROUBLESHOOTING.md (consolidado no README)
- MELHORIAS_APLICADAS.md (substituído por CHANGELOG)
- ATUALIZACAO_COMPLETA.md (substituído por CHANGELOG)

### 🐛 Correções

- Corrigido sistema de permissões em comandos de moderação
- Corrigido race conditions em operações de database
- Corrigido memory leaks em operações de música
- Corrigido formatação inconsistente de embeds

### 🗑️ Removido

- Dependência de JSON para dados principais
- IDs hardcoded do servidor
- Documentação redundante
- Código legacy não utilizado

### ⚡ Performance

- **Database** - SQLite muito mais rápido que JSON
- **Async Operations** - Todas operações I/O agora são assíncronas
- **Connection Pooling** - Gestão eficiente de conexões de database
- **Lazy Loading** - Cogs carregados sob demanda

### 📦 Dependências Adicionadas

```
aiosqlite>=0.19.0    # Database assíncrono
psutil>=5.9.0        # Monitoramento de sistema
aiofiles>=23.0.0     # I/O assíncrono de ficheiros
python-dotenv>=1.0.0 # Gestão de .env
```

---

## [1.0.0] - Versão Inicial - 2023

### Características Iniciais

- Sistema básico de economia (JSON)
- Jogos simples (blackjack, slots)
- Player de música básico
- Sistema de XP e níveis
- Comandos de utilidades
- Sistema de tickets básico

---

## Formato

O changelog segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere a [Semantic Versioning](https://semver.org/lang/pt-BR/).

### Tipos de Mudanças

- `✨ Novos Sistemas` - Novas funcionalidades principais
- `🔄 Melhorias` - Melhorias em funcionalidades existentes
- `🐛 Correções` - Correções de bugs
- `🗑️ Removido` - Funcionalidades removidas
- `⚡ Performance` - Melhorias de performance
- `🔧 Infraestrutura` - Mudanças na estrutura do projeto
- `📚 Documentação` - Mudanças na documentação
- `🔒 Segurança` - Correções de segurança

---

**[2.0.0]**: Atual  
**[1.0.0]**: Inicial (legacy)
