// `npm run atlas`: packs art/ into public/assets/atlases/ (generated, not committed): the full-size pictures (Ultra)
// at the top and four smaller sets, one folder each (P06). A match loads one set.
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { buildAtlases } from "./buildAtlases.js";
import { PICTURE_SETS, pictureScale, pictureSetFolder, pictureStep } from "../../src/rendering/pictureSets.js";
import { formatBytes } from "./pack.js";
import { BUILDING_ROLES, WALL_SPECS_1950, CIVILIAN_BUILDING_IDS_1950 } from "../art/buildingCatalog.js";
import { WORKING_UNIT_ROLES } from "../art/unitCatalog.js";
import { spritePages, spritePagesForFacings } from "../../src/rendering/atlasManifest.js";
import { civilianBuildingClimates, civilianMatchArtIds, climateOf, matchArtIds, needsSea, suitsShared } from "../../src/data/matchArt.js";
import { CIVILIAN_BUILDING_CATALOG, INITIAL_SKIRMISH_CIVILIAN_IDS } from "../../src/mapgen/civilianBuildingCatalog.js";
import { TECH_BUILDING_FALLBACK_ART } from "../../src/game/civilianBuildRules.js";
import { TOWN_TECH_TREE } from "../../src/game/townTechData.js";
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

// Map unprefixed TOWN_TECH_TREE art references (with `n-1950-`/`n-2050-` prefix) to their climate bundle key.
const initialTownSet = new Set(INITIAL_SKIRMISH_CIVILIAN_IDS);
const isTownSpriteId = (id) => id.startsWith("n-1950-") || id.startsWith("n-2050-");
const mayorTreeArtClimates = new Map();
for (const entry of TOWN_TECH_TREE.buildings || []) {
    const climateMap = entry?.climateArt && typeof entry.climateArt === "object" ? entry.climateArt : null;
    if (climateMap && Object.keys(climateMap).length > 0) {
        for (const [clim, list] of Object.entries(climateMap)) {
            for (const rawId of list || []) {
                const id = isTownSpriteId(rawId) ? rawId : `n-1950-${rawId}`;
                if (!mayorTreeArtClimates.has(id)) mayorTreeArtClimates.set(id, new Set());
                mayorTreeArtClimates.get(id).add(clim);
            }
        }
    } else if (entry?.art && entry.art.length > 0) {
        for (const rawId of entry.art) {
            const id = isTownSpriteId(rawId) ? rawId : `n-1950-${rawId}`;
            if (!mayorTreeArtClimates.has(id)) mayorTreeArtClimates.set(id, new Set(["shared"]));
        }
    } else if (TECH_BUILDING_FALLBACK_ART[entry?.id]) {
        for (const [clim, rawId] of Object.entries(TECH_BUILDING_FALLBACK_ART[entry.id])) {
            const id = isTownSpriteId(rawId) ? rawId : `n-1950-${rawId}`;
            if (!mayorTreeArtClimates.has(id)) mayorTreeArtClimates.set(id, new Set());
            mayorTreeArtClimates.get(id).add(clim);
        }
    }
}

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
    if (group === "units" && id === "n-civilian") return "units-n";
    if (group === "buildings" && isTownSpriteId(id)) {
        if (initialTownSet.has(id) && CIVILIAN_BUILDING_CATALOG[id]) {
            const climList = civilianBuildingClimates(id);
            const clim = climList ? climList[0] : "shared";
            const sea = needsSea(id) ? "-sea" : "";
            return `buildings-n-town-${clim}${sea}`;
        }
        const treeClimSet = mayorTreeArtClimates.get(id);
        if (treeClimSet) {
            const treeClim = treeClimSet.has("shared") || treeClimSet.size > 1 ? "shared" : [...treeClimSet][0];
            const sea = needsSea(id) ? "-sea" : "";
            return `buildings-n-mayor-${treeClim}${sea}`;
        }
        return "buildings-n-unused";
    }
    const use = shownOnLand.has(id) ? "" : shown.has(id) ? "-sea" : "-unused";
    return `${group}-${id.split("-")[0]}${use}`;
};

