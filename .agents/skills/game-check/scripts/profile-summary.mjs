#!/usr/bin/env node
// Summarize a V8 CPU profile by function, merging samples from different callers.
import { readFileSync } from "node:fs";

const [file, filter = "/src/"] = process.argv.slice(2);
if (!file) throw new Error("Usage: node profile-summary.mjs <file.cpuprofile> [path fragment]");
const { nodes, samples } = JSON.parse(readFileSync(file, "utf8"));
const parents = new Map();
const frames = new Map();
const totals = new Map();
for (const { id, callFrame, children = [] } of nodes) {
    for (const child of children) parents.set(child, id);
    const { url, functionName, lineNumber } = callFrame;
    const path = url.replaceAll("\\", "/");
    if (!path.includes(filter)) continue;
    const name = `${functionName || "(anonymous)"} ${path.slice(path.indexOf(filter))}:${lineNumber + 1}`;
    frames.set(id, name);
    totals.set(name, { name, self: 0, inclusive: 0 });
}

for (const leaf of samples) {
    const seen = new Set();
    for (let id = leaf; id != null; id = parents.get(id)) {
        const name = frames.get(id);
        if (!name || seen.has(name)) continue;
        seen.add(name); // Count a recursive function once per sample.
        const row = totals.get(name);
        if (id === leaf) row.self++;
        row.inclusive++;
    }
}
const percent = n => (100 * n / samples.length).toFixed(1).padStart(7);
console.log("  Self%  Total%  Function");
for (const row of [...totals.values()].sort((a, b) => b.inclusive - a.inclusive).slice(0, 30)) {
    console.log(percent(row.self), percent(row.inclusive), row.name);
}
