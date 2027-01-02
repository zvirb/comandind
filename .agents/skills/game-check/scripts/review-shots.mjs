// Local review only. Publish the original game-check PNGs.
import { createCanvas, loadImage } from "canvas";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    width: { type: "string", default: "640" }, cols: { type: "string", default: "2" }
} });
const width = Number(values.width), cols = Number(values.cols);
if (!positionals.length || ![width, cols].every(n => Number.isInteger(n) && n > 0)) {
    throw new Error("Usage: node review-shots.mjs [--width 640] [--cols 2] <shot.png> ...");
}
const height = Math.ceil(width * 9 / 16);
const sheet = createCanvas(width * cols, (height + 24) * Math.ceil(positionals.length / cols));
const ctx = sheet.getContext("2d");
ctx.fillStyle = "#18242b";
ctx.fillRect(0, 0, sheet.width, sheet.height);
ctx.fillStyle = "white";
ctx.font = "14px sans-serif";
ctx.patternQuality = "best";
for (const [i, file] of positionals.entries()) {
    const image = await loadImage(file);
    const x = i % cols * width, y = Math.floor(i / cols) * (height + 24);
    const scale = Math.min(width / image.width, height / image.height);
    ctx.fillText(basename(file), x + 8, y + 17);
    ctx.drawImage(image, x, y + 24, image.width * scale, image.height * scale);
}
const output = join(tmpdir(), "game-check-review-" + process.pid + ".png");
writeFileSync(output, sheet.toBuffer());
console.log(output);
