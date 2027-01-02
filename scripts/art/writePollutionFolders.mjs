/**
 * Reproducible sync script: writes `art/shared/n-poll-*\/{sprite.json,draw.js}`
 * from the single source of truth `src/data/pollutionCatalog.js`.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GV28_SPRITES } from "../../src/data/pollutionCatalog.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sharedDir = path.join(root, "art/shared");

for (const spec of GV28_SPRITES) {
    const dir = path.join(sharedDir, spec.id);
    fs.mkdirSync(dir, { recursive: true });
    const spriteJson = {
        size: [...spec.size],
        anchor: [...spec.anchor],
        facings: 1,
        team: false,
        animations: spec.animations
    };
    fs.writeFileSync(path.join(dir, "sprite.json"), `${JSON.stringify(spriteJson, null, 2)}\n`, "utf8");
    const drawJs = [
        "/**",
        ` * GV28 (${spec.ref}) — ${spec.label}.`,
        " */",
        'import { drawPollutionFrame } from "../../../scripts/art/pollutionArt.js";',
        "",
        "export function drawFrame(ctx, info) {",
        `    drawPollutionFrame(ctx, "${spec.id}", info);`,
        "}",
        ""
    ].join("\n");
    fs.writeFileSync(path.join(dir, "draw.js"), drawJs, "utf8");
}

console.log(`Synced ${GV28_SPRITES.length} GV28 sprite folders under art/shared/`);
