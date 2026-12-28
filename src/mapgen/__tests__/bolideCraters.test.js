/**
 * Gate tests for M17: Bolide impact craters and magnetic compass-anomaly zones.
 *
 * - 10 seeds across 2, 4, 6 and 8 players and all 3 biomes:
 *   - MapValidator passes (overall & mapFeatures)
 *   - Equal bolide crater-core value within 5% per player (including shared contested center)
 *   - Raised limestone/basalt rims (`elevation = 1`), ramped shoulders (`TILE_FLAGS.RAMP`),
 *     unbuildable basin floor, zero overlaps, and 3-wide tracked reachability into crater core
 * - Rim firing positions grant +1 tile range downhill to crater floor
 * - Deterministic magnetic anomaly tests:
 *   - Unhardened radar/minimap unit blips jitter deterministically without Math.random
 *   - Direct line-of-sight from outside the anomaly (e.g. raised rim) stays unscrambled
 *   - Optical rangefinder faction (GEC / factionC) & units/buildings stay unscrambled
 *   - Buildings never drift
 *   - Unhardened ballistic & homing shots scatter deterministically; instant weapons,
 *     direct LOS, and GEC / opticalRangefinder shots incur zero scatter
 * - Persistence round-trip across mapFormat, SaveLoad, growMap, and minimap RGBA rasterizer
 */

import fs from "fs";
import path from "path";
import { deserializeMatch, serializeMatch } from "../../core/SaveLoad.js";
import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent,
    World
} from "../../ecs/index.js";
import { ProjectileSystem } from "../../ecs/combat/ProjectileSystem.js";
import { elevationRangeBonus, isInRange } from "../../ecs/combat/targeting.js";
import { RadarContacts } from "../../fog/RadarContacts.js";
import { growMap } from "../../map/growMap.js";
import {
    checkFeatureOverlaps,
    computeBolideCraterFairness,
    createBolideCrater,
    isTileReachableByGround,
    placeBolideCraters
} from "../../map/mapFeatures.js";
import { loadMapFile, saveMapFile } from "../../map/mapFormat.js";
import {
    computeGuidanceScatter,
    getCompassDeflectionAt,
    getMagneticAnomalyAt,
    hasOpticalImmunity,
    scrambleRadarBlip
} from "../../map/magneticAnomaly.js";
import { TERRAIN, TILE_FLAGS, TileMap } from "../../map/TileMap.js";
import { NavMap } from "../../pathfinding/NavMap.js";
import { mapDataToTileGrid } from "../../rendering/terrainChunkMath.js";
import { rasterizeTerrainToRGBA } from "../../ui/minimapMath.js";
import { createCompetitiveGenerator, getMapSizeForPlayers } from "../index.js";

const rules = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "public/assets/data/rules.json"), "utf8")
);
const { mapSizes, bolideAnomaly } = rules;
const TILE = 48;

function makeUnit(world, { unitType, faction, x, y, range = 5 * TILE, weapon = null, opticalRangefinder = false, sight = 5 }) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent(x, y));
    entity.addComponent(new HealthComponent(100, "light"));
    const unit = new UnitComponent(unitType, faction);
    unit.sight = sight;
    if (opticalRangefinder) unit.opticalRangefinder = true;
    entity.addComponent(unit);
    entity.addComponent(new MovementComponent());
    entity.addComponent(new CombatComponent(25, range, 1, weapon));
    world.refreshEntity(entity);
    return entity;
}

