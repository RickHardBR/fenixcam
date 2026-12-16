# Histórico de Alterações — Remote Cam

## 2026-12-16 — Transmissão de Tela(s) do PC, Webcam & Áudio estilo Discord

### Resumo do que foi feito
- **Novo estúdio de fontes múltiplas (`js/screen.js`):** implementado `RC.createScreenStudio()` e `computeLayoutRects()` suportando até 4 fontes simultâneas combinando telas/janelas/abas (`getDisplayMedia`) e webcam USB (`getUserMedia`), com compositor em canvas nos layouts **Tela única**, **PiP** (principal + miniatura no canto), **Lado a lado** e **Grade 2x2**, perfis **Texto nítido (1080p 30fps)** e **Fluido (720p 60fps)**, além de mixer Web Audio (`AudioContext`) combinando áudio do sistema/aba + microfone com botão de mutar.
- **Player e Live P2P (`js/player.js`, `js/share.js`):** adicionado modo `local-stream` no player (sem watchdog falso de tela estática e preview mutado no Host) e `replaceHostStream()` em `share.js` para trocar telas/webcam ou ativar microfone ao vivo via WebRTC `replaceTrack`/`addStream` sem derrubar os espectadores conectados.
- **Interface, Áudio do Espectador e Traduções (`index.html`, `css/style.css`, `js/app.js`, `js/i18n.js`):** adicionados painel de transmissão de telas/webcam na aba Transmitir, botão rápido 🖥️ na barra, botão **🖥️ Transmitir Tela do PC** no aviso HTTPS, controle de som 🔇/🔊 com pulso visual para o espectador (mantendo zoom/pan), mesclagem de track de áudio recebida em `srcObject` e 26 novas chaves traduzidas nos 10 idiomas.
- **Documentação, build e testes (`README.md`, `tests/core.test.mjs`, `FenixCam.html`):** documentado o Passo 6 (compartilhamento de telas/webcam/áudio), adicionados testes unitários de `computeLayoutRects` e recompilado `FenixCam.html`.
- **Status dos testes/build:** `node scripts/build-standalone.mjs` gerou `FenixCam.html` (338.6 KB) sem erros; verificação `vm.Script` aprovada em todos os `js/*.js` e nos 11 scripts inline do `FenixCam.html`; `node --test tests/core.test.mjs` concluído com **14/14 testes aprovados** (`0` falhas).

### Arquivos impactados
- `js/screen.js`, `js/player.js`, `js/share.js`, `js/app.js`, `js/i18n.js`, `index.html`, `css/style.css`, `README.md`, `tests/core.test.mjs`, `FenixCam.html`, `historico.md`

---

## 2026-12-16 — Contador de visitas no site HTTPS e badges no GitHub

### Resumo do que foi feito
- **Contador no rodapé HTTPS (`index.html`, `css/style.css`, `js/app.js`):** adicionado badge gratuito do Hits.sh (`https://hits.sh/fenixcam.vercel.app.svg`) visível apenas quando aberto via HTTPS (e oculto no modo OBS / `file://`), contabilizando e exibindo as visitas de `fenixcam.vercel.app`.
- **Badges no repositório (`README.md`):** adicionados no topo os links clicáveis com contagem de visitas do repositório GitHub e painel/estatísticas de visitas de `fenixcam.vercel.app`.
- **Status dos testes/build:** `node scripts/build-standalone.mjs` gerou `FenixCam.html` (299.9 KB) sem erros; verificação `vm.Script` aprovada em todos os `js/*.js` e nos 10 scripts inline do `FenixCam.html`; `node --test tests/core.test.mjs` concluído com **13/13 testes aprovados** (`0` falhas).

### Arquivos impactados
- `index.html`, `css/style.css`, `js/app.js`, `README.md`, `FenixCam.html`, `historico.md`

---

## 2026-12-16 — Ajuste de texto da legenda da URL pública nos 10 idiomas

### Resumo do que foi feito
- **Legenda e rótulo (`js/i18n.js`):** removido o texto enganoso *"Deixe vazio..."* e o *"(opcional)"* de `share.viewerUrl` / `share.viewerUrlHint` em todos os 10 idiomas, deixando explícito que `fenixcam.vercel.app` já vem pronto para uso e só deve ser alterado caso o usuário hospede uma página HTTPS própria.
- **Build e testes (`FenixCam.html`):** `node scripts/build-standalone.mjs` gerou `FenixCam.html` (299.1 KB) sem erros; verificação `vm.Script` aprovada em todos os `js/*.js` e nos 10 scripts inline; `node --test tests/core.test.mjs` concluído com **13/13 testes aprovados** (`0` falhas).

