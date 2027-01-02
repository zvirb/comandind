/** @jest-environment jsdom */
import fs from "fs";
import path from "path";
import * as PIXI from "pixi.js";
import civilianBuildingsData from "../../../public/assets/data/civilian-buildings.json";
import { CIVILIAN_BUILDING_SPECS_1950 } from "../../../scripts/art/buildingCatalog.js";
import { BuildingComponent, HealthComponent, SpriteComponent, TransformComponent } from "../../ecs/Component.js";
import { BuildingDamageSystem } from "../../ecs/combat/BuildingDamageSystem.js";
import { flammabilityOf } from "../../ecs/combat/BuildingFireSystem.js";
import { World } from "../../ecs/World.js";
import { CIVILIAN_BUILDING_CATALOG, INITIAL_SKIRMISH_CIVILIAN_IDS } from "../../mapgen/civilianBuildingCatalog.js";
import { TileMap } from "../../map/TileMap.js";
import { AtlasSprite } from "../../rendering/AtlasSprite.js";
import { BuildingLookSystem, hasRoofFlag } from "../../rendering/BuildingLookSystem.js";
import { createCivilianBuildingEntity, syncTownBuildingDamage } from "../../scenes/skirmishCivilians.js";
import { resolveCivilianBuildingSpec, TECH_BUILDING_FALLBACK_ART } from "../civilianBuildRules.js";
import { createCivilianSide, evaluateTownDecision } from "../civilianSide.js";
import { initTownBuilder, stepTownBuilder } from "../townBuilder.js";
import { TOWN_TECH_TREE } from "../townTechData.js";

const FAITH_MED_RE = /(^|-)(mosque|minaret|madrasa|church|chapel|cathedral|synagogue|temple|shrine|monastery|abbey|convent|cemetery|graveyard|tomb|faith|hospital|clinic|doctors-house|infirmary|sanatorium|dispensary|ambulance|first-aid|isolation-wing|maternity|red-cross|red-crescent)(-|$)/i;

function makeMockAtlasSprite(id, anims = ["lit", "dark", "ruined"]) {
    const animations = {};
    const texMap = new Map();
    let idx = 0;
    for (const name of anims) {
        animations[name] = { frames: [[idx]], fps: 4, loop: name !== "ruined" };
        texMap.set(idx, PIXI.Texture.EMPTY);
        idx++;
    }
    const def = { id, size: [96, 96], anchor: [0.5, 0.75], facings: 1, animations };
    return { def, texMap };
}

