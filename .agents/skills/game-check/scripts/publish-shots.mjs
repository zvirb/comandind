#!/usr/bin/env node
// Puts pull request pictures on the pr-screenshots branch and prints the Markdown that shows them.
// It works in a temporary repository, so your checkout, branch and index are never touched.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HELP = `publish-shots: put pull request pictures on the pr-screenshots branch.

Usage: node .agents/skills/game-check/scripts/publish-shots.mjs --job <JOB-ID> [options] <picture ...>

Without --push it only shows what it would do. The branch is public: look at every picture first.

Options:
  --job <id>      folder on the branch, e.g. J05
  --alt <text>    what a picture shows, once per picture in order (default: its file name)
  --push          publish: add one commit to the branch and push it
  --replace       allow replacing a picture that is already there with a different one
  --root <folder> game checkout (default: the one this script is in)
  --help

PNG, GIF and WebM, up to 10 MB each. It never force-pushes or removes a picture. If someone else pushes
first, it fetches and tries again.

Output: JSON with each picture's status (new, replaced, unchanged) and the Markdown for the pull request.
Exit codes: 0 done, 2 nothing was published.`;

const BRANCH = "pr-screenshots";
const REF = `refs/heads/${BRANCH}`;
const TRIES = 6;
const MAX_BYTES = 10 * 1024 * 1024;
const KINDS = [[/\.png$/i, "89504e470d0a1a0a"], [/\.gif$/i, "47494638"], [/\.webm$/i, "1a45dfa3"]];

class CannotRun extends Error {}

function options() {
    let parsed;
    try {
        parsed = parseArgs({ allowPositionals: true, options: {
            job: { type: "string" }, alt: { type: "string", multiple: true, default: [] }, push: { type: "boolean", default: false },
            replace: { type: "boolean", default: false }, root: { type: "string" }
        } });
    } catch (error) { throw new CannotRun(`${error.message}. See --help.`); }
    const { values: o, positionals } = parsed;
    if (!/^[A-Z][A-Z0-9]*(-[A-Z0-9]+)*$/.test(o.job ?? "")) throw new CannotRun(`--job must be a job id such as J05, got "${o.job ?? ""}"`);
    if (!positionals.length) throw new CannotRun("Name at least one picture. See --help.");
    if (o.alt.length > positionals.length) throw new CannotRun("More --alt values than pictures");
    const shots = positionals.map((file, i) => {
        const name = basename(file);
        const kind = KINDS.find(([ending]) => ending.test(name));
        if (!kind) throw new CannotRun(`${name} is not a .png, .gif or .webm`);
        if (!/^[A-Za-z0-9][\w.-]*$/.test(name)) throw new CannotRun(`Rename "${name}": use only letters, numbers, dots, dashes and underscores`);
        if (!existsSync(file) || !statSync(file).isFile()) throw new CannotRun(`There is no picture at ${file}`);
        const data = readFileSync(file);
        if (!data.toString("hex", 0, 8).startsWith(kind[1])) throw new CannotRun(`${name} does not contain the kind of picture its name says`);
        if (data.length > MAX_BYTES) throw new CannotRun(`${name} is ${(data.length / 1048576).toFixed(1)} MB. The limit is 10 MB`);
        return { path: `${o.job}/${name}`, data, alt: (o.alt[i] ?? name.replace(/\.\w+$/, "").replace(/[-_]+/g, " ")).replace(/[[\]\n]/g, " ").trim() };
    });
    if (new Set(shots.map((s) => s.path.toLowerCase())).size !== shots.length) throw new CannotRun("Two pictures have the same file name");
    return { ...o, shots, root: resolve(o.root ?? join(dirname(fileURLToPath(import.meta.url)), "../../../..")) };
}

function git(cwd, args, { input, env } = {}) {
    try {
        return execFileSync("git", args, { cwd, input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 28,
            env: { ...process.env, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C", ...env } }).trim();
    } catch (error) {
        // An address can hold a token, so never show one.
        const text = (error.stderr || error.message).replace(/\/\/[^/\s@]+@/g, "//").trim();
        throw Object.assign(new CannotRun(`git ${args[0]} failed: ${text.slice(-800)}`), { text });
    }
}

/** What is on the branch now: its commit ("" when there is no branch yet) and the blob id of every file. */
function readBranch(repo, url) {
    if (!git(repo, ["ls-remote", url, REF])) return { parent: "", files: new Map() };
    // Newest commit only, and no picture contents: the branch is large.
    git(repo, ["fetch", "--quiet", "--no-tags", "--depth=1", "--filter=blob:none", "origin", `+${REF}:refs/shots`]);
    const files = git(repo, ["ls-tree", "-r", "-z", "refs/shots"]).split("\0").filter(Boolean)
        .map((line) => { const [meta, path] = line.split("\t"); return [path, meta.split(" ")[2]]; });
    return { parent: git(repo, ["rev-parse", "refs/shots"]), files: new Map(files) };
}

function commitShots(repo, parent, changed, job, who) {
    git(repo, ["read-tree", ...(parent ? [parent] : ["--empty"])]);
    for (const shot of changed) git(repo, ["update-index", "--add", "--cacheinfo", `100644,${shot.blob},${shot.path}`]);
    const tree = git(repo, ["write-tree", "--missing-ok"]);
    return git(repo, ["commit-tree", tree, ...(parent ? ["-p", parent] : []), "-m", `${job}: ${changed.map((s) => basename(s.path)).join(", ")}`], { env: who });
}

function main() {
    if (process.argv.includes("--help")) return console.log(HELP);
    const o = options();
    const setting = (key) => { try { return git(o.root, ["config", key]); } catch { return ""; } };
    const address = setting("remote.origin.url");
    if (!address) throw new CannotRun(`${o.root} has no git remote called origin`);
    const url = git(o.root, ["remote", "get-url", "--push", "origin"]);
    const slug = /github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(address)?.[1];
    if (!slug) throw new CannotRun("origin is not a GitHub repository");
    const name = process.env.GIT_AUTHOR_NAME || setting("user.name"), email = process.env.GIT_AUTHOR_EMAIL || setting("user.email");
    if (!name || !email) throw new CannotRun("Set git user.name and user.email first");
    const who = { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email };

    const repo = mkdtempSync(join(tmpdir(), "publish-shots-"));
    try {
        git(repo, ["init", "--quiet", "--bare"]);
        git(repo, ["remote", "add", "origin", url]);
        for (const shot of o.shots) shot.blob = git(repo, ["hash-object", "-w", "--stdin"], { input: shot.data });
        let commit = null;
        for (let attempt = 1; ; attempt++) {
            const { parent, files } = readBranch(repo, url);
            for (const shot of o.shots) shot.status = !files.has(shot.path) ? "new" : files.get(shot.path) === shot.blob ? "unchanged" : "replaced";
            const taken = o.shots.filter((s) => s.status === "replaced").map((s) => s.path);
            if (taken.length && !o.replace) throw new CannotRun(`A different picture is already at ${taken.join(", ")}. Use another file name, or --replace`);
            const changed = o.shots.filter((s) => s.status !== "unchanged");
            if (!o.push || !changed.length) break;
            commit = commitShots(repo, parent, changed, o.job, who);
            try { git(repo, ["push", "--quiet", "origin", `${commit}:${REF}`]); break; }
            catch (error) {
                // Only someone else's push is worth another try. A refusal by GitHub's rules is not.
                if (!/fetch first|non-fast-forward|cannot lock ref|failed to update ref|stale info/.test(error.text)) throw error;
                if (attempt === TRIES) throw new CannotRun(`Others kept pushing first, ${TRIES} times in a row. Run it again`);
                console.error("Someone else pushed first. Trying again...");
                Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300 * attempt * (1 + Math.random()));
            }
        }
        const link = (s) => `https://github.com/${slug}/blob/${BRANCH}/${s.path}?raw=true`;
        const published = o.shots.every((s) => s.status === "unchanged") || Boolean(commit);
        console.log(JSON.stringify({
            result: published ? "published" : "dry-run", ...(published ? {} : { next: "Nothing was pushed. Look at each picture, then add --push" }), commit,
            pictures: o.shots.map((s) => ({ path: s.path, status: s.status, bytes: s.data.length })),
            markdown: o.shots.map((s) => (/\.webm$/i.test(s.path)
                ? `[${s.alt}](${link(s)})`
                : `![${s.alt}](${link(s)})`)).join("\n\n")
        }, null, 2));
    } finally { rmSync(repo, { recursive: true, force: true, maxRetries: 5 }); }
}

try { main(); } catch (error) {
    console.log(JSON.stringify({ result: "error", reason: error instanceof CannotRun ? error.message : error.stack }, null, 2));
    process.exitCode = 2;
}
