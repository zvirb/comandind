# Tests on alienware

Run from the project folder on tuf-boi that Syncthing shares with alienware:

| To run | Command |
|---|---|
| Everything (under a minute) | `npm run test:alienware` |
| Some suites | `npm run test:alienware -- jest build` |
| Accept the current failures as known | `npm run test:alienware -- --update-baseline` |

Results land in `test-results-alienware/<run id>/summary.md`, with one log per suite.

| Exit code | Meaning |
|---|---|
| 0 | Nothing new failed |
| 1 | Something failed that is not in `baseline.json`, or a suite could not run |
| 2 or more | The run itself did not work. The message says why |

Some checks already fail, so each run is compared with `baseline.json`: `PASS` no failures, `KNOWN` only known failures,
`NEW` a new or worse failure, `ERROR` the suite did not finish. After fixing something, run with `--update-baseline` so
it cannot break again unnoticed. If one `jest` or `qnetwork` check fails with no code change, run it again first: some
depend on timing.

## How it works

1. `run.mjs` lists the project's files with their checksums.
2. `runner.py` waits up to 3 minutes for Syncthing to deliver exactly those files, and refuses to test an old copy.
   A git worktree elsewhere is not synced, so it cannot be tested this way.
3. It copies them to a work folder and tests there. The synced folder is never written to.
4. The results come back over SSH, because the sync only goes one way.

Alienware is shared, so the runner limits itself with Landlock: tests can read only system files and this project. It
refuses to start without that limit. CPU and memory are capped, and one run goes at a time. npm install scripts are off,
except for `canvas`, which the atlas step needs.

## What runs

`suites.json` is the list. To add a test, add it there.

| Suite | What it checks |
|---|---|
| `jest` | All Jest tests, without the coverage limits |
| `build`, `build-production` | The atlas step and both Vite builds |
| `lint`, `typecheck` | ESLint (Windows line endings ignored) and TypeScript |
| `mapgen` | The map generator's own test suite |
| `qnetwork` | The AI network, including its 5 ms speed limit |

`src/mapgen/enhanced-example.js` has syntax errors, so for now TypeScript checks syntax only. Fixing that file will show
type errors it hides today.

## What does not run, and why

| Left out | Why |
|---|---|
| `tests/unit/test_backend_optimizations.js`, `test_performance_optimization.js`, `scripts/validation/validate-tensorflow.js` | They cannot start on any machine: broken import paths or syntax |
| `validate-ai-systems`, `validate-phase6-evidence`, `quick-evidence-validation` | They search the code for words; they do not test how it behaves |
| `mcp_servers` tests, `production-validation-phase11`, `validate-csp-fix`, `scripts/deployment` | They need a running server or Docker |
