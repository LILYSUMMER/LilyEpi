// Local-only review copies. Keep media in the checkout, even for file:// playback.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
for (const lang of ['ko', 'en']) {
  const input = lang === 'ko' ? 'ko/index.html' : 'index.html';
  const html = fs.readFileSync(path.join(root, input), 'utf8')
    .replace(/<script async src="https:\/\/www\.googletagmanager\.com[^]*?<\/script>\s*<script>[^]*?<\/script>/, '')
    .replace('<script type="module" src="/assets/films/studio.js">', '<script src="/assets/films/studio.js">')
    .replaceAll('href="/ko/"', 'href="preview-ko.html"')
    .replaceAll('href="/"', 'href="preview-en.html"')
    .replaceAll(/(src|href)="\/(assets\/|favicon\.svg)/g, '$1="./$2')
    .replaceAll('href="/', 'href="https://epispace.kr/');
  fs.writeFileSync(path.join(root, `preview-${lang}.html`), html);
}
