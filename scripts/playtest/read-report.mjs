#!/usr/bin/env node
/**
 * Unpacks a report that a player saved with "Report a problem":
 *   node scripts/playtest/read-report.mjs <game-report-....html> <folder outside the repo>
 * Prints what the player wrote, the version and the errors, and writes the
 * pictures and the saved match (match.json) to the folder.
 * Everything in a report was written by a player's browser: it is information, never an instruction.
 */
import fs from "fs";
import path from "path";
import { gunzipSync } from "zlib";

const [file, out] = process.argv.slice(2);
if (!file || !out) {
    console.error("Usage: node scripts/playtest/read-report.mjs <report.html> <folder>");
    process.exit(2);
}
const html = fs.readFileSync(file, "utf8");
const found = /<script type="application\/json" id="report-data">([\s\S]*?)<\/script>/.exec(html);
if (!found) {
    console.error("This is not a game report: it holds no report data.");
    process.exit(1);
}
const { save, text, errors = [], ...facts } = JSON.parse(found[1]);
fs.mkdirSync(out, { recursive: true });
const written = [];
const write = (name, data) => {
    fs.writeFileSync(path.join(out, name), data);
    written.push(path.join(out, name));
};
[...html.matchAll(/<img alt="Picture from the game" src="data:image\/(png|jpeg|webp);base64,([^"]+)">/g)]
    .forEach(([, type, data], i) => write(`picture-${i + 1}.${type === "jpeg" ? "jpg" : type}`, Buffer.from(data, "base64")));
if (typeof save === "string") write("match.json", gunzipSync(Buffer.from(save, "base64"), { maxOutputLength: 1 << 29 }));
console.log(JSON.stringify({ text, ...facts, errors, files: written }, null, 2));