describe("Bolide impact craters and fairness (M17 gate)", () => {
    const TEN_SEEDS = [
        107101, 214202, 321303, 428404, 535505,
        642606, 749707, 856808, 963909, 194710
    ];

    test("10 seeds across 2/4/6/8 players pass MapValidator, <=5% crater fairness, rim elevations, and 3-wide access", async () => {
        for (let i = 0; i < TEN_SEEDS.length; i++) {
            const seed = TEN_SEEDS[i];
            const playerCount = [2, 4, 6, 8][i % 4];
            const biome = ["temperate", "desert", "winter"][i % 3];
            const size = getMapSizeForPlayers(playerCount, mapSizes);
            const gen = createCompetitiveGenerator(playerCount, { seed, biome, ...size });
            const map = await gen.generateMap({ seed });

            expect(Array.isArray(map.bolideCraters)).toBe(true);
            expect(map.bolideCraters.length).toBeGreaterThanOrEqual(1);
            expect(map.validation.mapFeatures.valid).toBe(true);
            expect(map.validation.overall.valid).toBe(true);

            const fairness = computeBolideCraterFairness(map.bolideCraters, map.startingPositions, 5);
            expect(fairness.ok).toBe(true);
            expect(fairness.maxDiffPct).toBeLessThanOrEqual(5);

            const overlaps = checkFeatureOverlaps({
                dieselSeeps: map.dieselSeeps,
                wildHerds: map.wildHerds,
                marineOilSeeps: map.marineOilSeeps,
                bolideCraters: map.bolideCraters,
                stripMines: map.stripMines,
                resources: map.resources
            });
            expect(overlaps).toEqual([]);

            const grid = mapDataToTileGrid(map, TILE);
            const tileMap = TileMap.fromTileGrid(grid);
            const wideLayer = new NavMap(tileMap).layer("tracked", 3);
            const baseComp = wideLayer.componentOf(tileMap.index(map.startingPositions[0].x, map.startingPositions[0].y));
            expect(baseComp).toBeGreaterThanOrEqual(0);

            for (const crater of map.bolideCraters) {
                expect(crater.regrows).toBe(false);
                expect(crater.coreValue).toBeGreaterThan(0);
                expect(crater.anomalyRadiusTiles).toBeGreaterThan(0);
                expect(crater.rimMaterial).toBe(biome === "winter" ? "basalt" : "limestone");
                expect(crater.rimTiles.length).toBeGreaterThan(0);
                expect(crater.rampTiles.length).toBeGreaterThan(0);
                expect(tileMap.isBuildable(crater.centerX, crater.centerY, 1, 1)).toBe(false);
                expect(tileMap.getElevation(crater.centerX, crater.centerY)).toBe(0);

                // Raised rim firing positions & ramped access
                const sampleRim = crater.rimTiles[0];
                expect(tileMap.getElevation(sampleRim.x, sampleRim.y)).toBe(crater.rimElevation);
                const sampleRamp = crater.rampTiles[0];
                expect(tileMap.hasFlag(sampleRamp.x, sampleRamp.y, TILE_FLAGS.RAMP)).toBe(true);

                // Crater core reachable by widest tracked vehicle (width 3) via cardinal breaches
                expect(wideLayer.componentOf(tileMap.index(crater.centerX - 1, crater.centerY - 1))).toBe(baseComp);
                const refStart = crater.contested || crater.ownerPlayerId === null
                    ? map.startingPositions[0]
                    : map.startingPositions.find((p) => (p.playerId ?? p.id ?? 0) === crater.ownerPlayerId);
                expect(isTileReachableByGround(map.terrain, refStart, { x: crater.centerX, y: crater.centerY }, 96)).toBe(true);
            }
        }
    });

    test("skips craters too close to starter bases", () => {
        const terrain = Array.from({ length: 48 }, () => Array(48).fill("sand-1"));
        const resources = [[{ x: 10, y: 10, type: "blue", value: 300, amount: 300 }]];
        const starts = [{ playerId: 0, x: 12, y: 12 }];
        expect(placeBolideCraters(terrain, resources, starts)).toEqual([]);
    });

    test("rim firing position grants +1 tile downhill range over crater floor", () => {
        const tileMap = new TileMap({ width: 32, height: 32, tileSize: TILE });
        const crater = createBolideCrater({ id: "rim-test", centerX: 16, centerY: 16, coreValue: 900 });
        const mapped = TileMap.fromTileGrid({
            width: 32,
            height: 32,
            tileSize: TILE,
            biome: "temperate",
            tiles: tileMap.terrain,
            bolideCraters: [crater]
        });
        const rim = crater.rimTiles[0];
        const world = new World();
        const range = 5 * TILE;
        const dx = 16 - rim.x;
        const dy = 16 - rim.y;
        const distTiles = Math.hypot(dx, dy);
        // Place attacker on raised rim and target at exact distance range + 0.5 tile
        const ux = dx / distTiles;
        const uy = dy / distTiles;
        const attacker = makeUnit(world, {
            unitType: "main-tank",
            faction: "factionA",
            x: (rim.x + 0.5) * TILE,
            y: (rim.y + 0.5) * TILE,
            range
        });
        const target = makeUnit(world, {
            unitType: "scout",
            faction: "factionB",
            x: (rim.x + 0.5 + ux * 5.5) * TILE,
            y: (rim.y + 0.5 + uy * 5.5) * TILE
        });

        expect(elevationRangeBonus(attacker, target, mapped, 1)).toBe(TILE);
        expect(isInRange(attacker, target, mapped, 1)).toBe(true);
        // Without elevation advantage (flat map) the same target is out of range
        expect(isInRange(attacker, target, tileMap, 1)).toBe(false);
    });
});

