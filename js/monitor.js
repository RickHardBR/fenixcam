/* Remote Cam - detector de parada/movimento, notificacoes e Wake Lock */
(function (root) {
  'use strict';
  const RC = (root.RC = root.RC || {});

  function createMonitor(video, sparkCanvas, mjpegImg) {
    const { createEmitter, beep } = RC.utils;
    const events = createEmitter();

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 64;
    sampleCanvas.height = 36;
    const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    const sparkCtx = sparkCanvas ? sparkCanvas.getContext('2d') : null;

    let enabled = false;
    let sparkVisible = false;
    let sensitivity = 5; // 1..10
    let idleMinutes = 5;
    let soundAlert = true;
    const lumaA = new Uint8Array(64 * 36);
    const lumaB = new Uint8Array(64 * 36);
    let useA = true;
    let hasPrev = false;
    let lastMotionAt = Date.now();
    let alertSent = false;
    const history = new Array(60).fill(0);

    let wakeSentinel = null;

    function drawSpark(level, threshold) {
      if (!sparkCtx || !sparkCanvas) return;
      const w = sparkCanvas.width;
      const h = sparkCanvas.height;
      sparkCtx.clearRect(0, 0, w, h);

      // Linha de limiar
      const ty = h - Math.min(1, threshold / 20) * (h - 6) - 3;
      sparkCtx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
      sparkCtx.setLineDash([4, 4]);
      sparkCtx.beginPath();
      sparkCtx.moveTo(0, ty);
      sparkCtx.lineTo(w, ty);
      sparkCtx.stroke();
      sparkCtx.setLineDash([]);

      // Barras de atividade
      const bw = w / history.length;
      history.forEach((v, i) => {
        const bh = Math.min(1, v / 20) * (h - 6);
        sparkCtx.fillStyle = v >= threshold ? '#10b981' : '#3b82f6';
        sparkCtx.fillRect(i * bw + 1, h - bh - 2, Math.max(1, bw - 2), bh);
      });
    }

    function notifyUser(title, body) {
      if (soundAlert) beep(740, 0.2, 0.12);
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        const link = typeof document !== 'undefined' ? document.querySelector('link[rel="icon"]') : null;
        const icon = link ? link.href : undefined;
        try { new Notification(title, icon ? { body, icon } : { body }); } catch (e) { /* ignora */ }
      }
    }

    const tickTimer = setInterval(() => {
      if (!enabled && !sparkVisible) return;
      const useImg = !!(mjpegImg && !mjpegImg.classList.contains('hidden') && mjpegImg.complete && mjpegImg.naturalWidth > 0);
      const src = useImg ? mjpegImg : video;
      const ready = useImg ? (mjpegImg.naturalWidth > 0) : (video.readyState >= 2 && !video.paused && video.videoWidth > 0);
      if (!ready) return;
      let data;
      try {
        sCtx.drawImage(src, 0, 0, 64, 36);
        data = sCtx.getImageData(0, 0, 64, 36).data;
      } catch (e) {
        return; // MJPEG sem CORS impede getImageData
      }
      const curLuma = useA ? lumaA : lumaB;
      const prevLuma = useA ? lumaB : lumaA;
      let diffSum = 0;
      for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
        const y = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
        curLuma[p] = y;
        if (hasPrev) diffSum += Math.abs(y - prevLuma[p]);
      }
      hasPrev = true;
      useA = !useA;
      const avgDiff = diffSum / curLuma.length;
      history.push(avgDiff);
      if (history.length > 60) history.shift();

      // Sensibilidade 10 = limiar baixo (0.5), 1 = limiar alto (6)
      const threshold = 6.5 - sensitivity * 0.58;
      if (sparkVisible) drawSpark(avgDiff, threshold);

      if (avgDiff >= threshold) {
        lastMotionAt = Date.now();
        alertSent = false;
      }

      const idleSec = (Date.now() - lastMotionAt) / 1000;
      events.emit('tick', { diff: avgDiff, idleSec, active: avgDiff >= threshold });

      if (enabled && !alertSent && idleSec >= idleMinutes * 60) {
        alertSent = true;
        events.emit('idle', { minutes: idleMinutes });
      }
    }, 1000);

    async function setWakeLock(on) {
      if (!('wakeLock' in navigator)) return false;
      if (on) {
        try {
          wakeSentinel = await navigator.wakeLock.request('screen');
          wakeSentinel.addEventListener('release', () => {
            if (!document.hidden) {
              wakeSentinel = null;
              events.emit('wakelock', false);
            }
          });
          return true;
        } catch (e) { return false; }
      } else if (wakeSentinel) {
        try { await wakeSentinel.release(); } catch (e) { /* ignora */ }
        wakeSentinel = null;
        return false;
      }
      return false;
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && wakeSentinel) {
        setWakeLock(true);
      }
    });

    async function requestNotifications() {
      if (typeof Notification === 'undefined') return 'unsupported';
      if (Notification.permission === 'granted') return 'granted';
      return Notification.requestPermission();
    }

    return {
      on: events.on,
      notifyUser,
      setWakeLock,
      requestNotifications,
      setSparkVisible(v) { sparkVisible = !!v; },
      destroy() { clearInterval(tickTimer); setWakeLock(false); },
      setConfig(cfg) {
        if (cfg.enabled !== undefined) { enabled = !!cfg.enabled; if (enabled) { lastMotionAt = Date.now(); alertSent = false; } }
        if (cfg.sensitivity !== undefined) sensitivity = Number(cfg.sensitivity);
        if (cfg.idleMinutes !== undefined) idleMinutes = Number(cfg.idleMinutes);
        if (cfg.soundAlert !== undefined) soundAlert = !!cfg.soundAlert;
      }
    };
  }

  RC.createMonitor = createMonitor;
})(typeof window !== 'undefined' ? window : globalThis);
