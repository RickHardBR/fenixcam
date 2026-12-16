import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const utils = require('../js/utils.js');
const i18n = require('../js/i18n.js');
const auth = require('../js/auth.js');
const screen = require('../js/screen.js');

test('buildUrl monta URLs HTTP/HTTPS/WS corretamente', () => {
  assert.equal(utils.buildUrl('http', '192.168.1.6', '18088/flv'), 'http://192.168.1.6:18088/flv');
  assert.equal(utils.buildUrl('https', 'cam.local/', '/flv'), 'https://cam.local/flv');
  assert.equal(utils.buildUrl('http', 'http://192.168.1.6', ':8080'), 'http://192.168.1.6:8080');
});

test('isValidHost valida IPv4, IPv6 e dominios', () => {
  assert.equal(utils.isValidHost('192.168.1.6'), true);
  assert.equal(utils.isValidHost('printer.local'), true);
  assert.equal(utils.isValidHost('[::1]'), true);
  assert.equal(utils.isValidHost('999.1.1.1'), false);
  assert.equal(utils.isValidHost(''), false);
});

test('isValidPortPath valida portas e caminhos', () => {
  assert.equal(utils.isValidPortPath('18088/flv'), true);
  assert.equal(utils.isValidPortPath('/flv'), true);
  assert.equal(utils.isValidPortPath('8080/?action=stream'), true);
  assert.equal(utils.isValidPortPath('/webcam/?action=stream'), true);
  assert.equal(utils.isValidPortPath('81/stream'), true);
  assert.equal(utils.isValidPortPath('70000'), false);
  assert.equal(utils.isValidPortPath('abc'), false);
});

test('detectStreamFormat identifica flv, mpegts e mjpeg corretamente', () => {
  assert.equal(utils.detectStreamFormat('http://192.168.1.6:18088/flv'), 'flv');
  assert.equal(utils.detectStreamFormat('http://192.168.1.6:18088/live.ts'), 'mpegts');
  assert.equal(utils.detectStreamFormat('http://192.168.1.6:8080/?action=stream'), 'mjpeg');
  assert.equal(utils.detectStreamFormat('http://192.168.1.6/webcam/?action=stream'), 'mjpeg');
  assert.equal(utils.detectStreamFormat('http://192.168.1.6:81/stream'), 'mjpeg');
  assert.equal(utils.detectStreamFormat('http://192.168.1.6:8080/video', 'mjpeg'), 'mjpeg');
  assert.equal(utils.detectStreamFormat('http://192.168.1.6:8080/stream', 'flv'), 'flv');
});

test('isMixedContent detecta pagina HTTPS com stream HTTP/WS', () => {
  assert.equal(utils.isMixedContent('https:', 'http://192.168.1.6:18088/flv'), true);
  assert.equal(utils.isMixedContent('https:', 'ws://192.168.1.6:8080'), true);
  assert.equal(utils.isMixedContent('https:', 'https://cam.example.com/flv'), false);
  assert.equal(utils.isMixedContent('file:', 'http://192.168.1.6:18088/flv'), false);
});

test('sanitizeText remove controles e limita tamanho', () => {
  assert.equal(utils.sanitizeText('  ola\u0000mundo  ', 20), 'olamundo');
  assert.equal(utils.sanitizeText('abcdef', 3), 'abc');
});

test('createRateLimiter respeita intervalo minimo', () => {
  const allow = utils.createRateLimiter(1000);
  assert.equal(allow('u1', 1000), true);
  assert.equal(allow('u1', 1500), false);
  assert.equal(allow('u1', 2000), true);
});

test('i18n possui todos os 10 idiomas com todas as chaves completas', () => {
  assert.equal(i18n.LANGUAGES.length, 10);
  const baseKeys = Object.keys(i18n.DICT['pt-BR']);
  for (const { code } of i18n.LANGUAGES) {
    const keys = Object.keys(i18n.DICT[code] || {});
    for (const k of baseKeys) {
      assert.ok(keys.includes(k), `Falta chave "${k}" no idioma "${code}"`);
    }
  }
});

test('i18n detectLang e interpolacao funcionam', () => {
  assert.equal(i18n.detectLang(['pt-PT', 'en']), 'pt-BR');
  assert.equal(i18n.detectLang(['zh-TW']), 'zh-CN');
  assert.equal(i18n.detectLang(['fr-FR']), 'fr');
  assert.equal(i18n.detectLang(['xx-XX']), 'en');
  i18n.setLang('pt-BR');
  assert.equal(i18n.t('status.reconnecting', { s: 4 }), 'Reconectando em 4s...');
});