describe("TW59 civilian building catalog and gameplay integration", () => {
    test("includes all 623 CIVILIAN_BUILDING_SPECS_1950 entries with exact footprints and JSON mirror parity", () => {
        const specIds = Object.keys(CIVILIAN_BUILDING_SPECS_1950);
        expect(specIds).toHaveLength(623);
        expect(Object.keys(CIVILIAN_BUILDING_CATALOG)).toHaveLength(623);
        expect(INITIAL_SKIRMISH_CIVILIAN_IDS).toHaveLength(41);
        expect(CIVILIAN_BUILDING_CATALOG).toEqual(civilianBuildingsData.buildings);

        for (const id of specIds) {
            const spec = CIVILIAN_BUILDING_SPECS_1950[id];
            const entry = CIVILIAN_BUILDING_CATALOG[id];
            expect(entry).toBeDefined();
            expect(entry.id).toBe(id);
            expect(entry.sizeTiles).toEqual([spec.width, spec.height]);
            expect(["temperate", "desert", "winter", "shared"]).toContain(entry.climate);
            expect(["homes", "publicAndFaith", "shopsAndInns", "workFarmsAndStores", "daysOut"]).toContain(entry.category);
            expect(entry.health).toBeGreaterThan(0);
            expect(entry.garrisonCapacity).toBeGreaterThanOrEqual(0);
            expect(typeof entry.roofCapable).toBe("boolean");
            expect(["none", "low", "high", "fuel"]).toContain(entry.flammability);
            expect(fs.existsSync(path.join(process.cwd(), "art/buildings", id, "sprite.json"))).toBe(true);
        }
    });

    test("never marks mosques, churches, cemeteries or hospitals as roofCapable or garrisonable, and marks fuel sites as fuel", () => {
        const entries = Object.values(CIVILIAN_BUILDING_CATALOG);
        const faithMed = entries.filter((e) => FAITH_MED_RE.test(e.id) || ["faith", "clinic", "hospital", "cemetery"].includes(e.role));
        expect(faithMed.length).toBeGreaterThan(15);
        for (const e of faithMed) {
            expect({ id: e.id, roofCapable: e.roofCapable, garrisonCapacity: e.garrisonCapacity })
                .toEqual({ id: e.id, roofCapable: false, garrisonCapacity: 0 });
        }

        const expectedFuel = [
            "petrol-station",
            "fuel-kiosk",
            "town-fuel-depot",
            "oil-derrick",
            "oil-refinery",
            "gasworks",
            "gas-refinery",
            "chemical-works"
        ];
        const world = new World();
        const tileMap = new TileMap({ width: 48, height: 48 });
        for (const id of expectedFuel) {
            const spec = resolveCivilianBuildingSpec(id, { climate: "temperate" });
            expect(spec.spriteId).toBeTruthy();
            expect(spec.flammability).toBe("fuel");
            const entity = createCivilianBuildingEntity({
                world,
                tileMap,
                entry: { buildingType: spec.spriteId, role: spec.role, x: 10, y: 10, w: spec.width, h: spec.height, health: spec.health }
            });
            expect(flammabilityOf(entity)).toBe("fuel");
        }
    });

    test("all 269 TOWN_TECH_TREE buildings resolve in every climate to a real drawn sprite with matching specs footprint", () => {
        expect(TOWN_TECH_TREE.buildings).toHaveLength(269);
        for (const b of TOWN_TECH_TREE.buildings) {
            for (const climate of ["temperate", "desert", "winter"]) {
                const resolved = resolveCivilianBuildingSpec(b.id, { climate });
                expect({ id: b.id, climate, spriteId: resolved.spriteId }).toEqual(
                    expect.objectContaining({ id: b.id, climate, spriteId: expect.stringMatching(/^n-(1950|2050)-/) })
                );
                const spec = CIVILIAN_BUILDING_SPECS_1950[resolved.spriteId];
                expect(spec).toBeDefined();
                expect([resolved.width, resolved.height]).toEqual([spec.width, spec.height]);

                const climArt = b.climateArt?.[climate]?.[0];
                if (climArt) {
                    const expectedId = CIVILIAN_BUILDING_CATALOG[climArt] ? climArt : `n-1950-${climArt}`;
                    expect(resolved.spriteId).toBe(expectedId);
                } else if (b.art?.[0]) {
                    const expectedId = CIVILIAN_BUILDING_CATALOG[b.art[0]] ? b.art[0] : `n-1950-${b.art[0]}`;
                    expect(resolved.spriteId).toBe(expectedId);
                } else if (TECH_BUILDING_FALLBACK_ART[b.id]) {
                    expect(resolved.spriteId).toBe(TECH_BUILDING_FALLBACK_ART[b.id][climate]);
                }
            }
        }
        expect(resolveCivilianBuildingSpec("not-a-real-building-xyz").spriteId).toBeNull();
    });

    test("loads unloaded non-village n-1950-* atlas pages on demand when spawning a town building", async () => {
        const world = new World();
        const tileMap = new TileMap({ width: 48, height: 48 });
        const loaded = new Set(["n-1950-village-hall"]);
        const targetId = "n-1950-library";
        const { def, texMap } = makeMockAtlasSprite(targetId);
        const tam = {
            manifest: { sprites: { [targetId]: def } },
            loadSprite: jest.fn(async (id) => {
                loaded.add(id);
            }),
            getSpriteConfig: (id) => (loaded.has(id) ? def : null),
            createAnimatedSprite: (id, anim = "lit") => (loaded.has(id) ? new AtlasSprite(def, texMap, { animation: anim }) : null)
        };
        const entityFactory = {
            headless: false,
            textureAtlasManager: tam,
            anchorFor: (s) => (s instanceof AtlasSprite ? { x: s.anchor.x, y: s.anchor.y } : { x: 0.5, y: 0.5 }),
            createDisplayObject: (_kind, id) => (loaded.has(id) ? new AtlasSprite(def, texMap, { animation: "lit" }) : null)
        };

        const entity = createCivilianBuildingEntity({
            world,
            tileMap,
            entityFactory,
            entry: { buildingType: targetId, role: "library", x: 12, y: 12, w: 2, h: 2, health: 300 },
            townId: "town-1"
        });
        expect(tam.loadSprite).toHaveBeenCalledWith(targetId);
        expect(entity._spriteLoadPromise).toBeDefined();
        await entity._spriteLoadPromise;

        const sc = entity.getComponent(SpriteComponent);
        expect(sc).toBeDefined();
        expect(sc.texture).toBeInstanceOf(AtlasSprite);
        sc.texture?.destroy?.({ children: true, texture: false });
    });

    test("hasRoofFlag covers civilian halls and parliament, and ruinOf uses animations.ruined", () => {
        expect(hasRoofFlag("n-1950-town-hall")).toBe(true);
        expect(hasRoofFlag("n-1950-village-hall")).toBe(true);
        expect(hasRoofFlag("n-1950-village-hall-snow")).toBe(true);
        expect(hasRoofFlag("n-1950-parliament")).toBe(true);
        expect(hasRoofFlag("n-1950-chalet")).toBe(false);
        expect(hasRoofFlag("n-1950-mosque")).toBe(false);

        const world = new World();
        const { def, texMap } = makeMockAtlasSprite("n-1950-town-hall", ["lit", "dark", "ruined"]);
        const textures = {
            getSpriteConfig: (id) => (id === "n-1950-town-hall" ? def : null),
            createAnimatedSprite: jest.fn((id, anim) => new AtlasSprite(def, texMap, { animation: anim })),
            getFrameTexture: jest.fn(() => null)
        };
        const layer = new PIXI.Container();
        const look = new BuildingLookSystem(world, {
            application: { addToLayer: (child) => layer.addChild(child) },
            textures,
            tileSize: 48
        });

        const ruin = look.ruinOf({ buildingType: "n-1950-town-hall", faction: "neutral", footprintWidth: 96 });
        expect(textures.createAnimatedSprite).toHaveBeenCalledWith(
            "n-1950-town-hall",
            "ruined",
            expect.any(Object)
        );
        expect(ruin).toBeInstanceOf(AtlasSprite);
        expect(ruin.animation).toBe("ruined");
        ruin?.destroy?.({ children: true, texture: false });
        look.destroy();
        layer.destroy({ children: true });
    });

    test("BuildingDamageSystem syncs damage and destruction into town.layout.buildings and builderState.ruins for rebuilding", () => {
        const world = new World();
        const tileMap = new TileMap({ width: 48, height: 48 });
        const town = {
            id: "town-1",
            x: 20,
            y: 20,
            squarePos: { x: 20, y: 20 },
            food: 60,
            lit: true,
            homeless: 0,
            buildingIds: [],
            layout: { buildings: [] }
        };
        initTownBuilder(town);
        const match = { neutralTowns: [town] };
        match.civilianSide = createCivilianSide({ mode: "rebuild-and-grow", towns: [town], seed: 3 });

        const bEntry = {
            id: "town-1-b-1",
            buildingType: "n-1950-chalet",
            role: "home",
            category: "homes",
            x: 23,
            y: 23,
            w: 2,
            h: 2,
            health: 240,
            maxHealth: 240
        };
        const entity = createCivilianBuildingEntity({ world, tileMap, entry: bEntry, townId: town.id });
        bEntry.entityId = entity.id;
        town.layout.buildings.push(bEntry);
        town.buildingIds.push(entity.id);

        const dmg = new BuildingDamageSystem(world, {
            onStateChange: (ev) => syncTownBuildingDamage(match, tileMap, ev),
            onDestroy: (fall) => syncTownBuildingDamage(match, tileMap, { ...fall, destroyed: true })
        });
        world.addSystem(dmg);

        // Partial damage updates town layout health & state
        const hp = entity.getComponent(HealthComponent);
        hp.takeDamage(120);
        dmg.update();
        expect(bEntry.health).toBe(120);
        expect(bEntry.damageState).toBe("damaged");
        expect(town.builderState.ruins).toHaveLength(0);

        // Lethal damage clears occupancy, queues ruin once, increments homeless once
        hp.takeDamage(200);
        dmg.update();
        expect(bEntry.health).toBe(0);
        expect(bEntry.damageState).toBe("destroyed");
        expect(tileMap.getBuildingAt(23, 23)).toBe(0);
        expect(town.homeless).toBe(1);
        expect(town.builderState.ruins).toHaveLength(1);
        expect(town.builderState.ruins[0]).toMatchObject({
            id: "town-1-b-1",
            buildingType: "n-1950-chalet",
            role: "home",
            x: 23,
            y: 23,
            w: 2,
            h: 2
        });

        // civilianSide detects the damaged/ruined town and townBuilder rebuilds it at the same spot
        const decision = evaluateTownDecision(town, match.civilianSide.mayors[town.id], { mode: "rebuild-and-grow" });
        expect(decision.action).toBe("rebuild");

        const startRes = stepTownBuilder(town, 0, { match, tileMap, stock: { concrete: 200, coin: 200 } });
        expect(startRes.status).toBe("started");
        expect(startRes.site).toMatchObject({
            reason: "rebuild-ruin",
            buildingType: "n-1950-chalet",
            x: 23,
            y: 23
        });

        const doneRes = stepTownBuilder(town, 120, { match, tileMap, stock: { concrete: 200, coin: 200 } });
        expect(doneRes.status).toBe("completed");
        expect(town.builderState.ruins).toHaveLength(0);
        expect(doneRes.building).toMatchObject({
            id: "town-1-b-1",
            buildingType: "n-1950-chalet",
            damageState: "intact",
            x: 23,
            y: 23
        });
    });
});
