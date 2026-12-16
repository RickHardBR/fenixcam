# 🔥 Fenix Cam — Câmera Ao Vivo, WebGL & Live P2P para Impressoras 3D

[![Site Oficial](https://img.shields.io/badge/App%20Online-fenixcam.vercel.app-ff6b35?style=flat-square&labelColor=1a2540)](https://fenixcam.vercel.app/)
[![Visitas no Site (Vercel)](https://img.shields.io/badge/Estat%C3%ADsticas%20do%20Site-Ver%20visitas-10b981?style=flat-square&labelColor=1a2540)](https://hits.sh/fenixcam.vercel.app/)
[![Visitas no GitHub](https://hits.sh/github.com/RickHardBR/fenixcam.svg?view=today-total&style=flat-square&label=Visitas%20GitHub&color=3b82f6&labelColor=1a2540)](https://hits.sh/github.com/RickHardBR/fenixcam/)

Transforme a câmera da sua impressora 3D em um painel profissional com **melhoria de imagem em tempo real (WebGL)**, **transmissão ao vivo pela internet com chat e senha sem precisar de servidor**, **timelapse no navegador** e **controle remoto pelo celular** — tudo rodando direto do navegador ou em **1 único arquivo portátil (`FenixCam.html`)** que não precisa instalar nada!

---

## 📋 Compatibilidade de Impressoras

O Fenix Cam já vem com **presets prontos** no menu de configuração (**⚙️**) e detecção automática de formato:

| Impressora / Firmware | Formato | Porta / Caminho padrão | Onde assistir + Melhorar imagem | Compartilhar Live P2P / Gravar |
| :--- | :--- | :--- | :---: | :---: |
| **Anycubic Kobra** (Kobra 2 Pro/Plus/Max, Kobra 3, S1, etc.) | `HTTP-FLV` | `18088/flv` | ✅ Sim | ✅ Sim (nativo) |
| **Creality K1 / K1C / K1 Max / Ender-3 V3** | `MJPEG` | `8080/?action=stream` | ✅ Sim | ✅ Sim *(requer CORS habilitado no host ou proxy)* |
| **Klipper / Mainsail / Fluidd / Crowsnest** | `MJPEG` | `/webcam/?action=stream` | ✅ Sim | ✅ Sim *(requer `Access-Control-Allow-Origin`)* |
| **OctoPrint** | `MJPEG` | `8080/?action=stream` | ✅ Sim | ✅ Sim *(requer CORS habilitado)* |
| **ESP32-CAM** | `MJPEG` | `81/stream` | ✅ Sim | ✅ Sim *(requer CORS habilitado)* |
| **Bambu Lab / Câmeras RTSP** (via `go2rtc`) | `MSE / FLV / WebRTC` | `1984/...` (via `go2rtc`) | ✅ Sim | ✅ Sim |

> **Observação sobre MJPEG + Live P2P:** algumas câmeras MJPEG funcionam normalmente na sua tela local, mas não enviam o cabeçalho de segurança `Access-Control-Allow-Origin: *`. Por segurança dos navegadores, se esse cabeçalho faltar, você ainda assiste e usa filtros CSS na sua tela, mas o navegador bloqueia a captura de frames para P2P, WebGL, snapshot PNG e timelapse. Se precisar transmitir uma câmera MJPEG sem CORS, basta colocar o **[go2rtc](https://github.com/AlexxIT/go2rtc)** na frente ou habilitar CORS no servidor da impressora (ex.: `camera-streamer` / Crowsnest / nginx).

---

## ⚡ Passo 1 — Como usar sem baixar o projeto inteiro (1 único arquivo!)

Você **não** precisa clonar este repositório nem instalar Node.js ou programas no seu PC:

1. **Baixe apenas o arquivo portátil [`FenixCam.html`](FenixCam.html):**
   - Abra **[fenixcam.vercel.app](https://fenixcam.vercel.app/)** e clique no botão **⬇ App Local** no topo da página; **ou**
   - Aqui no GitHub, clique no arquivo `FenixCam.html` e depois no botão **Download raw file** (ícone de seta para baixo).
2. Dê **dois cliques** no `FenixCam.html` salvo no seu computador para abri-lo no Chrome, Edge ou Firefox (o endereço aparecerá como `file:///...`).
3. Pronto! O arquivo único é **100% autossuficiente** (funciona offline na sua rede local) e serve para Windows, macOS e Linux sem avisos de SmartScreen/antivírus.

> **Por que abrir o `FenixCam.html` localmente para assistir à impressora?**
> Navegadores modernos bloqueiam por segurança (*Mixed Content*) quando um site público em **HTTPS** tenta ler uma câmera local em **HTTP** (`http://192.168...`). O `FenixCam.html` aberto direto do computador contorna esse bloqueio naturalmente, enquanto seus amigos assistem pelo link **HTTPS** público!

---

## 🛠️ Passo 2 — Configurando sua Impressora (Modo Host)

### Anycubic Kobra (Modo LAN + Slicer)
1. Na tela da impressora, ative o **Modo LAN** nas configurações de rede e anote o **IP** dela (ex.: `192.168.1.6`).
2. Abra o **Anycubic Slicer / Anycubic Slicer Next** no computador e clique no botão de **Play da câmera** (isso liga o servidor de vídeo da impressora na porta `18088`).
3. No **Fenix Cam**, clique no botão **⚙️** na barra superior (ao lado do indicador *Conectado/Desconectado* e do seletor de impressoras) — ou preencha a janela que abre automaticamente no primeiro acesso — escolha o preset **Anycubic Kobra**, digite o IP e clique em **Salvar e Conectar**.
4. *(Dica)* Depois que o vídeo aparecer no Fenix Cam, você pode até voltar a impressora para o Modo Cloud ou minimizar o slicer — enquanto o stream estiver ativo, ele continua funcionando.

### Creality K1 / Klipper / Mainsail / Fluidd / OctoPrint / ESP32-CAM
1. Descubra o IP da impressora/Raspberry Pi na sua rede local.
2. No **Fenix Cam**, clique em **⚙️** no topo da tela.
3. Em **Modelo / Preset**, selecione a opção correspondente (**Creality K1 / V3**, **Klipper / Mainsail**, **OctoPrint** ou **ESP32-CAM**) — o caminho e o formato `MJPEG` são preenchidos automaticamente.
4. Digite apenas o **IP** em *IP ou Domínio* e clique em **Testar conexão** → **Salvar e Conectar**.

---

## 🎨 Passo 3 — Melhorando a Imagem, Marca d'Água e Gravação

Enquanto assiste à câmera no Modo Host, explore as ferramentas:
- **Aba 🖼️ Imagem:**
  - Ajuste **Brilho, Contraste, Saturação, Gama, Matiz** e **Nitidez (AMD FidelityFX CAS)** acelerada por GPU (WebGL).
  - Ative **Modo Noturno** para impressoras com pouca iluminação ou **Redução de Ruído**.
  - Gire a câmera em **90° / 180° / 270°** ou faça **Espelhamento Horizontal/Vertical** (ideal para câmeras montadas de ponta-cabeça).
  - Adicione **Grade 3x3**, **Mira central**, **Relógio ao vivo** e **Marca d'água personalizada** (texto e/ou sua logo em imagem PNG!).
  - **Zoom e Pan:** use a roda do mouse (ou pinça no celular) para dar zoom de até 6x e arraste para inspecionar o bico/primeira camada. Dê duplo clique para alternar zoom 2.5x.
- **Barra de controles inferior:**
  - **▶ / ⏸ Play/Pause** e **⏹ Parar** (encerra completamente tentativas de conexão).
  - **📷 Foto:** salva uma captura PNG com data/hora.
  - **⏺ Gravar:** grava um vídeo `.webm`/`.mp4` direto no navegador.
  - **⏱ Timelapse:** captura um quadro a cada X segundos e exporta tudo em um vídeo WebM sem usar servidor.

---

## 🔴 Passo 4 — Compartilhando a Impressão ao Vivo (Live P2P com Chat)

Você pode enviar um link para amigos ou grupos assistirem à impressão em tempo real — **de graça e sem servidor próprio** (via **WebRTC P2P + Trystero**):

1. No seu PC (com a câmera já passando no `FenixCam.html`), abra a aba **📡 Transmitir**.
2. O campo **URL pública do visor** já vem pré-configurado automaticamente com **`https://fenixcam.vercel.app/`** para gerar links que qualquer amigo ou celular consiga abrir — sem precisar criar conta ou hospedar site próprio! *(Se preferir, você pode editar o campo para usar seu próprio domínio.)*
3. Configure:
   - **Senha da sala** (opcional, altamente recomendado se for só para amigos — criptografia ponta-a-ponta na sala).
   - **Limite de espectadores** (ex.: 5 a 10 pessoas para não sobrecarregar o seu upload).
   - **Transmitir com filtros aplicados:** marque esta opção se quiser que os espectadores vejam exatamente suas correções de brilho, nitidez, rotação, relógio e marca d'água!
4. Clique em **🔴 Transmitir ao Vivo**.
5. Copie o **Link de compartilhamento** (ou mostre o **QR Code**) para quem vai assistir!

### Como funciona para quem assiste?
- Quem abrir o link (no PC ou celular) digita o **nome/apelido** e a **senha** (se houver).
- Assiste ao vivo **sem precisar configurar impressora nem baixar nada**, vê sua logo/marca d'água/relógio, envia **mensagens no chat** (com alinhamento "Você:" à direita) e dispara **reações flutuantes** na tela (🔥👏😍😱🍝🚀❤️).
- No chat, o Host pode ativar/desativar bate-papo, ligar **Modo Lento** e **Expulsar** usuários.

> **Dica de rede (NAT restrito):** se algum amigo não conseguir carregar o vídeo por estar atrás de rede 4G/CGNAT muito restritiva, abra **Avançado → Servidor TURN** e informe um TURN gratuito (ex.: Metered / Cloudflare TURN).

---

## 📱 Passo 5 — Modo Admin Remoto (PC + Celular, sem Banco de Dados)

Quer controlar sua transmissão pelo celular quando estiver longe do PC — sem depender de servidor nem conta pré-cadastrada?
1. **Crie sua própria conta no PC Host:**
   - Clique em **🔑 Admin** no topo. Como não há nenhuma conta pré-configurada no aplicativo, ele abre a tela **Criar conta Admin**.
   - Preencha seu **nome/apelido**, **usuário ou e-mail** e **senha**. O aplicativo cria seu cofre criptografado com **PBKDF2-SHA256 (310.000 iterações) + AES-256-GCM** e salva apenas no navegador do seu PC.
   - Sempre que você clicar em **Transmitir ao Vivo** estando logado como Admin, sua live publica um *beacon* criptografado invisível para os espectadores comuns.
2. **Pareie seu Celular em 10 segundos (QR Code ou Link):**
   - Na aba **🛡️ Admin** no PC, clique em **📱 Parear celular (QR / Link)**.
   - Escaneie o QR Code com o celular (ou cole o link/código em **Importar cofre de outro aparelho** dentro do login Admin).
   - O link transporta **apenas o cofre criptografado** — ninguém consegue acessá-lo sem digitar o seu usuário e senha.
3. **Controle à distância pelo Celular:**
   - Depois de desbloquear no celular (em HTTPS), clique em **📡 Conectar à minha câmera** na aba **🛡️ Admin** para entrar direto na sala privada e controlar **Play/Pause, Reconectar, Parar câmera, Chat e Expulsão** com comandos assinados via **HMAC-SHA256**.
- *(Opcional para desenvolvedores)* Se você fez fork do projeto e quiser embutir o seu próprio cofre no deploy do GitHub, use **Exportar `vault.js`** na aba Admin e substitua o [`js/vault.js`](js/vault.js).

---

## 🖥️ Passo 6 — Transmitir Tela(s) do PC, Webcam & Áudio (estilo Discord)

Quer mostrar o fatiador (OrcaSlicer / Anycubic Slicer / PrusaSlicer), um tutorial no CAD ou várias telas ao vivo para os amigos — **sem baixar nada**?

1. Acesse **[fenixcam.vercel.app](https://fenixcam.vercel.app/)** (o navegador exige **HTTPS** para captura de tela; se estiver no `FenixCam.html` local via `file://`, aparecerá o link direto para abrir em HTTPS).
2. Clique em **🖥️** na barra de ferramentas (ou abra a aba **📡 Transmitir** e clique em **+ 🖥️ Tela / Janela**).
3. **Monte seu layout (até 4 fontes simultâneas):**
   - Adicione mais monitores/janelas (**+ 🖥️ Tela / Janela**) ou sua câmera USB (**+ 📹 Webcam**).
   - Escolha o **Layout**: **Tela única**, **PiP** (principal + miniatura no canto), **Lado a lado** ou **Grade 2x2**.
   - Escolha o **Perfil**: **Texto nítido (1080p 30fps)** para fatiadores/código ou **Fluido (720p 60fps)** para movimento/vídeo.
4. **Áudio:** marque **🔊 Áudio do sistema/aba** (para som do PC/vídeo) e ligue **🎙️ Ligar Microfone** para narrar em tempo real com botão rápido de mutar/desmutar.
5. Clique em **🔴 Transmitir ao Vivo**. Os espectadores podem clicar em **🔇** na barra para ativar o áudio e usar **zoom/pan** livremente para ler detalhes pequenos na tela!

---

## 🎥 Modo OBS Studio / Twitch / YouTube
Na aba **Transmitir → Avançado**, copie o **Link limpo para OBS** (`?room=...&obs=1`) e adicione como *Browser Source* no OBS Studio — exibe apenas a câmera limpa + overlays configurados pelo Host.

---

## 🚀 Escalando para Dezenas/Centenas de Espectadores (`go2rtc` + Cloudflare Tunnel)
O modo P2P do navegador envia um stream por espectador (ideal para ~5 a 10 pessoas). Para lives públicas enormes em grupos ou redes sociais sem pesar seu upload:

1. Baixe o **[go2rtc](https://github.com/AlexxIT/go2rtc)** e crie um `go2rtc.yaml`:
   ```yaml
   api:
     listen: ":1984"
     origin: "*"
   streams:
     impressora:
       - http://192.168.1.6:18088/flv   # ou sua URL MJPEG/RTSP
   ```
2. Exponha a porta `1984` com **Cloudflare Tunnel** (`cloudflared tunnel --url http://localhost:1984`).
3. Como o túnel gera uma URL **HTTPS**, qualquer pessoa pode abrir sem bloqueio de Mixed Content e o `go2rtc` entrega WebRTC/MSE escalável.

---

## ❓ Solução Rápida de Problemas
- **"Bloqueio Mixed Content" no site HTTPS:** você tentou abrir uma câmera `http://192.168...` dentro de um site `https://...`. Clique em **⬇ App Local** para baixar e usar o `FenixCam.html` direto do seu PC (ou clique em **🖥️ Transmitir Tela do PC** para transmitir o computador direto pelo site).
- **Câmera não conecta (Anycubic):** confirme se o **Modo LAN** está ativo na impressora, se o **Anycubic Slicer** abriu o player da câmera ao menos uma vez, e se o IP não mudou no roteador.
- **Câmera MJPEG exibe imagem, mas não transmite P2P / não tira foto:** o servidor da câmera não enviou o cabeçalho `Access-Control-Allow-Origin: *` (CORS). Ative CORS no servidor/proxy ou passe o stream pelo `go2rtc`.
- **Erro ao iniciar Live no Safari (Mac/iPhone):** o Safari não implementa `captureStream()` no `<video>` para agir como Host. Use **Chrome, Edge ou Firefox** no PC que transmite (como espectador, o Safari no iPhone funciona perfeitamente!).

---

## 🛣️ Roadmap (Concluído & Próximas Evoluções)
- [x] **Compartilhar Tela(s) do PC + Webcam (estilo Discord)** com layouts PiP/Lado a lado/Grade 2x2 e perfis de texto/movimento.
- [x] **Áudio do sistema e microfone mixados** na transmissão ao vivo.
- [ ] **Multi-câmera LAN (mosaico 2x2)** combinando múltiplas impressoras locais na mesma sala.

---

## 🛠️ Desenvolvimento e Build
Este projeto usa HTML/CSS/JS puro sem dependências de build em runtime:
- `index.html`, `css/style.css`, `js/*.js` — aplicação modular principal.
- `node scripts/build-standalone.mjs` — gera o arquivo único portátil [`FenixCam.html`](FenixCam.html).
- `node --test tests/core.test.mjs` — executa a suíte de testes unitários automatizados.

## 📄 Créditos
Baseado originalmente em [T30dev/Anycubic-remote-cam-lan](https://github.com/T30dev/Anycubic-remote-cam-lan) (código legado preservado em [Remote-cam.original.html](Remote-cam.original.html)).