### Arquivos impactados
- `js/i18n.js`, `FenixCam.html`, `historico.md`

---

## 2026-12-16 — URL pública HTTPS padrão (`https://fenixcam.vercel.app/`)

### Resumo do que foi feito
- **URL pública padrão (`index.html`, `js/app.js`):** definido `https://fenixcam.vercel.app/` como `DEFAULT_PUBLIC_VIEWER_URL` (mantendo o campo `#shareViewerUrl` editável) quando o app é aberto localmente via `file://` (`FenixCam.html`), permitindo gerar links e QR Codes de **Transmitir ao Vivo** e **Pareamento Admin (`?vault=...`)** instantaneamente sem que o usuário precise hospedar uma página própria.
- **Documentação, build e testes (`README.md`, `FenixCam.html`, `tests/core.test.mjs`):** atualizado o tutorial com o link direto para baixar o `FenixCam.html` e explicação do padrão automático; recompilado `FenixCam.html` e adicionado assert no teste standalone.
- **Status dos testes/build:** `node scripts/build-standalone.mjs` gerou `FenixCam.html` (298.4 KB) sem erros; verificação `vm.Script` aprovada em todos os `js/*.js` e nos 10 scripts inline do `FenixCam.html`; `node --test tests/core.test.mjs` concluído com **13/13 testes aprovados** (`0` falhas).

### Arquivos impactados
- `index.html`, `js/app.js`, `README.md`, `FenixCam.html`, `tests/core.test.mjs`, `historico.md`

---

## 2026-12-16 — Conta Admin própria com pareamento QR/Link, botão ⚙️ no topo e remoção de dados chumbados

### Resumo do que foi feito
- **Botão ⚙️ no cabeçalho (`index.html`, `tests/core.test.mjs`):** movido o botão `configBtn` da barra inferior do player para o topo (`.header-actions`), posicionado exatamente entre o indicador Conectado/Desconectado (`connectionStatus`) e o seletor de impressoras (`profileSelect`).
- **Remoção total de credenciais e apelidos chumbados (`js/vault.js`, `js/auth.js`, `js/app.js`):** zerado `RC.VAULT = null` em `js/vault.js`, removida qualquer fallback padrão de apelido (`'Admin'`/`'Host'`) e garantido que o campo IP em novo perfil inicia em branco (`host: ''`), ocultando o seletor de perfis quando ainda não houver impressoras cadastradas.
- **Cadastro local de Admin + Pareamento PC ↔ Celular (`js/auth.js`, `index.html`, `js/app.js`, `js/i18n.js`):**
  - Ao clicar em **🔑 Admin** sem cofre salvo, abre o fluxo de **Criar conta Admin** (nome/apelido + usuário + senha + confirmação), salvando o cofre criptografado em `localStorage` (`rc.adminVault`).
  - Adicionados `encodeVaultToken` / `decodeVaultToken` em `js/auth.js` e UI de pareamento (**📱 Parear celular (QR / Link)** + importação manual ou automática via `?vault=...` com limpeza imediata da URL) em todos os 10 idiomas.
  - Exigido apelido digitado (`>= 2` caracteres) também no Host ao iniciar **Transmitir ao Vivo**.
- **Documentação, build e testes (`README.md`, `FenixCam.html`, `tests/core.test.mjs`):** `README.md` atualizado com instruções do botão ⚙️ no topo e criação/pareamento da conta Admin própria; recompilado `FenixCam.html` e adicionados testes validando ausência de credenciais/`"RickHard"` e posição do `configBtn`.
- **Status dos testes/build:** `node scripts/build-standalone.mjs` gerou `FenixCam.html` (298.5 KB) sem erros; verificação `vm.Script` aprovada em todos os `js/*.js` e nos 10 scripts inline do `FenixCam.html`; `node --test tests/core.test.mjs` concluído com **13/13 testes aprovados** (`0` falhas).

### Arquivos impactados
- `index.html`, `js/vault.js`, `js/auth.js`, `js/i18n.js`, `js/app.js`, `README.md`, `FenixCam.html`, `tests/core.test.mjs`, `historico.md`

---

