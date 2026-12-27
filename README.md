# EPA BOTCHI

Bot **privado** de gestão e mini-jogos do servidor da EPA. Feito em **TypeScript** sobre o
[`@constatic/base`](https://constatic-docs.vercel.app) (discord.js 14), com toda a interface em
**Components V2 (containers)** e os emojis próprios da aplicação — a mesma base e o mesmo visual do
PixelTickets, sem licenças, sem painel web e sem nada de venda.

## O que faz

**Gestão do servidor**
- **Tickets** — painéis, categorias, formulários (texto, escolhas, ficheiros), painel da equipa,
  prioridades, respostas rápidas, pedidos de fecho, fecho por inatividade, avaliação, horário de
  atendimento, avisos de tickets parados, blacklist e voz privada por ticket.
- **Transcripts em ficheiro** — ao fechar, a conversa vira um `.html` anexado ao log do fecho.
- **Verificação à entrada** — captcha de figuras, cargo de verificado/não verificado, expulsão de
  quem não se verifica, regra de contas recentes.
- **Moderação** — `/mod` com casos numerados (avisar, castigo, expulsar, banir), castigos
  automáticos por avisos acumulados e registo próprio.
- **Limpeza de mensagens** — `/limpar` com as últimas N (até 1000), desde uma mensagem, um
  intervalo, por tempo ou de um membro (num canal ou em todos), com filtros (bots/pessoas, links,
  convites, imagens, ficheiros, texto, fixadas…). Pré-visualização antes de apagar, mensagens com
  mais de 14 dias uma a uma, e uma cópia HTML (com as imagens) no registo de moderação. No botão
  direito: **Limpar a partir daqui**, **Limpar intervalo** e **Limpar mensagens 24h** (num membro).
- **Revisão de bans (ban appeal)** — quem é banido recebe por DM um link para **adicionar o bot à
  conta** (User Install: o Discord não entrega ao bot os cliques nem os comandos de quem já não
  partilha nenhum servidor com ele) e depois usa o `/apelo` na DM com o bot. A equipa recebe o pedido
  com as respostas, o motivo do ban e o histórico, discute numa thread, vota 👍/👎, faz perguntas e
  aprova (desbane e dá um convite de uso único) ou recusa (com motivo e espera até ao próximo pedido).
  O membro vê tudo no `/apelo` — perguntas, decisão e convite. Requer **User Install** ligado no
  Developer Portal (Installation → Installation Contexts).
- **Trancas e horário de silêncio** — `/trancar canal|servidor` (com duração e aviso no canal) e
  `/destrancar`; ao destrancar, as permissões voltam exatamente ao que eram. O anti-raid pode
  trancar o servidor sozinho, e há horários em que canais fecham ou ficam em slowmode (ex.: 3h–8h).
- **Ficha do membro** — botão direito → Apps → **Ficha do membro** (ou `/mod ficha`): conta, convite,
  atividade, casos, denúncias, apelos, equipa, notas privadas da equipa e um selo de risco, com
  botões para avisar, castigar, limpar 24 h e deixar notas.
- **Denúncias** — qualquer membro denuncia uma mensagem (botão direito → **Reportar mensagem**) com
  motivo, detalhes e capturas. A equipa recebe um cartão com a cópia da mensagem e das imagens, o
  histórico do autor e um menu "Resolver" (apagar, avisar, castigar, expulsar, banir); denúncias da
  mesma mensagem juntam-se e quem denunciou é avisado.
- **Proteção** — filtro de palavras (acentos, maiúsculas e "l33t" não escapam), links de conteúdo
  adulto, anti-raid (pausa os convites ou expulsa a vaga) e slowmode automático.
- **Anti-spam**, **logs do servidor**, **log de entradas/saídas** com convites, **boas-vindas e
  despedidas** com texto próprio, DM e cargos automáticos.
- **Anúncios agendados** (`/anuncio`) — a uma hora certa ou daqui a X minutos, com repetição.
- **Modmail**, **sugestões**, **sorteios**, **starboard**, **auto-cargos**, **cargos temporários**,
  **salas de voz temporárias**, **canais de estatísticas**, **alertas sociais** e **publicação automática**.

**Comunidade**
- **Níveis e XP** por mensagens e por tempo em voz, cargos de recompensa e multiplicadores.
- **Economia (EPA Coins)** — diário com sequência, trabalho, transferências, trocas, loja de cargos,
  cargo pessoal (nome e cor), eventos (happy hour, super sorte, chuva de ouro, diário especial) e extrato.
- **Mini-jogos** (`/jogos`) — galo, 4 em linha, PPT, forca, quiz, termo, blackjack, minas e apostas
  rápidas, com estatísticas e rankings. As apostas ficam guardadas enquanto o jogo dura: se o bot
  reiniciar a meio, voltam para as carteiras e a mensagem do jogo diz que foi interrompido.
- **Ship** (`/ship`, ou botão direito → Apps → **Ship comigo**) — compatibilidade do casal com
  imagem, análise, **tempo juntos em voz e no chat**, votação do servidor e botões para pedir
  amizade ou casamento. Sem ninguém escolhido, o bot encontra o teu par do dia. `/casais` tem o
  ranking dos casais mais aprovados, o **casal do dia** (publicado à meia-noite num canal à escolha)
  e a opção de não ser shippado. A administração pode forçar a percentagem até à meia-noite.
- **Social** — perfil com bio/cor/aniversário, conquistas, amigos, casamentos com anéis e
  "mesversários", reputação, atividade diária em gráfico, sequências e rankings.
- **Utilidades** — lembretes, notas pessoais, AFK, timestamps, emojis em grande, sondagens.
- **Música** — YouTube, SoundCloud e links do Spotify; fila, pausa, repetir, baralhar, votar para
  pular, letras e playlists pessoais.
- **Adivinha a música** (`/musica quiz`) — 30 s de cada música na voz (amostras do Deezer), 13
  categorias (Top Portugal, anos 80 a 2010, rock, rap, anime, videojogos, Disney…) ou um artista;
  palpites no chat com erros de escrita tolerados, dicas, revelação com a capa e moedas no fim.
- **Procurar grupo** (`/grupo`) — cartão com vagas, entrar/sair, lista de espera, menção ao cargo do
  jogo, sala de voz quando enche, lembrete à hora marcada e expiração automática.
- **Equipas** (`/equipa`) — nome, tag, cor, cargo e canais próprios, oficiais, convites, banco de
  moedas e a **guerra semanal**: o XP dos membros soma pontos e à segunda a vencedora ganha moedas.
- **Previsões** (`/previsao`) — apostas de EPA Coins no resultado de qualquer coisa (estilo Twitch),
  com percentagens e multiplicadores em direto; quem acerta divide o bolo.
- **Contagem** — canal onde se conta à vez, com contas (6*7), recordes, vidas compradas com moedas,
  prémios, marcos e cargo da vergonha para quem estraga.
- **Confissões anónimas** (`/confissao`) — texto e imagem, revisão opcional da equipa sem saber quem
  escreveu, respostas anónimas num fio e bloqueio de autores sem os revelar.
- **Jogos grátis** — Epic Games, Steam, GOG, Prime Gaming e mais, anunciados quando ficam grátis,
  com resumo da Epic à quinta e `/jogosgratis`.
- **EPA Wrapped** (`/wrapped`) — retrospetiva em imagem de cada membro (mensagens, voz, XP, dias
  seguidos, favoritos, com quem mais fala, parceiro de voz, persona) e do servidor, todos os meses.

## Requisitos

- Node.js **24+** (o Docker usa o Node 26 LTS).
- PostgreSQL (Railway, Neon, Supabase ou o do `docker-compose.yml`).
- No [Discord Developer Portal](https://discord.com/developers/applications) → **Bot**, ligar os
  *Privileged Gateway Intents*: **Server Members Intent** e **Message Content Intent**.
- Convidar o bot com `bot` + `applications.commands`. Sendo privado, o mais simples é dar-lhe
  **Administrador**: `https://discord.com/oauth2/authorize?client_id=<APP_ID>&scope=bot+applications.commands&permissions=8`.
  O cargo do bot deve ficar **acima** dos cargos que ele vai dar (loja, níveis, verificação).

## Configuração

1. `cp .env.example .env` e preencher (`BOT_TOKEN`, `DATABASE_URL`, `GUILD_ID`, `OWNER_IDS`…).
2. `npm install`
3. `npm run dev` (desenvolvimento) ou `npm run build && npm start`.
4. No Discord, `/config` → configurar cada sistema (tudo começa do zero; a economia e os jogos vêm
   ligados com valores por omissão, o resto liga-se lá).

Os comandos são registados **só** nos servidores do `.env` (`GUILD_ID` + `EXTRA_GUILD_IDS`), na
hora. Noutros servidores o bot fica inativo.

### Vindo do bot antigo (Python, v2.x)

No primeiro arranque contra a mesma base de dados, as tabelas antigas são **movidas** (não
apagadas) para o esquema `epa_legacy`, e o progresso dos membros é importado: **XP e mensagens,
tempo em voz, EPA Coins, reputação e estatísticas dos jogos**. As configurações antigas não passam —
configura-se tudo de novo em `/config`. **Desliga o bot antigo antes** de ligar este.

O nível é recalculado com a curva nova (5N² + 50N + 100 XP por nível), por isso pode não bater
certo com o nível que aparecia no bot antigo — o XP total é o mesmo.

## Deploy

**Railway** (o deploy atual): cada push para o `main` no GitHub faz a Railway reconstruir e
reiniciar o bot. O [railway.json](railway.json) manda usar o [Dockerfile](Dockerfile) (compila o
TypeScript lá dentro) e arrancar com `node build/index.js`. As variáveis vêm do painel da Railway;
os nomes do bot antigo (`DISCORD_TOKEN`, `SQL_DATABASE_URL`, `SERVER_ID`, `SERVER_TESTES`) continuam a
ser aceites, por isso não é preciso mudar nada lá.

**CI**: o GitHub Actions ([ci.yml](.github/workflows/ci.yml)) corre tipos, lint, testes e build em
cada push. Ligando **Wait for CI** nas definições do serviço na Railway, um push com erros nunca
chega ao bot.

**Erros**: com `WEBHOOK_LOGS_URL` (o webhook de um canal privado da staff), cada erro do bot aparece
lá — o mesmo erro no máximo uma vez a cada 10 minutos, até 5 por minuto, sem segredos.

**Reinícios**: ao receber o SIGTERM o bot devolve as apostas dos jogos a meio antes de sair; se o
processo for morto antes disso, devolve-as no arranque seguinte.

**Música**: a imagem Docker instala o `ffmpeg` e o `yt-dlp` (sempre o mais recente a cada build).
Fora do Docker, aponta `YTDLP_PATH` e `FFMPEG_PATH` para eles. Se o YouTube recusar o servidor
("Sign in to confirm you're not a bot"), a pesquisa passa para o SoundCloud; para o YouTube voltar a
funcionar, põe cookies de uma conta em `YTDLP_COOKIES_B64` (ficheiro cookies.txt em base64).

**Docker** local (bot + PostgreSQL): `npm run docker:up` · logs: `npm run docker:logs`.

**Discloud** (alternativa): `npm run build` e depois "Commit app". Sobem o `build/`, o `assets/`, o
`.env`, `package.json`, `package-lock.json` e `constants.json` — ver [.discloudignore](.discloudignore).

Os ícones de `assets/emojis/` são enviados como **emojis da aplicação** no primeiro arranque
(todos, ~240) e reutilizados depois.

### Base de dados de reserva

Com `DATABASE_URL_BACKUP`, o bot trabalha em `DATABASE_URL` (a principal) e copia-a inteira para a
reserva: 2 minutos depois de arrancar e a seguir de hora a hora (mais espaçado se a base for grande,
para não passar de ~2 GB de tráfego por mês).

- **A principal falha** (quota esgotada, em baixo): o bot reinicia e arranca na reserva. Perde-se, no
  máximo, o que aconteceu desde a última cópia. Se não for por quota, insiste primeiro ~2 minutos.
- **A principal volta**: verifica a cada 10 minutos, reinicia, copia de volta o que se fez na reserva e
  continua na principal.
- **Nenhuma serve**: espera e tenta de minuto a minuto (só aparece nos logs da Railway). Nunca arranca numa base vazia se a outra, que
  pode ter os dados, não responder.
- Nunca escreve por cima de dados que não sejam uma cópia da base em uso; nesse caso avisa nos logs (e
  no `WEBHOOK_LOGS_URL`).

**Qual pôr como principal**: a que não tem limite de horas. O bot consulta a base de dados o dia todo e
o plano grátis da Neon (100 CU-h por mês) só dá para ~17 dias assim; como reserva, a Neon só acorda para
receber as cópias. Na Railway:

1. No projeto do bot, **+ New** → **Database** → **PostgreSQL**.
2. Nas variáveis do bot, pôr **as duas ao mesmo tempo** e só depois fazer deploy:
   `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (o endereço interno, `….railway.internal`) e
   `DATABASE_URL_BACKUP` = o endereço da Neon.

A base nova está vazia e a Neon tem os dados, por isso o primeiro arranque copia-os para a Railway.
O esquema `epa_legacy` (arquivo do bot Python) não é copiado e fica na Neon.

Numa base da Supabase, desligar a *Data API* do projeto: as tabelas do bot não têm RLS.

## Scripts

| Script | O quê |
| --- | --- |
| `npm run dev` / `npm run watch` | correr com tsx (com/sem recarregar) |
| `npm run build` | compilar para `build/` (tsup) |
| `npm start` | correr o build |
| `npm run check` | verificação de tipos |
| `npm run lint` | oxlint |
| `npm test` | testes (vitest) |

## Estrutura

```text
src/
├── discord/          # comandos, responders e eventos (convenções do constatic)
├── modules/          # lógica por sistema: tickets, games, economy, moderation, levels, …
├── repositories/     # acesso à base de dados
├── database/         # pool, TLS e esquema (migrations.ts)
├── lib/              # containers CV2, emojis, i18n (t()), logs, …
└── services/         # emojis da aplicação, auditoria
assets/emojis/        # ícones enviados como emojis da aplicação
tests/                # vitest
```

## Licença

MIT — ver [LICENSE](LICENSE).
