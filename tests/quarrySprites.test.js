import fs from "fs";
import path from "path";
import { startingLoadoutForFaction } from "../src/data/capabilities.js";
import { matchSpriteIds, normalizeDefinitions } from "../src/data/gameData.js";
import { matchArtIds } from "../src/data/matchArt.js";
import { spriteJsonForUnit } from "../scripts/art/unitCatalog.js";

const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const units = normalizeDefinitions(read(path.resolve(__dirname, "../public/assets/data/units.json")));
const art = path.resolve(__dirname, "../art");
const sprites = fs.readdirSync(path.join(art, "units")).filter(id => /^[abc]-(mobile-mine|mine-truck)$/.test(id));

test("UNCC opens with both pieces of mining equipment drawn", () => {
    expect(sprites).toEqual(expect.arrayContaining(["a-mobile-mine", "a-mine-truck"]));
});

test.each(sprites)("%s is selected by the starting loadout and packed for land matches", id => {
    const faction = "faction" + id[0].toUpperCase();
    const role = id.slice(2);
    expect(startingLoadoutForFaction(units, faction)).toContain(role);
    const loaded = matchArtIds(sprites, {factions: [faction], defs: units.values(), sea: false});
    expect(matchSpriteIds(faction, role, units.get(role)).find(key => loaded.has(key))).toBe(id);
    const dir = path.join(art, "units", id);
    const meta = read(path.join(dir, "sprite.json"));
    const { shadow, shadowAnchor, shadowScale, shadowSize, ...baseMeta } = meta;
    expect(baseMeta).toEqual(spriteJsonForUnit(role, {faction, applyNewSizes: true}));
    if (shadow) {
        expect(shadowScale).toBe(0.5);
        expect(shadowSize).toHaveLength(2);
        expect(shadowAnchor).toHaveLength(2);
        expect(fs.statSync(path.join(dir, "sheet.shadow.png")).size).toBeGreaterThan(0);
    }
    for (const layer of [".png", ".team.png"]) {
        expect(fs.statSync(path.join(dir, "sheet" + layer)).size).toBeGreaterThan(0);
        expect(fs.statSync(path.join(art, "cameos", "cameo-" + id, "idle", "0-0" + layer)).size).toBeGreaterThan(0);
    }
});
