#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Lists code in src/ that the game never loads (F25).
 *
 *   npm run audit:unreached            check against unreached.json; exit code 1 when they disagree
 *   npm run audit:unreached -- --list  print every file the game doesn't load, longest first
 *
 * It starts at the /src/ files that index.html loads and follows every import, dynamic import and worker.
 * A file that isn't reached has to stand in unreached.json with a reason: "tool" for code that only scripts
 * use, or the queue row that will connect it. "old" marks what was there on 2 Jan 2027; don't use it for new files.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { compareWithList, findUnreached } from "./unreachedFiles.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const unreached = findUnreached(ROOT);
const lines = file => fs.readFileSync(path.join(ROOT, file), "utf8").split("\n").length;
if (process.argv.includes("--list")) {
    const sized = unreached.map(file => [lines(file), file]).sort((a, b) => b[0] - a[0]);
    for (const [count, file] of sized) console.log(String(count).padStart(6), file);
}
const list = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/audit/unreached.json"), "utf8"));
const problems = compareWithList(unreached, list);
for (const problem of problems) console.error(problem);
console.log(`${unreached.length} files in src/ that the game never loads (${unreached.reduce((sum, file) => sum + lines(file), 0)} lines), ${problems.length} not as listed.`);
process.exitCode = problems.length ? 1 : 0;