## 2026-12-16 — Suporte a câmeras MJPEG (Creality/Klipper/OctoPrint), presets e tutorial completo

### Resumo do que foi feito
- **Presets e seletor de formato (`index.html`, `js/app.js`, `js/utils.js`, `js/i18n.js`):** adicionados presets rápidos de impressoras (Anycubic Kobra, Creality K1/K1C/K1 Max/V3, Klipper/Mainsail/Fluidd, OctoPrint e ESP32-CAM), seletor explícito de formato (`auto`, `flv`, `mpegts`, `mjpeg`) com `detectStreamFormat()` e traduções nos 10 idiomas.
- **Reprodução nativa MJPEG + tratamento CORS (`js/player.js`, `css/style.css`):** suporte completo a streams MJPEG via `<img>` com tentativa inicial CORS e fallback automático para `no-cors` quando o servidor da câmera não envia cabeçalhos CORS.
- **WebGL, Captura, Monitor e P2P compatíveis com MJPEG (`js/render.js`, `js/capture.js`, `js/monitor.js`, `js/share.js`):** renderização WebGL (e fallback CSS seguro caso a câmera MJPEG não forneça CORS), captura PNG, gravação WebM, timelapse, detecção de parada e live P2P via canvas (`captureStream`) com aviso amigável (`toast.mjpegNoCors`) quando o navegador bloqueia captura sem CORS.
- **Documentação e build portátil (`README.md`, `FenixCam.html`, `tests/core.test.mjs`):** `README.md` reescrito como tutorial completo passo a passo (compatibilidade, arquivo único `FenixCam.html`, Modo Host, melhoria de imagem, live P2P, Admin remoto, OBS, `go2rtc` + Cloudflare Tunnel, solução de problemas e Roadmap com compartilhamento de tela via `getDisplayMedia`); novos testes para formatos e recompilação do `FenixCam.html`.
- **Status dos testes/build:** `node scripts/build-standalone.mjs` gerou `FenixCam.html` (273.4 KB) sem erros; verificação `vm.Script` aprovada em todos os `js/*.js` e nos 10 scripts inline do `FenixCam.html`; `node --test tests/core.test.mjs` concluído com **13/13 testes aprovados** (`0` falhas).

### Arquivos impactados
- `index.html`, `css/style.css`, `js/utils.js`, `js/i18n.js`, `js/player.js`, `js/render.js`, `js/capture.js`, `js/monitor.js`, `js/share.js`, `js/app.js`, `tests/core.test.mjs`, `README.md`, `FenixCam.html`, `historico.md`

---

## 2026-12-16 — Versão portátil em arquivo único (`FenixCam.html`) e botão de download

### Resumo do que foi feito
- **Build standalone (`scripts/build-standalone.mjs`, `FenixCam.html`):** criado script em Node puro que embute `css/style.css`, `icons/icon.svg` (em Data URI) e todos os scripts `js/*.js` em um único arquivo portátil `FenixCam.html` para abrir direto com dois cliques sem baixar o repositório inteiro.
- **Botão de download em HTTPS (`index.html`, `css/style.css`, `js/app.js`, `js/i18n.js`):** exibido botão **⬇ App Local** no cabeçalho e na tela de aviso de Mixed Content quando acessado via HTTPS, permitindo baixar o `FenixCam.html` em 1 clique.
- **Notificação portátil (`js/monitor.js`):** ícone de notificação obtido dinamicamente do `<link rel="icon">` para funcionar também dentro do arquivo único.
- **Testes e documentação (`tests/core.test.mjs`, `README.md`):** adicionado teste validando a autossuficiência do `FenixCam.html` e atualizado o guia de uso.

### Arquivos impactados
- `scripts/build-standalone.mjs`, `FenixCam.html`, `index.html`, `css/style.css`, `js/monitor.js`, `js/app.js`, `js/i18n.js`, `tests/core.test.mjs`, `README.md`, `historico.md`

---

## 2026-12-16 — Auditoria geral: estabilidade, performance e correção de 12 falhas

