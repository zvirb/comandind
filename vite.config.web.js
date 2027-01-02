// The build that friends play: `npm run build:web` writes it to dist-web/, and desktop/ makes it an installed program.
// Every address in it is relative, so it works in any folder of any web server.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { defineConfig, mergeConfig } from 'vite';
import production from './vite.config.prod.js';
import { convertPagesToWebp } from './scripts/atlas/webpPages.js';
import { FULL_PICTURE_SET, PICTURE_SETS, pictureSetFolder, pictureSetsThatFit } from './src/rendering/pictureSets.js';

/** The Windows installer is one file, and its format (NSIS) holds 2 GB. The program around the game takes about 0.1 GB. */
const SITE_LIMIT = 1.9e9;

const outDir = 'dist-web';
const git = (...args) => execFileSync('git', args, { cwd: import.meta.dirname, encoding: 'utf8' }).trim();
const edited = git('status', '--porcelain', '--untracked-files=no') !== '';
const version = `${git('log', '-1', '--format=%cs %h')}${edited ? ' (edited)' : ''}`;

/** Leaves out the drawings that no match shows yet, packs the rest smaller, and writes version.json. */
const finishSite = {
  name: 'finish-site',
  async closeBundle() {
    const root = path.resolve(import.meta.dirname, outDir);
    const atlases = path.join(root, 'assets/atlases');
    // The same in each of the five picture sets (P06): the full-size one here, the others in folders below
    for (const name of fs.readdirSync(atlases, { recursive: true })) {
      if (/-unused-\d+-[0-9a-f]+\.png$/.test(name)) fs.rmSync(path.join(atlases, name));
    }
    await packPictures(atlases);
    keepSetsThatFit(root, atlases);
    fs.writeFileSync(path.join(root, 'version.json'), JSON.stringify({ version, commit: git('rev-parse', 'HEAD') }));
  }
};

/** Packs the drawings of every set as WebP, without changing a visible pixel (P09). */
async function packPictures(atlases) {
  for (const { id } of PICTURE_SETS) {
    const folder = path.join(atlases, pictureSetFolder(id));
    if (!fs.existsSync(path.join(folder, 'manifest.json'))) continue;
    const started = Date.now();
    const { pages, before, after } = await convertPagesToWebp(folder);
    console.log(`${id}: ${pages} pages, ${Math.round(before / 1e6)} MB as PNG, ${Math.round(after / 1e6)} MB as WebP, ${Math.round((Date.now() - started) / 1000)} s`);
  }
}

/** Bytes of the files in a folder, below it too unless `shallow`. */
const folderBytes = (folder, shallow = false) => fs.readdirSync(folder, { withFileTypes: true, recursive: !shallow })
  .filter((entry) => entry.isFile())
  .reduce((sum, entry) => sum + fs.statSync(path.join(entry.parentPath, entry.name)).size, 0);

/**
 * Keeps the full-size set and as many smaller ones as fit in the installer with a twentieth to spare; the game falls back to the nearest set that is there.
 */
function keepSetsThatFit(root, atlases) {
  const sizes = Object.fromEntries(PICTURE_SETS.map(({ id }) => {
    const folder = path.join(atlases, pictureSetFolder(id));
    return [id, fs.existsSync(folder) ? folderBytes(folder, id === FULL_PICTURE_SET) : 0];
  }).filter(([, bytes]) => bytes > 0));
  const rest = folderBytes(root) - Object.values(sizes).reduce((sum, bytes) => sum + bytes, 0);
  const kept = pictureSetsThatFit(sizes, SITE_LIMIT * 0.95 - rest);
  for (const id of Object.keys(sizes)) {
    if (!kept.includes(id)) fs.rmSync(path.join(atlases, pictureSetFolder(id)), { recursive: true });
  }
  const mb = (bytes) => `${Math.round(bytes / 1e6)} MB`;
  console.log(`Picture sets on the site: ${kept.map((id) => `${id} ${mb(sizes[id])}`).join(', ')}; `
    + `left out: ${Object.keys(sizes).filter((id) => !kept.includes(id)).map((id) => `${id} ${mb(sizes[id])}`).join(', ') || 'none'}; `
    + `site ${mb(folderBytes(root))} of ${mb(SITE_LIMIT)}`);
}

const config = mergeConfig(production, defineConfig({
  base: './',
  build: { outDir, reportCompressedSize: false },
  define: { __BASE_URL__: '"./"', __BUILD__: JSON.stringify(version) }
}));
// Without the design system pages
config.plugins = [finishSite];

export default config;
