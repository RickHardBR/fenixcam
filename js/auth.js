/* Fenix Cam - cofre criptografado (PBKDF2 + AES-256-GCM) e assinatura HMAC-SHA256 */
(function (root) {
  'use strict';
  const RC = (root.RC = root.RC || {});
  const ITERATIONS = 310000;

  function getSubtle() {
    const c = root.crypto || globalThis.crypto;
    if (!c || !c.subtle) throw new Error('Web Crypto API indisponivel (use HTTPS ou localhost/file)');
    return { c, subtle: c.subtle };
  }

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function toB64(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let bin = '';
    for (let i = 0; i < u8.length; i += 1) bin += String.fromCharCode(u8[i]);
    return btoa(bin);
  }

  function fromB64(str) {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }

  function toHex(bytes) {
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function randomHex(byteLen = 32) {
    const { c } = getSubtle();
    const buf = new Uint8Array(byteLen);
    c.getRandomValues(buf);
    return toHex(buf);
  }

  async function deriveAesKey(username, password, saltBytes, iterations = ITERATIONS) {
    const { subtle } = getSubtle();
    const cred = `${String(username).trim().toLowerCase()}:${String(password)}`;
    const baseKey = await subtle.importKey('raw', enc.encode(cred), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey(
      { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  /** Criptografa um objeto payload em um cofre seguro para salvar no GitHub. */
  async function createVault(username, password, extra = {}) {
    const { c, subtle } = getSubtle();
    const salt = new Uint8Array(16);
    const iv = new Uint8Array(12);
    c.getRandomValues(salt);
    c.getRandomValues(iv);

    const payload = {
      user: String(username).trim().toLowerCase(),
      nick: String(extra.nick || '').trim(),
      roomId: extra.roomId || `fenix-${randomHex(8)}`,
      hmacKey: extra.hmacKey || randomHex(32),
      createdAt: Date.now()
    };

    const key = await deriveAesKey(username, password, salt, ITERATIONS);
    const cipher = await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(payload)));
    return {
      v: 1,
      iter: ITERATIONS,
      salt: toB64(salt),
      iv: toB64(iv),
      data: toB64(cipher)
    };
  }

  /** Descriptografa o cofre; lanca erro se usuario ou senha estiverem incorretos. */
  async function unlockVault(vault, username, password) {
    if (!vault || !vault.salt || !vault.iv || !vault.data) throw new Error('INVALID_VAULT');
    const { subtle } = getSubtle();
    const key = await deriveAesKey(username, password, fromB64(vault.salt), vault.iter || ITERATIONS);
    const plain = await subtle.decrypt({ name: 'AES-GCM', iv: fromB64(vault.iv) }, key, fromB64(vault.data));
    const parsed = JSON.parse(dec.decode(plain));
    if (parsed.user !== String(username).trim().toLowerCase()) throw new Error('USER_MISMATCH');
    return parsed;
  }

  /** Assina um comando remoto com HMAC-SHA256 + timestamp + nonce anti-replay. */
  async function signCommand(hmacKeyHex, action, args = {}) {
    const { subtle } = getSubtle();
    const msg = { action, args, ts: Date.now(), nonce: randomHex(8) };
    const key = await subtle.importKey('raw', enc.encode(hmacKeyHex), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = await subtle.sign('HMAC', key, enc.encode(JSON.stringify(msg)));
    return { ...msg, sig: toB64(sig) };
  }

  /** Verifica assinatura e janela de tempo (30s) de um comando recebido. */
  async function verifyCommand(hmacKeyHex, packet, seenNonces) {
    if (!hmacKeyHex || !packet || !packet.sig || !packet.action || !packet.nonce) return false;
    const now = Date.now();
    if (Math.abs(now - Number(packet.ts || 0)) > 30000) return false;
    if (seenNonces && seenNonces.has(packet.nonce)) return false;

    const { subtle } = getSubtle();
    const { sig, ...msg } = packet;
    const key = await subtle.importKey('raw', enc.encode(hmacKeyHex), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const ok = await subtle.verify('HMAC', key, fromB64(sig), enc.encode(JSON.stringify(msg)));
    if (ok && seenNonces) {
      if (seenNonces instanceof Map) {
        seenNonces.set(packet.nonce, now);
        if (seenNonces.size > 100) {
          for (const [k, ts] of seenNonces) {
            if (now - ts > 35000) seenNonces.delete(k);
          }
        }
      } else {
        seenNonces.add(packet.nonce);
        if (seenNonces.size > 200) seenNonces.clear();
      }
    }
    return ok;
  }

  /** Codifica um cofre criptografado em token Base64URL para link/QR Code de pareamento. */
  function encodeVaultToken(vault) {
    if (!vault || typeof vault.salt !== 'string' || typeof vault.iv !== 'string' || typeof vault.data !== 'string') {
      throw new Error('INVALID_VAULT');
    }
    const clean = {
      v: vault.v || 1,
      iter: vault.iter || ITERATIONS,
      salt: vault.salt,
      iv: vault.iv,
      data: vault.data
    };
    return toB64(enc.encode(JSON.stringify(clean)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  /** Decodifica token Base64URL (ou URL contendo ?vault=...) de volta para objeto cofre. */
  function decodeVaultToken(tokenOrUrl) {
    let raw = String(tokenOrUrl || '').trim();
    if (!raw) throw new Error('INVALID_VAULT_TOKEN');
    if (/vault=/i.test(raw)) {
      try {
        const u = new URL(raw, 'https://localhost/');
        const qp = u.searchParams.get('vault');
        if (qp) raw = qp.trim();
      } catch (e) {
        const m = raw.match(/[?&#]vault=([^&#]+)/i);
        if (m) raw = decodeURIComponent(m[1]).trim();
      }
    }
    const norm = raw.replace(/-/g, '+').replace(/_/g, '/');
    const pad = norm.length % 4 ? '='.repeat(4 - (norm.length % 4)) : '';
    let parsed;
    try {
      parsed = JSON.parse(dec.decode(fromB64(norm + pad)));
    } catch (e) {
      throw new Error('INVALID_VAULT_TOKEN');
    }
    if (!parsed || typeof parsed.salt !== 'string' || !parsed.salt ||
        typeof parsed.iv !== 'string' || !parsed.iv ||
        typeof parsed.data !== 'string' || !parsed.data) {
      throw new Error('INVALID_VAULT_TOKEN');
    }
    return {
      v: Number(parsed.v) || 1,
      iter: Number(parsed.iter) || ITERATIONS,
      salt: parsed.salt,
      iv: parsed.iv,
      data: parsed.data
    };
  }

  RC.auth = { ITERATIONS, createVault, unlockVault, signCommand, verifyCommand, encodeVaultToken, decodeVaultToken };
  if (typeof module !== 'undefined' && module.exports) module.exports = RC.auth;
})(typeof window !== 'undefined' ? window : globalThis);