### Resumo do que foi feito
- **Admin remoto via Beacon (`js/share.js`, `js/app.js`):** o Host agora publica um beacon criptografado com a chave HMAC do cofre quando entra ao vivo, permitindo que o celular Admin descubra a sala real (`~pubkey`) e senha da sessão com 1 clique em **Conectar à minha câmera**. Também adicionada substituição automática de track (`replaceTrack`) se a câmera do Host reconectar durante a live.
- **Reconexão e ciclo de vida (`js/player.js`):** `fail()` destrói imediatamente o player anterior antes de agendar reconexão (evitando empilhamento de backoff), `clearTimers()` limpa também `bufferTimer`, e adicionado `destroy()` limpo.
- **WebGL e interação (`js/render.js`):** `renderLoop` só envia textura à GPU quando há novo frame ou alteração de filtro (pulando quando a aba está oculta), adicionada recuperação de `webglcontextlost`/`webglcontextrestored`, método `ensureCanvasReady()` para o primeiro frame da live com filtros, proteção `try/catch` em `setPointerCapture` e bloqueio de zoom/duplo clique sobre overlays e botões.
- **Captura e memória (`js/capture.js`):** limite de segurança de 3.600 frames no timelapse (`timelapseLimit`), bloqueio de reentrada durante exportação WebM e parada garantida de tracks de `captureStream` em gravação e timelapse.
- **Monitoramento e utilitários (`js/monitor.js`, `js/utils.js`, `js/auth.js`):** loop do monitor só processa quando ativo ou com a aba visível, buffers reutilizáveis sem alocações por segundo, sincronização de estado do Wake Lock, `copyText` com fallback seguro, e expiração por tempo no `createRateLimiter` e no `Map` de nonces HMAC.
- **UX e proteção de erros (`js/app.js`, `js/i18n.js`):** validação de URL pública no compartilhamento, bloqueio de atalhos com modais abertos, proteção contra cliques repetidos no login Admin, encerramento do vídeo quando expulso (`banned`), proteção em `playBtn` para espectadores e novas mensagens traduzidas nos 10 idiomas.

### Arquivos impactados
- `js/utils.js`, `js/auth.js`, `js/player.js`, `js/render.js`, `js/capture.js`, `js/monitor.js`, `js/share.js`, `js/i18n.js`, `js/app.js`, `tests/core.test.mjs`, `historico.md`

---

## 2026-12-16 — Mensagens próprias alinhadas à direita como "Você:"

### Resumo do que foi feito
- **Chat (`css/style.css`, `js/app.js`, `js/i18n.js`):** mensagens enviadas pelo próprio usuário agora aparecem alinhadas à direita em balão laranja com o rótulo `"Você:"` (traduzido nos 10 idiomas), enquanto mensagens recebidas ficam à esquerda.

### Arquivos impactados
- `css/style.css`, `js/app.js`, `js/i18n.js`, `historico.md`

---

## 2026-12-16 — Blindagem completa do modal de entrada do espectador

### Resumo do que foi feito
- **Validação e bloqueio (`js/app.js`, `js/i18n.js`):**
  - Impedido fechar o modal de entrada com `Esc` ou clique fora enquanto o espectador não validar os dados.
  - Exigido apelido válido (mín. 2 caracteres) e senha obrigatória quando protegida, exibindo mensagens de erro direto dentro do modal.
  - Adicionado timeout de 12s ao tentar conectar na sala: se o stream não chegar (senha errada silenciosa ou sala inativa), desconecta e reabre o modal com aviso claro.

### Arquivos impactados
- `js/app.js`, `js/i18n.js`, `historico.md`

---

## 2026-12-16 — Exibir sempre Nome + Senha juntos na entrada da sala

### Resumo do que foi feito
- **Modal de entrada (`index.html`, `js/app.js`):** o campo de senha da sala agora é exibido sempre junto com o campo de nome/apelido (sendo obrigatório quando `&pw=1` ou após erro de senha, e opcional se a sala não tiver senha).

### Arquivos impactados
- `index.html`, `js/app.js`, `historico.md`

---

## 2026-12-16 — Correção definitiva de apelidos entre Host e espectadores

### Resumo do que foi feito
- **Causa (`js/share.js`):** no Trystero, `makeUserState('nick', { name: myNickName })` usava `initialValue` local como fallback em `get(userId)` enquanto o estado remoto não chegava, fazendo o Host ler seu próprio apelido para espectadores recém-conectados; além disso, `initialValue` não é propagado sem `.set()`.
- **Correção (`js/share.js`):** inicializado `makeUserState('nick', { name: '' })`, chamado `nickState.set({ name: myNickName })` explicitamente e adicionado canal direto `helloAction` (`peerNicks` Map) enviado no `onUserJoin`.

### Arquivos impactados
- `js/share.js`, `historico.md`

---

