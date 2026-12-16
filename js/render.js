/* Remote Cam - processador WebGL (AMD FidelityFX CAS + filtros + modo noturno) e zoom/pan */
(function (root) {
  'use strict';
  const RC = (root.RC = root.RC || {});

  const DEFAULTS = {
    brightness: 0,
    contrast: 1,
    saturation: 1,
    gamma: 1,
    hue: 0,
    sharpness: 0.25,
    night: false,
    denoise: false,
    rotation: 0,
    flipH: false,
    flipV: false
  };

  const VERT = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      v_uv.y = 1.0 - v_uv.y;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  // Fragment shader: denoise leve + AMD FidelityFX CAS + brilho/contraste/saturacao/gama/matiz/noturno
  const FRAG = `
    precision mediump float;
    uniform sampler2D u_tex;
    uniform vec2 u_texel;
    uniform float u_sharp;
    uniform float u_bright;
    uniform float u_contrast;
    uniform float u_sat;
    uniform float u_gamma;
    uniform float u_hue;
    uniform float u_night;
    uniform float u_denoise;
    varying vec2 v_uv;

    vec3 sampleClean(vec2 uv) {
      vec3 c = texture2D(u_tex, uv).rgb;
      if (u_denoise < 0.5) return c;
      vec3 n = texture2D(u_tex, uv + vec2(0.0, -u_texel.y)).rgb;
      vec3 s = texture2D(u_tex, uv + vec2(0.0,  u_texel.y)).rgb;
      vec3 e = texture2D(u_tex, uv + vec2( u_texel.x, 0.0)).rgb;
      vec3 w = texture2D(u_tex, uv + vec2(-u_texel.x, 0.0)).rgb;
      vec3 avg = (n + s + e + w) * 0.25;
      float diff = length(c - avg);
      return mix(avg, c, smoothstep(0.03, 0.14, diff));
    }

    vec3 cas(vec2 uv, vec3 e) {
      if (u_sharp <= 0.001) return e;
      vec3 b = texture2D(u_tex, uv + vec2(0.0, -u_texel.y)).rgb;
      vec3 d = texture2D(u_tex, uv + vec2(-u_texel.x, 0.0)).rgb;
      vec3 f = texture2D(u_tex, uv + vec2( u_texel.x, 0.0)).rgb;
      vec3 h = texture2D(u_tex, uv + vec2(0.0,  u_texel.y)).rgb;
      vec3 mn = min(min(min(b, d), min(f, h)), e);
      vec3 mx = max(max(max(b, d), max(f, h)), e);
      vec3 amp = clamp(min(mn, 1.0 - mx) / max(mx, vec3(0.0001)), 0.0, 1.0);
      amp = sqrt(amp);
      vec3 w = amp * (-mix(0.0, 0.16, u_sharp));
      return clamp((e + (b + d + f + h) * w) / (1.0 + 4.0 * w), 0.0, 1.0);
    }

    vec3 hueShift(vec3 col, float rad) {
      const vec3 k = vec3(0.57735);
      float c = cos(rad);
      return col * c + cross(k, col) * sin(rad) + k * dot(k, col) * (1.0 - c);
    }

    void main() {
      vec3 c = sampleClean(v_uv);
      c = cas(v_uv, c);
      if (u_night > 0.5) {
        c = pow(clamp(c, 0.0, 1.0), vec3(0.62));
        c = (c - 0.5) * 1.15 + 0.53;
      }
      c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / max(u_gamma, 0.1)));
      c = (c - 0.5) * u_contrast + 0.5 + u_bright;
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(luma), c, u_sat);
      if (abs(u_hue) > 0.5) c = hueShift(c, radians(u_hue));
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }
  `;

  function createRenderer(stage, viewport, video, canvas, mjpegImg) {
    const { clamp, createEmitter } = RC.utils;
    const events = createEmitter();
    let opts = { ...DEFAULTS };
    let gl = null;
    let prog = null;
    let tex = null;
    let uniforms = {};
    let useWebGL = false;
    let rafId = 0;
    let forceCanvas = false;
    let dirty = true;
    let lastVideoTime = -1;
    let lastImgSrc = '';
    let lastMjpegDrawAt = 0;
    let mjpegTainted = false;

    // Zoom & pan
    let zoom = 1;
    let panX = 0;
    let panY = 0;
    const pointers = new Map();
    let pinchStartDist = 0;
    let pinchStartZoom = 1;

    function initGL() {
      try {
        gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, alpha: false, antialias: false });
        if (!gl) return false;
        const compile = (type, src) => {
          const s = gl.createShader(type);
          gl.shaderSource(s, src);
          gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
          return s;
        };
        prog = gl.createProgram();
        gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
        gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
        gl.useProgram(prog);

        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, 'a_pos');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

        tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

        ['u_tex', 'u_texel', 'u_sharp', 'u_bright', 'u_contrast', 'u_sat', 'u_gamma', 'u_hue', 'u_night', 'u_denoise']
          .forEach((n) => { uniforms[n] = gl.getUniformLocation(prog, n); });
        return true;
      } catch (e) {
        gl = null;
        return false;
      }
    }

    useWebGL = initGL();

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      useWebGL = false;
      gl = null;
      applyCssFallback();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      useWebGL = initGL();
      dirty = true;
    });

    if ('requestVideoFrameCallback' in HTMLVideoElement.prototype) {
      const markFrame = () => {
        dirty = true;
        video.requestVideoFrameCallback(markFrame);
      };
      video.requestVideoFrameCallback(markFrame);
    }

    function needsShader() {
      if (forceCanvas) return true;
      return opts.sharpness > 0.001 || opts.brightness !== 0 || opts.contrast !== 1 ||
        opts.saturation !== 1 || opts.gamma !== 1 || opts.hue !== 0 || opts.night || opts.denoise;
    }

    function applyTransform() {
      const rot = opts.rotation || 0;
      const sx = opts.flipH ? -1 : 1;
      const sy = opts.flipV ? -1 : 1;
      const portrait = rot === 90 || rot === 270;
      stage.classList.toggle('rot-portrait', portrait);

      const w = stage.clientWidth || 1;
      const h = stage.clientHeight || 1;
      const maxX = Math.max(0, (w * zoom - w) / 2);
      const maxY = Math.max(0, (h * zoom - h) / 2);
      panX = clamp(panX, -maxX, maxX);
      panY = clamp(panY, -maxY, maxY);

      const fitScale = portrait && w > 0 ? (h / w) : 1;

      // Mantem centro consistente independente de pan
      viewport.style.transformOrigin = 'center center';
      viewport.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom * fitScale}) rotate(${rot}deg) scale(${sx}, ${sy})`;
      events.emit('zoom', zoom);
    }

    function isMjpegReady() {
      return !!(mjpegImg && !mjpegImg.classList.contains('hidden') && mjpegImg.complete && mjpegImg.naturalWidth > 0);
    }

    function isVideoReady() {
      return !!(video && !video.classList.contains('hidden') && video.readyState >= 2 && video.videoWidth > 0);
    }

    function applyCssFallback(target) {
      const el = target || (isMjpegReady() ? mjpegImg : video);
      if (!el) return;
      const b = 1 + opts.brightness + (opts.night ? 0.25 : 0);
      const c = opts.contrast * (opts.night ? 1.15 : 1);
      el.style.filter = `brightness(${b}) contrast(${c}) saturate(${opts.saturation}) hue-rotate(${opts.hue}deg)`;
    }

    function drawWebGLFrame() {
      if (!gl) return false;
      const mjpegMode = isMjpegReady();
      const srcEl = mjpegMode ? mjpegImg : (isVideoReady() ? video : null);
      if (!srcEl) return false;
      if (mjpegMode) {
        if (mjpegImg.src !== lastImgSrc) {
          lastImgSrc = mjpegImg.src;
          mjpegTainted = false;
        }
        if (mjpegTainted) return false;
      } else {
        mjpegTainted = false;
      }
      const w = mjpegMode ? mjpegImg.naturalWidth : video.videoWidth;
      const h = mjpegMode ? mjpegImg.naturalHeight : video.videoHeight;
      if (!w || !h) return false;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      try {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcEl);
      } catch (e) {
        if (mjpegMode) mjpegTainted = true;
        return false;
      }
      gl.uniform1i(uniforms.u_tex, 0);
      gl.uniform2f(uniforms.u_texel, 1 / canvas.width, 1 / canvas.height);
      gl.uniform1f(uniforms.u_sharp, opts.sharpness);
      gl.uniform1f(uniforms.u_bright, opts.brightness);
      gl.uniform1f(uniforms.u_contrast, opts.contrast);
      gl.uniform1f(uniforms.u_sat, opts.saturation);
      gl.uniform1f(uniforms.u_gamma, opts.gamma);
      gl.uniform1f(uniforms.u_hue, opts.hue);
      gl.uniform1f(uniforms.u_night, opts.night ? 1 : 0);
      gl.uniform1f(uniforms.u_denoise, opts.denoise ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (mjpegMode) lastMjpegDrawAt = performance.now();
      else lastVideoTime = video.currentTime;
      dirty = false;
      return true;
    }

    function renderLoop() {
      const mjpegMode = isMjpegReady();
      const hasFrame = mjpegMode || isVideoReady();
      let active = useWebGL && needsShader() && hasFrame && !(mjpegMode && mjpegTainted);

      if (active) {
        const now = performance.now();
        const shouldDraw = !document.hidden && (
          dirty || (mjpegMode ? (now - lastMjpegDrawAt >= 40) : (video.currentTime !== lastVideoTime))
        );
        if (shouldDraw && !drawWebGLFrame() && mjpegMode && mjpegTainted) {
          active = false;
        }
      }

      canvas.classList.toggle('hidden', !active);
      if (mjpegMode) {
        mjpegImg.style.opacity = active ? '0' : '1';
        mjpegImg.style.position = active ? 'absolute' : '';
        if (!active && (!useWebGL || mjpegTainted)) applyCssFallback(mjpegImg);
        else if (!active) mjpegImg.style.filter = '';
      } else {
        video.style.opacity = active ? '0' : '1';
        video.style.position = active ? 'absolute' : '';
        if (!useWebGL) applyCssFallback(video);
        if (mjpegImg) {
          mjpegImg.style.opacity = '';
          mjpegImg.style.position = '';
          mjpegImg.style.filter = '';
        }
      }
      rafId = requestAnimationFrame(renderLoop);
    }

    rafId = requestAnimationFrame(renderLoop);

    // Interacoes de zoom e pan no palco
    stage.addEventListener('wheel', (e) => {
      if (e.target.closest('button, input, a, .loading-indicator')) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      const next = clamp(zoom * factor, 1, 6);
      if (next === 1) { panX = 0; panY = 0; }
      zoom = next;
      applyTransform();
    }, { passive: false });

    stage.addEventListener('dblclick', (e) => {
      if (e.target.closest('button, input, a, .loading-indicator')) return;
      if (zoom > 1.05) { zoom = 1; panX = 0; panY = 0; }
      else { zoom = 2.5; }
      applyTransform();
    });

    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input, a, .loading-indicator')) return;
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignora */ }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        pinchStartDist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        pinchStartZoom = zoom;
      }
    });

    stage.addEventListener('pointermove', (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1 && zoom > 1) {
        panX += e.clientX - prev.x;
        panY += e.clientY - prev.y;
        applyTransform();
      } else if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        zoom = clamp(pinchStartZoom * (dist / pinchStartDist), 1, 6);
        applyTransform();
      }
    });

    const endPtr = (e) => { pointers.delete(e.pointerId); };
    stage.addEventListener('pointerup', endPtr);
    stage.addEventListener('pointercancel', endPtr);

    return {
      DEFAULTS,
      on: events.on,
      get backend() { return useWebGL ? 'WebGL CAS' : 'CSS Filter'; },
      get options() { return { ...opts }; },
      get zoom() { return zoom; },
      setOptions(next) {
        opts = { ...DEFAULTS, ...opts, ...next };
        dirty = true;
        applyTransform();
        if (!useWebGL) applyCssFallback();
      },
      resetOptions() {
        opts = { ...DEFAULTS };
        dirty = true;
        applyTransform();
        if (!useWebGL) applyCssFallback();
        return { ...opts };
      },
      setForceCanvas(v) { forceCanvas = !!v; dirty = true; },
      ensureCanvasReady() {
        forceCanvas = true;
        dirty = true;
        const mjpegMode = isMjpegReady();
        if (useWebGL && (mjpegMode || isVideoReady())) {
          if (drawWebGLFrame()) {
            canvas.classList.remove('hidden');
            const activeMedia = mjpegMode ? mjpegImg : video;
            activeMedia.style.opacity = '0';
            activeMedia.style.position = 'absolute';
            return true;
          }
        }
        return false;
      },
      zoomBy(delta) {
        zoom = clamp(zoom + delta, 1, 6);
        if (zoom === 1) { panX = 0; panY = 0; }
        applyTransform();
      },
      resetZoom() { zoom = 1; panX = 0; panY = 0; applyTransform(); },
      rotate90() { opts.rotation = ((opts.rotation || 0) + 90) % 360; dirty = true; applyTransform(); return opts.rotation; },
      /** Retorna o elemento com a imagem atual (canvas WebGL se ativo, senao video ou mjpeg). */
      getSourceElement() {
        const mjpegMode = isMjpegReady();
        if (useWebGL && needsShader() && !(mjpegMode && mjpegTainted) && canvas.width > 0) return canvas;
        return mjpegMode ? mjpegImg : video;
      },
      destroy() { cancelAnimationFrame(rafId); }
    };
  }

  RC.createRenderer = createRenderer;
})(typeof window !== 'undefined' ? window : globalThis);
