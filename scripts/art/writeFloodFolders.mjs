/**
 * Reproducible sync script: writes `art/shared/n-flood-*\/{sprite.json,draw.js}`
 * from the single source of truth `src/data/floodCatalog.js`.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GV73_SPRITES } from "../../src/data/floodCatalog.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sharedDir = path.join(root, "art/shared");

for (const spec of GV73_SPRITES) {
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
        ` * GV73 — ${spec.label}.`,
        " */",
        "import { drawFloodFrame } from \"../../../scripts/art/floodArt.js\";",
        "",
        "export function drawFrame(ctx, info) {",
        `    drawFloodFrame(ctx, "${spec.id}", info);`,
        "}",
        ""
    ].join("\n");
    fs.writeFileSync(path.join(dir, "draw.js"), drawJs, "utf8");
}

console.log(`Synced ${GV73_SPRITES.length} GV73 flood sprite folders under art/shared/`);