## 2026-12-16 — Identidade única para espectadores e nome no payload do chat

### Resumo do que foi feito
- **Chat e presença (`js/share.js`):** configurada `identity: 'none'` para espectadores (evitando colisão de `userId` ao testar em múltiplas abas/dispositivos) e incluído o `name` sanitizado diretamente no payload das mensagens de chat, garantindo que o Host e todos os participantes vejam exatamente o nome digitado.

### Arquivos impactados
- `js/share.js`, `historico.md`

---

## 2026-12-16 — Solicitar apelido ao entrar na sala e exibir ao lado do Chat

### Resumo do que foi feito
- **Entrada do espectador (`index.html`, `js/app.js`, `js/i18n.js`):** o modal de entrada agora sempre solicita o nome/apelido do espectador (além da senha quando protegida), oculta o campo de apelido redundante no rodapé do chat para espectadores e exibe a pílula com o nome do usuário ao lado da aba **Chat**.
- **Anúncio de entrada (`js/share.js`):** aguarda brevemente a sincronização do `nickState` antes de exibir `"{nome} entrou na sala"`, garantindo que o apelido digitado apareça corretamente no aviso.

### Arquivos impactados
- `index.html`, `css/style.css`, `js/i18n.js`, `js/share.js`, `js/app.js`, `historico.md`

---

## 2026-12-16 — Envio de marca d'água e overlays via DataChannel direto (overlayAction)

### Resumo do que foi feito
- **Correção (`js/share.js`, `js/app.js`):** separado o envio de dados leves (`watermark`, `clock`, `rotation`, `flipH`, `flipV`) no `roomMeta` e movido o envio da imagem da marca d'água (`watermarkImg`) para canal direto P2P (`overlayAction`) ao entrar na sala (`onUserJoin`) e em atualizações, evitando bloqueio por tamanho nos relays Nostr.

### Arquivos impactados
- `js/share.js`, `js/app.js`, `historico.md`

---

## 2026-12-16 — Evitar tentativa HTTP automática em página HTTPS

### Resumo do que foi feito
- **Inicialização (`js/app.js`):** quando aberto em HTTPS (Vercel / GitHub Pages) sem `?room=` e com perfil local HTTP/WS salvo, evita disparar tentativa automática bloqueada por Mixed Content e exibe imediatamente a opção `🔑 Entrar como Admin (P2P)`.

### Arquivos impactados
- `js/app.js`, `historico.md`

---

## 2026-12-16 — Sincronização de marca d'água, relógio e rotação com espectadores

### Resumo do que foi feito
- **Sincronização P2P (`js/share.js`, `js/app.js`):** o estado `roomMeta` (limite ampliado para 64 KB) agora sincroniza marca d'água (texto + imagem WebP/PNG compactada até 140px), relógio e rotação/espelhamento do Host para todos os espectadores em tempo real (inclusive quem entra depois).

### Arquivos impactados
- `js/share.js`, `js/app.js`, `historico.md`

---

## 2026-12-16 — Correção do Picture-in-Picture e rotação 90°/270°

### Resumo do que foi feito
- **Picture-in-Picture (`index.html`):** removido o atributo booleano `disablepictureinpicture="false"` do `<video>`, que impedia `requestPictureInPicture()` no navegador.
- **Rotação 90°/270° (`css/style.css`, `js/render.js`):** corrigida a largura de `.stage.rot-portrait` (que colapsava para 0px em flex column) para `width: min(100%, calc(75vh * 9 / 16))` e aplicada compensação de escala `h / w` no `.viewport` para preencher o quadro retrato corretamente.

### Arquivos impactados
- `index.html`, `css/style.css`, `js/render.js`, `historico.md`

---

## 2026-12-16 — Ocultar abas Imagem e Monitor para espectadores

### Resumo do que foi feito
- **UI (`index.html`):** adicionada a classe `host-only` às abas e painéis de **Imagem** e **Monitor**, deixando para os espectadores apenas o **Chat** (e **Admin** caso o administrador faça login remoto).

### Arquivos impactados
- `index.html`, `historico.md`

---

## 2026-12-16 — Marca d'água com envio de imagem além de texto

### Resumo do que foi feito
- **Marca d'água (`index.html`, `css/style.css`, `js/app.js`, `js/i18n.js`):** adicionado botão 🖼️ para enviar imagem (redimensionada automaticamente para PNG até 240px e salva no perfil em `localStorage`) e botão ✕ para remover, podendo combinar imagem e texto juntos no canto do vídeo.

