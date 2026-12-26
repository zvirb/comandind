/**
 * DS14 Building art spec catalog matching `public/assets/data/buildings.json`
 * footprints (`tile = 48px`, `hq` & `factory` = 5x5, `refinery` = 4x4).
 *
 * Pure ESM so renderers, atlas builders, `draw.js`, and tests can import it.
 */
import { TILE, buildingFrame } from "../../src/theme/art.js";
import { CAMEO_SPEC, FACTION_PREFIXES, getSheetLayout, spriteJsonForCameo } from "./unitCatalog.js";

export { CAMEO_SPEC, FACTION_PREFIXES, TILE, spriteJsonForCameo };

export const BUILDING_ANIMS = Object.freeze({
    idle: Object.freeze({ frames: 4, fps: 6, loop: true }),
    active: Object.freeze({ frames: 6, fps: 10, loop: true }),
    unpowered: Object.freeze({ frames: 1, fps: 1, loop: true }),
    damaged: Object.freeze({ frames: 1, fps: 1, loop: true }),
    critical: Object.freeze({ frames: 1, fps: 1, loop: true }),
    destroyed: Object.freeze({ frames: 1, fps: 1, loop: true }),
    build: Object.freeze({ frames: 8, fps: 5, loop: false })
});

export const BUILDING_SPECS = Object.freeze({
    hq: Object.freeze({ name: "Headquarters", width: 5, height: 5, headroomTiles: 3.0 }),
    power: Object.freeze({ name: "Power plant", width: 2, height: 2, headroomTiles: 2.0 }),
    "power-adv": Object.freeze({ name: "Advanced power plant", width: 2, height: 3, headroomTiles: 2.4 }),
    refinery: Object.freeze({ name: "Refinery", width: 4, height: 4, headroomTiles: 2.8 }),
    barracks: Object.freeze({ name: "Barracks", width: 2, height: 2, headroomTiles: 1.6 }),
    factory: Object.freeze({ name: "Vehicle factory", width: 5, height: 5, headroomTiles: 3.0 }),
    radar: Object.freeze({ name: "Radar centre", width: 2, height: 2, headroomTiles: 2.2 }),
    repair: Object.freeze({ name: "Repair bay", width: 5, height: 5, headroomTiles: 2.4 }),
    tech: Object.freeze({ name: "Tech centre", width: 2, height: 2, headroomTiles: 2.0 }),
    turret: Object.freeze({ name: "Ground defence turret", width: 1, height: 1, headroomTiles: 1.2 }),
    "aa-site": Object.freeze({ name: "Anti-air defence", width: 1, height: 1, headroomTiles: 1.3 }),
    wall: Object.freeze({ name: "Wall segment", width: 1, height: 1, headroomTiles: 1.0 }),
    airfield: Object.freeze({ name: "Airfield", width: 3, height: 2, headroomTiles: 2.0 }),
    superweapon: Object.freeze({ name: "Superweapon", width: 3, height: 3, headroomTiles: 3.0 }),
    farm: Object.freeze({ name: "Farmstead", width: 3, height: 3, headroomTiles: 2.0 }),
    silo: Object.freeze({ name: "Cherenkovite silo", width: 2, height: 2, headroomTiles: 1.8 }),
    "concrete-wall": Object.freeze({ name: "Concrete wall", width: 1, height: 1, headroomTiles: 1.0 }),
    obelisk: Object.freeze({ name: "Obelisk of Light", width: 2, height: 2, headroomTiles: 3.0 }),
    "spore-tower": Object.freeze({ name: "Spore & Resonance Tower", width: 2, height: 2, headroomTiles: 3.0 }),
    petrochem: Object.freeze({ name: "Petrochemical plant", width: 3, height: 3, headroomTiles: 2.6 }),
    "naval-yard": Object.freeze({ name: "Naval yard", width: 6, height: 4, headroomTiles: 2.2, facings: 4 }),
    pier: Object.freeze({ name: "Pier", width: 2, height: 6, headroomTiles: 1.6, facings: 4 })
});

export const BUILDING_ROLES = Object.freeze(Object.keys(BUILDING_SPECS));

/** Build the DS14 sprite.json object for a building role. */
export function spriteJsonForBuilding(role, { headroomTiles } = {}) {
    const spec = BUILDING_SPECS[role];
    if (!spec) throw new Error(`Unknown building role: ${role}`);
    const facings = spec.facings ?? 1;
    const frameW = facings > 1 ? Math.max(spec.width, spec.height) : spec.width;
    const frameH = facings > 1 ? Math.max(spec.width, spec.height) : spec.height;
    const frame = buildingFrame(frameW, frameH, headroomTiles ?? spec.headroomTiles);
    return {
        size: frame.size,
        anchor: frame.anchor,
        facings,
        team: true,
        animations: Object.fromEntries(
            Object.entries(BUILDING_ANIMS).map(([name, cfg]) => [name, { ...cfg }])
        )
    };
}

export function getBuildingSheetLayout(spriteJson) {
    return getSheetLayout(spriteJson);
}
