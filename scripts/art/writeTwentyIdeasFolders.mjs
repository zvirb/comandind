/**
 * Reproducible sync script: writes `art/shared/n-wl-*\/{sprite.json,draw.js}`
 * from the single source of truth `src/data/twentyIdeasCatalog.js`.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GV27_SPRITES } from "../../src/data/twentyIdeasCatalog.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sharedDir = path.join(root, "art/shared");

for (const spec of GV27_SPRITES) {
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
        ` * GV27 (${spec.ref}) — ${spec.label}.`,
        " */",
        'import { drawTwentyIdeasFrame } from "../../../scripts/art/twentyIdeasArt.js";',
        "",
        "export function drawFrame(ctx, info) {",
        `    drawTwentyIdeasFrame(ctx, "${spec.id}", info);`,
        "}",
        ""
    ].join("\n");
    fs.writeFileSync(path.join(dir, "draw.js"), drawJs, "utf8");
}

console.log(`Synced ${GV27_SPRITES.length} GV27 sprite folders under art/shared/`);
