/**
 * Native Node ESM worker process for parallel QA27 real-match traffic checks.
 * Redirects console.log/info/warn to stderr so stdout stays pure JSON lines.
 */
import readline from "node:readline";
import { runTrafficMatch } from "./trafficCheck.js";

const writeStderr = (...args) => {
    process.stderr.write(`${args.map((a) => (typeof a === "string" ? a : String(a))).join(" ")}\n`);
};
console.log = writeStderr;
console.info = writeStderr;
console.warn = writeStderr;

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of rl) {
    if (!line.trim()) continue;
    const { idx, opts } = JSON.parse(line);
    try {
        const res = await runTrafficMatch(opts);
        process.stdout.write(`${JSON.stringify({ idx, res })}\n`);
    } catch (err) {
        process.stdout.write(`${JSON.stringify({ idx, error: err?.stack || err?.message || String(err) })}\n`);
    }
}
