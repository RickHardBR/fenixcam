import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8');

let html = read('index.html');
const css = read('css/style.css');
const iconB64 = fs.readFileSync(path.join(rootDir, 'icons/icon.svg')).toString('base64');
const iconDataUri = `data:image/svg+xml;base64,${iconB64}`;

html = html.replaceAll('href="icons/icon.svg"', `href="${iconDataUri}"`);
html = html.replace(
  /<link\s+rel="stylesheet"\s+href="css\/style\.css"\s*\/?>/i,
  () => `<style>\n/* css/style.css */\n${css}\n</style>`
);

html = html.replace(/<script\s+src="(js\/[^"]+)"><\/script>/gi, (_, relPath) => {
  const code = read(relPath).replace(/<\/script/gi, '<\\/script');
  return `<script>\n/* ${relPath} */\n${code}\n</script>`;
});

const outHtml = `<!-- Fenix Cam Standalone (gerado automaticamente por scripts/build-standalone.mjs) -->\n${html}`;
const outPath = path.join(rootDir, 'FenixCam.html');
fs.writeFileSync(outPath, outHtml, 'utf8');

const kb = (Buffer.byteLength(outHtml, 'utf8') / 1024).toFixed(1);
console.log(`FenixCam.html gerado com sucesso (${kb} KB)`);