describe("Magnetic compass/radar/guidance anomaly vs optical immunity (M17 gate)", () => {
    const crater = createBolideCrater({
        id: "bolide-center-f0",
        centerX: 20,
        centerY: 20,
        fieldIndex: 0,
        coreValue: 2700,
        anomalyRadiusTiles: 5
    });
    const craters = [crater];
    const centerPx = (20 + 0.5) * TILE;

    test("compass anomaly activates on crater floor and leaves outer rim calm", () => {
        expect(getMagneticAnomalyAt(centerPx, centerPx, craters, { tileSize: TILE, rules: bolideAnomaly })).not.toBeNull();
        expect(getCompassDeflectionAt(centerPx, centerPx, craters, { tileSize: TILE, tick: 12, rules: bolideAnomaly }).active).toBe(true);
        const outerRimPx = (20 + 6 + 0.5) * TILE;
        expect(getMagneticAnomalyAt(outerRimPx, centerPx, craters, { tileSize: TILE, rules: bolideAnomaly })).toBeNull();
        expect(getCompassDeflectionAt(outerRimPx, centerPx, craters, { tileSize: TILE, tick: 12, rules: bolideAnomaly }).active).toBe(false);
    });

    test("radar blips scramble deterministically inside crater floor unless direct LOS or optical immunity applies", () => {
        const world = new World();
        const unhardened = makeUnit(world, { unitType: "scout", faction: "factionA", x: centerPx, y: centerPx });
        const gecUnit = makeUnit(world, { unitType: "rangefinder-car", faction: "factionC", x: centerPx, y: centerPx });
        const bldg = world.createEntity();
        bldg.addComponent(new TransformComponent(centerPx, centerPx));
        bldg.addComponent(new BuildingComponent("radar", "factionA"));
        world.refreshEntity(bldg);

        expect(hasOpticalImmunity("factionC", bolideAnomaly)).toBe(true);
        expect(hasOpticalImmunity(gecUnit, bolideAnomaly)).toBe(true);
        expect(hasOpticalImmunity("factionA", bolideAnomaly)).toBe(false);

        const j1 = scrambleRadarBlip({
            entity: unhardened,
            x: centerPx,
            y: centerPx,
            viewerFaction: "factionB",
            craters,
            tileSize: TILE,
            tick: 16,
            rules: bolideAnomaly
        });
        const j2 = scrambleRadarBlip({
            entity: unhardened,
            x: centerPx,
            y: centerPx,
            viewerFaction: "factionB",
            craters,
            tileSize: TILE,
            tick: 16,
            rules: bolideAnomaly
        });
        expect(j1.scrambled).toBe(true);
        expect(j1).toEqual(j2);
        expect(Math.hypot(j1.dx, j1.dy)).toBeGreaterThan(0);
        expect(Math.hypot(j1.dx, j1.dy)).toBeLessThanOrEqual(bolideAnomaly.radarJitterTiles * TILE + 1e-6);

        // Direct line-of-sight immune
        expect(scrambleRadarBlip({
            entity: unhardened, x: centerPx, y: centerPx, viewerFaction: "factionB",
            craters, tileSize: TILE, tick: 16, directLineOfSight: true, rules: bolideAnomaly
        }).scrambled).toBe(false);

        // GEC viewer and rangefinder entities immune
        expect(scrambleRadarBlip({
            entity: unhardened, x: centerPx, y: centerPx, viewerFaction: "factionC",
            craters, tileSize: TILE, tick: 16, rules: bolideAnomaly
        }).scrambled).toBe(false);
        expect(scrambleRadarBlip({
            entity: gecUnit, x: centerPx, y: centerPx, viewerFaction: "factionB",
            craters, tileSize: TILE, tick: 16, rules: bolideAnomaly
        }).scrambled).toBe(false);

        // Buildings never drift
        expect(scrambleRadarBlip({
            entity: bldg, x: centerPx, y: centerPx, viewerFaction: "factionB",
            craters, tileSize: TILE, tick: 16, rules: bolideAnomaly
        }).scrambled).toBe(false);

        // RadarContacts integration: outside observer on rim clears direct-LOS scrambling
        const contacts = new RadarContacts({
            world,
            faction: "factionA",
            getMap: () => ({ width: 40, height: 40, tileSize: TILE, bolideCraters: craters }),
            anomalyRules: bolideAnomaly
        });
        world.tick = 16;
        contacts.look();
        expect(contacts.blipPosition(unhardened).scrambled).toBe(true);

        makeUnit(world, { unitType: "rifle", faction: "factionA", x: (20 + 6 + 0.5) * TILE, y: centerPx, sight: 8 });
        contacts.look();
        expect(contacts.blipPosition(unhardened).scrambled).toBe(false);
    });

    test("ballistic and homing guidance scatter deterministically while instant, direct-LOS, and GEC shots stay exact", () => {
        const world = new World();
        const ballisticWeapon = { targets: ["ground"], projectile: { type: "ballistic", speed: 12 } };
        const homingWeapon = { targets: ["ground"], projectile: { type: "homing", speed: 12 } };
        const instantWeapon = { targets: ["ground"], projectile: { type: "instant" } };

        const shooterA = makeUnit(world, { unitType: "artillery", faction: "factionA", x: 10 * TILE, y: centerPx, weapon: ballisticWeapon });
        const shooterC = makeUnit(world, { unitType: "precision-tank", faction: "factionC", x: 10 * TILE, y: centerPx, weapon: ballisticWeapon });
        const shooterOpt = makeUnit(world, { unitType: "artillery", faction: "factionB", x: 10 * TILE, y: centerPx, weapon: ballisticWeapon, opticalRangefinder: true });
        const target = makeUnit(world, { unitType: "scout", faction: "factionB", x: centerPx, y: centerPx });

        const s1 = computeGuidanceScatter({
            attacker: shooterA, targetX: centerPx, targetY: centerPx,
            weapon: ballisticWeapon, projectileType: "ballistic",
            craters, tileSize: TILE, shotSeq: 1, rules: bolideAnomaly
        });
        const s2 = computeGuidanceScatter({
            attacker: shooterA, targetX: centerPx, targetY: centerPx,
            weapon: ballisticWeapon, projectileType: "ballistic",
            craters, tileSize: TILE, shotSeq: 1, rules: bolideAnomaly
        });
        expect(s1.scattered).toBe(true);
        expect(s1).toEqual(s2);
        expect(Math.hypot(s1.dx, s1.dy)).toBeGreaterThan(0);
        expect(Math.hypot(s1.dx, s1.dy)).toBeLessThanOrEqual(bolideAnomaly.ballisticScatterTiles * TILE + 1e-6);

        // Instant, direct LOS, GEC, and opticalRangefinder units have zero scatter
        expect(computeGuidanceScatter({
            attacker: shooterA, targetX: centerPx, targetY: centerPx,
            weapon: instantWeapon, projectileType: "instant", craters, tileSize: TILE, shotSeq: 1, rules: bolideAnomaly
        }).scattered).toBe(false);
        expect(computeGuidanceScatter({
            attacker: shooterA, targetX: centerPx, targetY: centerPx,
            weapon: ballisticWeapon, projectileType: "ballistic", directLineOfSight: true, craters, tileSize: TILE, shotSeq: 1, rules: bolideAnomaly
        }).scattered).toBe(false);
        expect(computeGuidanceScatter({
            attacker: shooterC, targetX: centerPx, targetY: centerPx,
            weapon: ballisticWeapon, projectileType: "ballistic", craters, tileSize: TILE, shotSeq: 1, rules: bolideAnomaly
        }).scattered).toBe(false);
        expect(computeGuidanceScatter({
            attacker: shooterOpt, targetX: centerPx, targetY: centerPx,
            weapon: ballisticWeapon, projectileType: "ballistic", craters, tileSize: TILE, shotSeq: 1, rules: bolideAnomaly
        }).scattered).toBe(false);

        // ProjectileSystem integration: ballistic + homing scatter for factionA, exact for factionC
        const projSys = new ProjectileSystem(world, {
            tileSize: TILE,
            getCraters: () => craters,
            anomalyRules: bolideAnomaly,
            combatRules: { accuracyEnabled: false }
        });
        const pBallistic = projSys.fire(shooterA, target);
        expect(Math.hypot(pBallistic.targetX - centerPx, pBallistic.targetY - centerPx)).toBeGreaterThan(0);
        const pGec = projSys.fire(shooterC, target);
        expect(pGec.targetX).toBe(centerPx);
        expect(pGec.targetY).toBe(centerPx);

        const homingA = makeUnit(world, { unitType: "rocket", faction: "factionA", x: 10 * TILE, y: centerPx, weapon: homingWeapon });
        const pHoming = projSys.fire(homingA, target);
        expect(Math.hypot(pHoming.scatterX, pHoming.scatterY)).toBeGreaterThan(0);
    });
});

