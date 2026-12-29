// Builds 3d-project-planning.html as a single, CSP-hardened offline HTML app
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const localNodeModules = path.join(root, 'node_modules');
const envNodePaths = (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean);
const searchNodePaths = [localNodeModules, ...envNodePaths].filter((p) => existsSync(p));

const require = createRequire(import.meta.url);
const resolveFromPaths = (specifier) => require.resolve(specifier, { paths: searchNodePaths });

const esbuild = require(resolveFromPaths('esbuild'));
const threeDir = searchNodePaths.map((p) => path.join(p, 'three')).find((p) => existsSync(path.join(p, 'package.json')));
const threePkgPath = path.join(threeDir, 'package.json');
const threePkg = JSON.parse(readFileSync(threePkgPath, 'utf8'));
const threeLicense = readFileSync(path.join(threeDir, 'LICENSE'), 'utf8').trim();
const appLicense = readFileSync(path.join(root, 'LICENSE'), 'utf8').trim();
const commentLines = (s) => s.split('\n').map((l) => (' * ' + l).trimEnd()).join('\n');

const result = await esbuild.build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  write: false,
  format: 'iife',
  minify: false,
  target: 'es2022',
  legalComments: 'none',
  nodePaths: searchNodePaths,
  charset: 'utf8',
  logLevel: 'warning',
});

let js = result.outputFiles[0].text.replace(/^(\s*\/\/\s*).*?node_modules\//gm, '$1node_modules/');
if (/<\/script/i.test(js) || js.includes('<!--')) {
  js = js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
}

const banner = `/*
 * 3D Project Planning – offline-first 3D island-world project planning app.
 *
${commentLines(appLicense)}
 *
 * ----------------------------------------------------------------------------
 * Bundles three.js ${threePkg.version} (MIT License), unminified and unobfuscated.
 *
${commentLines(threeLicense)}
 */
`;

const script = '\n' + banner + js;
const style = '\n' + readFileSync(path.join(root, 'src/style.css'), 'utf8');
const sha = (s) => "'sha256-" + createHash('sha256').update(s, 'utf8').digest('base64') + "'";

const csp = [
  "default-src 'none'",
  `script-src ${sha(script)}`,
  `style-src ${sha(style)}`,
  "img-src 'none'",
  "font-src 'none'",
  "connect-src 'none'",
  "media-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  "manifest-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

let html = readFileSync(path.join(root, 'src/template.html'), 'utf8');
html = html.replace('__CSP__', () => csp).replace('__STYLE__', () => style).replace('__SCRIPT__', () => script);

const outPath = path.join(root, '3d-project-planning.html');
writeFileSync(outPath, html, 'utf8');
console.log('BUILT', outPath, (html.length / 1024).toFixed(1) + ' KB');
