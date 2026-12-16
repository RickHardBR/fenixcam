/* Remote Cam - transmissao P2P (Trystero WebRTC), chat ao vivo, reacoes e moderacao */
(function (root) {
  'use strict';
  const RC = (root.RC = root.RC || {});

  const APP_ID = 'anycubic-remote-cam-p2p-v1';
  const ALLOWED_EMOJIS = ['🔥', '👏', '😍', '😱', '🍝', '🚀', '❤️'];

  let trysteroPromise = null;
  function loadTrystero() {
    if (!trysteroPromise) {
      trysteroPromise = import('https://esm.sh/trystero@0.27.0')
        .catch(() => import('https://cdn.jsdelivr.net/npm/trystero@0.27.0/+esm'));
    }
    return trysteroPromise;
  }

  function createShare(video, renderer) {
    const { createEmitter, randomId, sanitizeText, createRateLimiter } = RC.utils;
    const events = createEmitter();

    let room = null;
    let beaconRoom = null;
    let role = 'none'; // none | host | viewer
    let activeStream = null;
    let ownsActiveTracks = true;
    let ownedCanvasTrack = null;
    let hostUsesProcessed = false;
    let selfUserId = '';
    let chatAction = null;
    let reactAction = null;
    let cmdAction = null;
    let overlayAction = null;
    let helloAction = null;
    let roomMeta = null;
    let nickState = null;
    let lastOverlay = null;
    const peerNicks = new Map();
    const pendingTimers = new Set();
    let currentAllowChat = true;
    let currentSlowSec = 0;
    let lastSelfSent = 0;
    let myNickName = 'User';
    let authHmacKey = '';
    const seenNonces = new Map();
    const peerLimiter = createRateLimiter(800); // protecao anti-flood por peer

    function later(fn, ms) {
      const id = setTimeout(() => {
        pendingTimers.delete(id);
        fn();
      }, ms);
      pendingTimers.add(id);
      return id;
    }

    function getNick(userId) {
      if (peerNicks.has(userId)) return peerNicks.get(userId);
      if (!nickState) return userId ? userId.slice(0, 6) : 'Anon';
      const data = nickState.get(userId);
      return (data && data.name) || (userId ? userId.slice(0, 6) : 'Anon');
    }

    function buildRoomConfig(trystero, opts, isHost) {
      const cfg = {
        appId: APP_ID,
        use: [trystero.roles(isHost ? { selfAsAdmin: true } : {})]
      };
      if (!isHost) cfg.identity = 'none';
      if (opts.password) cfg.password = opts.password;
      if (isHost && opts.maxUsers) cfg.maxUsers = Number(opts.maxUsers) + 1;
      if (opts.turnUrl) {
        const turn = { urls: opts.turnUrl };
        if (opts.turnUser) turn.username = opts.turnUser;
        if (opts.turnPass) turn.credential = opts.turnPass;
        cfg.turnConfig = [turn];
      }
      return cfg;
    }

    function wireRoom(r, isHost, myNick) {
      room = r;
      peerNicks.clear();
      myNickName = sanitizeText(myNick || 'User', 24) || 'User';
      chatAction = r.makeAction('chat');
      reactAction = r.makeAction('react');
      cmdAction = r.makeAction('cmd');
      overlayAction = r.makeAction('overlay');
      helloAction = r.makeAction('hello');
      roomMeta = r.makeState('meta', { allowChat: true, slowSec: 0 });
      nickState = r.makeUserState('nick', { name: '' });
      nickState.set({ name: myNickName }).catch(() => {});

      r.getSelf().then((info) => {
        selfUserId = info.userId;
        events.emit('ready', { roomId: info.roomId, userId: info.userId, isHost });
      });

      const emitUsers = () => {
        const users = r.getUsers();
        const list = Object.keys(users)
          .filter((id) => id !== selfUserId)
          .map((id) => ({ userId: id, name: getNick(id) }));
        events.emit('viewers', list);
      };

      const joinedPending = new Set();
      r.onUserJoin(({ userId }) => {
        emitUsers();
        if (helloAction) helloAction.send({ name: myNickName }, { target: userId }).catch(() => {});
        const known = peerNicks.get(userId) || (nickState && nickState.get(userId) && nickState.get(userId).name);
        if (known) {
          events.emit('system', { type: 'join', userId, name: known });
        } else {
          joinedPending.add(userId);
          later(() => {
            if (joinedPending.delete(userId)) {
              events.emit('system', { type: 'join', userId, name: getNick(userId) });
            }
          }, 1200);
        }
        if (isHost && activeStream) {
          r.addStream(activeStream, { target: userId, metadata: { type: 'camera' } }).catch(() => {});
        }
        if (isHost && lastOverlay && overlayAction) {
          later(() => {
            if (overlayAction) overlayAction.send(lastOverlay, { target: userId }).catch(() => {});
          }, 400);
        }
      });

      r.onUserLeave(({ userId }) => {
        joinedPending.delete(userId);
        const leftName = getNick(userId);
        peerNicks.delete(userId);
        emitUsers();
        events.emit('system', { type: 'leave', userId, name: leftName });
      });

      const handleRemoteNick = (userId, rawName) => {
        const clean = sanitizeText(rawName, 24);
        if (!clean) return;
        peerNicks.set(userId, clean);
        emitUsers();
        if (joinedPending.delete(userId)) {
          events.emit('system', { type: 'join', userId, name: clean });
        }
      };

      helloAction.onMessage((data, ctx) => {
        if (data && data.name) handleRemoteNick(ctx.userId, data.name);
      });

      nickState.onChange((val, { userId, self }) => {
        if (!self && val && val.name) handleRemoteNick(userId, val.name);
      });

      roomMeta.onChange((meta) => {
        if (!meta) return;
        currentAllowChat = meta.allowChat !== false;
        currentSlowSec = Number(meta.slowSec) || 0;
        events.emit('meta', { ...meta, allowChat: currentAllowChat, slowSec: currentSlowSec });
      }, { replay: true });

      chatAction.onMessage((data, ctx) => {
        if (!currentAllowChat && ctx.userId !== selfUserId) return;
        if (!peerLimiter(ctx.userId, Date.now(), Math.max(800, currentSlowSec * 1000))) return;
        const text = sanitizeText(data && data.text, 300);
        if (!text) return;
        const senderName = sanitizeText(data && data.name, 24) || getNick(ctx.userId);
        const fromHost = (ctx.roles || []).includes('admin');
        events.emit('chat', {
          userId: ctx.userId,
          name: senderName,
          text,
          fromHost,
          time: Date.now()
        });
      });

      reactAction.onMessage((data, ctx) => {
        if (!peerLimiter(`r:${ctx.userId}`, Date.now(), 400)) return;
        const emoji = data && ALLOWED_EMOJIS.includes(data.emoji) ? data.emoji : null;
        if (emoji) events.emit('reaction', { emoji, userId: ctx.userId });
      });

      cmdAction.onMessage(async (packet, ctx) => {
        if (!isHost || !authHmacKey || !RC.auth) return;
        const ok = await RC.auth.verifyCommand(authHmacKey, packet, seenNonces);
        if (ok) events.emit('command', { action: packet.action, args: packet.args || {}, userId: ctx.userId });
      });

      overlayAction.onMessage((data) => {
        if (!isHost && data) events.emit('meta', data);
      });

      r.onPeerStream((remoteStream) => {
        events.emit('stream', remoteStream);
      });

      r.onError((err) => {
        events.emit('error', err);
      });
    }

    async function startHost(opts) {
      await stop();
      let stream = null;
      if (opts.customStream) {
        hostUsesProcessed = !!opts.processed;
        if (opts.processed && renderer.ensureCanvasReady) {
          renderer.ensureCanvasReady();
          const cSrc = renderer.getSourceElement();
          const vStream = cSrc && cSrc.captureStream ? cSrc.captureStream(30) : null;
          const vTrack = vStream ? vStream.getVideoTracks()[0] : opts.customStream.getVideoTracks()[0];
          ownedCanvasTrack = vStream ? vTrack : null;
          const tracks = [];
          if (vTrack) tracks.push(vTrack);
          opts.customStream.getAudioTracks().forEach((at) => tracks.push(at));
          stream = new MediaStream(tracks);
        } else {
          stream = new MediaStream(opts.customStream.getTracks());
        }
        ownsActiveTracks = false;
      } else {
        const baseMedia = renderer.getSourceElement ? renderer.getSourceElement() : video;
        const isMjpeg = !!(baseMedia && baseMedia.tagName === 'IMG');
        const wantProcessed = !!opts.processed || isMjpeg;
        if (wantProcessed) {
          if (renderer.ensureCanvasReady) {
            const ok = renderer.ensureCanvasReady();
            if (isMjpeg && !ok) throw new Error('MJPEG_NO_CORS');
          } else if (renderer.setForceCanvas) {
            renderer.setForceCanvas(true);
          }
        }
        const src = wantProcessed ? renderer.getSourceElement() : video;
        if (!src || !src.captureStream) {
          throw new Error(isMjpeg ? 'MJPEG_NO_CORS' : 'NO_CAPTURE_STREAM');
        }
        hostUsesProcessed = wantProcessed;
        stream = src.captureStream(25);
        ownsActiveTracks = true;
      }
      activeStream = stream;

      const trystero = await loadTrystero();
      const baseRoom = opts.roomName || `cam-${randomId(8)}`;
      const r = trystero.joinRoom(buildRoomConfig(trystero, opts, true), baseRoom);
      role = 'host';
      wireRoom(r, true, opts.nick || 'Host');
      await r.ready;
      if (opts.meta) {
        lastOverlay = { ...opts.meta };
        const light = { ...opts.meta };
        delete light.watermarkImg;
        roomMeta.set((prev) => ({ ...(prev || {}), ...light })).catch(() => {});
      }
      await r.addStream(activeStream, { metadata: { type: 'camera' } });
      const self = await r.getSelf();

      // Beacon criptografado com a chave HMAC do Admin para descoberta automatica pelo celular
      if (opts.adminBeacon && opts.adminBeacon.roomId && opts.adminBeacon.hmacKey) {
        try {
          beaconRoom = trystero.joinRoom(
            { appId: APP_ID, password: opts.adminBeacon.hmacKey },
            `beacon-${opts.adminBeacon.roomId}`
          );
          await beaconRoom.ready;
          const liveState = beaconRoom.makeState('live', null);
          liveState.set({ roomId: self.roomId, password: opts.password || '' }).catch(() => {});
        } catch (e) { /* falha nao impede a live principal */ }
      }
      return { roomId: self.roomId, userId: self.userId };
    }

    async function discoverAdminRoom({ roomId, hmacKey, timeoutMs = 10000 }) {
      const trystero = await loadTrystero();
      const br = trystero.joinRoom({ appId: APP_ID, password: hmacKey, identity: 'none' }, `beacon-${roomId}`);
      const liveState = br.makeState('live', null);
      return new Promise((resolve, reject) => {
        let done = false;
        const finish = (err, val) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          br.leave().catch(() => {});
          if (err) reject(err);
          else resolve(val);
        };
        const timer = setTimeout(() => finish(new Error('ADMIN_ROOM_OFFLINE')), timeoutMs);
        liveState.onChange((val) => {
          if (val && val.roomId) {
            finish(null, { roomId: val.roomId, password: val.password || undefined });
          }
        }, { replay: true });
      });
    }

    async function replaceHostStream(customStream, processed) {
      if (role !== 'host' || !room || !customStream) return;
      hostUsesProcessed = !!processed;
      ownsActiveTracks = false;
      let newVideoTrack = customStream.getVideoTracks()[0] || null;
      if (processed && renderer.ensureCanvasReady) {
        renderer.ensureCanvasReady();
        const cSrc = renderer.getSourceElement();
        if (cSrc && cSrc.captureStream) {
          const cs = cSrc.captureStream(30);
          newVideoTrack = cs.getVideoTracks()[0] || newVideoTrack;
          if (ownedCanvasTrack && ownedCanvasTrack !== newVideoTrack) {
            try { ownedCanvasTrack.stop(); } catch (e) { /* ignora */ }
          }
          ownedCanvasTrack = newVideoTrack;
        }
      } else if (ownedCanvasTrack) {
        try { ownedCanvasTrack.stop(); } catch (e) { /* ignora */ }
        ownedCanvasTrack = null;
      }

      const oldVideoTrack = activeStream ? activeStream.getVideoTracks()[0] : null;
      if (newVideoTrack && oldVideoTrack && newVideoTrack !== oldVideoTrack) {
        try {
          await room.replaceTrack(oldVideoTrack, newVideoTrack);
          if (activeStream) {
            activeStream.removeTrack(oldVideoTrack);
            activeStream.addTrack(newVideoTrack);
          }
        } catch (e) { /* ignora */ }
      }

      const newAudioTrack = customStream.getAudioTracks()[0] || null;
      const oldAudioTrack = activeStream ? activeStream.getAudioTracks()[0] : null;
      if (newAudioTrack && !oldAudioTrack) {
        try {
          await room.addStream(new MediaStream([newAudioTrack]), { metadata: { type: 'audio' } });
          if (activeStream) activeStream.addTrack(newAudioTrack);
        } catch (e) { /* ignora */ }
      } else if (newAudioTrack && oldAudioTrack && newAudioTrack !== oldAudioTrack) {
        try {
          await room.replaceTrack(oldAudioTrack, newAudioTrack);
          if (activeStream) {
            activeStream.removeTrack(oldAudioTrack);
            activeStream.addTrack(newAudioTrack);
          }
        } catch (e) { /* ignora */ }
      }
    }

    async function refreshHostStream() {
      if (role !== 'host' || !room || hostUsesProcessed || !video.captureStream) return;
      let nextStream = null;
      try {
        nextStream = video.captureStream(25);
        const newTrack = nextStream.getVideoTracks()[0];
        const oldTrack = activeStream && activeStream.getVideoTracks()[0];
        if (newTrack && oldTrack && oldTrack !== newTrack) {
          await room.replaceTrack(oldTrack, newTrack);
          oldTrack.stop();
          activeStream = nextStream;
        } else if (nextStream) {
          nextStream.getTracks().forEach((t) => t.stop());
        }
      } catch (e) {
        if (nextStream) nextStream.getTracks().forEach((t) => t.stop());
      }
    }

    async function joinViewer(opts) {
      await stop();
      const trystero = await loadTrystero();
      const r = trystero.joinRoom(buildRoomConfig(trystero, opts, false), opts.roomId);
      role = 'viewer';
      wireRoom(r, false, opts.nick || 'Viewer');
      await r.ready;
      return r.getSelf();
    }

    async function stop() {
      pendingTimers.forEach((id) => clearTimeout(id));
      pendingTimers.clear();
      renderer.setForceCanvas(false);
      hostUsesProcessed = false;
      if (activeStream) {
        if (ownsActiveTracks) activeStream.getTracks().forEach((t) => t.stop());
        activeStream = null;
      }
      if (ownedCanvasTrack) {
        try { ownedCanvasTrack.stop(); } catch (e) { /* ignora */ }
        ownedCanvasTrack = null;
      }
      ownsActiveTracks = true;
      if (beaconRoom) {
        try { await beaconRoom.leave(); } catch (e) { /* ignora */ }
        beaconRoom = null;
      }
      if (room) {
        try { await room.leave(); } catch (e) { /* ignora */ }
        room = null;
      }
      role = 'none';
      chatAction = null;
      reactAction = null;
      cmdAction = null;
      overlayAction = null;
      helloAction = null;
      roomMeta = null;
      nickState = null;
      lastOverlay = null;
      peerNicks.clear();
      events.emit('stopped');
    }

    function sendChat(rawText) {
      if (!room || !chatAction) return { ok: false, reason: 'inactive' };
      if (!currentAllowChat && role !== 'host') return { ok: false, reason: 'disabled' };
      const now = Date.now();
      if (role !== 'host' && currentSlowSec > 0 && now - lastSelfSent < currentSlowSec * 1000) {
        return { ok: false, reason: 'slow', wait: Math.ceil((currentSlowSec * 1000 - (now - lastSelfSent)) / 1000) };
      }
      const text = sanitizeText(rawText, 300);
      if (!text) return { ok: false, reason: 'empty' };
      lastSelfSent = now;
      chatAction.send({ text, name: myNickName });
      events.emit('chat', {
        userId: selfUserId,
        name: myNickName || getNick(selfUserId),
        text,
        fromHost: role === 'host',
        self: true,
        time: now
      });
      return { ok: true };
    }

    function sendReaction(emoji) {
      if (!room || !reactAction || !ALLOWED_EMOJIS.includes(emoji)) return;
      reactAction.send({ emoji });
      events.emit('reaction', { emoji, userId: selfUserId });
    }

    function setNick(name) {
      const clean = sanitizeText(name, 24) || 'User';
      myNickName = clean;
      if (nickState) nickState.set({ name: clean }).catch(() => {});
      if (helloAction) helloAction.send({ name: clean }).catch(() => {});
    }

    function updateMeta(patch) {
      if (role !== 'host' || !roomMeta) return;
      lastOverlay = { ...(lastOverlay || {}), ...patch };
      if (overlayAction) overlayAction.send(lastOverlay).catch(() => {});
      const light = { ...patch };
      delete light.watermarkImg;
      if (Object.keys(light).length) {
        roomMeta.set((prev) => ({ ...(prev || {}), ...light })).catch(() => {});
      }
    }

    async function kick(userId) {
      if (role !== 'host' || !room) return;
      await room.ban(userId, { reason: 'kicked' });
      events.emit('viewers', Object.keys(room.getUsers()).filter((id) => id !== selfUserId).map((id) => ({ userId: id, name: getNick(id) })));
    }

    async function sendCommand(action, args = {}) {
      if (!room || !cmdAction || !authHmacKey || !RC.auth) return false;
      const packet = await RC.auth.signCommand(authHmacKey, action, args);
      await cmdAction.send(packet);
      return true;
    }

    function setAuthKey(key) { authHmacKey = key || ''; }

    function renderQr(container, url) {
      container.innerHTML = '';
      if (typeof root.qrcode !== 'function') return;
      const qr = root.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      container.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    }

    return {
      on: events.on,
      startHost,
      joinViewer,
      discoverAdminRoom,
      refreshHostStream,
      replaceHostStream,
      stop,
      sendChat,
      sendReaction,
      sendCommand,
      setAuthKey,
      setNick,
      updateMeta,
      kick,
      renderQr,
      get role() { return role; },
      get active() { return role !== 'none'; }
    };
  }

  RC.createShare = createShare;
})(typeof window !== 'undefined' ? window : globalThis);
