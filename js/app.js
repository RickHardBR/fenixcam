/* Remote Cam - orquestracao da interface, perfis, diagnostico e atalhos */
(function (root) {
  'use strict';
  const RC = (root.RC = root.RC || {});
  const $ = (id) => document.getElementById(id);

  const {
    buildUrl, isValidHost, isValidPortPath, store, toast, beep,
    formatDuration, colorFromString, randomId, downloadBlob, copyText
  } = RC.utils;
  const { LANGUAGES, t, setLang, initLang, onChange: onLangChange } = RC.i18n;

  initLang();

  // Parametros de URL: ?room=... (espectador), ?obs=1 (limpo), ?pass=...
  const params = new URLSearchParams(location.search);
  const roomParam = params.get('room');
  const isObs = params.get('obs') === '1';
  let isViewer = !!roomParam;
  if (isViewer) document.body.classList.add('viewer');
  if (isObs) document.body.classList.add('obs');
  if (location.protocol === 'https:') document.body.classList.add('is-https');
  const visitImg = $('visitCounterImg');
  if (visitImg && location.protocol === 'https:' && !isObs) {
    visitImg.src = 'https://hits.sh/fenixcam.vercel.app.svg?view=today-total&style=flat-square&label=Visitas&color=ff6b35&labelColor=1a2540';
    visitImg.onerror = () => { const a = $('visitCounterLink'); if (a) a.classList.add('hidden'); };
  }

  // Evita erro de CORS no manifest quando aberto localmente via file://
  if (location.protocol !== 'file:') {
    const ml = document.createElement('link');
    ml.rel = 'manifest';
    ml.href = 'manifest.webmanifest';
    document.head.appendChild(ml);
  }

  // Tema claro/escuro
  let theme = store.get('theme', 'dark');
  const applyTheme = (th) => {
    theme = th;
    document.documentElement.dataset.theme = th;
    store.set('theme', th);
  };
  applyTheme(theme);

  // Idiomas
  const langSelect = $('langSelect');
  LANGUAGES.forEach((l) => {
    const opt = document.createElement('option');
    opt.value = l.code;
    opt.textContent = l.label;
    langSelect.appendChild(opt);
  });
  langSelect.value = RC.i18n.lang;
  langSelect.addEventListener('change', () => setLang(langSelect.value));

  // Instancias principais
  const video = $('videoElement');
  const mjpegImg = $('mjpegElement');
  const canvas = $('canvasElement');
  const stage = $('stage');
  const viewport = $('viewport');
  const player = RC.createPlayer(video, mjpegImg);
  const renderer = RC.createRenderer(stage, viewport, video, canvas, mjpegImg);
  const capture = RC.createCapture(video, renderer);
  const monitor = RC.createMonitor(video, $('monSpark'), mjpegImg);
  const share = RC.createShare(video, renderer);
  const screenStudio = RC.createScreenStudio();

  $('rendererInfo').textContent = renderer.backend;

  // ---------- Debug Log (append incremental) ----------
  const debugLog = $('debugLog');
  function addLog(msg, type = 'info') {
    const line = document.createElement('div');
    line.className = `log-entry log-${type}`;
    line.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
    debugLog.appendChild(line);
    while (debugLog.children.length > 400) debugLog.firstChild.remove();
    debugLog.scrollTop = debugLog.scrollHeight;
  }
  player.on('log', addLog);

  // ---------- Perfis de impressora + migracao do formato legado ----------
  const DEFAULT_PROFILE = { id: 'default', name: '', protocol: 'http', host: '', path: '18088/flv', format: 'auto' };
  const PRESETS = {
    anycubic: { name: 'Anycubic Kobra', protocol: 'http', path: '18088/flv', format: 'flv' },
    creality: { name: 'Creality K1 / V3', protocol: 'http', path: '8080/?action=stream', format: 'mjpeg' },
    klipper: { name: 'Klipper / Mainsail', protocol: 'http', path: 'webcam/?action=stream', format: 'mjpeg' },
    octoprint: { name: 'OctoPrint / Crowsnest', protocol: 'http', path: '8080/?action=stream', format: 'mjpeg' },
    esp32: { name: 'ESP32-CAM', protocol: 'http', path: '81/stream', format: 'mjpeg' }
  };
  function loadProfiles() {
    let list = store.get('profiles', null);
    if (!Array.isArray(list) || !list.length) {
      const legacyIp = localStorage.getItem('printer_ip');
      if (legacyIp) {
        list = [{
          id: 'default',
          name: 'Anycubic LAN',
          protocol: localStorage.getItem('printer_protocol') || 'http',
          host: legacyIp,
          path: localStorage.getItem('printer_port') || '18088/flv'
        }];
      } else {
        list = [];
      }
      store.set('profiles', list);
    }
    return list;
  }

  let profiles = loadProfiles();
  let activeProfileId = store.get('activeProfile', profiles[0] ? profiles[0].id : '');
  let editingNewProfile = false;

  function getActiveProfile() {
    return profiles.find((p) => p.id === activeProfileId) || profiles[0] || null;
  }

  function renderProfileSelect() {
    const sel = $('profileSelect');
    sel.innerHTML = '';
    sel.classList.toggle('hidden', !profiles.length);
    profiles.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name || p.host;
      sel.appendChild(opt);
    });
    if (activeProfileId && profiles.length) sel.value = activeProfileId;
  }

  function startActiveProfile() {
    const p = getActiveProfile();
    if (!p) { openConfigModal(true); return; }
    activeProfileId = p.id;
    store.set('activeProfile', p.id);
    renderProfileSelect();
    loadImagePrefs();
    const url = buildUrl(p.protocol, p.host, p.path);
    $('urlStatus').textContent = url;
    markStep(4, 'active');
    player.start(url, p.format || 'auto');
  }

  $('profileSelect').addEventListener('change', (e) => {
    activeProfileId = e.target.value;
    startActiveProfile();
  });

  // ---------- Etapas reais de setup ----------
  const steps = store.get('steps', { 1: false, 2: false, 3: false, 4: false });
  function markStep(num, mode) {
    const el = $(`step${num}`);
    if (!el) return;
    el.classList.remove('active', 'complete');
    if (mode === 'complete' || mode === true) {
      el.classList.add('complete');
      steps[num] = true;
    } else if (mode === 'active') {
      el.classList.add('active');
    } else {
      steps[num] = false;
    }
    store.set('steps', steps);
  }

  [1, 2, 3].forEach((n) => {
    if (steps[n]) markStep(n, 'complete');
    $(`step${n}`).addEventListener('click', () => {
      markStep(n, !steps[n] ? 'complete' : false);
    });
  });

  let stepsHidden = store.get('stepsHidden', false);
  const syncStepsVisibility = () => {
    $('stepsGrid').classList.toggle('hidden', stepsHidden);
    $('toggleStepsBtn').setAttribute('aria-expanded', String(!stepsHidden));
    $('toggleStepsBtn').textContent = t(stepsHidden ? 'setup.show' : 'setup.hide');
  };
  syncStepsVisibility();
  $('toggleStepsBtn').addEventListener('click', () => {
    stepsHidden = !stepsHidden;
    store.set('stepsHidden', stepsHidden);
    syncStepsVisibility();
  });

  // ---------- Estado do player + diagnostico guiado ----------
  let lastPlayerState = 'idle';
  let lastPlayerInfo = {};
  function renderPlayerState(st, info = {}) {
    lastPlayerState = st;
    lastPlayerInfo = info;
    const dot = $('connectionDot');
    const conn = $('connectionStatus');
    const txt = $('statusText');
    const loading = $('loadingIndicator');
    const spinner = $('loadingSpinner');
    const ltxt = $('loadingText');
    const diag = $('diagText');
    const retry = $('diagRetryBtn');
    const diagScreen = $('diagScreenBtn');
    const diagAdmin = $('diagAdminBtn');
    const diagDownload = $('diagDownloadBtn');
    const stopOverlayBtn = $('diagStopBtn');

    dot.className = 'status-dot';
    txt.className = 'status-value';
    diag.classList.add('hidden');
    retry.classList.add('hidden');
    diagScreen.classList.add('hidden');
    diagAdmin.classList.add('hidden');
    diagDownload.classList.add('hidden');
    stopOverlayBtn.classList.add('hidden');
    spinner.classList.remove('hidden');

    if (st === 'playing') {
      dot.classList.add('connected');
      conn.textContent = t('status.streaming');
      txt.textContent = t('status.streaming');
      txt.classList.add('success');
      loading.classList.add('hidden');
      markStep(4, 'complete');
    } else if (st === 'connecting' || st === 'buffering') {
      dot.classList.add('warn');
      const key = st === 'connecting' ? 'status.connecting' : 'status.buffering';
      conn.textContent = t(key);
      txt.textContent = t(key);
      txt.classList.add('warning');
      // Nao cobre a tela com loading durante micro-buffering se ja ha imagem
      const hasVideo = (video.readyState >= 2 && video.videoWidth > 0) ||
        (mjpegImg && !mjpegImg.classList.contains('hidden') && mjpegImg.complete && mjpegImg.naturalWidth > 0);
      loading.classList.toggle('hidden', st === 'buffering' && hasVideo);
      ltxt.textContent = t(key);
      if (st === 'connecting' && !isViewer) stopOverlayBtn.classList.remove('hidden');
    } else if (st === 'reconnecting') {
      dot.classList.add('warn');
      const label = t('status.reconnecting', { s: info.seconds || 3 });
      conn.textContent = label;
      txt.textContent = label;
      txt.classList.add('warning');
      loading.classList.remove('hidden');
      ltxt.textContent = label;
      if (info.detail || info.code) {
        const diagKey = `diag.${info.code || 'network'}`;
        diag.textContent = info.detail ? `${t(diagKey)} (${info.detail})` : t(diagKey);
        diag.classList.remove('hidden');
      }
      if (!isViewer) {
        if (info.code === 'mixed') {
          diagScreen.classList.remove('hidden');
          diagAdmin.classList.remove('hidden');
          diagDownload.classList.remove('hidden');
        } else {
          retry.classList.remove('hidden');
        }
        stopOverlayBtn.classList.remove('hidden');
      }
    } else if (st === 'paused') {
      conn.textContent = t('status.paused');
      txt.textContent = t('status.paused');
      loading.classList.add('hidden');
    } else if (st === 'frozen' || st === 'error') {
      conn.textContent = t(st === 'frozen' ? 'status.frozen' : 'status.error');
      txt.textContent = conn.textContent;
      txt.classList.add('error');
      loading.classList.remove('hidden');
      spinner.classList.add('hidden');
      ltxt.textContent = conn.textContent;
      const diagKey = `diag.${info.code || (st === 'frozen' ? 'frozen' : 'network')}`;
      diag.textContent = info.detail ? `${t(diagKey)} (${info.detail})` : t(diagKey);
      diag.classList.remove('hidden');
      if (!isViewer) {
        if (info.code === 'mixed') {
          diagScreen.classList.remove('hidden');
          diagAdmin.classList.remove('hidden');
          diagDownload.classList.remove('hidden');
        } else {
          retry.classList.remove('hidden');
        }
        stopOverlayBtn.classList.remove('hidden');
      }
    } else {
      conn.textContent = t('status.disconnected');
      txt.textContent = t('status.idle');
      loading.classList.remove('hidden');
      spinner.classList.add('hidden');
      ltxt.textContent = t('status.disconnected');
      if (!isViewer && getActiveProfile()) retry.classList.remove('hidden');
    }

    const playBtn = $('playBtn');
    const stopped = st === 'idle' || player.mode === 'idle';
    const paused = stopped || player.paused;
    playBtn.textContent = paused ? '▶' : '⏸';
    playBtn.setAttribute('data-tip', t(paused ? 'btn.play' : 'btn.pause'));
    playBtn.setAttribute('aria-label', t(paused ? 'btn.play' : 'btn.pause'));
    $('stopBtn').disabled = stopped;
  }

  player.on('state', (st, info) => {
    renderPlayerState(st, info);
    if (st === 'playing' && share.role === 'host') share.refreshHostStream();
  });
  player.on('stats', (s) => {
    $('fpsStatus').textContent = s.fps ? `${s.fps}` : '-';
    $('resStatus').textContent = s.width && s.height ? `${s.width}x${s.height}` : '-';
    $('speedStatus').textContent = s.speed ? `${s.speed.toFixed(1)} KB/s` : '-';
    $('droppedStatus').textContent = s.dropped != null ? String(s.dropped) : '-';
    $('uptimeStatus').textContent = s.uptime ? formatDuration(s.uptime) : '-';

    const lat = $('latencyStatus');
    if (s.buffer != null) {
      lat.textContent = `${s.buffer.toFixed(2)}s`;
      lat.className = 'status-value ' + (s.buffer > 2.5 ? 'error' : s.buffer > 1.2 ? 'warning' : 'success');
    } else {
      lat.textContent = '-';
      lat.className = 'status-value';
    }
  });
  player.on('frozen', () => {
    if (!isViewer && $('monEnable').checked) monitor.notifyUser('Fenix Cam', t('monitor.frozenAlert'));
  });
  $('diagRetryBtn').addEventListener('click', () => {
    if (player.mode === 'idle') startActiveProfile();
    else player.reconnect();
  });
  $('diagStopBtn').addEventListener('click', () => {
    if (screenStudio.active) screenStudio.stopAll();
    else player.stop();
  });
  $('diagScreenBtn').addEventListener('click', () => {
    openTab('share');
    $('addScreenBtn').click();
  });
  $('diagAdminBtn').addEventListener('click', () => {
    if (adminSession) $('adminConnectBtn').click();
    else $('adminBtn').click();
  });

  // ---------- Controles da barra ----------
  $('playBtn').addEventListener('click', () => {
    if (player.mode === 'idle') {
      if (!isViewer) startActiveProfile();
      return;
    }
    player.togglePause();
    renderPlayerState(player.paused ? 'paused' : 'playing');
  });
  $('stopBtn').addEventListener('click', () => {
    if (screenStudio.active) screenStudio.stopAll();
    else player.stop();
  });
  $('reconnectBtn').addEventListener('click', () => {
    if (player.mode === 'idle') startActiveProfile();
    else player.reconnect();
  });
  $('screenQuickBtn').addEventListener('click', () => {
    openTab('share');
    if (!screenStudio.active) $('addScreenBtn').click();
  });
  $('fullscreenBtn').addEventListener('click', () => {
    if (!document.fullscreenElement) stage.requestFullscreen().catch(() => {});
    else document.exitFullscreen().catch(() => {});
  });
  $('pipBtn').addEventListener('click', async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (document.pictureInPictureEnabled) await video.requestPictureInPicture();
    } catch (e) { toast(e.message, 'warn'); }
  });
  $('snapshotBtn').addEventListener('click', () => {
    const res = capture.snapshot();
    if (res === 'tainted') toast(t('toast.mjpegNoCors'), 'warn', 6000);
    else if (res) toast(t('toast.snapshot'), 'success');
  });
  $('recordBtn').addEventListener('click', () => {
    const res = capture.toggleRecord();
    if (res === 'tainted') toast(t('toast.mjpegNoCors'), 'warn', 6000);
    else if (res === null) toast(t('toast.safariHost'), 'warn');
    else if (res === true) toast(t('toast.recStart'));
    else if (res === false) toast(t('toast.recStop'), 'success');
  });
  capture.on('record', ({ active, time }) => {
    $('hudRec').classList.toggle('hidden', !active);
    $('hudRecTime').textContent = time;
    $('recordBtn').classList.toggle('recording', active);
    $('recordBtn').setAttribute('data-tip', t(active ? 'btn.stopRecord' : 'btn.record'));
  });

  $('timelapseBtn').addEventListener('click', async () => {
    const iv = Number($('tlInterval').value) || 5;
    const fps = Number($('tlFps').value) || 24;
    const res = await capture.toggleTimelapse(iv, fps);
    if (res.busy) return;
    if (res.started) toast(t('toast.tlStart', { s: iv }));
    else if (res.count === 0) toast(t('toast.tlEmpty'), 'warn');
    else toast(t('toast.tlStop', { n: res.count }), 'success');
  });
  capture.on('timelapseLimit', ({ count }) => toast(t('toast.tlLimit', { n: count }), 'warn', 6000));
  capture.on('timelapse', ({ active, count }) => {
    $('hudTl').classList.toggle('hidden', !active);
    $('hudTlText').textContent = `TL ${count}`;
    $('timelapseBtn').classList.toggle('active', active);
    $('timelapseBtn').setAttribute('data-tip', t(active ? 'btn.stopTimelapse' : 'btn.timelapse'));
  });

  $('rotateBtn').addEventListener('click', () => {
    const rot = renderer.rotate90();
    $('imgRotation').value = String(rot);
    saveImagePrefs();
  });
  $('zoomResetBtn').addEventListener('click', () => renderer.resetZoom());
  renderer.on('zoom', (z) => {
    $('hudZoom').classList.toggle('hidden', z <= 1.02);
    $('hudZoomText').textContent = `${z.toFixed(1)}x`;
  });

  $('configBtn').addEventListener('click', () => openConfigModal(false));
  $('toggleLogBtn').addEventListener('click', () => {
    debugLog.classList.toggle('hidden');
    $('toggleLogBtn').classList.toggle('active', !debugLog.classList.contains('hidden'));
  });

  // ---------- Abas laterais ----------
  const tabs = Array.from(document.querySelectorAll('.tab'));
  let activeTab = 'chat';
  let unreadChat = 0;

  function openTab(name) {
    activeTab = name;
    tabs.forEach((tab) => {
      const sel = tab.id === `tab-${name}`;
      tab.setAttribute('aria-selected', String(sel));
      $(tab.getAttribute('aria-controls')).hidden = !sel;
    });
    monitor.setSparkVisible(!isViewer && name === 'monitor');
    if (name === 'chat') {
      unreadChat = 0;
      $('chatBadge').classList.add('hidden');
    }
  }
  tabs.forEach((tab) => tab.addEventListener('click', () => openTab(tab.id.replace('tab-', ''))));

  // ---------- Ajustes de imagem e overlays ----------
  const IMG_SLIDERS = [
    ['imgBrightness', 'outBrightness', 'brightness', (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`],
    ['imgContrast', 'outContrast', 'contrast', (v) => `${Math.round(v * 100)}%`],
    ['imgSaturation', 'outSaturation', 'saturation', (v) => `${Math.round(v * 100)}%`],
    ['imgGamma', 'outGamma', 'gamma', (v) => Number(v).toFixed(2)],
    ['imgHue', 'outHue', 'hue', (v) => `${v}°`],
    ['imgSharpness', 'outSharpness', 'sharpness', (v) => `${Math.round(v * 100)}%`]
  ];

  function syncImageControls(opts) {
    IMG_SLIDERS.forEach(([id, out, key, fmt]) => {
      $(id).value = opts[key];
      $(out).textContent = fmt(opts[key]);
    });
    $('imgNight').checked = !!opts.night;
    $('imgDenoise').checked = !!opts.denoise;
    $('imgRotation').value = String(opts.rotation || 0);
    $('imgFlipH').checked = !!opts.flipH;
    $('imgFlipV').checked = !!opts.flipV;
  }

  let watermarkDataUrl = '';

  function getBroadcastMeta() {
    const o = renderer.options;
    return {
      watermark: $('ovWatermarkInput').value.trim(),
      watermarkImg: watermarkDataUrl || '',
      clock: $('ovClockChk').checked,
      rotation: o.rotation || 0,
      flipH: !!o.flipH,
      flipV: !!o.flipV
    };
  }

  function saveImagePrefs() {
    const key = `img:${activeProfileId || 'viewer'}`;
    store.set(key, {
      ...renderer.options,
      grid: $('ovGridChk').checked,
      cross: $('ovCrossChk').checked,
      clock: $('ovClockChk').checked,
      watermark: $('ovWatermarkInput').value,
      watermarkImg: watermarkDataUrl
    });
    if (share.role === 'host') share.updateMeta(getBroadcastMeta());
  }

  function loadImagePrefs() {
    const saved = store.get(`img:${activeProfileId || 'viewer'}`, {});
    renderer.setOptions(saved);
    syncImageControls(renderer.options);
    $('ovGridChk').checked = !!saved.grid;
    $('ovCrossChk').checked = !!saved.cross;
    $('ovClockChk').checked = !!saved.clock;
    $('ovWatermarkInput').value = saved.watermark || '';
    watermarkDataUrl = saved.watermarkImg || '';
    applyOverlays();
  }

  function applyOverlays() {
    $('ovGrid').classList.toggle('hidden', !$('ovGridChk').checked);
    $('ovCross').classList.toggle('hidden', !$('ovCrossChk').checked);
    const showClock = $('ovClockChk').checked;
    $('ovClock').classList.toggle('hidden', !showClock);
    if (showClock) $('ovClock').textContent = new Date().toLocaleTimeString();
    const wm = $('ovWatermarkInput').value.trim();
    const imgEl = $('ovWatermarkImg');
    const txtEl = $('ovWatermarkText');
    if (watermarkDataUrl) {
      imgEl.src = watermarkDataUrl;
      imgEl.classList.remove('hidden');
      $('ovWatermarkImgClear').classList.remove('hidden');
    } else {
      imgEl.removeAttribute('src');
      imgEl.classList.add('hidden');
      $('ovWatermarkImgClear').classList.add('hidden');
    }
    txtEl.textContent = wm;
    txtEl.classList.toggle('hidden', !wm);
    $('ovWatermark').classList.toggle('hidden', !wm && !watermarkDataUrl);
  }

  setInterval(() => {
    if ($('ovClockChk').checked) $('ovClock').textContent = new Date().toLocaleTimeString();
  }, 1000);

  IMG_SLIDERS.forEach(([id, out, key, fmt]) => {
    $(id).addEventListener('input', () => {
      const val = Number($(id).value);
      $(out).textContent = fmt(val);
      renderer.setOptions({ [key]: val });
      saveImagePrefs();
    });
  });

  ['imgNight', 'imgDenoise', 'imgFlipH', 'imgFlipV'].forEach((id) => {
    const map = { imgNight: 'night', imgDenoise: 'denoise', imgFlipH: 'flipH', imgFlipV: 'flipV' };
    $(id).addEventListener('change', () => {
      renderer.setOptions({ [map[id]]: $(id).checked });
      saveImagePrefs();
    });
  });
  $('imgRotation').addEventListener('change', () => {
    renderer.setOptions({ rotation: Number($('imgRotation').value) });
    saveImagePrefs();
  });
  ['ovGridChk', 'ovCrossChk', 'ovClockChk', 'ovWatermarkInput'].forEach((id) => {
    $(id).addEventListener('input', () => { applyOverlays(); saveImagePrefs(); });
  });
  $('ovWatermarkImgBtn').addEventListener('click', () => $('ovWatermarkFile').click());
  $('ovWatermarkImgClear').addEventListener('click', () => {
    watermarkDataUrl = '';
    $('ovWatermarkFile').value = '';
    applyOverlays();
    saveImagePrefs();
  });
  $('ovWatermarkFile').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 140;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const webp = c.toDataURL('image/webp', 0.88);
        watermarkDataUrl = webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/png');
        applyOverlays();
        saveImagePrefs();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
  $('imgResetBtn').addEventListener('click', () => {
    syncImageControls(renderer.resetOptions());
    $('ovGridChk').checked = false;
    $('ovCrossChk').checked = false;
    $('ovClockChk').checked = false;
    $('ovWatermarkInput').value = '';
    watermarkDataUrl = '';
    $('ovWatermarkFile').value = '';
    applyOverlays();
    saveImagePrefs();
  });

  // ---------- Monitoramento, Wake Lock e PWA ----------
  const monCfg = store.get('monitor', { enabled: false, sensitivity: 5, idleMinutes: 5, sound: true });
  $('monEnable').checked = monCfg.enabled;
  $('monSensitivity').value = monCfg.sensitivity;
  $('outSensitivity').textContent = monCfg.sensitivity;
  $('monIdle').value = monCfg.idleMinutes;
  $('outIdle').textContent = `${monCfg.idleMinutes}m`;
  $('monSound').checked = monCfg.sound !== false;
  monitor.setConfig({ enabled: monCfg.enabled, sensitivity: monCfg.sensitivity, idleMinutes: monCfg.idleMinutes, soundAlert: monCfg.sound !== false });

  function saveMon() {
    const c = {
      enabled: $('monEnable').checked,
      sensitivity: Number($('monSensitivity').value),
      idleMinutes: Number($('monIdle').value),
      sound: $('monSound').checked
    };
    $('outSensitivity').textContent = c.sensitivity;
    $('outIdle').textContent = `${c.idleMinutes}m`;
    store.set('monitor', c);
    monitor.setConfig({ enabled: c.enabled, sensitivity: c.sensitivity, idleMinutes: c.idleMinutes, soundAlert: c.sound });
  }
  ['monEnable', 'monSensitivity', 'monIdle', 'monSound'].forEach((id) => $(id).addEventListener('input', saveMon));

  monitor.on('tick', ({ idleSec }) => {
    $('monState').textContent = idleSec < 10 ? t('monitor.active') : formatDuration(idleSec);
  });
  monitor.on('idle', ({ minutes }) => {
    const msg = t('monitor.idleAlert', { m: minutes });
    toast(msg, 'warn', 7000);
    monitor.notifyUser('Fenix Cam', msg);
  });

  $('notifyBtn').addEventListener('click', async () => {
    const perm = await monitor.requestNotifications();
    toast(perm === 'granted' ? t('toast.saved') : perm, perm === 'granted' ? 'success' : 'warn');
  });
  $('wakeLockChk').addEventListener('change', async () => {
    if ($('wakeLockChk').checked) {
      if (!(await monitor.setWakeLock(true))) $('wakeLockChk').checked = false;
    } else {
      await monitor.setWakeLock(false);
    }
  });
  monitor.on('wakelock', (on) => { $('wakeLockChk').checked = !!on; });

  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstall = e;
    $('installBtn').classList.remove('hidden');
  });
  $('installBtn').addEventListener('click', async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    await deferredInstall.userChoice;
    deferredInstall = null;
    $('installBtn').classList.add('hidden');
  });

  // ---------- Compartilhamento P2P + Chat + Reacoes ----------
  const DEFAULT_PUBLIC_VIEWER_URL = 'https://fenixcam.vercel.app/';
  const savedViewerUrl = store.get('viewerUrl', '');
  $('shareViewerUrl').value = savedViewerUrl || (location.protocol === 'file:' ? DEFAULT_PUBLIC_VIEWER_URL : '');
  $('shareViewerUrl').addEventListener('change', () => store.set('viewerUrl', $('shareViewerUrl').value.trim()));

  function getPublicViewerBase() {
    const raw = $('shareViewerUrl').value.trim();
    if (raw) return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    return location.protocol === 'file:' ? DEFAULT_PUBLIC_VIEWER_URL : (location.origin + location.pathname);
  }

  const savedNick = store.get('nick', '');
  $('nickInput').value = savedNick;
  function updateChatNickPill(name) {
    const pill = $('chatMyNick');
    const clean = (name || '').trim();
    pill.textContent = clean;
    pill.classList.toggle('hidden', !clean);
  }
  updateChatNickPill(savedNick);

  $('nickInput').addEventListener('input', () => {
    $('nickInput').removeAttribute('aria-invalid');
  });
  $('nickInput').addEventListener('change', () => {
    const n = $('nickInput').value.trim();
    store.set('nick', n);
    updateChatNickPill(n);
    if (n) share.setNick(n);
  });

  function buildShareLinks(roomId) {
    const candidate = getPublicViewerBase();
    let u;
    try {
      u = new URL(candidate, location.href);
    } catch (e) {
      u = new URL(DEFAULT_PUBLIC_VIEWER_URL);
    }
    u.searchParams.set('room', roomId);
    if ($('sharePassword').value) u.searchParams.set('pw', '1');
    const obs = new URL(u.toString());
    obs.searchParams.set('obs', '1');
    return { shareUrl: u.toString(), obsUrl: obs.toString() };
  }

  function appendChat(item) {
    const list = $('chatList');
    const div = document.createElement('div');
    if (item.system) {
      div.className = 'msg system';
      div.textContent = item.system;
    } else {
      div.className = item.self ? 'msg self' : 'msg';
      const tm = document.createElement('span');
      tm.className = 'time';
      tm.textContent = new Date(item.time || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      div.appendChild(tm);
      if (item.fromHost && !item.self) {
        const tag = document.createElement('span');
        tag.className = 'host-tag';
        tag.textContent = t('chat.hostTag');
        div.appendChild(tag);
      }
      const who = document.createElement('span');
      who.className = 'who';
      who.style.color = item.self ? 'var(--orange)' : colorFromString(item.userId || item.name);
      who.textContent = `${item.self ? t('chat.you') : item.name}: `;
      div.appendChild(who);
      div.appendChild(document.createTextNode(item.text));
    }
    list.appendChild(div);
    while (list.children.length > 200) list.firstChild.remove();
    list.scrollTop = list.scrollHeight;

    // Sobreposicao em tela cheia / OBS
    if (document.fullscreenElement || isObs) {
      const ov = $('chatOverlay');
      ov.classList.remove('hidden');
      const clone = div.cloneNode(true);
      ov.appendChild(clone);
      setTimeout(() => { clone.remove(); if (!ov.children.length) ov.classList.add('hidden'); }, 9000);
    }

    if (!item.self && !item.system && activeTab !== 'chat') {
      unreadChat += 1;
      $('chatBadge').textContent = String(unreadChat);
      $('chatBadge').classList.remove('hidden');
    }
    if (!item.self && !item.system && $('chatSound').checked) beep(660, 0.08, 0.06);
  }

  function spawnReaction(emoji) {
    const layer = $('reactionsLayer');
    const el = document.createElement('span');
    el.className = 'reaction';
    el.textContent = emoji;
    el.style.left = `${12 + Math.random() * 76}%`;
    el.style.setProperty('--dx', `${(Math.random() - 0.5) * 90}px`);
    layer.appendChild(el);
    setTimeout(() => el.remove(), 3300);
  }

  function setChatEnabled(on) {
    $('chatInput').disabled = !on;
    $('chatSend').disabled = !on;
    $('chatState').textContent = t(on ? 'chat.live' : 'chat.notLive');
  }

  share.on('ready', ({ roomId, isHost }) => {
    setChatEnabled(true);
    $('liveBadge').classList.remove('hidden');
    if (isHost) {
      const { shareUrl, obsUrl } = buildShareLinks(roomId);
      $('shareLink').value = shareUrl;
      $('obsLink').value = obsUrl;
      $('shareLiveBox').classList.remove('hidden');
      share.renderQr($('qrBox'), shareUrl);
    }
  });

  let audioNotified = false;
  function updateAudioButton() {
    const btn = $('audioBtn');
    const ms = video.srcObject;
    const hasAudio = !!(ms && ms.getAudioTracks && ms.getAudioTracks().length > 0);
    btn.classList.toggle('hidden', !isViewer || !hasAudio);
    btn.textContent = video.muted ? '🔇' : '🔊';
    btn.classList.toggle('audio-pulse', hasAudio && video.muted);
    const key = video.muted ? 'btn.unmute' : 'btn.mute';
    btn.setAttribute('data-tip', t(key));
    btn.setAttribute('aria-label', t(key));
  }

  $('audioBtn').addEventListener('click', () => {
    video.muted = !video.muted;
    video.play().catch(() => {});
    updateAudioButton();
  });

  share.on('stopped', () => {
    setChatEnabled(false);
    $('liveBadge').classList.add('hidden');
    $('shareLiveBox').classList.add('hidden');
    $('viewerList').innerHTML = '';
    $('liveViewers').textContent = '👁 0';
    $('chatViewers').textContent = '';
    $('goLiveBtn').textContent = t('share.goLive');
    video.muted = true;
    audioNotified = false;
    $('audioBtn').classList.add('hidden');
  });

  share.on('viewers', (list) => {
    if (list.length > 0) clearTimeout(viewerJoinTimer);
    $('liveViewers').textContent = `👁 ${list.length}`;
    $('chatViewers').textContent = `👁 ${list.length}`;
    const renderList = (box, useRemoteKick) => {
      box.innerHTML = '';
      list.forEach((v) => {
        const row = document.createElement('div');
        row.className = 'viewer-item';
        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = v.name;
        const btn = document.createElement('button');
        btn.className = 'btn btn-danger btn-sm';
        btn.textContent = t('chat.kick');
        btn.onclick = () => (useRemoteKick ? sendAdminCmd('kick', { userId: v.userId }) : share.kick(v.userId));
        row.append(name, btn);
        box.appendChild(row);
      });
    };
    renderList($('viewerList'), false);
    renderList($('admViewerList'), share.role === 'viewer');
  });

  share.on('system', (ev) => {
    appendChat({ system: t(ev.type === 'join' ? 'chat.joined' : 'chat.left', { name: ev.name }) });
  });
  share.on('chat', appendChat);
  share.on('reaction', ({ emoji }) => spawnReaction(emoji));
  share.on('stream', (remoteStream) => {
    const hasVideo = remoteStream.getVideoTracks().length > 0;
    const hasAudio = remoteStream.getAudioTracks().length > 0;
    if (!hasVideo && hasAudio && video.srcObject && video.srcObject.addTrack) {
      remoteStream.getAudioTracks().forEach((at) => video.srcObject.addTrack(at));
    } else {
      player.setStream(remoteStream);
    }
    updateAudioButton();
    if (isViewer && hasAudio && video.muted && !audioNotified) {
      audioNotified = true;
      toast(t('screen.audioAvail'), 'info', 5500);
    }
  });
  share.on('meta', (meta) => {
    if (share.role !== 'viewer') return;
    if (meta.watermark !== undefined) $('ovWatermarkInput').value = meta.watermark || '';
    if (meta.watermarkImg !== undefined) watermarkDataUrl = meta.watermarkImg || '';
    if (meta.clock !== undefined) $('ovClockChk').checked = !!meta.clock;
    applyOverlays();
    if (meta.rotation !== undefined || meta.flipH !== undefined || meta.flipV !== undefined) {
      renderer.setOptions({
        rotation: meta.rotation ?? renderer.options.rotation,
        flipH: meta.flipH ?? renderer.options.flipH,
        flipV: meta.flipV ?? renderer.options.flipV
      });
    }
  });
  share.on('error', (err) => {
    if (err.code === 'room-full') toast(t('toast.roomFull'), 'error');
    else if (err.code === 'decrypt-failed') {
      toast(t('toast.wrongPass'), 'error');
      share.stop();
      if (isViewer) openRoomPassModal(true, true);
    }
    else if (err.code === 'banned') {
      toast(t('chat.kicked'), 'error');
      share.stop();
      player.stop();
    }
  });

  // ---------- Estudio de Tela(s) + Webcam + Mixer de Audio ----------
  function renderScreenStudioUI(st) {
    $('stopScreenBtn').classList.toggle('hidden', !st.active);
    $('screenQuickBtn').classList.toggle('active', st.active);
    $('screenLayout').value = st.layout;
    $('screenQuality').value = st.quality;
    $('micToggleBtn').textContent = t(st.micActive ? 'screen.micOn' : 'screen.micOff');
    $('micMuteBtn').classList.toggle('hidden', !st.micActive);
    $('micMuteBtn').textContent = t(st.micMuted ? 'screen.micUnmute' : 'screen.micMute');

    const list = $('screenSourceList');
    list.innerHTML = '';
    list.classList.toggle('hidden', !st.sources.length);
    st.sources.forEach((src) => {
      const row = document.createElement('div');
      row.className = `source-item${src.primary ? ' primary' : ''}`;
      const icon = src.kind === 'webcam' ? '📹' : '🖥️';
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = `${icon} ${src.label}`;
      row.appendChild(name);
      if (!src.primary) {
        const pri = document.createElement('button');
        pri.type = 'button';
        pri.className = 'btn btn-secondary btn-sm';
        pri.textContent = '⭐';
        pri.title = t('screen.primary');
        pri.onclick = () => screenStudio.makePrimary(src.id);
        row.appendChild(pri);
      }
      const rem = document.createElement('button');
      rem.type = 'button';
      rem.className = 'btn btn-danger btn-sm';
      rem.textContent = '✕';
      rem.title = t('screen.remove');
      rem.onclick = () => screenStudio.removeSource(src.id);
      row.appendChild(rem);
      list.appendChild(row);
    });
  }

  screenStudio.on('change', (st) => {
    renderScreenStudioUI(st);
    if (st.active && st.stream) {
      $('screenFileWarn').classList.add('hidden');
      player.setStream(st.stream, { localPreview: true });
      $('urlStatus').textContent = t('screen.active');
      if (share.role === 'host') share.replaceHostStream(st.stream, $('shareProcessed').checked);
    } else if (player.mode === 'local-stream') {
      player.stop();
      if (location.protocol === 'https:' && (!getActiveProfile() || /^(http|ws)$/i.test(getActiveProfile().protocol))) {
        renderPlayerState('error', { code: 'mixed' });
      }
    }
  });

  function handleScreenError(e) {
    if (!e) return;
    if (e.name === 'NotAllowedError' || e.name === 'AbortError') return;
    if (e.message === 'MAX_SOURCES') toast(t('screen.maxSources'), 'warn');
    else if (e.message === 'SECURE_CONTEXT_REQUIRED') {
      $('screenFileWarn').classList.remove('hidden');
      toast(t('screen.needHttps'), 'warn', 6000);
    } else {
      toast(e.message, 'error');
    }
  }

  $('addScreenBtn').addEventListener('click', () => {
    screenStudio.addScreen({ systemAudio: $('screenSysAudio').checked }).catch(handleScreenError);
  });
  $('addWebcamBtn').addEventListener('click', () => {
    screenStudio.addWebcam().catch(handleScreenError);
  });
  $('stopScreenBtn').addEventListener('click', () => screenStudio.stopAll());
  $('screenLayout').addEventListener('change', (e) => screenStudio.setLayout(e.target.value));
  $('screenQuality').addEventListener('change', (e) => screenStudio.setQuality(e.target.value));
  $('micToggleBtn').addEventListener('click', () => {
    screenStudio.toggleMic().catch(handleScreenError);
  });
  $('micMuteBtn').addEventListener('click', () => screenStudio.toggleMicMute());

  $('goLiveBtn').addEventListener('click', async () => {
    if (share.active) { await share.stop(); return; }
    const hostNick = $('nickInput').value.trim() || (adminSession && adminSession.nick ? adminSession.nick.trim() : '');
    if (hostNick.length < 2) {
      openTab('chat');
      $('nickInput').setAttribute('aria-invalid', 'true');
      $('nickInput').focus();
      toast(t('chat.needNick'), 'warn');
      return;
    }
    $('nickInput').value = hostNick;
    store.set('nick', hostNick);
    updateChatNickPill(hostNick);
    $('goLiveBtn').disabled = true;
    try {
      await share.startHost({
        roomName: adminSession ? adminSession.roomId : undefined,
        password: $('sharePassword').value,
        maxUsers: Number($('shareMax').value) || 8,
        processed: $('shareProcessed').checked,
        customStream: screenStudio.active ? screenStudio.stream : null,
        nick: hostNick,
        meta: getBroadcastMeta(),
        adminBeacon: adminSession ? { roomId: adminSession.roomId, hmacKey: adminSession.hmacKey } : null,
        turnUrl: $('turnUrl').value.trim(),
        turnUser: $('turnUser').value.trim(),
        turnPass: $('turnPass').value
      });
      $('goLiveBtn').textContent = t('share.stopLive');
    } catch (e) {
      toast(
        e.message === 'MJPEG_NO_CORS' ? t('toast.mjpegNoCors')
          : (e.message === 'NO_CAPTURE_STREAM' ? t('toast.safariHost') : e.message),
        'error',
        7000
      );
    } finally {
      $('goLiveBtn').disabled = false;
    }
  });

  $('shareAllowChat').addEventListener('change', () => share.updateMeta({ allowChat: $('shareAllowChat').checked }));
  $('shareSlow').addEventListener('change', () => share.updateMeta({ slowSec: Number($('shareSlow').value) }));
  $('copyLinkBtn').addEventListener('click', async () => {
    const ok = await copyText($('shareLink').value);
    toast(t(ok ? 'toast.copied' : 'toast.copyFail'), ok ? 'success' : 'error');
  });
  $('copyObsBtn').addEventListener('click', async () => {
    const ok = await copyText($('obsLink').value);
    toast(t(ok ? 'toast.copied' : 'toast.copyFail'), ok ? 'success' : 'error');
  });

  $('chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const nick = $('nickInput').value.trim();
    if (!nick) {
      $('nickInput').setAttribute('aria-invalid', 'true');
      $('nickInput').focus();
      toast(t('chat.needNick'), 'warn');
      return;
    }
    store.set('nick', nick);
    share.setNick(nick);
    const res = share.sendChat($('chatInput').value);
    if (res.ok) $('chatInput').value = '';
    else if (res.reason === 'slow') toast(t('chat.slowWarn', { s: res.wait }), 'warn');
    else if (res.reason === 'disabled') toast(t('chat.disabled'), 'warn');
  });

  $('reactionBar').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-emoji]');
    if (btn) share.sendReaction(btn.dataset.emoji);
  });

  // ---------- Modal de configuracao ----------
  function updateCfgPreview() {
    $('cfgPreview').textContent = buildUrl($('cfgProtocol').value, $('cfgHost').value, $('cfgPath').value);
  }
  ['cfgProtocol', 'cfgHost', 'cfgPath'].forEach((id) => $(id).addEventListener('input', updateCfgPreview));

  function openConfigModal(forceNew) {
    editingNewProfile = !!forceNew || !profiles.length;
    const p = editingNewProfile ? DEFAULT_PROFILE : (getActiveProfile() || DEFAULT_PROFILE);
    $('cfgPreset').value = 'custom';
    $('cfgName').value = editingNewProfile ? '' : (p.name || '');
    $('cfgProtocol').value = p.protocol || 'http';
    $('cfgHost').value = p.host || '';
    $('cfgPath').value = p.path || '';
    $('cfgFormat').value = p.format || 'auto';
    $('cfgError').classList.add('hidden');
    $('cfgDeleteBtn').classList.toggle('hidden', editingNewProfile || profiles.length <= 1);
    updateCfgPreview();
    $('configModal').classList.add('open');
    $('cfgHost').focus();
  }

  $('cfgPreset').addEventListener('change', (e) => {
    const preset = PRESETS[e.target.value];
    if (!preset) return;
    $('cfgName').value = preset.name;
    $('cfgProtocol').value = preset.protocol;
    $('cfgPath').value = preset.path;
    $('cfgFormat').value = preset.format;
    updateCfgPreview();
  });

  function closeModals(force = false) {
    document.querySelectorAll('.modal.open').forEach((m) => {
      if (!force && m.id === 'roomPassModal') return; // espectador precisa validar entrada
      m.classList.remove('open');
    });
  }

  function validateCfgForm() {
    const host = $('cfgHost').value.trim();
    const path = $('cfgPath').value.trim();
    const err = $('cfgError');
    if (!isValidHost(host)) {
      err.textContent = t('toast.invalidHost');
      err.classList.remove('hidden');
      $('cfgHost').setAttribute('aria-invalid', 'true');
      return null;
    }
    $('cfgHost').removeAttribute('aria-invalid');
    if (!isValidPortPath(path)) {
      err.textContent = t('toast.invalidPort');
      err.classList.remove('hidden');
      $('cfgPath').setAttribute('aria-invalid', 'true');
      return null;
    }
    $('cfgPath').removeAttribute('aria-invalid');
    err.classList.add('hidden');
    return {
      name: $('cfgName').value.trim() || host,
      protocol: $('cfgProtocol').value,
      host,
      path,
      format: $('cfgFormat').value || 'auto'
    };
  }

  $('cfgTestBtn').addEventListener('click', async () => {
    const data = validateCfgForm();
    if (!data) return;
    const url = buildUrl(data.protocol, data.host, data.path);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    try {
      await fetch(url, { mode: 'no-cors', signal: ctrl.signal });
      toast(t('toast.testOk'), 'success');
    } catch (e) {
      toast(t('toast.testFail'), 'error');
    } finally {
      clearTimeout(timer);
    }
  });

  $('cfgSaveBtn').addEventListener('click', () => {
    const data = validateCfgForm();
    if (!data) return;
    if (editingNewProfile) {
      const id = `p-${randomId(5)}`;
      profiles.push({ id, ...data });
      activeProfileId = id;
    } else {
      const p = getActiveProfile();
      if (p) Object.assign(p, data);
    }
    store.set('profiles', profiles);
    closeModals();
    toast(t('toast.saved'), 'success');
    startActiveProfile();
  });

  $('cfgNewBtn').addEventListener('click', () => openConfigModal(true));
  $('cfgDefaultBtn').addEventListener('click', () => {
    const p = PRESETS.anycubic;
    $('cfgPreset').value = 'anycubic';
    $('cfgName').value = p.name;
    $('cfgProtocol').value = p.protocol;
    $('cfgPath').value = p.path;
    $('cfgFormat').value = p.format;
    updateCfgPreview();
  });
  $('cfgDeleteBtn').addEventListener('click', () => {
    if (profiles.length <= 1) return;
    profiles = profiles.filter((p) => p.id !== activeProfileId);
    activeProfileId = profiles[0].id;
    store.set('profiles', profiles);
    closeModals();
    startActiveProfile();
  });
  $('cfgCancelBtn').addEventListener('click', closeModals);

  // Modais gerais e tema
  $('themeBtn').addEventListener('click', () => applyTheme(theme === 'dark' ? 'light' : 'dark'));
  $('shortcutsBtn').addEventListener('click', () => $('shortcutsModal').classList.add('open'));
  document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', () => closeModals()));
  document.querySelectorAll('.modal').forEach((m) => m.addEventListener('click', (e) => {
    if (e.target === m && m.id !== 'roomPassModal') closeModals();
  }));

  // ---------- Atalhos de teclado ----------
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeModals(); return; }
    if (document.querySelector('.modal.open')) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase();
    if (e.code === 'Space') { e.preventDefault(); $('playBtn').click(); }
    else if (k === 'f') $('fullscreenBtn').click();
    else if (k === 'p') $('pipBtn').click();
    else if (k === 's') $('snapshotBtn').click();
    else if (k === 'v') $('recordBtn').click();
    else if (k === 't') $('timelapseBtn').click();
    else if (k === 'r' && !isViewer) $('reconnectBtn').click();
    else if (k === 'o') $('rotateBtn').click();
    else if (k === '0') $('zoomResetBtn').click();
    else if (e.key === '+' || e.key === '=') renderer.zoomBy(0.35);
    else if (e.key === '-') renderer.zoomBy(-0.35);
    else if (k === 'c') openTab('chat');
    else if (k === 'l') $('toggleLogBtn').click();
    else if (e.key === '?') $('shortcutsModal').classList.add('open');
  });

  // ---------- Admin (Cofre local AES-GCM + Pareamento + Comandos remotos HMAC) ----------
  let adminSession = null;
  let adminModalMode = 'login'; // 'setup' | 'login'
  let remoteAllowChat = true;

  function isValidVault(v) {
    return !!(v && typeof v.salt === 'string' && v.salt && typeof v.iv === 'string' && v.iv && typeof v.data === 'string' && v.data);
  }

  function getActiveVault() {
    const local = store.get('adminVault', null);
    if (isValidVault(local)) return local;
    if (isValidVault(RC.VAULT)) return RC.VAULT;
    return null;
  }

  function renderAdminModalTexts() {
    const isSetup = adminModalMode === 'setup';
    $('adminModalTitle').textContent = t(isSetup ? 'admin.createTitle' : 'admin.title');
    $('adminModalSub').textContent = t(isSetup ? 'admin.createSubtitle' : 'admin.subtitle');
    $('admNickField').classList.toggle('hidden', !isSetup);
    $('admPassConfirmField').classList.toggle('hidden', !isSetup);
    $('admPass').setAttribute('autocomplete', isSetup ? 'new-password' : 'current-password');
    $('admLoginBtn').textContent = t(isSetup ? 'admin.createBtn' : 'admin.enter');
    const hasVault = !!getActiveVault();
    $('admSwitchModeBtn').classList.toggle('hidden', isSetup && !hasVault);
    $('admSwitchModeBtn').textContent = t(isSetup ? 'admin.switchToLogin' : 'admin.switchToCreate');
  }

  function openAdminModal(forceMode) {
    const hasVault = !!getActiveVault();
    adminModalMode = forceMode || (hasVault ? 'login' : 'setup');
    $('admError').classList.add('hidden');
    $('admPass').value = '';
    $('admPassConfirm').value = '';
    if (adminModalMode === 'setup' && !$('admNick').value.trim()) {
      $('admNick').value = $('nickInput').value.trim() || store.get('nick', '');
    }
    $('admImportDetails').open = false;
    $('admImportInput').value = '';
    renderAdminModalTexts();
    $('adminModal').classList.add('open');
    if (adminModalMode === 'setup') {
      ($('admNick').value.trim() ? $('admUser') : $('admNick')).focus();
    } else {
      ($('admUser').value.trim() ? $('admPass') : $('admUser')).focus();
    }
  }

  function applyAdminSession(session) {
    adminSession = session || null;
    document.body.classList.toggle('is-admin', !!session);
    $('adminBtnText').textContent = t(session ? 'admin.logged' : 'admin.login');
    $('adminUserLabel').textContent = session ? session.user : '';
    share.setAuthKey(session ? session.hmacKey : '');
    if (session) {
      try { sessionStorage.setItem('rc.adminSession', JSON.stringify(session)); } catch (e) { /* ignora */ }
      if (session.nick && !$('nickInput').value.trim()) {
        $('nickInput').value = session.nick;
        store.set('nick', session.nick);
        updateChatNickPill(session.nick);
      }
    } else {
      $('admPairBox').classList.add('hidden');
      try { sessionStorage.removeItem('rc.adminSession'); } catch (e) { /* ignora */ }
      if (activeTab === 'admin') openTab('chat');
    }
  }

  try {
    const savedSess = sessionStorage.getItem('rc.adminSession');
    if (savedSess) applyAdminSession(JSON.parse(savedSess));
  } catch (e) { /* ignora */ }

  async function sendAdminCmd(action, args = {}) {
    if (!adminSession) return;
    if (share.role === 'host') {
      execAdminCommand(action, args);
      return;
    }
    const ok = await share.sendCommand(action, args);
    toast(t(ok ? 'admin.cmdSent' : 'chat.notLive'), ok ? 'success' : 'warn');
  }

  function execAdminCommand(action, args) {
    if (action === 'playPause') $('playBtn').click();
    else if (action === 'reconnect') $('reconnectBtn').click();
    else if (action === 'stop') player.stop();
    else if (action === 'allowChat') {
      $('shareAllowChat').checked = !!args.value;
      share.updateMeta({ allowChat: !!args.value });
    } else if (action === 'stopLive') {
      share.stop();
    } else if (action === 'kick' && args.userId) {
      share.kick(args.userId);
    }
  }

  share.on('command', ({ action, args }) => {
    addLog(`Remote Admin command: ${action}`, 'info');
    execAdminCommand(action, args);
  });

  $('adminBtn').addEventListener('click', () => {
    if (adminSession) { openTab('admin'); return; }
    openAdminModal();
  });

  $('admSwitchModeBtn').addEventListener('click', () => {
    $('admError').classList.add('hidden');
    adminModalMode = adminModalMode === 'setup' ? 'login' : 'setup';
    renderAdminModalTexts();
  });

  $('admLoginBtn').addEventListener('click', async () => {
    const u = $('admUser').value.trim();
    const p = $('admPass').value;
    const err = $('admError');
    err.classList.add('hidden');

    if (adminModalMode === 'setup') {
      const nick = $('admNick').value.trim();
      const p2 = $('admPassConfirm').value;
      if (nick.length < 2) { err.textContent = t('chat.needNick'); err.classList.remove('hidden'); $('admNick').focus(); return; }
      if (!u) { err.textContent = t('admin.needUser'); err.classList.remove('hidden'); $('admUser').focus(); return; }
      if (p.length < 6) { err.textContent = t('admin.passShort'); err.classList.remove('hidden'); $('admPass').focus(); return; }
      if (p !== p2) { err.textContent = t('admin.passMismatch'); err.classList.remove('hidden'); $('admPassConfirm').focus(); return; }
      $('admLoginBtn').disabled = true;
      try {
        const vault = await RC.auth.createVault(u, p, { nick });
        store.set('adminVault', vault);
        const session = await RC.auth.unlockVault(vault, u, p);
        applyAdminSession(session);
        closeModals();
        openTab('admin');
        toast(t('admin.created'), 'success');
      } catch (e) {
        err.textContent = e.message;
        err.classList.remove('hidden');
      } finally {
        $('admLoginBtn').disabled = false;
      }
      return;
    }

    const vault = getActiveVault();
    if (!vault) {
      adminModalMode = 'setup';
      renderAdminModalTexts();
      return;
    }
    $('admLoginBtn').disabled = true;
    try {
      const session = await RC.auth.unlockVault(vault, u, p);
      applyAdminSession(session);
      closeModals();
      openTab('admin');
      toast(t('admin.logged'), 'success');
    } catch (e) {
      err.textContent = t('admin.wrong');
      err.classList.remove('hidden');
    } finally {
      $('admLoginBtn').disabled = false;
    }
  });
  $('admPass').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      if (adminModalMode === 'setup') $('admPassConfirm').focus();
      else $('admLoginBtn').click();
    }
  });
  $('admPassConfirm').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('admLoginBtn').click();
  });

  $('admImportBtn').addEventListener('click', () => {
    const raw = $('admImportInput').value.trim();
    const err = $('admError');
    try {
      const vault = RC.auth.decodeVaultToken(raw);
      store.set('adminVault', vault);
      $('admImportInput').value = '';
      $('admImportDetails').open = false;
      err.classList.add('hidden');
      adminModalMode = 'login';
      renderAdminModalTexts();
      toast(t('admin.vaultImported'), 'success', 5000);
      $('admUser').focus();
    } catch (e) {
      err.textContent = t('admin.vaultInvalid');
      err.classList.remove('hidden');
    }
  });

  $('adminLogoutBtn').addEventListener('click', () => applyAdminSession(null));

  $('admForgetBtn').addEventListener('click', () => {
    store.remove('adminVault');
    applyAdminSession(null);
    toast(t('admin.forgotten'), 'info');
  });

  $('admPairBtn').addEventListener('click', () => {
    const vault = getActiveVault();
    if (!vault) return;
    const token = RC.auth.encodeVaultToken(vault);
    let pairUrl = '';
    try {
      const u = new URL(getPublicViewerBase(), location.href);
      u.searchParams.set('vault', token);
      pairUrl = u.toString();
    } catch (e) { /* usa token puro */ }
    const pairValue = pairUrl || token;
    $('admPairLink').value = pairValue;
    $('admPairBox').classList.remove('hidden');
    if (pairUrl) {
      share.renderQr($('admPairQr'), pairUrl);
    } else {
      $('admPairQr').innerHTML = '';
      toast(t('admin.pairNeedUrl'), 'warn', 6000);
    }
  });

  $('admCopyPairBtn').addEventListener('click', async () => {
    const ok = await copyText($('admPairLink').value);
    toast(t(ok ? 'toast.copied' : 'toast.copyFail'), ok ? 'success' : 'error');
  });

  $('adminConnectBtn').addEventListener('click', async () => {
    if (!adminSession) return;
    const btn = $('adminConnectBtn');
    btn.disabled = true;
    renderPlayerState('connecting');
    try {
      const found = await share.discoverAdminRoom({ roomId: adminSession.roomId, hmacKey: adminSession.hmacKey });
      isViewer = true;
      document.body.classList.add('viewer');
      loadImagePrefs();
      renderPlayerState('connecting');
      await share.joinViewer({ roomId: found.roomId, password: found.password, nick: adminSession.nick || $('nickInput').value.trim() || 'Admin' });
      openTab('admin');
    } catch (e) {
      renderPlayerState('idle');
      toast(t('toast.adminOffline'), 'error', 5000);
    } finally {
      btn.disabled = false;
    }
  });

  $('admPlayBtn').addEventListener('click', () => sendAdminCmd('playPause'));
  $('admReconnectBtn').addEventListener('click', () => sendAdminCmd('reconnect'));
  $('admStopBtn').addEventListener('click', () => sendAdminCmd('stop'));
  $('admChatToggleBtn').addEventListener('click', () => {
    remoteAllowChat = !remoteAllowChat;
    sendAdminCmd('allowChat', { value: remoteAllowChat });
  });
  $('admStopLiveBtn').addEventListener('click', () => sendAdminCmd('stopLive'));

  $('vGenerateBtn').addEventListener('click', async () => {
    const nick = $('vNewNick').value.trim() || (adminSession && adminSession.nick) || $('nickInput').value.trim();
    const u = $('vNewUser').value.trim();
    const p = $('vNewPass').value;
    if (!u || p.length < 6) { toast(t('admin.passShort'), 'error'); return; }
    const vault = await RC.auth.createVault(u, p, {
      nick,
      roomId: adminSession ? adminSession.roomId : undefined,
      hmacKey: adminSession ? adminSession.hmacKey : undefined
    });
    store.set('adminVault', vault);
    const code = `/* Fenix Cam - cofre criptografado (AES-256-GCM + PBKDF2-SHA256) */\n(function (root) {\n  const RC = (root.RC = root.RC || {});\n  RC.VAULT = ${JSON.stringify(vault, null, 2)};\n})(typeof window !== 'undefined' ? window : globalThis);\n`;
    downloadBlob(new Blob([code], { type: 'application/javascript' }), 'vault.js');
    toast(t('admin.vaultSaved'), 'success', 6000);
  });

  // Atualiza textos dinamicos ao trocar de idioma
  onLangChange(() => {
    renderPlayerState(lastPlayerState, lastPlayerInfo);
    syncStepsVisibility();
    $('goLiveBtn').textContent = t(share.active ? 'share.stopLive' : 'share.goLive');
    $('adminBtnText').textContent = t(adminSession ? 'admin.logged' : 'admin.login');
    if ($('adminModal').classList.contains('open')) renderAdminModalTexts();
    renderScreenStudioUI({
      active: screenStudio.active,
      sources: screenStudio.sources,
      layout: screenStudio.layout,
      quality: screenStudio.quality,
      micActive: screenStudio.micActive,
      micMuted: screenStudio.micMuted
    });
    updateAudioButton();
  });

  // Encerramento limpo
  window.addEventListener('pagehide', () => {
    screenStudio.stopAll();
    player.destroy();
    monitor.destroy();
    if (share.active) share.stop();
    renderer.destroy();
  });

  // ---------- Modal de entrada da sala (espectador: apelido + senha opcional) ----------
  let roomRequiresPw = params.get('pw') === '1';
  let viewerJoinTimer = null;

  function showRoomError(msg) {
    $('roomPassError').textContent = msg;
    $('roomPassError').classList.remove('hidden');
  }

  function openRoomPassModal(showErrMsg, requirePw = roomRequiresPw) {
    clearTimeout(viewerJoinTimer);
    roomRequiresPw = !!requirePw;
    $('roomPassTitle').textContent = t(roomRequiresPw ? 'share.passPromptTitle' : 'share.joinTitle');
    $('roomJoinDesc').textContent = t(roomRequiresPw ? 'share.passPromptDesc' : 'share.joinDesc');
    $('roomPassField').classList.remove('hidden');
    if (showErrMsg) showRoomError(typeof showErrMsg === 'string' ? showErrMsg : t('toast.wrongPass'));
    else $('roomPassError').classList.add('hidden');
    $('roomNickInput').value = $('nickInput').value.trim() || store.get('nick', '');
    $('roomPassInput').value = '';
    $('roomPassBtn').disabled = false;
    $('roomPassModal').classList.add('open');
    ($('roomNickInput').value ? $('roomPassInput') : $('roomNickInput')).focus();
  }

  function joinAsViewer(password, nick) {
    const cleanNick = (nick || $('nickInput').value || '').trim();
    if (cleanNick) {
      $('nickInput').value = cleanNick;
      store.set('nick', cleanNick);
      updateChatNickPill(cleanNick);
    }
    clearTimeout(viewerJoinTimer);
    renderPlayerState('connecting');
    // Se nao receber stream em 12s (sala inexistente ou senha errada silenciosa), reabre o modal
    viewerJoinTimer = setTimeout(() => {
      if (isViewer && !isObs && player.state !== 'playing') {
        share.stop();
        renderPlayerState('idle');
        openRoomPassModal(t('toast.roomTimeout'), roomRequiresPw);
      }
    }, 12000);
    share.joinViewer({ roomId: roomParam, password: password || undefined, nick: cleanNick || 'Viewer' })
      .catch((e) => {
        clearTimeout(viewerJoinTimer);
        if (isViewer && !isObs) openRoomPassModal(e.message, roomRequiresPw);
        else toast(e.message, 'error');
      });
  }

  share.on('stream', () => clearTimeout(viewerJoinTimer));

  $('roomPassBtn').addEventListener('click', () => {
    const nick = $('roomNickInput').value.trim();
    if (nick.length < 2) {
      $('roomNickInput').setAttribute('aria-invalid', 'true');
      $('roomNickInput').focus();
      showRoomError(t('chat.needNick'));
      return;
    }
    $('roomNickInput').removeAttribute('aria-invalid');
    const pw = $('roomPassInput').value;
    if (roomRequiresPw && !pw) {
      $('roomPassInput').setAttribute('aria-invalid', 'true');
      $('roomPassInput').focus();
      showRoomError(t('toast.needPass'));
      return;
    }
    $('roomPassInput').removeAttribute('aria-invalid');
    $('roomPassBtn').disabled = true;
    closeModals(true);
    joinAsViewer(pw || undefined, nick);
  });
  $('roomNickInput').addEventListener('input', () => {
    $('roomNickInput').removeAttribute('aria-invalid');
    $('roomPassError').classList.add('hidden');
  });
  $('roomPassInput').addEventListener('input', () => {
    $('roomPassInput').removeAttribute('aria-invalid');
    $('roomPassError').classList.add('hidden');
  });
  $('roomNickInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('roomPassInput').focus();
  });
  $('roomPassInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('roomPassBtn').click(); });

  // ---------- Inicializacao ----------
  let importedVaultFromUrl = false;
  const vaultParam = params.get('vault');
  if (vaultParam) {
    try {
      const imported = RC.auth.decodeVaultToken(vaultParam);
      store.set('adminVault', imported);
      importedVaultFromUrl = true;
      toast(t('admin.vaultImported'), 'success', 6000);
    } catch (e) {
      toast(t('admin.vaultInvalid'), 'error', 5000);
    }
    try {
      const cleanUrl = new URL(location.href);
      cleanUrl.searchParams.delete('vault');
      history.replaceState({}, '', cleanUrl.toString());
    } catch (e) { /* ignora */ }
  }

  renderProfileSelect();

  if (isViewer) {
    loadImagePrefs();
    openTab('chat');
    const pass = params.get('pass') || undefined;
    if (isObs) {
      joinAsViewer(pass, 'OBS');
    } else {
      renderPlayerState('idle');
      openRoomPassModal(false, params.get('pw') === '1' && !pass);
    }
  } else if (location.protocol === 'https:' && (!getActiveProfile() || /^(http|ws)$/i.test(getActiveProfile().protocol))) {
    // Em HTTPS (Vercel / GitHub Pages) com perfil HTTP local, evita tentativa bloqueada por Mixed Content
    loadImagePrefs();
    openTab(adminSession ? 'admin' : 'chat');
    renderPlayerState('error', { code: 'mixed' });
    if (importedVaultFromUrl && !adminSession) openAdminModal('login');
  } else {
    startActiveProfile();
    if (importedVaultFromUrl && !adminSession) openAdminModal('login');
  }
})(window);