### Arquivos impactados
- `index.html`, `css/style.css`, `js/app.js`, `js/i18n.js`, `historico.md`

---

## 2026-12-16 — Apelido obrigatório no chat e ajuste de watchdog WebRTC

### Resumo do que foi feito
- **Chat (`js/app.js`, `js/i18n.js`):** agora é obrigatório informar um apelido antes de enviar mensagens no chat (destaca e foca o campo com aviso nos 10 idiomas e atualiza o apelido imediatamente).
- **Watchdog WebRTC (`js/player.js`):** aumentado o limiar de congelamento no modo espectador (`mode === 'stream'`) para 20s e garantida a saída automática do estado `frozen` assim que novos frames chegam.

### Arquivos impactados
- `js/app.js`, `js/i18n.js`, `js/player.js`, `historico.md`

---

## 2026-12-16 — Modal de senha da sala para espectadores

### Resumo do que foi feito
- **Correção (`index.html`, `js/app.js`, `js/i18n.js`):** adicionado o modal `#roomPassModal` para solicitar a senha da sala ao espectador quando o link possuir `&pw=1` ou quando ocorrer `decrypt-failed` (evitando tentativa automática sem senha).

### Arquivos impactados
- `index.html`, `js/app.js`, `js/i18n.js`, `historico.md`

---

## 2026-12-16 — Atalho Admin P2P no aviso de Mixed Content

### Resumo do que foi feito
- **UI (`index.html`, `js/app.js`, `js/i18n.js`):** adicionado botão `🔑 Entrar como Admin (P2P)` diretamente no aviso de bloqueio Mixed Content quando a página é aberta via HTTPS (Vercel / GitHub Pages), facilitando a conexão como Admin remoto.

### Arquivos impactados
- `index.html`, `js/app.js`, `js/i18n.js`, `historico.md`

---

## 2026-12-16 — Modo Admin com cofre AES-256-GCM e controle remoto HMAC

### Resumo do que foi feito
- **Criptografia (`js/auth.js`, `js/vault.js`):** implementado cofre criptografado com PBKDF2-SHA256 (310.000 iterações) e AES-256-GCM, além de assinatura/verificação HMAC-SHA256 com proteção anti-replay para comandos remotos. Gerado `js/vault.js` sem credenciais em texto claro.
- **Comandos remotos P2P (`js/share.js`):** adicionado canal autenticado `cmd` para o Admin remoto (celular) controlar o PC Host.
- **Interface Admin (`index.html`, `css/style.css`, `js/i18n.js`, `js/app.js`):** botão `🔑 Admin`, modal de login, aba `🛡️ Admin` com conexão direta à sala privada, controles remotos e gerador de novo `vault.js`.
- **Testes e docs (`tests/core.test.mjs`, `README.md`):** adicionados testes de criptografia, erro de senha, assinatura HMAC e bloqueio de replay.

### Arquivos impactados
- `js/auth.js`, `js/vault.js`, `js/share.js`, `js/app.js`, `js/i18n.js`, `index.html`, `css/style.css`, `tests/core.test.mjs`, `README.md`, `historico.md`

---

## 2026-12-16 — Alinhamento das abas em linha única

### Resumo do que foi feito
- **UI (`css/style.css`):** ajustado `.tabs` e `.tab` com `inline-flex`, `white-space: nowrap` e alinhamento centralizado para manter ícones e textos sempre em uma única linha.

### Arquivos impactados
- `css/style.css`, `historico.md`

---

## 2026-12-16 — Botão Parar conexão e remoção de erro de manifest em file://

### Resumo do que foi feito
- **Botão Parar (`index.html`, `js/app.js`, `js/i18n.js`):** adicionado botão `⏹` na barra de controles e botão **Parar** no overlay de conexão/erro, chamando `player.stop()` para encerrar imediatamente tentativas de conexão/reconexão com a câmera. Clicar em `▶` ou `Reconectar` reinicia o stream.
- **Manifest PWA (`index.html`, `js/app.js`):** o `<link rel="manifest">` agora é injetado dinamicamente apenas fora de `file://`, eliminando o erro de CORS no console quando aberto localmente.

### Arquivos impactados
- `index.html`, `js/app.js`, `js/i18n.js`, `historico.md`

---

## 2026-12-16 — Identidade visual Fenix Cam (logo Fênix com hotend)

