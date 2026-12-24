/** Builds the extension into out/extension and packs it as out/web-to-remarkable.zip. */
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import JSZip from 'jszip';

const dir = 'out/extension';
rmSync(dir, { recursive: true, force: true });
cpSync('static', dir, { recursive: true });

// Not minified, so that Mozilla's reviewers and users can read the code.
const shared = { bundle: true, target: 'firefox140', outdir: dir, charset: 'utf8', legalComments: 'inline' } as const;
await build({ ...shared, entryPoints: ['src/content.ts', 'src/background.ts'], format: 'iife' });
await build({ ...shared, entryPoints: ['src/popup.ts'], format: 'esm' });

const zip = new JSZip();
for (const file of readdirSync(dir)) zip.file(file, readFileSync(`${dir}/${file}`));
writeFileSync('out/web-to-remarkable.zip', await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
