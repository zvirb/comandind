/**
 * Native Node ESM worker process for running parallel 2-hour balance simulations
 * and crystal audits without `babel-jest` transform overhead (EC59).
 */

import readline from "node:readline";
import { runBalanceSimulation, runCrystalAudit } from "./balanceHarness.js";

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on("line", (line) => {
    if (!line.trim()) return;
    try {
        const { idx, job } = JSON.parse(line);
        const res = job.kind === "crystal"
            ? runCrystalAudit(job.opts)
            : runBalanceSimulation(job.opts ?? job);
        process.stdout.write(`${JSON.stringify({ idx, res })}\n`);
    } catch (err) {
        process.stdout.write(`${JSON.stringify({ error: err?.stack || err?.message || String(err) })}\n`);
    }
});
