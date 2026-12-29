// Build once for distribution. Neither the editor nor saved copies need npm.
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const marked = path.dirname(require.resolve('marked'));
const katex = path.dirname(require.resolve('katex'));
const css = read(path.join(katex, 'katex.min.css')).replace(
  /src:url\((fonts\/[^)]+\.woff2)\)[^}]+/g, (_, file) =>
    'src:url(data:font/woff2;base64,' + fs.readFileSync(path.join(katex, file)).toString('base64') + ') format("woff2")'
);
if (css.includes('url(fonts/')) throw Error('Unbundled math font');
const license = read(path.join(marked, '../LICENSE.md')) + '\n' + read(path.join(katex, '../LICENSE'));
const bundle = [
  'function loadOfflineLibraries(){',
  '/*\n' + license + '\n*/',
  read(path.join(marked, 'marked.umd.js')).replace(/^\/\/# sourceMappingURL=.*/gm, ''),
  read(path.join(katex, 'katex.min.js')),
  'const style = document.createElement("style");',
  'style.id="math-css"; style.textContent=' + JSON.stringify(css) + ';',
  'document.head.append(style);',
  '}',
  'loadOfflineLibraries();\n'
].join('\n');
if (/<\/script/i.test(bundle)) throw Error('Cannot inline this bundle safely');
fs.writeFileSync(path.join(__dirname, '../offline-libs.js'), bundle);
