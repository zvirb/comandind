// `npm run atlas`: packs art/ into public/assets/atlases/ (generated, not committed).
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { buildAtlases } from "./buildAtlases.js";
import { formatBytes } from "./pack.js";
import { BUILDING_ROLES, CIVILIAN_BUILDING_IDS_1950 } from "../art/buildingCatalog.js";
import { WORKING_UNIT_ROLES } from "../art/unitCatalog.js";
import { spritePages } from "../../src/rendering/atlasManifest.js";
import { climateOf, matchArtIds, needsSea, suitsShared } from "../../src/data/matchArt.js";
import { ROSTER_1950 } from "../../src/data/roster1950.js";
import { BASE_GAME_ART, FACTION_IDS, NEUTRAL_FACTION, normalizeDefinitions, spriteIdFor } from "../../src/data/gameData.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const readDefinitions = (name) => normalizeDefinitions(JSON.parse(fs.readFileSync(path.join(root, `public/assets/data/${name}.json`), "utf8")));
const definitions = { units: readDefinitions("units"), buildings: readDefinitions("buildings") };
const defs = [...definitions.units.values(), ...definitions.buildings.values()];

const spriteIds = (name, extraRoles = []) => {
    const ids = [...new Set([...definitions[name].keys(), ...extraRoles])];
    const base = [
        ...[...FACTION_IDS, NEUTRAL_FACTION].flatMap((faction) => ids.map((id) => spriteIdFor(faction, id))),
        ...Object.entries(ROSTER_1950).flatMap(([prefix, kinds]) => Object.keys(kinds[name]).map((id) => `${prefix}-${BASE_GAME_ART}-${id}`))
    ];
    if (name === "units") {
        return new Set([...base, ...base.map((id) => `${id}-turret`)]);
    }
    return new Set(base);
};

// Each side has pages of its own, its ships and docks others again, and the drawings that no match shows yet are apart from both. Shared art of one climate or sea-only has pages of its own too.
const drawings = ["units", "buildings"].flatMap((group) => fs.readdirSync(path.join(root, "art", group)));
const shown = matchArtIds(drawings, { defs });
const shownOnLand = matchArtIds(drawings, { defs, sea: false });
const bundleFor = (group, id) => {
    if (!definitions[group]) {
        const climate = climateOf(id);
        const sea = needsSea(id) ? "-sea" : "";
        return `${group}${climate ? `-${climate}` : ""}${sea}`;
    }
    const use = shownOnLand.has(id) ? "" : shown.has(id) ? "-sea" : "-unused";
    return `${group}-${id.split("-")[0]}${use}`;
};

/** What one match loads: the pages of its sides and the shared ones. */
function matchSize({ manifest, report }, match) {
    const shared = Object.keys(manifest.sprites).filter((id) => manifest.sprites[id].group === "shared" && suitsShared(id, match));
    const ids = [...shared, ...matchArtIds(Object.keys(manifest.sprites), { defs, ...match })];
    const pages = [...new Set(ids.flatMap((id) => spritePages(manifest, manifest.sprites[id])))].map((index) => report.pages[index]);
    const sum = (size) => formatBytes(pages.reduce((total, page) => total + size(page), 0));
    return `${sum((page) => page.bytes)} download, ${sum((page) => page.width * page.height * 4)} texture memory`;
}

const bundleForFrame = (group, id, frame) => {
    const base = bundleFor(group, id);
    if (group === "buildings" && id.startsWith("n-1950-")) return `${base}-f${frame.facing}`;
    return base;
};

try {
    const { manifest, report } = await buildAtlases({
        artDir: path.join(root, "art"),
        outDir: path.join(root, "public/assets/atlases"),
        importModule: (file) => import(pathToFileURL(file).href),
        knownIds: {
            units: new Set([
                ...spriteIds("units", WORKING_UNIT_ROLES),
                ...FACTION_IDS.flatMap((faction) => ["engine", "wagon"].map((part) =>
                    spriteIdFor(faction, `train-${part}`, BASE_GAME_ART)))
            ]),
            buildings: new Set([...spriteIds("buildings", BUILDING_ROLES), ...CIVILIAN_BUILDING_IDS_1950])
        },
        bundleFor,
        bundleForFrame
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
    // Every size below is for a grassland map; the pages of the other climates are about as large
    FACTION_IDS.forEach((faction, index) => {
        const factions = [faction, FACTION_IDS[(index + 1) % FACTION_IDS.length]];
        for (const sea of [false, true]) {
            console.log(`Match of ${factions.join(" and ")}, ${sea ? "with a sea" : "on land"}: ${matchSize({ manifest, report }, { factions, sea, climate: "temperate" })}`);
        }
    });
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
