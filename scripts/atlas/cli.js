// `npm run atlas`: packs art/ into public/assets/atlases/ (generated, not committed).
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { buildAtlases } from "./buildAtlases.js";
import { formatBytes } from "./pack.js";
import { BUILDING_ROLES } from "../art/buildingCatalog.js";
import { BASE_GAME_ART, FACTION_IDS, NEUTRAL_FACTION, normalizeDefinitions, spriteIdFor } from "../../src/data/gameData.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const spriteIds = (name, extraRoles = [], artSets = [""]) => {
    const raw = JSON.parse(fs.readFileSync(path.join(root, `public/assets/data/${name}.json`), "utf8"));
    const ids = [...new Set([...normalizeDefinitions(raw).keys(), ...extraRoles])];
    return new Set([...FACTION_IDS, NEUTRAL_FACTION].flatMap((faction) => artSets.flatMap((set) => ids.map((id) => spriteIdFor(faction, id, set)))));
};

try {
    const { report } = await buildAtlases({
        artDir: path.join(root, "art"),
        outDir: path.join(root, "public/assets/atlases"),
        importModule: (file) => import(pathToFileURL(file).href),
        knownIds: { units: spriteIds("units", [], ["", BASE_GAME_ART]), buildings: spriteIds("buildings", BUILDING_ROLES) }
    });
    for (const { id, group, frames, placeholder } of report.sprites) {
        console.log(`  ${group}/${id}: ${frames} frames${placeholder ? " (placeholder art)" : ""}`);
    }
    for (const { image, width, height, bytes } of report.pages) {
        console.log(`  ${image}: ${width}x${height}, ${formatBytes(bytes)}`);
    }
    console.log(`Atlases: ${report.sprites.length} sprites, ${report.pages.length} pages, `
        + `${formatBytes(report.totalBytes)} download (manifest ${formatBytes(report.manifestBytes)}), `
        + `${formatBytes(report.textureBytes)} texture memory`);
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
