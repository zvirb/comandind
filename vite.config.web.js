// The build that friends open from a web link: `npm run build:web` writes it to dist-web/.
// Every address in it is relative, so it works in any folder of any web server.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { defineConfig, mergeConfig } from 'vite';
import production from './vite.config.prod.js';

const outDir = 'dist-web';
const git = (...args) => execFileSync('git', args, { cwd: import.meta.dirname, encoding: 'utf8' }).trim();
const edited = git('status', '--porcelain', '--untracked-files=no') !== '';
const version = `${git('log', '-1', '--format=%cs %h')}${edited ? ' (edited)' : ''}`;

/** Leaves out the drawings that no match shows yet (more than a third of the size) and writes version.json. */
const finishSite = {
  name: 'finish-site',
  closeBundle() {
    const root = path.resolve(import.meta.dirname, outDir);
    const atlases = path.join(root, 'assets/atlases');
    // The same in each of the five picture sets (P06): the full-size one here, the others in folders below
    for (const name of fs.readdirSync(atlases, { recursive: true })) {
      if (/-unused-\d+-[0-9a-f]+\.png$/.test(name)) fs.rmSync(path.join(atlases, name));
    }
    fs.writeFileSync(path.join(root, 'version.json'), JSON.stringify({ version, commit: git('rev-parse', 'HEAD') }));
  }
};

const config = mergeConfig(production, defineConfig({
  base: './',
  build: { outDir, reportCompressedSize: false },
  define: { __BASE_URL__: '"./"', __BUILD__: JSON.stringify(version) }
}));
// Without the design system pages
config.plugins = [finishSite];

export default config;
