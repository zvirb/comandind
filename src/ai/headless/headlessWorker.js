/**
 * Native Node ESM worker process for parallel headless AI match batches (AI31).
 */
import readline from "node:readline";
import { runHeadlessMatch } from "./HeadlessMatchRunner.js";

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of rl) {
    if (!line.trim()) continue;
    const { idx, opts } = JSON.parse(line);
    const res = runHeadlessMatch(opts);
    process.stdout.write(`${JSON.stringify({ idx, res })}\n`);
}