test('auth cria e desbloqueia cofre AES-GCM e rejeita senha errada', async () => {
  const vault = await auth.createVault('teste@exemplo.com', 'S3nhaF0rte!123', { nick: 'Tester' });
  assert.ok(vault.salt && vault.iv && vault.data);
  assert.equal(JSON.stringify(vault).includes('S3nhaF0rte'), false);
  assert.equal(JSON.stringify(vault).includes('teste@exemplo.com'), false);

  const unlocked = await auth.unlockVault(vault, 'teste@exemplo.com', 'S3nhaF0rte!123');
  assert.equal(unlocked.user, 'teste@exemplo.com');
  assert.equal(unlocked.nick, 'Tester');
  assert.ok(unlocked.hmacKey && unlocked.roomId);

  const token = auth.encodeVaultToken(vault);
  assert.deepEqual(auth.decodeVaultToken(token), vault);
  assert.deepEqual(auth.decodeVaultToken(`https://exemplo.com/?vault=${token}`), vault);
  assert.throws(() => auth.decodeVaultToken('invalido'));

  await assert.rejects(() => auth.unlockVault(vault, 'teste@exemplo.com', 'errada'));
  await assert.rejects(() => auth.unlockVault(vault, 'outro@exemplo.com', 'S3nhaF0rte!123'));
});

test('auth assina, verifica e bloqueia replay/adulteracao HMAC', async () => {
  const key = '0123456789abcdef0123456789abcdef';
  const nonces = new Set();
  const pkt = await auth.signCommand(key, 'reconnect', { force: true });
  assert.equal(await auth.verifyCommand(key, pkt, nonces), true);
  assert.equal(await auth.verifyCommand(key, pkt, nonces), false); // replay bloqueado
  const tampered = { ...pkt, nonce: 'novo', action: 'stopLive' };
  assert.equal(await auth.verifyCommand(key, tampered, nonces), false);

  const nonceMap = new Map([['old-expired', Date.now() - 40000]]);
  for (let i = 0; i < 105; i += 1) nonceMap.set(`n-${i}`, Date.now() - 40000);
  const pkt2 = await auth.signCommand(key, 'playPause');
  assert.equal(await auth.verifyCommand(key, pkt2, nonceMap), true);
  assert.equal(await auth.verifyCommand(key, pkt2, nonceMap), false);
  assert.equal(nonceMap.has('old-expired'), false);
});

test('createRateLimiter limpa entradas antigas acima de 200 chaves', () => {
  const allow = utils.createRateLimiter(1000);
  for (let i = 0; i < 210; i += 1) {
    assert.equal(allow(`old-${i}`, 1000), true);
  }
  assert.equal(allow('recent', 100000), true);
  assert.equal(allow('old-0', 100000), true);
});

test('FenixCam.html standalone existe, esta limpo e posiciona engrenagem no header', () => {
  const html = fs.readFileSync(path.resolve('FenixCam.html'), 'utf8');
  assert.equal(html.includes('href="css/style.css"'), false);
  assert.equal(html.includes('src="js/'), false);
  assert.equal(html.includes('href="icons/icon.svg"'), false);
  assert.ok(html.includes('RC.i18n'));
  assert.ok(html.includes('RC.createPlayer'));
  assert.ok(html.includes('RC.createShare'));
  assert.ok(html.includes('RC.VAULT = null'));
  assert.ok(html.includes('RC.createScreenStudio'));
  assert.ok(html.includes('https://fenixcam.vercel.app/'));
  assert.equal(/rickhard/i.test(html), false);
  const idxStatus = html.indexOf('id="connectionStatus"');
  const idxConfig = html.indexOf('id="configBtn"');
  const idxProfile = html.indexOf('id="profileSelect"');
  assert.ok(idxStatus > 0 && idxConfig > idxStatus && idxProfile > idxConfig);
});

test('computeLayoutRects calcula single, pip, side e grid para 0..4 fontes', () => {
  assert.deepEqual(screen.computeLayoutRects('pip', 0, 1920, 1080), []);
  assert.deepEqual(screen.computeLayoutRects('single', 3, 1920, 1080), [{ x: 0, y: 0, w: 1920, h: 1080, pip: false }]);

  const pip2 = screen.computeLayoutRects('pip', 2, 1920, 1080);
  assert.equal(pip2.length, 2);
  assert.equal(pip2[0].pip, false);
  assert.equal(pip2[1].pip, true);
  assert.ok(pip2[1].x > 1000 && pip2[1].y > 500);

  const side2 = screen.computeLayoutRects('side', 2, 1920, 1080);
  assert.deepEqual(side2, [
    { x: 0, y: 0, w: 960, h: 1080, pip: false },
    { x: 960, y: 0, w: 960, h: 1080, pip: false }
  ]);

  const grid4 = screen.computeLayoutRects('grid', 4, 1280, 720);
  assert.equal(grid4.length, 4);
  assert.deepEqual(grid4[3], { x: 640, y: 360, w: 640, h: 360, pip: false });
});