describe("Bolide crater persistence and minimap rendering (M17)", () => {
    test("round-trips across mapFormat, SaveLoad, growMap, and minimap RGBA rasterizer", () => {
        const crater = createBolideCrater({
            id: "bolide-center-f0",
            centerX: 16,
            centerY: 16,
            fieldIndex: 0,
            coreValue: 2700,
            rimMaterial: "limestone",
            contested: true
        });
        const tileMap = new TileMap({ width: 32, height: 32, biome: "temperate" });
        tileMap.terrain.fill(TERRAIN.GROUND);

        const loadedMap = loadMapFile(saveMapFile({ tileMap, bolideCraters: [crater] }));
        expect(loadedMap.bolideCraters).toEqual([crater]);

        const restored = deserializeMatch(serializeMatch({ world: new World(), tileMap, bolideCraters: [crater] }), { world: new World() });
        expect(restored.bolideCraters).toEqual([crater]);

        const shift = growMap(tileMap, "northwest", null, { bolideCraters: [crater] });
        expect(shift.bolideCraters).toHaveLength(1);
        expect(shift.bolideCraters[0].centerX).toBe(crater.centerX + 32);
        expect(shift.bolideCraters[0].centerY).toBe(crater.centerY + 32);
        expect(shift.bolideCraters[0].rimTiles[0].x).toBe(crater.rimTiles[0].x + 32);

        const baseGrid = {
            width: 32,
            height: 32,
            biome: "temperate",
            tiles: new Uint8Array(32 * 32).fill(TERRAIN.GROUND),
            richMask: new Uint8Array(32 * 32)
        };
        const plain = rasterizeTerrainToRGBA(baseGrid, 32, 32);
        const withCrater = rasterizeTerrainToRGBA({ ...baseGrid, bolideCraters: [crater] }, 32, 32);
        const rt = crater.rimTiles[0];
        const off = (rt.y * 32 + rt.x) * 4;
        expect(withCrater[off]).not.toBe(plain[off]);
    });
});
