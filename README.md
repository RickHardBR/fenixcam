# Fenix Cam — Anycubic 3D Printer Live

Visualizador moderno para câmera de impressoras 3D (Anycubic Kobra em Modo LAN e streams HTTP-FLV / MPEG-TS), com melhoria de imagem em WebGL, compartilhamento ao vivo P2P sem servidor, chat interativo, timelapse no navegador e detector de parada.

---

## Como usar

### 1. Assistir localmente (em 1 único arquivo portátil!)
Você **não** precisa baixar o repositório inteiro nem instalar nada:

1. Baixe apenas o arquivo **[FenixCam.html](FenixCam.html)** (pelo botão **⬇ App Local** no site hospedado em HTTPS ou clicando em *Download raw file* aqui no GitHub).
2. Ative o **Modo LAN** na impressora e inicie a câmera no **Anycubic Slicer / Next**.
3. Dê dois cliques no `FenixCam.html` baixado para abrir direto no navegador (`file://`).
4. Informe o IP da impressora e porta/caminho (padrão: `18088/flv`).

> **Por que usar o arquivo local para a impressora?** Navegadores bloqueiam por segurança (*Mixed Content*) quando um site em **HTTPS** (Vercel/GitHub Pages) tenta acessar um endereço **HTTP** da rede local (`http://192.168...`). O `FenixCam.html` portátil em `file://` contorna isso em Windows, macOS e Linux sem avisos de antivírus/SmartScreen.
>
> **Para desenvolvedores:** após editar `index.html`, `css/` ou `js/`, execute `node scripts/build-standalone.mjs` para regenerar o `FenixCam.html`.

### 2. Compartilhar ao vivo pela web (P2P, grátis e sem servidor)
O navegador que assiste localmente atua como **Host**:
1. Na aba **Transmitir**, informe a URL pública HTTPS onde este projeto está hospedado (ex.: `https://seu-usuario.github.io/cameraanycubic/`) caso esteja abrindo localmente via `file://`.
2. Opcionalmente defina uma **senha** e limite de espectadores.
3. Clique em **Transmitir ao Vivo** — um **link** e um **QR code** serão gerados.
4. Quem abrir o link (em HTTPS!) recebe o vídeo via **WebRTC P2P (Trystero)** com sinalização criptografada por relays Nostr, além de **chat ao vivo** e **reações flutuantes**.

> **Limitação:** o upload do seu navegador envia o vídeo para cada espectador (~5 a 10 pessoas simultâneas em boa qualidade). Em redes com NAT muito restritivo, informe um servidor **TURN** em *Avançado*. No Safari como Host, `video.captureStream()` não é suportado (espectadores no Safari funcionam normalmente).

### 3. Modo Admin (PC + Celular, sem banco de dados)
- Clique em **🔑 Admin** para desbloquear o cofre criptografado em [js/vault.js](js/vault.js) (**PBKDF2-SHA256 com 310.000 iterações + AES-256-GCM**).
- Nenhuma senha ou e-mail fica legível no repositório do GitHub.
- Ao iniciar a live no PC estando logado como Admin, o app usa sua **sala privada**. Quando você entra pelo celular em HTTPS e faz login como Admin, pode clicar em **📡 Conectar à minha câmera** na aba **🛡️ Admin** e controlar a câmera à distância (play/pause, reconectar, parar, chat e expulsão de usuários) com comandos assinados por **HMAC-SHA256**.
- Para trocar usuário/senha no futuro, use a seção **Gerar novo cofre** na aba **🛡️ Admin** para baixar um novo `vault.js` e substituir no repositório.

### 4. Modo OBS / Twitch / YouTube
Em **Transmitir → Avançado**, copie o **Link limpo para OBS** (`?room=...&obs=1`) e adicione como *Browser Source* no OBS Studio (sem barras, sem menus, só o vídeo e o chat sobreposto).

---

## Escalando para dezenas/centenas de espectadores (`go2rtc` / `MediaMTX` + Cloudflare Tunnel)

Se você quiser um link permanente 24/7 para muita gente sem depender do seu navegador:

1. Instale o **[go2rtc](https://github.com/AlexxIT/go2rtc)** na máquina da rede local e configure `go2rtc.yaml`:
   ```yaml
   api:
     listen: ":1984"
     origin: "*"
   streams:
     impressora:
       - http://192.168.1.6:18088/flv
   ```
2. Exponha `localhost:1984` usando um **Cloudflare Tunnel** (`cloudflared tunnel`).
3. Como o túnel é HTTPS, o go2rtc negocia WebRTC ou MSE/WebSocket automaticamente sem problemas de *mixed content*.

---

## Recursos incluídos
- **Player `mpegts.js`**: *latency chasing* nativo, reconexão com backoff exponencial, watchdog de stream congelado, suporte a iOS 17.1+ (`ManagedMediaSource`).
- **10 idiomas**: Português (BR), English, Español, Français, Deutsch, Italiano, Русский, 日本語, 简体中文, 한국어 (detecção automática).
- **Melhoria de imagem (WebGL)**: nitidez adaptativa **AMD FidelityFX CAS**, brilho, contraste, saturação, gama, matiz, modo noturno, redução de ruído, rotação 90°/180°/270°, espelhamento e zoom/pan (scroll/pinça).
- **Captura**: snapshot PNG com data/hora, gravação de clipe WebM/MP4 e **timelapse no navegador**.
- **Monitoramento**: detector de parada/inatividade por diferença de frames com gráfico e notificação do sistema, Wake Lock e suporte a PWA.

## Créditos
Baseado no projeto original [T30dev/Anycubic-remote-cam-lan](https://github.com/T30dev/Anycubic-remote-cam-lan) (preservado em [Remote-cam.original.html](Remote-cam.original.html)).
