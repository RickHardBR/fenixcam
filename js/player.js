/* Remote Cam - player de video ao vivo (mpegts.js) com reconexao, watchdog e estatisticas */
(function (root) {
  'use strict';
  const RC = (root.RC = root.RC || {});

  const BACKOFF = [2, 4, 8, 15, 30];
  const CONNECT_TIMEOUT_MS = 15000;
  const FREEZE_TIMEOUT_MS = 8000;

  function detectType(url) {
    return /\.ts(\?|$)|\/ts(\?|$)|mpegts/i.test(url) ? 'mpegts' : 'flv';
  }

  /**
   * Cria o controlador do player.
   * eventos: state(state, info), stats(obj), log(msg, type), frame()
   */
  function createPlayer(video, mjpegImg) {
    const { createEmitter, isMixedContent, detectStreamFormat } = RC.utils;
    const events = createEmitter();

    let player = null;
    let url = '';
    let formatOpt = 'auto';
    let activeFormat = 'flv'; // flv | mpegts | mjpeg
    let mode = 'idle'; // idle | url | stream
    let state = 'idle';
    let engine = 'mpegts'; // mpegts | flv
    let lastError = null;
    let attempt = 0;
    let reconnectTimer = null;
    let connectTimer = null;
    let bufferTimer = null;
    let lastFrameAt = 0;
    let frameCount = 0;
    let fps = 0;
    let playingSince = 0;
    let speed = 0;
    let gotBytes = false;
    let userPaused = false;
    let mjpegActive = false;
    let mjpegTryCors = false;
    let mjpegCorsOk = false;
    let mjpegPaused = false;

    const log = (msg, type = 'info') => events.emit('log', msg, type);

    function getLib(name) {
      return name === 'flv' ? root.flvjs : root.mpegts;
    }

    function setState(next, info = {}) {
      if (state === next && !info.force) return;
      state = next;
      events.emit('state', next, info);
    }

    function clearTimers() {
      clearTimeout(reconnectTimer);
      clearTimeout(connectTimer);
      clearTimeout(bufferTimer);
      reconnectTimer = null;
      connectTimer = null;
      bufferTimer = null;
    }

    function isSupported() {
      const m = getLib('mpegts');
      const f = getLib('flv');
      try {
        if (m) {
          const feat = m.getFeatureList();
          if (feat.mseLivePlayback || feat.mseLiveFlvPlayback || m.isSupported()) return true;
        }
      } catch (e) { /* ignora */ }
      return !!(f && f.isSupported());
    }

    function destroyLib() {
      if (player) {
        try { player.pause(); } catch (e) { /* ignora */ }
        try { player.unload(); } catch (e) { /* ignora */ }
        try { player.detachMediaElement(); } catch (e) { /* ignora */ }
        try { player.destroy(); } catch (e) { /* ignora */ }
        player = null;
      }
    }

    function clearMjpeg() {
      mjpegActive = false;
      mjpegPaused = false;
      mjpegCorsOk = false;
      if (!mjpegImg) return;
      mjpegImg.onload = null;
      mjpegImg.onerror = null;
      mjpegImg.removeAttribute('crossorigin');
      mjpegImg.removeAttribute('src');
      mjpegImg.classList.add('hidden');
    }

    function resetVideo() {
      try { video.pause(); } catch (e) { /* ignora */ }
      video.removeAttribute('src');
      video.srcObject = null;
    }

    function scheduleReconnect(reason) {
      if (mode !== 'url') return;
      clearTimers();
      // Alterna para flv.js como fallback se for stream FLV e falhou com mpegts
      if (activeFormat === 'flv' && detectType(url) === 'flv' && getLib('flv') && getLib('flv').isSupported()) {
        engine = engine === 'mpegts' ? 'flv' : (getLib('mpegts') ? 'mpegts' : 'flv');
      }
      const delay = BACKOFF[Math.min(attempt, BACKOFF.length - 1)];
      attempt += 1;
      const engineLabel = activeFormat === 'mjpeg' ? 'mjpeg' : engine;
      log(`Reconnecting in ${delay}s (${reason}) [engine=${engineLabel}]`, 'warn');
      setState('reconnecting', { seconds: delay, reason, code: lastError && lastError.code, detail: lastError && lastError.detail, force: true });
      reconnectTimer = setTimeout(() => connect(), delay * 1000);
    }

    function fail(code, detail) {
      lastError = { code, detail };
      log(`Error [${code}] ${detail || ''}`.trim(), 'error');
      clearMjpeg();
      destroyLib();
      setState('error', { code, detail, force: true });
      scheduleReconnect(code);
    }

    function connectMjpeg(tryCors) {
      if (!mjpegImg) {
        fail('unsupported', 'MJPEG element missing');
        return;
      }
      clearTimers();
      destroyLib();
      resetVideo();
      video.classList.add('hidden');
      mjpegImg.classList.remove('hidden');
      mjpegActive = true;
      mjpegTryCors = !!tryCors;
      mjpegCorsOk = false;
      mjpegPaused = false;
      userPaused = false;
      mjpegImg.onload = null;
      mjpegImg.onerror = null;
      mjpegImg.removeAttribute('src');
      if (tryCors) mjpegImg.crossOrigin = 'anonymous';
      else mjpegImg.removeAttribute('crossorigin');

      setState('connecting', { force: true });
      log(`Connecting to ${url} (mjpeg${tryCors ? ', cors' : ', no-cors'})`);

      mjpegImg.onload = () => {
        if (!mjpegActive || mode !== 'url' || activeFormat !== 'mjpeg') return;
        clearTimeout(connectTimer);
        attempt = 0;
        mjpegCorsOk = mjpegTryCors;
        if (!playingSince) playingSince = Date.now();
        lastFrameAt = performance.now();
        setState('playing');
        log(`MJPEG active: ${mjpegImg.naturalWidth}x${mjpegImg.naturalHeight}${mjpegCorsOk ? '' : ' (no-CORS)'}`, mjpegCorsOk ? 'success' : 'warn');
      };

      mjpegImg.onerror = () => {
        if (!mjpegActive || mode !== 'url' || activeFormat !== 'mjpeg') return;
        if (mjpegTryCors) {
          log('MJPEG CORS rejected; falling back to standard view', 'warn');
          clearTimeout(connectTimer);
          connectMjpeg(false);
          return;
        }
        fail('network', 'MJPEG stream unreachable');
      };

      connectTimer = setTimeout(() => {
        if (state === 'connecting' && mjpegActive) {
          fail('timeout', `No MJPEG frame after ${CONNECT_TIMEOUT_MS / 1000}s`);
        }
      }, CONNECT_TIMEOUT_MS);

      const sep = url.includes('?') ? '&' : '?';
      mjpegImg.src = `${url}${sep}_t=${Date.now()}`;
    }

    function connect() {
      clearTimers();
      clearMjpeg();
      destroyLib();
      resetVideo();

      if (isMixedContent(root.location && root.location.protocol, url)) {
        setState('error', { code: 'mixed', force: true });
        log('Mixed content blocked: page is HTTPS but stream is HTTP', 'error');
        return; // nao adianta reconectar
      }

      activeFormat = detectStreamFormat ? detectStreamFormat(url, formatOpt) : detectType(url);
      if (activeFormat === 'mjpeg') {
        connectMjpeg(true);
        return;
      }

      video.classList.remove('hidden');
      if (!isSupported()) {
        mode = 'idle';
        setState('error', { code: 'unsupported', force: true });
        log('Browser does not support MSE live playback', 'error');
        return;
      }

      const type = activeFormat === 'mpegts' ? 'mpegts' : 'flv';
      if (type === 'mpegts' || !getLib('flv')) engine = 'mpegts';
      else if (!getLib('mpegts')) engine = 'flv';
      const lib = getLib(engine);

      setState('connecting', { force: true });
      log(`Connecting to ${url} (${engine})`);

      if (engine === 'flv') {
        player = lib.createPlayer(
          { type: 'flv', url, isLive: true, cors: true },
          {
            enableStashBuffer: false,
            stashInitialSize: 64,
            autoCleanupMaxBackwardDuration: 10,
            autoCleanupMinBackwardDuration: 5,
            fixAudioTimestampGap: false,
            enableWorker: false,
            lazyLoad: false
          }
        );
      } else {
        player = lib.createPlayer(
          { type, isLive: true, url, cors: true, hasAudio: false, hasVideo: true },
          {
            enableWorker: false,
            enableStashBuffer: false,
            stashInitialSize: 64,
            lazyLoad: false,
            autoCleanupSourceBuffer: true,
            autoCleanupMaxBackwardDuration: 10,
            autoCleanupMinBackwardDuration: 5,
            liveBufferLatencyChasing: true,
            liveBufferLatencyMaxLatency: 2.5,
            liveBufferLatencyMinRemain: 0.8,
            fixAudioTimestampGap: false
          }
        );
      }
      player.attachMediaElement(video);

      player.on(lib.Events.ERROR, (errType, detail, info) => {
        const text = `${errType} ${detail} ${info && info.msg ? info.msg : ''}`;
        let code = 'network';
        if (errType === lib.ErrorTypes.MEDIA_ERROR) code = 'media';
        else if (/HttpStatusCodeInvalid/i.test(String(detail))) code = 'http';
        else if (/Timeout/i.test(String(detail))) code = 'timeout';
        fail(code, text);
      });

      player.on(lib.Events.STATISTICS_INFO, (s) => {
        speed = s.speed || 0;
        if (speed > 0 && !gotBytes) {
          gotBytes = true;
          log(`Receiving stream data (${speed.toFixed(1)} KB/s)`, 'success');
        }
      });

      gotBytes = false;
      connectTimer = setTimeout(() => {
        if (state === 'connecting' && !gotBytes) {
          fail('timeout', `No data after ${CONNECT_TIMEOUT_MS / 1000}s`);
        }
      }, CONNECT_TIMEOUT_MS);

      try {
        player.load();
      } catch (e) {
        fail('network', e.message);
      }
    }

    // ---------- Eventos do <video>: registrados UMA unica vez ----------
    video.addEventListener('loadedmetadata', () => {
      log(`Video metadata: ${video.videoWidth}x${video.videoHeight}`);
      if (!userPaused) video.play().catch((e) => log(`Autoplay blocked: ${e.message}`, 'warn'));
    });
    video.addEventListener('canplay', () => {
      log('Video: canplay');
      if (!userPaused) video.play().catch((e) => log(`Play blocked: ${e.message}`, 'warn'));
    });
    video.addEventListener('playing', () => {
      clearTimeout(connectTimer);
      clearTimeout(bufferTimer);
      attempt = 0;
      if (!playingSince) playingSince = Date.now();
      lastFrameAt = performance.now();
      setState('playing');
    });
    video.addEventListener('waiting', () => {
      if (state === 'playing') {
        clearTimeout(bufferTimer);
        bufferTimer = setTimeout(() => {
          if (state === 'playing' && !video.paused) setState('buffering');
        }, 700);
      }
    });
    video.addEventListener('pause', () => {
      clearTimeout(bufferTimer);
      if (userPaused) setState('paused');
    });
    video.addEventListener('error', () => {
      clearTimeout(bufferTimer);
      if (mode === 'url' && player && (video.currentSrc || video.srcObject)) {
        fail('media', video.error ? video.error.message : 'video error');
      }
    });

    // Contador de frames reais (FPS + watchdog)
    const hasRVFC = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
    function onFrame() {
      frameCount += 1;
      lastFrameAt = performance.now();
      clearTimeout(bufferTimer);
      if (state === 'buffering' || state === 'connecting' || state === 'frozen') setState('playing');
      events.emit('frame');
      if (hasRVFC) video.requestVideoFrameCallback(onFrame);
    }
    if (hasRVFC) video.requestVideoFrameCallback(onFrame);
    else video.addEventListener('timeupdate', onFrame);

    const statsTimer = setInterval(() => {
      fps = frameCount;
      frameCount = 0;
      if (mode === 'url' && activeFormat === 'mjpeg') {
        events.emit('stats', {
          fps: null,
          width: mjpegImg ? mjpegImg.naturalWidth : 0,
          height: mjpegImg ? mjpegImg.naturalHeight : 0,
          speed: 0,
          buffer: null,
          dropped: null,
          total: null,
          uptime: playingSince && state !== 'error' && state !== 'paused' ? (Date.now() - playingSince) / 1000 : 0
        });
        return;
      }
      const q = video.getVideoPlaybackQuality ? video.getVideoPlaybackQuality() : null;
      let buffer = null;
      if (video.buffered && video.buffered.length) {
        buffer = Math.max(0, video.buffered.end(video.buffered.length - 1) - video.currentTime);
      }
      events.emit('stats', {
        fps,
        width: video.videoWidth,
        height: video.videoHeight,
        speed,
        buffer,
        dropped: q ? q.droppedVideoFrames : null,
        total: q ? q.totalVideoFrames : null,
        uptime: playingSince && state !== 'error' ? (Date.now() - playingSince) / 1000 : 0
      });

      // Watchdog: stream travado sem erro (somente no modo LAN FLV/TS; WebRTC e tela local ficam estaticos normalmente)
      const timeoutMs = mode === 'stream' ? 20000 : FREEZE_TIMEOUT_MS;
      const stalled = mode !== 'local-stream' && (state === 'playing' || state === 'buffering') && !video.paused &&
        performance.now() - lastFrameAt > timeoutMs;
      if (stalled) {
        log('Frozen stream detected (no new frames)', 'warn');
        events.emit('frozen');
        setState('frozen', { force: true });
        if (mode === 'url') { playingSince = 0; scheduleReconnect('frozen'); }
      }
    }, 1000);

    // Ao voltar para a aba, salta para o "ao vivo"
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || mode !== 'url' || activeFormat === 'mjpeg') return;
      if (video.buffered && video.buffered.length) {
        const end = video.buffered.end(video.buffered.length - 1);
        if (end - video.currentTime > 2) {
          video.currentTime = Math.max(0, end - 0.3);
          log('Jumped to live edge after tab became visible');
        }
      }
      if (!userPaused && video.paused) video.play().catch(() => {});
    });

    return {
      on: events.on,
      get state() { return state; },
      get url() { return url; },
      get mode() { return mode; },
      get format() { return (mode === 'stream' || mode === 'local-stream') ? 'webrtc' : activeFormat; },
      get isMjpeg() { return mode === 'url' && activeFormat === 'mjpeg'; },
      get mjpegCorsOk() { return mjpegCorsOk; },
      isSupported,
      start(newUrl, fmt = 'auto') {
        url = newUrl;
        formatOpt = fmt || 'auto';
        mode = 'url';
        attempt = 0;
        playingSince = 0;
        userPaused = false;
        connect();
      },
      reconnect() {
        if (mode === 'url') { attempt = 0; playingSince = 0; userPaused = false; connect(); }
      },
      /** Modo espectador (WebRTC) ou preview local de captura de tela/webcam */
      setStream(stream, opts = {}) {
        clearTimers();
        clearMjpeg();
        destroyLib();
        video.classList.remove('hidden');
        activeFormat = 'webrtc';
        mode = opts.localPreview ? 'local-stream' : 'stream';
        userPaused = false;
        playingSince = 0;
        lastFrameAt = performance.now();
        if (opts.localPreview) video.muted = true;
        video.srcObject = stream;
        setState('connecting', { force: true });
        video.play().catch(() => {});
      },
      stop() {
        clearTimers();
        clearMjpeg();
        destroyLib();
        resetVideo();
        video.classList.remove('hidden');
        activeFormat = 'flv';
        mode = 'idle';
        setState('idle', { force: true });
      },
      destroy() {
        clearInterval(statsTimer);
        clearTimers();
        clearMjpeg();
        destroyLib();
        resetVideo();
        video.classList.remove('hidden');
        mode = 'idle';
        setState('idle', { force: true });
      },
      togglePause() {
        if (mode === 'url' && activeFormat === 'mjpeg') {
          if (mjpegPaused) {
            connectMjpeg(true);
            return false;
          }
          clearTimers();
          clearMjpeg();
          mjpegPaused = true;
          if (mjpegImg) mjpegImg.classList.remove('hidden');
          video.classList.add('hidden');
          setState('paused');
          return true;
        }
        if (video.paused) {
          userPaused = false;
          if (mode === 'url' && video.buffered.length) {
            video.currentTime = Math.max(0, video.buffered.end(video.buffered.length - 1) - 0.3);
          }
          video.play().catch((e) => log(`Play error: ${e.message}`, 'error'));
          return false;
        }
        userPaused = true;
        video.pause();
        return true;
      },
      get paused() { return mode === 'url' && activeFormat === 'mjpeg' ? mjpegPaused : video.paused; }
    };
  }

  RC.createPlayer = createPlayer;
})(typeof window !== 'undefined' ? window : globalThis);