### Resumo do que foi feito
- **Identidade visual:** aplicação renomeada para **Fenix Cam** (`index.html`, `Remote-cam.html`, `manifest.webmanifest`, `README.md`, rodapé em 10 idiomas no `js/i18n.js`, notificações no `js/app.js` e nomes de arquivos exportados em `js/capture.js`).
- **Logo:** aplicada a logo da fênix em camadas saindo do hotend (de `J:\RickHardBR\Fenix3D`) no cabeçalho (`index.html` + `css/style.css`) e como ícone/favicon PWA (`icons/icon.svg`).

### Arquivos impactados
- `index.html`, `Remote-cam.html`, `css/style.css`, `icons/icon.svg`, `manifest.webmanifest`, `js/i18n.js`, `js/capture.js`, `js/app.js`, `README.md`, `historico.md`

---

## 2026-12-16 — Preparação e publicação no GitHub (`fenixcam`)

### Resumo do que foi feito
- Criado `.gitignore` ignorando `.vscode/`, arquivos temporários e cópia local (`Remote-cam - Copia.html`).
- Inicializado repositório Git independente em `j:\RickHardBR\cameraanycubic` na branch `main` apontando para `https://github.com/RickHardBR/fenixcam.git`.

### Arquivos impactados
- `.gitignore`, `historico.md`

---

## 2026-12-15 — Logs detalhados de stream e ajuste de timeout/WebGL

### Resumo do que foi feito
- **Timeout inteligente (`js/player.js`):** o timer de 15s agora só aborta se nenhum byte tiver chegado (`!gotBytes`), evitando derrubar streams que já estão recebendo dados.
- **Logs de diagnóstico (`js/player.js`):** adicionados logs para recebimento inicial de dados (`STATISTICS_INFO`), `loadedmetadata`, `canplay` e eventual bloqueio de `play()`.
- **WebGL (`js/render.js`):** `<video>` permanece visível até o primeiro frame real (`readyState >= 2 && videoWidth > 0`) antes de ativar a camada WebGL.

### Arquivos impactados
- `js/player.js`, `js/render.js`, `historico.md`

---

## 2026-12-15 — Fallback automático para flv.js e ajuste visual nos cards de passo

### Resumo do que foi feito
- **Motor duplo (`index.html`, `js/player.js`):** adicionado `flv.js@1.6.2` com fallback automático caso o `mpegts.js` falhe em streams FLV (e alternância automática na reconexão). Restaurado `hasAudio: false, hasVideo: true` no `mpegts.js` e removido `player.play()` antecipado antes de `canplay`.
- **Diagnóstico visível (`js/app.js`):** durante `Reconectando em Xs...`, o texto do último erro agora é exibido na tela para facilitar o diagnóstico.
- **UI (`css/style.css`):** adicionado `display: block` em `.step-title` e `.step-description` para evitar texto colado nos cards de configuração.

### Arquivos impactados
- `index.html`, `css/style.css`, `js/player.js`, `js/app.js`, `historico.md`

---

## 2026-12-15 — Correção de conexão no mpegts.js (worker, stash e reset)

### Resumo do que foi feito
- **Causa:** `enableWorker: true` falha ao abrir via `file://` ou contextos sem Blob Worker; `enableStashBuffer: true` (128 KB) e `hasAudio: false` podiam atrasar/travar o início do stream FLV da Anycubic; `video.load()` em `resetVideo()` podia disparar evento `error` residual.
- **Correção (`js/player.js`, `js/app.js`):**
  - Configurado `enableWorker: false`, `enableStashBuffer: false`, `stashInitialSize: 64` e removido `hasAudio: false`/`hasVideo: true` forçados (mantendo compatibilidade com o stream FLV original).
  - Removido `video.load()` de `resetVideo()` e adicionado guarda `video.currentSrc || video.srcObject` no listener `error`.
  - Exibido o detalhe técnico do erro junto ao diagnóstico na UI.

### Arquivos impactados
- `js/player.js`, `js/app.js`, `historico.md`

---

## 2026-12-15 — Correção de pisca-pisca no vídeo e status de buffer

