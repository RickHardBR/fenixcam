/* Fenix Cam - captura de tela(s) do PC, webcam e mixer de audio estilo Discord */
(function (root) {
  'use strict';
  const RC = (root.RC = root.RC || {});
  const MAX_SOURCES = 4;

  /**
   * Calcula retangulos { x, y, w, h, pip } para compor 1..4 fontes no canvas.
   * layout: 'single' | 'pip' | 'side' | 'grid'
   */
  function computeLayoutRects(layout, count, cw, ch) {
    const n = Math.min(Math.max(0, Number(count) || 0), MAX_SOURCES);
    if (n <= 0) return [];
    if (n === 1 || layout === 'single') {
      return [{ x: 0, y: 0, w: cw, h: ch, pip: false }];
    }
    if (layout === 'pip') {
      const rects = [{ x: 0, y: 0, w: cw, h: ch, pip: false }];
      const pw = Math.round(cw * 0.28);
      const ph = Math.round(ch * 0.28);
      const pad = Math.round(cw * 0.02);
      for (let i = 1; i < n; i += 1) {
        rects.push({
          x: cw - pw - pad,
          y: ch - pad - i * (ph + pad) + pad,
          w: pw,
          h: ph,
          pip: true
        });
      }
      return rects;
    }
    if (layout === 'side') {
      const colW = Math.floor(cw / n);
      return Array.from({ length: n }, (_, i) => ({
        x: i * colW,
        y: 0,
        w: i === n - 1 ? cw - colW * (n - 1) : colW,
        h: ch,
        pip: false
      }));
    }
    // 'grid': grade 2x2 (para 2 fontes vira 2 colunas; 3-4 fontes vira 2x2)
    const cols = 2;
    const rows = n <= 2 ? 1 : 2;
    const cellW = Math.floor(cw / cols);
    const cellH = Math.floor(ch / rows);
    return Array.from({ length: n }, (_, i) => ({
      x: (i % cols) * cellW,
      y: Math.floor(i / cols) * cellH,
      w: cellW,
      h: cellH,
      pip: false
    }));
  }

  function createScreenStudio() {
    const { createEmitter } = RC.utils;
    const events = createEmitter();

    const sources = [];
    let nextId = 1;
    let layout = 'pip'; // single | pip | side | grid
    let quality = 'detail'; // detail (1080p 30fps nitidez) | motion (720p 60fps fluido)

    let audioCtx = null;
    let audioDest = null;
    let micStream = null;
    let micTrack = null;
    let micNode = null;
    let micMuted = false;

    let compCanvas = null;
    let compCtx = null;
    let compTimer = null;
    let compStream = null;
    let outputStream = null;

    function isSupported() {
      return !!(root.navigator && root.navigator.mediaDevices && root.navigator.mediaDevices.getDisplayMedia);
    }

    function ensureAudioMixer() {
      const Ctx = root.AudioContext || root.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) {
        audioCtx = new Ctx();
        audioDest = audioCtx.createMediaStreamDestination();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioDest;
    }

    function attachAudioTrack(track) {
      if (!track || !ensureAudioMixer()) return null;
      try {
        const node = audioCtx.createMediaStreamSource(new MediaStream([track]));
        node.connect(audioDest);
        return node;
      } catch (e) {
        return null;
      }
    }

    function detachNode(node) {
      if (node) {
        try { node.disconnect(); } catch (e) { /* ignora */ }
      }
    }

    function stopCompositor() {
      if (compTimer) {
        clearInterval(compTimer);
        compTimer = null;
      }
      if (compStream) {
        compStream.getTracks().forEach((t) => t.stop());
        compStream = null;
      }
    }

    function closeAudioIfEmpty() {
      const hasSrcAudio = sources.some((s) => !!s.audioNode);
      if (!hasSrcAudio && !micNode && audioCtx) {
        try { audioCtx.close(); } catch (e) { /* ignora */ }
        audioCtx = null;
        audioDest = null;
      }
    }

    function drawContain(ctx, videoEl, rect, isPip) {
      if (isPip) {
        ctx.fillStyle = '#0b1120';
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      }
      const vw = videoEl.videoWidth;
      const vh = videoEl.videoHeight;
      if (vw > 0 && vh > 0) {
        const scale = Math.min(rect.w / vw, rect.h / vh);
        const dw = Math.round(vw * scale);
        const dh = Math.round(vh * scale);
        const dx = rect.x + Math.round((rect.w - dw) / 2);
        const dy = rect.y + Math.round((rect.h - dh) / 2);
        ctx.drawImage(videoEl, dx, dy, dw, dh);
      }
      if (isPip) {
        ctx.strokeStyle = '#ff6b35';
        ctx.lineWidth = 3;
        ctx.strokeRect(rect.x + 1.5, rect.y + 1.5, rect.w - 3, rect.h - 3);
      }
    }

    function renderCompositeFrame() {
      if (!compCtx || !compCanvas) return;
      const cw = compCanvas.width;
      const ch = compCanvas.height;
      compCtx.fillStyle = '#000';
      compCtx.fillRect(0, 0, cw, ch);
      const rects = computeLayoutRects(layout, sources.length, cw, ch);
      for (let i = 0; i < rects.length && i < sources.length; i += 1) {
        drawContain(compCtx, sources[i].videoEl, rects[i], rects[i].pip);
      }
    }

    function applyQualityHint(track, kind) {
      if (!track || !('contentHint' in track)) return;
      try {
        track.contentHint = kind === 'webcam' ? 'motion' : quality;
      } catch (e) { /* ignora */ }
    }

    function getStateSnapshot() {
      const hasAudio = !!(audioDest && (sources.some((s) => !!s.audioNode) || !!micNode));
      return {
        active: sources.length > 0,
        stream: outputStream,
        sources: sources.map((s, idx) => ({ id: s.id, kind: s.kind, label: s.label, primary: idx === 0 })),
        layout,
        quality,
        micActive: !!micStream,
        micMuted,
        hasAudio
      };
    }

    function rebuildOutput() {
      if (!sources.length) {
        stopCompositor();
        outputStream = null;
        closeAudioIfEmpty();
        events.emit('change', getStateSnapshot());
        return;
      }

      let videoTrack = null;
      if (sources.length === 1 || layout === 'single') {
        stopCompositor();
        videoTrack = sources[0].videoTrack;
        applyQualityHint(videoTrack, sources[0].kind);
      } else {
        const cw = quality === 'motion' ? 1280 : 1920;
        const ch = quality === 'motion' ? 720 : 1080;
        const fps = quality === 'motion' ? 50 : 30;
        if (!compCanvas) {
          compCanvas = document.createElement('canvas');
          compCtx = compCanvas.getContext('2d', { alpha: false });
        }
        if (compCanvas.width !== cw || compCanvas.height !== ch) {
          compCanvas.width = cw;
          compCanvas.height = ch;
        }
        renderCompositeFrame();
        if (!compTimer) {
          compTimer = setInterval(renderCompositeFrame, Math.round(1000 / fps));
        }
        if (!compStream && compCanvas.captureStream) {
          compStream = compCanvas.captureStream(fps);
        }
        videoTrack = compStream ? compStream.getVideoTracks()[0] : sources[0].videoTrack;
        applyQualityHint(videoTrack, 'screen');
      }

      const tracks = [];
      if (videoTrack) tracks.push(videoTrack);
      const hasAudio = !!(audioDest && (sources.some((s) => !!s.audioNode) || !!micNode));
      if (hasAudio && audioDest.stream) {
        audioDest.stream.getAudioTracks().forEach((at) => tracks.push(at));
      }
      outputStream = new MediaStream(tracks);
      events.emit('change', getStateSnapshot());
    }

    function cleanupSource(src) {
      detachNode(src.audioNode);
      if (src.stream) src.stream.getTracks().forEach((t) => { try { t.stop(); } catch (e) { /* ignora */ } });
      if (src.videoEl) {
        src.videoEl.srcObject = null;
        src.videoEl = null;
      }
    }

    function removeSource(id) {
      const idx = sources.findIndex((s) => s.id === id);
      if (idx === -1) return;
      const [removed] = sources.splice(idx, 1);
      cleanupSource(removed);
      rebuildOutput();
    }

    async function addSourceFromStream(stream, kind, fallbackLabel) {
      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack) throw new Error('NO_VIDEO_TRACK');
      const audioTrack = stream.getAudioTracks()[0] || null;
      const videoEl = document.createElement('video');
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.autoplay = true;
      videoEl.srcObject = new MediaStream([videoTrack]);
      videoEl.play().catch(() => {});

      const id = `src-${nextId++}`;
      const audioNode = audioTrack ? attachAudioTrack(audioTrack) : null;
      const entry = {
        id,
        kind,
        label: videoTrack.label || fallbackLabel,
        stream,
        videoTrack,
        audioNode,
        videoEl
      };
      videoTrack.onended = () => removeSource(id);
      if (sources.length === 1 && layout === 'single') layout = 'pip';
      sources.push(entry);
      rebuildOutput();
      return id;
    }

    async function addScreen({ systemAudio = true } = {}) {
      if (sources.length >= MAX_SOURCES) throw new Error('MAX_SOURCES');
      if (!isSupported()) throw new Error('SECURE_CONTEXT_REQUIRED');
      const fps = quality === 'motion' ? 60 : 30;
      const stream = await root.navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: fps, max: fps }, cursor: 'always' },
        audio: !!systemAudio
      });
      return addSourceFromStream(stream, 'screen', `Screen ${sources.length + 1}`);
    }

    async function addWebcam() {
      if (sources.length >= MAX_SOURCES) throw new Error('MAX_SOURCES');
      if (!root.navigator || !root.navigator.mediaDevices || !root.navigator.mediaDevices.getUserMedia) {
        throw new Error('SECURE_CONTEXT_REQUIRED');
      }
      const stream = await root.navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      return addSourceFromStream(stream, 'webcam', `Webcam ${sources.length + 1}`);
    }

    function makePrimary(id) {
      const idx = sources.findIndex((s) => s.id === id);
      if (idx <= 0) return;
      const [item] = sources.splice(idx, 1);
      sources.unshift(item);
      rebuildOutput();
    }

    function setLayout(next) {
      if (!['single', 'pip', 'side', 'grid'].includes(next)) return;
      layout = next;
      if (sources.length) rebuildOutput();
      else events.emit('change', getStateSnapshot());
    }

    function setQuality(next) {
      if (!['detail', 'motion'].includes(next)) return;
      quality = next;
      sources.forEach((s) => applyQualityHint(s.videoTrack, s.kind));
      if (sources.length > 1 && layout !== 'single') {
        stopCompositor();
        rebuildOutput();
      } else {
        events.emit('change', getStateSnapshot());
      }
    }

    async function toggleMic() {
      if (micStream) {
        detachNode(micNode);
        micNode = null;
        micStream.getTracks().forEach((t) => t.stop());
        micStream = null;
        micTrack = null;
        micMuted = false;
        if (sources.length) rebuildOutput();
        else { closeAudioIfEmpty(); events.emit('change', getStateSnapshot()); }
        return false;
      }
      if (!root.navigator || !root.navigator.mediaDevices || !root.navigator.mediaDevices.getUserMedia) {
        throw new Error('SECURE_CONTEXT_REQUIRED');
      }
      micStream = await root.navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false
      });
      micTrack = micStream.getAudioTracks()[0] || null;
      micMuted = false;
      if (micTrack) {
        micTrack.onended = () => { if (micStream) toggleMic().catch(() => {}); };
        micNode = attachAudioTrack(micTrack);
      }
      if (sources.length) rebuildOutput();
      else events.emit('change', getStateSnapshot());
      return true;
    }

    function toggleMicMute() {
      if (!micTrack) return false;
      micMuted = !micMuted;
      micTrack.enabled = !micMuted;
      events.emit('change', getStateSnapshot());
      return micMuted;
    }

    function stopAll() {
      while (sources.length) cleanupSource(sources.pop());
      detachNode(micNode);
      micNode = null;
      if (micStream) {
        micStream.getTracks().forEach((t) => t.stop());
        micStream = null;
        micTrack = null;
        micMuted = false;
      }
      stopCompositor();
      outputStream = null;
      closeAudioIfEmpty();
      events.emit('change', getStateSnapshot());
    }

    return {
      on: events.on,
      isSupported,
      addScreen,
      addWebcam,
      removeSource,
      makePrimary,
      setLayout,
      setQuality,
      toggleMic,
      toggleMicMute,
      stopAll,
      get active() { return sources.length > 0; },
      get stream() { return outputStream; },
      get sources() { return getStateSnapshot().sources; },
      get layout() { return layout; },
      get quality() { return quality; },
      get micActive() { return !!micStream; },
      get micMuted() { return micMuted; },
      get hasAudio() { return getStateSnapshot().hasAudio; }
    };
  }

  RC.computeLayoutRects = computeLayoutRects;
  RC.createScreenStudio = createScreenStudio;
  if (typeof module !== 'undefined' && module.exports) module.exports = { computeLayoutRects, createScreenStudio };
})(typeof window !== 'undefined' ? window : globalThis);
