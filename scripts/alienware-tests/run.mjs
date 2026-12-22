// Runs the project's tests on alienware and brings the results back. See README.md in this folder.
// npm run test:alienware [-- suite ...] [--update-baseline]
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const HOST = 'alienware';
const BASE = '/srv/ba-test/commandInd';
const RESULTS = join(ROOT, 'test-results-alienware');
const BASELINE = join(HERE, 'baseline.json');

const args = process.argv.slice(2);
const update = args.includes('--update-baseline');
const only = args.filter(a => a !== '--update-baseline');
const config = JSON.parse(readFileSync(join(HERE, 'suites.json'), 'utf8'));
const names = config.suites.map(s => s.name);
const unknown = only.filter(n => !names.includes(n));
if (unknown.length) {
    console.error(`No such suite: ${unknown.join(', ')}\nSuites: ${names.join(', ')}`);
    process.exit(2);
}

function must(cmd, argv, options = {}) {
    const r = spawnSync(cmd, argv, { encoding: 'utf8', ...options });
    if (r.status !== 0) {
        console.error(`${cmd} failed: ${r.error?.message ?? r.stderr ?? `exit ${r.status}`}`);
        process.exit(2);
    }
    return r.stdout;
}

// What alienware must hold before the tests may start. Every .stignore line is a file or folder name pattern.
const ignore = readFileSync(join(ROOT, '.stignore'), 'utf8').split(/\r?\n/).filter(Boolean).map(line => {
    const name = line.replace(/^\*\*\//, '');
    if (/[/!?[\]{}\\]|^\/\//.test(name)) throw new Error(`.stignore line not supported by run.mjs: ${line}`);
    return new RegExp(`^${name.replace(/[.+^$()|]/g, '\\$&').replace(/\*/g, '.*')}$`, 'i');
});
const files = {};
const ignored = [];
function add(rel, skipped) {
    const full = join(ROOT, rel);
    if (!existsSync(full)) return;
    skipped ||= ignore.some(rx => rx.test(rel.split('/').pop()));
    if (statSync(full).isDirectory()) {
        for (const name of readdirSync(full)) add(`${rel}/${name}`, skipped);
    } else if (skipped) ignored.push(rel);
    else files[rel] = createHash('sha256').update(readFileSync(full)).digest('hex');
}
config.inputs.forEach(rel => add(rel, false));

const now = new Date();
const pad = n => String(n).padStart(2, '0');
const id = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
const head = must('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT }).trim();
const dirty = must('git', ['status', '--porcelain', '--', ...config.inputs.filter(rel => existsSync(join(ROOT, rel)))], { cwd: ROOT }) !== '';

const temp = mkdtempSync(join(tmpdir(), 'commandind-'));
writeFileSync(join(temp, 'manifest.json'), JSON.stringify({ head, dirty, inputs: config.inputs, files, ignored }));
must('ssh', ['-o', 'BatchMode=yes', HOST, `mkdir -p ${BASE}/in/${id} ${BASE}/results`]);
must('scp', ['-q', '-o', 'BatchMode=yes', join(temp, 'manifest.json'), join(HERE, 'suites.json'), BASELINE, join(HERE, 'runner.py'), `${HOST}:${BASE}/in/${id}/`]);
rmSync(temp, { recursive: true });

console.log(`Run ${id}: ${Object.keys(files).length} files at ${head}${dirty ? ' plus uncommitted changes' : ''}`);
// The limits leave room for everything else on that machine, and systemd ends anything a test leaves behind.
const limits = '-p CPUQuota=800% -p MemoryMax=8G -p Nice=10 -p RuntimeMaxSec=3600';
const run = spawnSync('ssh', ['-o', 'BatchMode=yes', HOST,
    `systemd-run --user --wait --pipe --collect -q ${limits} /usr/bin/python3 -u ${BASE}/in/${id}/runner.py ${id} ${only.join(',')}`],
{ stdio: ['ignore', 'inherit', 'inherit'] });
if (run.status !== 0 && run.status !== 1) {
    console.error(`The run did not finish (exit ${run.status}).`);
    spawnSync('ssh', ['-o', 'BatchMode=yes', HOST, `rm -rf ${BASE}/in/${id} ${BASE}/results/${id}`]);
    process.exit(run.status || 2);
}

mkdirSync(RESULTS, { recursive: true });
must('scp', ['-q', '-r', '-o', 'BatchMode=yes', `${HOST}:${BASE}/results/${id}`, RESULTS]);
must('ssh', ['-o', 'BatchMode=yes', HOST, `rm -rf ${BASE}/results/${id}`]);
console.log(`Results: test-results-alienware/${id}/summary.md`);
const { suites } = JSON.parse(readFileSync(join(RESULTS, id, 'summary.json'), 'utf8'));
if (update) {
    const baseline = JSON.parse(readFileSync(BASELINE, 'utf8'));
    for (const s of suites) if (!s.error) baseline[s.suite] = s.failures;
    writeFileSync(BASELINE, JSON.stringify(baseline, null, 1) + '\n');
    console.log('baseline.json now holds the failures from this run.');
    process.exit(suites.some(s => s.error) ? 1 : 0);
}
process.exit(run.status);
