/* Remote Cam - snapshot PNG, gravacao de clipe e timelapse no navegador */
(function (root) {
  'use strict';
  const RC = (root.RC = root.RC || {});

  function pickMimeType() {
    if (typeof MediaRecorder === 'undefined') return '';
    const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  }

  function createCapture(video, renderer) {
    const { createEmitter, downloadBlob, timestampForFile, formatDuration } = RC.utils;
    const events = createEmitter();

    const MAX_TL_FRAMES = 3600;
    let recorder = null;
    let recStream = null;
    let recChunks = [];
    let recTimer = null;
    let recStart = 0;

    // Timelapse
    let tlActive = false;
    let tlExporting = false;
    let tlTimer = null;
    let tlFrames = [];
    let tlCanvas = null;
    let tlCtx = null;

    function drawFrameToCanvas(targetCanvas, withTimestamp) {
      const src = renderer.getSourceElement();
      const w = src.videoWidth || src.naturalWidth || src.width;
      const h = src.videoHeight || src.naturalHeight || src.height;
      if (!w || !h) return false;
      targetCanvas.width = w;
      targetCanvas.height = h;
      const ctx = targetCanvas.getContext('2d');
      try {
        ctx.drawImage(src, 0, 0, w, h);
        if (withTimestamp) {
          const text = new Date().toLocaleString();
          ctx.font = `600 ${Math.max(14, Math.round(h / 36))}px Inter, sans-serif`;
          const pad = 10;
          const m = ctx.measureText(text);
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.fillRect(w - m.width - pad * 3, h - 36 - pad, m.width + pad * 2, 30);
          ctx.fillStyle = '#fff';
          ctx.fillText(text, w - m.width - pad * 2, h - 15 - pad);
        }
        return true;
      } catch (e) {
        return false;
      }
    }

    function snapshot() {
      const c = document.createElement('canvas');
      if (!drawFrameToCanvas(c, true)) return false;
      try {
        c.toBlob((blob) => {
          if (blob) downloadBlob(blob, `fenixcam-${timestampForFile()}.png`);
        }, 'image/png');
        return true;
      } catch (e) {
        return 'tainted';
      }
    }

    function toggleRecord() {
      if (recorder && recorder.state === 'recording') {
        recorder.stop();
        return false;
      }
      let src = renderer.getSourceElement();
      if (src && src.tagName === 'IMG') {
        if (renderer.ensureCanvasReady && !renderer.ensureCanvasReady()) return 'tainted';
        src = renderer.getSourceElement();
      }
      if (!src || !src.captureStream) return null;
      const stream = src.captureStream(30);
      recStream = stream;
      const mime = pickMimeType();
      recChunks = [];
      recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) recChunks.push(e.data); };
      recorder.onstop = () => {
        clearInterval(recTimer);
        if (recStream) {
          recStream.getTracks().forEach((t) => t.stop());
          recStream = null;
        }
        events.emit('record', { active: false, time: '00:00' });
        const ext = (mime || '').includes('mp4') ? 'mp4' : 'webm';
        if (recChunks.length) {
          downloadBlob(new Blob(recChunks, { type: mime || 'video/webm' }), `fenixcam-${timestampForFile()}.${ext}`);
        }
      };
      recStart = Date.now();
      recorder.start(1000);
      recTimer = setInterval(() => {
        events.emit('record', { active: true, time: formatDuration((Date.now() - recStart) / 1000) });
      }, 500);
      events.emit('record', { active: true, time: '00:00' });
      return true;
    }

    function captureTlFrame() {
      if (!tlActive) return;
      if (tlFrames.length >= MAX_TL_FRAMES) {
        tlActive = false;
        clearInterval(tlTimer);
        events.emit('timelapseLimit', { count: tlFrames.length });
        return;
      }
      const src = renderer.getSourceElement();
      const w = src.videoWidth || src.naturalWidth || src.width;
      const h = src.videoHeight || src.naturalHeight || src.height;
      if (!w || !h) return;
      if (!tlCanvas) {
        tlCanvas = document.createElement('canvas');
        tlCtx = tlCanvas.getContext('2d');
      }
      tlCanvas.width = w;
      tlCanvas.height = h;
      try {
        tlCtx.drawImage(src, 0, 0, w, h);
        tlCanvas.toBlob((b) => {
          if (b) {
            tlFrames.push(b);
            events.emit('timelapse', { active: true, count: tlFrames.length });
          }
        }, 'image/jpeg', 0.88);
      } catch (e) { /* MJPEG sem CORS */ }
    }

    async function exportTimelapse(fps) {
      const frames = tlFrames.slice();
      tlFrames = [];
      if (!frames.length) return 0;

      const outCanvas = document.createElement('canvas');
      const outCtx = outCanvas.getContext('2d');
      const firstBmp = await createImageBitmap(frames[0]);
      outCanvas.width = firstBmp.width;
      outCanvas.height = firstBmp.height;
      outCtx.drawImage(firstBmp, 0, 0);
      firstBmp.close();

      const mime = pickMimeType();
      const stream = outCanvas.captureStream(fps);
      try {
        const chunks = [];
        const mr = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 6_000_000 } : undefined);
        mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
        const done = new Promise((res) => { mr.onstop = res; });
        mr.start();

        const frameMs = 1000 / fps;
        for (let i = 1; i < frames.length; i += 1) {
          const bmp = await createImageBitmap(frames[i]);
          outCtx.drawImage(bmp, 0, 0);
          bmp.close();
          await new Promise((r) => setTimeout(r, frameMs));
        }
        mr.stop();
        await done;
        downloadBlob(new Blob(chunks, { type: mime || 'video/webm' }), `fenixcam-timelapse-${timestampForFile()}.webm`);
        return frames.length;
      } finally {
        stream.getTracks().forEach((t) => t.stop());
      }
    }

    async function toggleTimelapse(intervalSec = 5, fps = 24) {
      if (tlExporting) return { busy: true };
      if (!tlActive) {
        tlFrames = [];
        tlActive = true;
        captureTlFrame();
        tlTimer = setInterval(captureTlFrame, intervalSec * 1000);
        events.emit('timelapse', { active: true, count: 0 });
        return { started: true };
      }
      tlActive = false;
      clearInterval(tlTimer);
      events.emit('timelapse', { active: false, count: tlFrames.length });
      tlExporting = true;
      try {
        const count = await exportTimelapse(fps);
        return { started: false, count };
      } finally {
        tlExporting = false;
      }
    }

    return {
      on: events.on,
      snapshot,
      toggleRecord,
      toggleTimelapse,
      get recording() { return !!(recorder && recorder.state === 'recording'); },
      get timelapsing() { return tlActive; }
    };
  }

  RC.createCapture = createCapture;
})(typeof window !== 'undefined' ? window : globalThis);
