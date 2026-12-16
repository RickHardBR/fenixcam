/* Remote Cam - utilitarios compartilhados (sem dependencias) */
(function (root) {
  'use strict';
  const RC = (root.RC = root.RC || {});

  /** Monta a URL do stream a partir de protocolo, host e porta/caminho. */
  function buildUrl(protocol, host, portPath) {
    const proto = (protocol || 'http').toLowerCase();
    const cleanHost = String(host || '').trim().replace(/^[a-z]+:\/\//i, '').replace(/\/+$/, '');
    let url = `${proto}://${cleanHost}`;
    const value = String(portPath || '').trim();
    if (value) {
      if (value.startsWith('/')) url += value;
      else if (value.startsWith(':')) url += value;
      else url += `:${value}`;
    }
    return url;
  }

  /** Valida IPv4, IPv6 entre colchetes ou nome de dominio/host. */
  function isValidHost(host) {
    const h = String(host || '').trim().replace(/^[a-z]+:\/\//i, '').replace(/\/+$/, '');
    if (!h || h.length > 253) return false;
    const ipv4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
    const ipv6 = /^\[[0-9a-f:.]+\]$/i;
    const hostname = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i;
    if (/^[\d.]+$/.test(h)) return ipv4.test(h);
    return ipv6.test(h) || hostname.test(h);
  }

  /** Valida o campo porta/caminho (ex.: 18088/flv, /flv, 8080). */
  function isValidPortPath(value) {
    const v = String(value || '').trim();
    if (!v) return true;
    if (v.startsWith('/')) return /^\/[\w\-./?=&%~]*$/.test(v);
    const m = v.replace(/^:/, '').match(/^(\d{1,5})(\/[\w\-./?=&%~]*)?$/);
    return !!m && Number(m[1]) >= 1 && Number(m[1]) <= 65535;
  }

  /** Detecta bloqueio de conteudo misto (pagina HTTPS tentando HTTP/WS). */
  function isMixedContent(pageProtocol, streamUrl) {
    return pageProtocol === 'https:' && /^(http|ws):\/\//i.test(String(streamUrl || ''));
  }

  /** Detecta o formato do stream pela URL ou opcao explicita ('auto'|'flv'|'mpegts'|'mjpeg'). */
  function detectStreamFormat(url, explicitFormat) {
    const fmt = String(explicitFormat || 'auto').toLowerCase();
    if (fmt === 'mjpeg' || fmt === 'mpegts' || fmt === 'flv') return fmt;
    const u = String(url || '');
    if (/action=stream|mjpeg|mjpg|\/stream(\?|$)|:81\/|webcam\d*\/?\?|crowsnest/i.test(u)) return 'mjpeg';
    if (/\.ts(\?|$)|\/ts(\?|$)|mpegts/i.test(u)) return 'mpegts';
    return 'flv';
  }

  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

  function formatDuration(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
  }

  /** Gera id aleatorio legivel (sem caracteres ambiguos). */
  function randomId(len = 8) {
    const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
    const bytes = new Uint8Array(len);
    (root.crypto || globalThis.crypto).getRandomValues(bytes);
    return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  }

  /** Cor HSL estavel a partir de um texto (para apelidos no chat). */
  function colorFromString(str) {
    let hash = 0;
    for (const ch of String(str)) hash = (hash * 31 + ch.codePointAt(0)) | 0;
    return `hsl(${Math.abs(hash) % 360} 75% 62%)`;
  }

  /** Sanitiza texto de chat: remove controles, limita tamanho. */
  function sanitizeText(text, max = 300) {
    return String(text == null ? '' : text)
      .replace(/[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
      .trim()
      .slice(0, max);
  }

  /** Persistencia simples em localStorage com JSON e prefixo. */
  const store = {
    prefix: 'rc.',
    get(key, fallback) {
      try {
        const raw = root.localStorage && root.localStorage.getItem(this.prefix + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set(key, value) {
      try { root.localStorage && root.localStorage.setItem(this.prefix + key, JSON.stringify(value)); } catch (e) { /* cota cheia */ }
    },
    remove(key) {
      try { root.localStorage && root.localStorage.removeItem(this.prefix + key); } catch (e) { /* ignora */ }
    }
  };

  /** Rate limiter por chave (ex.: mensagens por peer) com limpeza de entradas antigas. */
  function createRateLimiter(minIntervalMs) {
    const last = new Map();
    return function allow(key, now = Date.now(), interval = minIntervalMs) {
      const prev = last.get(key) || 0;
      if (now - prev < interval) return false;
      last.set(key, now);
      if (last.size > 200) {
        const cutoff = now - Math.max(interval * 2, 60000);
        for (const [k, ts] of last) {
          if (ts < cutoff) last.delete(k);
        }
      }
      return true;
    };
  }

  /** Emissor de eventos minimalista. */
  function createEmitter() {
    const map = new Map();
    return {
      on(evt, fn) { if (!map.has(evt)) map.set(evt, new Set()); map.get(evt).add(fn); return () => map.get(evt).delete(fn); },
      emit(evt, ...args) { (map.get(evt) || []).forEach((fn) => { try { fn(...args); } catch (e) { console.error(e); } }); }
    };
  }

  /** Baixa um Blob com nome de arquivo. */
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function timestampForFile(d = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  }

  /** Toast nao bloqueante (substitui alert). */
  function toast(message, type = 'info', ms = 3500) {
    if (typeof document === 'undefined') return;
    const box = document.getElementById('toasts');
    if (!box) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => el.remove(), ms);
  }

  /** Bipe curto via WebAudio (alertas e chat). */
  let audioCtx = null;
  function beep(freq = 880, duration = 0.12, volume = 0.08) {
    try {
      audioCtx = audioCtx || new (root.AudioContext || root.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.value = freq;
      gain.gain.value = volume;
      osc.connect(gain).connect(audioCtx.destination);
      osc.start();
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
      osc.stop(audioCtx.currentTime + duration + 0.02);
    } catch (e) { /* sem audio */ }
  }

  /** Copia texto com fallback caso Clipboard API nao esteja disponivel. */
  async function copyText(text) {
    try {
      if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
        await root.navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* tenta fallback */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch (e) { return false; }
  }

  RC.utils = {
    buildUrl, isValidHost, isValidPortPath, isMixedContent, detectStreamFormat, clamp, formatDuration, randomId,
    colorFromString, sanitizeText, store, createRateLimiter, createEmitter, downloadBlob,
    timestampForFile, toast, beep, copyText
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = RC.utils;
})(typeof window !== 'undefined' ? window : globalThis);
