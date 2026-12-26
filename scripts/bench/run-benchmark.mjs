import fs from "node:fs";
import path from "node:path";
import { runAllBenchmarks, formatBenchmarkMarkdown } from "../../src/dev/benchmarkRunner.js";

function parseArgs(argv) {
    const args = {
        out: "tmp/benchmark-results.json",
        summary: process.env.GITHUB_STEP_SUMMARY || "",
        strict: false
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "--out" && argv[i + 1]) {
            args.out = argv[++i];
        } else if (arg === "--summary" && argv[i + 1]) {
            args.summary = argv[++i];
        } else if (arg === "--strict") {
            args.strict = true;
        }
    }
    return args;
}

const args = parseArgs(process.argv.slice(2));
const report = runAllBenchmarks();
const outPath = path.resolve(args.out);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");

const markdown = formatBenchmarkMarkdown(report);
console.log(markdown);
console.log(`\nSaved benchmark report to ${outPath}`);

if (args.summary) {
    fs.appendFileSync(args.summary, markdown + "\n\n", "utf8");
}

if (args.strict && report.scenarios.some((s) => !s.budget.passed)) {
    console.error("One or more benchmark scenarios exceeded the performance budget.");
    process.exit(1);
}
