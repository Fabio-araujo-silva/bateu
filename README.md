# Bateu! · placar de buraco

Placar de buraco para **2 jogadores** ou **4 (duplas)**, com barras de progresso gigantes
e bonequinhos 3D pulando em volta. Você cadastra a turma, lança os pontos de cada lado
e o app cuida do resto: a barra sobe, os bonecos do time comemoram, a torcida pula e,
quando alguém chega na meta, aparece o **BATEU!** com confete.

É a versão web do placar de terminal que está em `../Buraco` (`buraco.py`).

## Como usar

- **Rodar no PC:** dois cliques em `Bateu.bat`. Ele abre `http://localhost:4650`
  (só PowerShell, nada pra instalar).
- **No ar:** https://bateu-fabio-araujo.vercel.app

## O que faz

- **Jogadores:** nome + boneco (cor da camisa, pele, cabelo e cor do cabelo), com prévia 3D
  girando. A turma fica salva no aparelho.
- **Novo jogo:** 2 ou 4 jogadores, cor de cada lado e meta (1.500, 2.000, 3.000, 5.000 ou outra).
  Os escolhidos aparecem no palco. A última escalação (quem joga, duplas, cores e meta)
  fica lembrada pro próximo jogo. Dá pra digitar um nome novo direto (ganha um boneco sorteado).
- **Placar:** digite os pontos e toque **+** (ou Enter) pra somar, ou **−** pra tirar.
  Aceita `1250`, `1.250` e `-100`. Tem **desfazer** e a lista de lançamentos, onde
  dá pra apagar qualquer um.
- **Animações:** número rolando, barra com mola, confete saindo do topo da barra,
  boneco do time pulando com giro (ou cabisbaixo quando perde ponto), aviso a cada
  1.000 pontos e festa completa ao bater a meta. Sons sintetizados (WebAudio) com botão de mudo.
- **Salva sozinho:** tudo fica no `localStorage` do aparelho. Saiu no meio? Na tela inicial,
  em **Em andamento**, o jogo está do jeito que ficou.
- **Jogos passados:** quem ganhou, duração, gráfico da partida e todos os lançamentos.
  "Jogar de novo" repete as duplas e a meta.
- **Backup:** "Guardar backup" baixa um `.json`; "Abrir backup" junta de volta (não apaga nada).
  Também aceita o `historico_buraco.json` do placar antigo de terminal: os jogos de lá
  aparecem nos jogos passados.

## Visual: Material Design 3

A interface segue o Material Design 3, a partir da documentação do
[material-components/material-web](https://github.com/material-components/material-web)
(Apache-2.0), escrita e revisada pela equipe do Material no Google: `docs/theming/color.md`,
`typography.md`, `shape.md` e os tokens `md-sys-*` de lá.

- **Cores:** esquema escuro gerado com `material-color-utilities` a partir da semente
  `#2E7D5B` (verde de mesa de carteado). As 6 cores de time são "cores customizadas" do
  M3, harmonizadas com a semente (tom 80 no número e na barra, trilho com croma 16 e tom 30).
- **Tipo:** Roboto Flex, escala tipográfica do M3 (display, headline, title, body, label).
- **Componentes:** top app bar, FAB grande, botões filled/tonal/outlined/text, chips de
  filtro, segmented button, campo de texto filled, listas, cartões, diálogo, snackbar e
  folha lateral, todos nas medidas do M3. A barra do placar é o indicador de progresso
  linear do M3 Expressive, em pé e grosso (trilho, vão de 4 dp e ponto de parada na meta).
- **Ícones:** Material Icons (Apache-2.0) como SVG embutido (`web/js/icones.js`).
- **Bonecos 3D:** os mesmos de antes (desenho original), num palco à esquerda (PC) ou
  em cima (celular), com o chão como um degradê sob eles.

## Desempenho (60 fps sem placa de vídeo)

Feito pra rodar liso inclusive no Chrome com aceleração de hardware desligada
(renderização na CPU, "Microsoft Basic Render Driver"). O que foi medido e decidido:

- O fundo e o chão são **CSS** (fundo do `body`). Desenhar fundo em WebGL derrubava de
  60 pra 8 fps nesse modo.
- O canvas 3D é **transparente**, desenha só bonecos, sombras e confete, e ocupa só o
  palco de cada tela (no placar, de um pouco acima das colunas até embaixo): o custo de
  misturar o canvas com a página é proporcional à área dele.
- Os bonecos são **instanciados por tipo de peça** (todas as cabeças numa chamada, todos
  os troncos noutra…): ~17 chamadas de desenho pra cena inteira.
- A resolução do 3D se ajusta sozinha pelo fps, e volta atrás se baixar não ajudou.
- `?fps=1` mostra o medidor; `?modo=leve` força a qualidade mínima.

## Estrutura

```
web/
  index.html, estilo.css (tokens e componentes M3), icone.svg
  js/regras.js    regras puras (somar, desfazer, quem bateu, gráfico) — testadas
  js/armazem.js   localStorage, backup e importação do placar antigo
  js/cena.js      palco 3D (Three.js): bonecos, torcida, confete, câmera
  js/som.js       sons sintetizados
  js/app.js       telas e animações
  js/icones.js    ícones Material em SVG
  vendor/         three.js r187 (minificado) e a fonte Roboto Flex
servidor.ps1      servidor local mínimo (porta 4650)
testes/           node testes/regras.test.mjs · node testes/importar-antigo.test.mjs
```

Os bonecos são um desenho original (chibi de cápsulas e esferas), não reproduzem
personagens de nenhum jogo.
