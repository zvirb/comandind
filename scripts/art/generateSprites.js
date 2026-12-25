/**
 * Generates `art/units/<p>-<role>/{sprite.json,draw.js}` and
 * `art/cameos/cameo-<p>-<role>/{sprite.json,draw.js}` for one or more faction
 * prefixes (`a`, `b`, `c`) from `scripts/art/unitCatalog.js`.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { FACTION_PREFIXES, UNIT_ROLES, spriteJsonForCameo, spriteJsonForUnit } from "./unitCatalog.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const prefixes = process.argv.slice(2);
if (prefixes.length === 0) {
    console.error("Usage: node scripts/art/generateSprites.js <a|b|c> [...]");
    process.exit(1);
}

for (const prefix of prefixes) {
    const faction = FACTION_PREFIXES[prefix];
    if (!faction) {
        console.error(`Unknown faction prefix: ${prefix}`);
        process.exit(1);
    }
    const modelFile = `${faction}.js`;
    for (const role of UNIT_ROLES) {
        const unitDir = path.join(ROOT, "art/units", `${prefix}-${role}`);
        fs.mkdirSync(unitDir, { recursive: true });
        fs.writeFileSync(
            path.join(unitDir, "sprite.json"),
            JSON.stringify(spriteJsonForUnit(role, { faction }), null, 2) + "\n"
        );
        fs.writeFileSync(
            path.join(unitDir, "draw.js"),
            `import { renderUnit } from "../../../scripts/art/models/${modelFile}";\n`
            + `export function drawFrame(ctx, info) { renderUnit(ctx, info, ${JSON.stringify(role)}); }\n`
        );

        const cameoDir = path.join(ROOT, "art/cameos", `cameo-${prefix}-${role}`);
        fs.mkdirSync(cameoDir, { recursive: true });
        fs.writeFileSync(
            path.join(cameoDir, "sprite.json"),
            JSON.stringify(spriteJsonForCameo(), null, 2) + "\n"
        );
        fs.writeFileSync(
            path.join(cameoDir, "draw.js"),
            `import { renderCameo } from "../../../scripts/art/cameo.js";\n`
            + `import { renderUnit } from "../../../scripts/art/models/${modelFile}";\n`
            + `export function drawFrame(ctx, info) { renderCameo(ctx, info, ${JSON.stringify(faction)}, ${JSON.stringify(role)}, (c, i) => renderUnit(c, i, ${JSON.stringify(role)})); }\n`
        );
    }
    console.log(`Generated ${UNIT_ROLES.length} units + ${UNIT_ROLES.length} cameos for ${faction} (${prefix}-*)`);
}