### Resumo do que foi feito
- **Causa:** o `liveSync` acelerado (1.15x) + `liveBufferLatencyMinRemain: 0.3s` esvaziava o buffer em streams de câmera com jitter, disparando `waiting` continuamente; a UI exibia o overlay escuro de carregamento em cima do vídeo a cada `buffering`.
- **Correção (`js/player.js`, `js/app.js`):**
  - Removido `liveSync` agressivo, habilitado `enableStashBuffer: true` (128 KB) e ajustado `liveBufferLatencyMaxLatency: 2.5s` / `liveBufferLatencyMinRemain: 0.8s`.
  - Adicionado debounce de 700ms no evento `waiting` antes de entrar em `buffering`, e restauração imediata para `playing` ao receber novo frame.
  - A UI não exibe mais o overlay escuro sobre o vídeo durante `buffering` quando já existe imagem renderizada (`readyState >= 2`).

### Arquivos impactados
- `js/player.js`, `js/app.js`, `historico.md`

---

## 2026-12-15 — Reescrita modular completa (Fases 1 a 5)

### Resumo do que foi feito
- **Backup do original:** preservada cópia fiel em `Remote-cam.original.html` e atualizado `Remote-cam.html` para redirecionar automaticamente para `index.html` mantendo parâmetros de URL.
- **Correções e novo player (`js/player.js`, `js/utils.js`):**
  - Migração de `flv.js` para `mpegts.js@1.8.2` com `liveBufferLatencyChasing`, `liveSync` e suporte a iOS (`playsinline` / `ManagedMediaSource`).
  - Correção de listeners duplicados no `<video>`, tempestade de reconexões (agora com backoff exponencial 2s–30s), etapas de setup falsas, bloqueio de *mixed content* com diagnóstico guiado e watchdog de stream congelado.
  - Perfis de impressora salvos, validação de IP/porta, teste de conexão e notificações toast no lugar de `alert()`.
- **Internacionalização (`js/i18n.js`):** 10 idiomas (`pt-BR`, `en`, `es`, `fr`, `de`, `it`, `ru`, `ja`, `zh-CN`, `ko`) com detecção automática, seletor no cabeçalho e persistência.
- **Melhoria de imagem e captura (`js/render.js`, `js/capture.js`):**
  - Processamento em **WebGL** com nitidez adaptativa **AMD FidelityFX CAS**, brilho, contraste, saturação, gama, matiz, modo noturno e redução de ruído leve (com fallback para filtros CSS).
  - Rotação 90°/180°/270°, espelhamento H/V, zoom/pan (roda do mouse, arraste, pinça e duplo clique), overlays (grade 3x3, mira, relógio, marca d'água), PiP e tela cheia.
  - Snapshot PNG com data/hora, gravação de vídeo (`MediaRecorder`) e **timelapse no navegador**.
- **Compartilhamento web P2P e chat (`js/share.js`):**
  - Transmissão ao vivo sem servidor via **Trystero (`0.27.0`)** sobre WebRTC + relays Nostr, com geração de link e **QR Code** (`qrcode-generator@2.0.4`), senha opcional, limite de espectadores, configuração opcional de TURN e **Modo OBS (`?obs=1`)**.
  - Chat ao vivo com apelidos, cores únicas, proteção anti-XSS (`textContent`), modo lento, moderação (expulsar/desativar chat) e reações flutuantes sobre o vídeo.
- **Monitoramento, PWA e extras (`js/monitor.js`, `manifest.webmanifest`, `icons/icon.svg`, `js/app.js`, `css/style.css`):**
  - Detector de parada/inatividade por diferença entre frames com gráfico sparkline, alerta sonoro e `Notification API`.
  - Wake Lock, tema claro/escuro, atalhos de teclado e manifesto PWA.
- **Documentação e testes (`README.md`, `tests/core.test.mjs`):** guia de uso local, P2P, OBS e escala com `go2rtc` / `MediaMTX` + Cloudflare Tunnel.

### Principais arquivos impactados
- `index.html`, `Remote-cam.html`, `Remote-cam.original.html`, `css/style.css`, `manifest.webmanifest`, `icons/icon.svg`
- `js/utils.js`, `js/i18n.js`, `js/player.js`, `js/render.js`, `js/capture.js`, `js/monitor.js`, `js/share.js`, `js/app.js`
- `tests/core.test.mjs`, `README.md`, `historico.md`

### Status dos testes e verificação
- `node --test tests/core.test.mjs`: **8/8 testes passaram** (utilitários de URL/validação/segurança e completude dos 10 idiomas no dicionário i18n).
- Observação: validação visual/fluxo P2P ao vivo com uma impressora real na rede LAN deve ser testada diretamente no navegador.
