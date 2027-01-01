// `npm run art:missing`: writes docs/art/missing-drawings.md, the list of what a match shows without its own drawing (B31).
// Exits with 1 when something has no row that draws it.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { normalizeDefinitions } from "../../src/data/gameData.js";
import { missingDrawings, missingDrawingsMarkdown, rowsBySprite } from "../../src/data/missingDrawings.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const drawn = new Set(["units", "buildings"].flatMap((group) => fs.readdirSync(path.join(root, "art", group))));
const list = missingDrawings({
    units: normalizeDefinitions(read("public/assets/data/units.json")),
    buildings: normalizeDefinitions(read("public/assets/data/buildings.json")),
    drawn,
    rows: rowsBySprite(read("docs/work-queue/tasks.json").tasks)
});
fs.writeFileSync(path.join(root, "docs/art/missing-drawings.md"), missingDrawingsMarkdown(list));
const orphans = list.filter((item) => !item.row);
console.log(`${list.length} without their own drawing, ${orphans.length} on no row: docs/art/missing-drawings.md`);
for (const item of orphans) console.log(`  ${item.faction} ${item.kind} ${item.id} (${item.wanted})`);
process.exitCode = orphans.length > 0 ? 1 : 0;