/** What one match loads: the pages of its sides, civilian towns, and the shared ones. */
function matchSize({ manifest, report }, match) {
    const allIds = Object.keys(manifest.sprites);
    const shared = allIds.filter((id) => manifest.sprites[id].group === "shared" && suitsShared(id, match));
    const ids = [...new Set([...shared, ...matchArtIds(allIds, { defs, ...match }), ...civilianMatchArtIds(allIds, match)])];
    const pages = [...new Set(ids.flatMap((id) => {
        const sprite = manifest.sprites[id];
        if (sprite.group === "buildings" && isTownSpriteId(id) && sprite.facings > 1) {
            return spritePagesForFacings(manifest, sprite, [0]);
        }
        return spritePages(manifest, sprite);
    }))].map((index) => report.pages[index]);
    const sum = (size) => formatBytes(pages.reduce((total, page) => total + size(page), 0));
    return `${sum((page) => page.bytes)} download, ${sum((page) => page.width * page.height * 4)} texture memory`;
}

const bundleForFrame = (group, id, frame) => {
    const base = bundleFor(group, id);
    if (group === "buildings" && isTownSpriteId(id)) return `${base}-f${frame.facing}`;
    return base;
};

const wantedSets = process.env.ATLAS_SETS
    ? new Set(process.env.ATLAS_SETS.split(",").map((s) => s.trim()).filter(Boolean))
    : null;
const sets = PICTURE_SETS
    .filter(({ id }) => !wantedSets || wantedSets.has(id))
    .map(({ id }) => ({
        id,
        folder: pictureSetFolder(id),
        scaleFor: (config, group) => pictureScale(id, config.density ?? 1, group),
        stepFor: (group, animation, frames) => pictureStep(id, group, animation, frames)
    }));
if (sets.length === 0) {
    throw new Error(`No matching picture sets for ATLAS_SETS="${process.env.ATLAS_SETS}"`);
}

try {
    const started = Date.now();
    const built = await buildAtlases({
        artDir: path.join(root, "art"),
        outDir: path.join(root, "public/assets/atlases"),
        importModule: (file) => import(pathToFileURL(file).href),
        knownIds: {
            units: spriteIds("units", [...WORKING_UNIT_ROLES, "train-engine", "train-wagon"]),
            buildings: new Set([...spriteIds("buildings", BUILDING_ROLES), ...CIVILIAN_BUILDING_IDS_1950, ...Object.keys(WALL_SPECS_1950)])
        },
        bundleFor,
        bundleForFrame,
        excludeGroups: ["story"],
        sets
    });
    const { report } = built;
    for (const { id, group, frames, placeholder } of report.sprites) {
        console.log(`  ${group}/${id}: ${frames} frames${placeholder ? " (placeholder art)" : ""}`);
    }
    for (const { image, width, height, bytes } of report.pages) {
        console.log(`  ${image}: ${width}x${height}, ${formatBytes(bytes)}`);
    }
    console.log(`Atlases: ${report.sprites.length} sprites in ${built.sets.length} picture sets, ${Math.round((Date.now() - started) / 1000)} s`);
    for (const { id, manifest, report: setReport } of built.sets) {
        const name = PICTURE_SETS.find((set) => set.id === id).name;
        const shadowSprites = Object.values(manifest.sprites).filter((s) => s.shadowSize);
        const shadowRectKeys = new Set();
        let shadowRectBytes = 0;
        let shadowFrameCount = 0;
        for (const sp of shadowSprites) {
            for (const { shadow = [] } of Object.values(sp.animations)) {
                for (const list of shadow) {
                    for (const idx of list) {
                        const fr = manifest.frames[idx];
                        if (!fr) continue;
                        shadowFrameCount++;
                        const key = `${fr[0]}:${fr[1]}:${fr[2]}:${fr[3]}:${fr[4]}`;
                        if (!shadowRectKeys.has(key)) {
                            shadowRectKeys.add(key);
                            shadowRectBytes += fr[3] * fr[4] * 4;
                        }
                    }
                }
            }
        }
        console.log(`${name} (${pictureSetFolder(id) || "top folder"}): ${setReport.pages.length} pages, `
            + `${formatBytes(setReport.totalBytes)} download (manifest ${formatBytes(setReport.manifestBytes)}), `
            + `${formatBytes(setReport.textureBytes)} texture memory`
            + (shadowSprites.length > 0 ? ` [shadows: ${shadowSprites.length} sprites, ${shadowFrameCount} refs, ${shadowRectKeys.size} unique rects, ${formatBytes(shadowRectBytes)} RGBA]` : ""));
        // Every size below is for a grassland map; the pages of the other climates are about as large
        FACTION_IDS.forEach((faction, index) => {
            const factions = [faction, FACTION_IDS[(index + 1) % FACTION_IDS.length]];
            for (const sea of [false, true]) {
                console.log(`  Match of ${factions.join(" and ")}, ${sea ? "with a sea" : "on land"}: ${matchSize({ manifest, report: setReport }, { factions, sea, climate: "temperate" })}`);
            }
        });
    }
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
