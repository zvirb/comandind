/** @jest-environment node */
import fs from "fs";
import path from "path";
import { World } from "../../World.js";
import * as PIXI from "pixi.js";
import { BuildingComponent, HealthComponent, MovementComponent, TransformComponent, UnitComponent } from "../../Component.js";
import { TERRAIN, TileMap } from "../../../map/TileMap.js";
import { normalizeDefinitions } from "../../../data/gameData.js";
import { needsSea } from "../../../data/matchArt.js";
import {
    AIRCRAFT_RUNWAY_LENGTHS,
    PART_REASONS,
    checkAircraftEligibilityAtAirfield,
    checkShipEligibilityAtYard,
    evaluatePartPlacement,
    getAirfieldPadSummary,
    getEffectiveRunwayLength,
    getEffectiveSlipwayLength,
    getPierExpansionSummary,
    getStationExpansionSummary,
    planLinearPartDrag,
    recomputeBuildingPartGroups,
    requiredRunwayLengthForUnit
} from "../BuildingParts.js";
import { NavalRepairQueue, findWaterExitSpot } from "../navalYard.js";
import { PierDockComponent, PierSystem, getPierBerthSpots } from "../pier.js";
import { findAirfieldSpot } from "../unitExit.js";
import { stationPortalFor } from "../../economy/lineGeometry.js";
import { BuildingDamageSystem } from "../../combat/BuildingDamageSystem.js";
import { VolatileComponent } from "../../combat/volatility.js";
import { serializeMatch, deserializeMatch } from "../../../core/SaveLoad.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { createMatchState } from "../../../game/matchState.js";
import { EntityFactory } from "../../EntityFactory.js";
import { BaseBuildingSystem } from "../BaseBuildingSystem.js";

const DATA_DIR = path.resolve(process.cwd(), "public/assets/data");
const rawBuildings = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "buildings.json"), "utf8"));
const rawUnits = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "units.json"), "utf8"));
const buildingDefs = normalizeDefinitions(rawBuildings);
const unitDefs = normalizeDefinitions(rawUnits);

const TILE = 48;

function makeMap(w = 48, h = 48, waterFromY = 30) {
    const map = new TileMap({ width: w, height: h, tileSize: TILE });
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            map.setTerrain(x, y, y >= waterFromY ? TERRAIN.WATER : TERRAIN.GROUND);
            map.setElevation(x, y, 0);
        }
    }
    return map;
}

function addBuilding(world, map, type, tx, ty, side = "factionA", opts = {}) {
    const def = buildingDefs.get(type);
    const w = opts.width ?? def.width;
    const h = opts.height ?? def.height;
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + w / 2) * TILE, (ty + h / 2) * TILE));
    const b = new BuildingComponent(type, opts.faction ?? side, def.cost || 0, side);
    b.constructing = Boolean(opts.constructing);
    b.constructionProgress = b.constructing ? 0.5 : 1;
    b.footprintWidth = w * TILE;
    b.footprintHeight = h * TILE;
    b.flat = Boolean(def.flat);
    b.blocksGround = def.blocksGround !== false;
    if (Number.isInteger(opts.facing)) b.coastFacing = opts.facing;
    if (opts.attachedToId !== undefined) b.attachedToId = opts.attachedToId;
    if (opts.damageState) b.damageState = opts.damageState;
    e.addComponent(b);
    const maxHp = opts.maxHp ?? def.health ?? 400;
    const hp = new HealthComponent(maxHp, def.armour);
    if (Number.isFinite(opts.hp)) hp.currentHealth = opts.hp;
    e.addComponent(hp);
    if (def.volatility) e.addComponent(new VolatileComponent(def.volatility));
    if (type === "pier") e.addComponent(new PierDockComponent());
    if (map && b.blocksGround) {
        map.setBuildingOccupancy(e.id, tx, ty, w, h);
    }
    world.refreshEntity(e);
    return e;
}

function addShip(world, unitType, tx, ty, side = "factionA", { hp, maxHp } = {}) {
    const def = unitDefs.get(unitType);
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    const u = new UnitComponent(unitType, side, 0, side);
    e.addComponent(u);
    const m = new MovementComponent();
    m.speed = def?.speed ?? 80;
    m.movementClass = def?.movementClass ?? "naval";
    e.addComponent(m);
    const h = new HealthComponent(maxHp ?? def.health ?? 300, "naval");
    if (Number.isFinite(hp)) h.currentHealth = hp;
    e.addComponent(h);
    world.refreshEntity(e);
    return e;
}

describe("B20 expandable buildings: parts, runways, stations and naval ports", () => {
    test("data schema marks naval port parts as sea-only and defines all 14 parts", () => {
        for (const id of ["slipway-piece", "dry-dock", "harbour-crane", "torpedo-store", "pier-berth", "container-quay"]) {
            expect(needsSea(id, buildingDefs.get(id))).toBe(true);
        }
        for (const id of ["runway-piece", "airfield-hangar", "open-stand", "bomb-store", "control-tower", "helipad", "platform-piece", "rail-siding", "rail-ramp"]) {
            expect(buildingDefs.has(id)).toBe(true);
            expect(needsSea(id, buildingDefs.get(id))).toBe(false);
        }
        expect(buildingDefs.get("helipad").factions).toEqual(["factionA", "factionC"]);
    });

    test("airfield parts join parent or chain within 2 tiles, refuse distant spots, and go idle when parent falls", () => {
        const world = new World();
        const map = makeMap(48, 48, 40);
        const af = addBuilding(world, map, "airfield", 18, 12, "factionA");

        // Adjacent hangar touching north edge succeeds
        const okAdj = evaluatePartPlacement({
            world, tileMap: map, side: "factionA", faction: "factionA",
            buildingType: "airfield-hangar", def: buildingDefs.get("airfield-hangar"), tx: 18, ty: 9, buildingDefs
        });
        expect(okAdj.valid).toBe(true);
        expect(okAdj.targetParentId).toBe(af.id);
        const hangar = addBuilding(world, map, "airfield-hangar", 18, 9, "factionA", { attachedToId: af.id });

        // Open stand 2 tiles from the hangar chains to the same airfield
        const okChain = evaluatePartPlacement({
            world, tileMap: map, side: "factionA", faction: "factionA",
            buildingType: "open-stand", def: buildingDefs.get("open-stand"), tx: 24, ty: 9, buildingDefs
        });
        expect(okChain.valid).toBe(true);
        expect(okChain.targetParentId).toBe(af.id);

        // Open stand 5 tiles away is refused
        const far = evaluatePartPlacement({
            world, tileMap: map, side: "factionA", faction: "factionA",
            buildingType: "open-stand", def: buildingDefs.get("open-stand"), tx: 28, ty: 9, buildingDefs
        });
        expect(far.valid).toBe(false);
        expect(far.reason).toBe(PART_REASONS.TOO_FAR_FROM_PARENT);

        // Destroy main airfield -> hangar becomes idle orphan; rebuild -> reattaches automatically
        af.active = false;
        recomputeBuildingPartGroups(world, buildingDefs, TILE);
        expect(hangar.getComponent(BuildingComponent).partIdle).toBe(true);
        expect(hangar.getComponent(BuildingComponent).attachedToId).toBeNull();

        const af2 = addBuilding(world, map, "airfield", 18, 12, "factionA");
        recomputeBuildingPartGroups(world, buildingDefs, TILE);
        expect(hangar.getComponent(BuildingComponent).partIdle).toBe(false);
        expect(hangar.getComponent(BuildingComponent).attachedToId).toBe(af2.id);
    });

    test("longer runway gating (6/12/18/24), broken middle piece, drag-to-lay, and civilian airports", () => {
        const world = new World();
        const map = makeMap(48, 48, 44);
        const af = addBuilding(world, map, "airfield", 18, 12, "factionA");

        // Base UNCC airfield = 6 tiles (accepts spotter, rejects attack/jet/bomber)
        expect(getEffectiveRunwayLength(world, af, buildingDefs, TILE).lengthTiles).toBe(6);
        expect(checkAircraftEligibilityAtAirfield(world, af, { id: "spotter-plane", class: "air" }, "factionA", buildingDefs, TILE).ok).toBe(true);
        expect(checkAircraftEligibilityAtAirfield(world, af, unitDefs.get("air"), "factionA", buildingDefs, TILE).ok).toBe(false);
        expect(checkAircraftEligibilityAtAirfield(world, af, unitDefs.get("bomber"), "factionA", buildingDefs, TILE).ok).toBe(false);
        expect(requiredRunwayLengthForUnit({ id: "transport-helicopter", class: "air" }, "factionA")).toBe(0);
        expect(AIRCRAFT_RUNWAY_LENGTHS["jet-fighter"]).toBe(18);

        // GEC alpine airfield starts at 0 base tiles (airships/helicopters only)
        const gecAf = addBuilding(world, map, "airfield", 4, 24, "factionC");
        expect(getEffectiveRunwayLength(world, gecAf, buildingDefs, TILE).lengthTiles).toBe(0);
        expect(checkAircraftEligibilityAtAirfield(world, gecAf, unitDefs.get("bomber"), "factionC", buildingDefs, TILE).ok).toBe(true); // helium airship

        // Drag 3 runway pieces east -> 6 + 9 = 15 tiles (unlocks attack plane, not jet fighter)
        const drag = planLinearPartDrag({
            world, tileMap: map, side: "factionA", faction: "factionA",
            buildingType: "runway-piece", def: buildingDefs.get("runway-piece"),
            startTx: 21, startTy: 12, endTx: 27, endTy: 12, buildingDefs
        });
        expect(drag).toHaveLength(3);
        expect(drag.every((d) => d.valid)).toBe(true);

        const r1 = addBuilding(world, map, "runway-piece", 21, 12, "factionA", { attachedToId: af.id });
        const r2 = addBuilding(world, map, "runway-piece", 24, 12, "factionA", { attachedToId: af.id });
        const r3 = addBuilding(world, map, "runway-piece", 27, 12, "factionA", { attachedToId: af.id });
        const r4 = addBuilding(world, map, "runway-piece", 30, 12, "factionA", { attachedToId: af.id });
        const r5 = addBuilding(world, map, "runway-piece", 33, 12, "factionA", { attachedToId: af.id });
        const r6 = addBuilding(world, map, "runway-piece", 36, 12, "factionA", { attachedToId: af.id });
        expect(getEffectiveRunwayLength(world, af, buildingDefs, TILE).lengthTiles).toBe(24);
        expect(checkAircraftEligibilityAtAirfield(world, af, unitDefs.get("bomber"), "factionA", buildingDefs, TILE).ok).toBe(true);

        // Critical/cratered piece in the middle breaks the contiguous runway!
        r2.getComponent(BuildingComponent).damageState = "critical";
        expect(getEffectiveRunwayLength(world, af, buildingDefs, TILE).lengthTiles).toBe(12); // r3..r6 = 4*3 = 12 vs af+r1 = 9
        expect(checkAircraftEligibilityAtAirfield(world, af, unitDefs.get("bomber"), "factionA", buildingDefs, TILE).ok).toBe(false);
        r2.getComponent(BuildingComponent).damageState = "intact";
        void r1; void r3; void r4; void r5; void r6;

        // Hangar + open stand + bomb store expand pads & rearm multiplier
        const hangar = addBuilding(world, map, "airfield-hangar", 18, 9, "factionA", { attachedToId: af.id });
        const stand = addBuilding(world, map, "open-stand", 22, 10, "factionA", { attachedToId: af.id });
        const store = addBuilding(world, map, "bomb-store", 16, 10, "factionA", { attachedToId: af.id });
        const pads = getAirfieldPadSummary(world, af, buildingDefs);
        expect(pads.totalPlanePads).toBe(5); // 2 base + 2 hangar + 1 stand
        expect(pads.rearmMultiplier).toBe(2);
        expect(pads.airRepairBays).toBe(1);
        expect(findAirfieldSpot({ building: { tx: 18, ty: 12, width: 3, height: 2 }, tileSize: TILE, entities: [], extraFootprints: pads.padFootprints })).not.toBeNull();
        void hangar; void stand;

        // Volatile bomb store detonates neighbouring buildings when destroyed
        const dmgSys = new BuildingDamageSystem(world);
        world.addSystem(dmgSys);
        const nearby = addBuilding(world, map, "control-tower", 15, 11, "factionA", { attachedToId: af.id });
        const beforeHp = nearby.getComponent(HealthComponent).currentHealth;
        store.getComponent(HealthComponent).takeDamage(9999);
        dmgSys.update();
        expect(nearby.getComponent(HealthComponent).currentHealth).toBeLessThan(beforeHp);

        // Civilian gravel airfield (16 tiles) vs city concrete airport (24 tiles)
        const civGravel = addBuilding(world, map, "airfield", 6, 32, "neutral", { width: 4, height: 3 });
        civGravel.getComponent(BuildingComponent).buildingType = "n-1950-civil-airfield";
        const civCity = addBuilding(world, map, "airfield", 14, 32, "neutral", { width: 4, height: 3 });
        civCity.getComponent(BuildingComponent).buildingType = "n-1950-airport-terminal";
        expect(getEffectiveRunwayLength(world, civGravel, buildingDefs, TILE).lengthTiles).toBe(16);
        expect(getEffectiveRunwayLength(world, civCity, buildingDefs, TILE).lengthTiles).toBe(24);
    });

    test("train station extensions shift outer portals lengthwise and scale wagon capacity & siding trains", () => {
        const world = new World();
        const map = makeMap(48, 48, 44);
        const st = addBuilding(world, map, "rail-station", 15, 10, "factionA");
        const pBefore = stationPortalFor(st, { x: 40 * TILE, y: 11 * TILE }, TILE, buildingDefs);

        // Add platform pieces on both short ends
        addBuilding(world, map, "platform-piece", 12, 10, "factionA", { attachedToId: st.id });
        addBuilding(world, map, "platform-piece", 18, 10, "factionA", { attachedToId: st.id });
        addBuilding(world, map, "rail-siding", 15, 12, "factionA", { attachedToId: st.id });
        addBuilding(world, map, "rail-ramp", 18, 8, "factionA", { attachedToId: st.id });
        recomputeBuildingPartGroups(world, buildingDefs, TILE);

        const summary = getStationExpansionSummary(world, st, buildingDefs, TILE);
        expect(summary.wagonSlots).toBe(3);
        expect(summary.extraTrains).toBe(1);
        expect(summary.loadSpeedMultiplier).toBe(1.35);
        expect(summary.refuelRateMultiplier).toBe(1.5);
        expect(summary.hasHeavyRamp).toBe(true);

        const pAfter = stationPortalFor(st, { x: 40 * TILE, y: 11 * TILE }, TILE, buildingDefs);
        expect(pAfter.portal.x).toBe(pBefore.portal.x + 3 * TILE);

        // Platform misaligned vertically is refused
        const bad = evaluatePartPlacement({
            world, tileMap: map, side: "factionA", faction: "factionA",
            buildingType: "platform-piece", def: buildingDefs.get("platform-piece"), tx: 15, ty: 8, buildingDefs
        });
        expect(bad.valid).toBe(false);
        expect(bad.reason).toBe(PART_REASONS.MISALIGNED_PLATFORM);
    });

    test("naval yard slipway length gates ships, dry-dock unlocks below-waterline repair, and pier-berth expands moorings", () => {
        const world = new World();
        const map = makeMap(48, 48, 22); // water from y >= 22
        const yard = addBuilding(world, map, "naval-yard", 10, 20, "factionA", { facing: 2 }); // 2 rows land (20..21), 2 rows water (22..23)

        // Base yard = 4 tiles (gunboat ok, frigate/cruiser/carrier blocked)
        expect(checkShipEligibilityAtYard(world, yard, unitDefs.get("gunboat"), buildingDefs, TILE).ok).toBe(true);
        expect(checkShipEligibilityAtYard(world, yard, unitDefs.get("frigate"), buildingDefs, TILE).ok).toBe(false);

        // Add 3 slipway pieces seaward (y=24, 26, 28) -> 4 + 6 = 10 tiles (aircraft-carrier unlocked!)
        addBuilding(world, map, "slipway-piece", 12, 24, "factionA", { facing: 2, attachedToId: yard.id });
        addBuilding(world, map, "slipway-piece", 12, 26, "factionA", { facing: 2, attachedToId: yard.id });
        addBuilding(world, map, "slipway-piece", 12, 28, "factionA", { facing: 2, attachedToId: yard.id });
        recomputeBuildingPartGroups(world, buildingDefs, TILE);
        expect(getEffectiveSlipwayLength(world, yard, buildingDefs, TILE).lengthTiles).toBe(10);
        expect(checkShipEligibilityAtYard(world, yard, unitDefs.get("aircraft-carrier"), buildingDefs, TILE).ok).toBe(true);

        const exitSpot = findWaterExitSpot({
            tileMap: map,
            yardFootprint: { tx: 10, ty: 20, width: 6, height: 4 },
            extraFootprints: getEffectiveSlipwayLength(world, yard, buildingDefs, TILE).extraExitFootprints,
            entities: []
        });
        expect(exitSpot).not.toBeNull();

        // Below-waterline repair (<50% HP) blocked without dry-dock, unlocked with dry-dock + 2 simultaneous berths!
        const repairs = new NavalRepairQueue();
        const shipLow = addShip(world, "gunboat", 11, 24, "factionA", { maxHp: 300, hp: 90 }); // 30%
        const shipHigh = addShip(world, "gunboat", 14, 24, "factionA", { maxHp: 300, hp: 200 }); // 67%
        repairs.step(world, { tileMap: map, rules: { repair: { vehicleSeconds: 20 } }, unitDefs, buildingDefs, dt: 1 });
        expect(shipLow.getComponent(HealthComponent).currentHealth).toBe(90); // blocked without dry-dock!
        expect(shipHigh.getComponent(HealthComponent).currentHealth).toBeGreaterThan(200);

        addBuilding(world, map, "dry-dock", 16, 21, "factionA", { facing: 2, attachedToId: yard.id });
        addBuilding(world, map, "harbour-crane", 8, 20, "factionA", { attachedToId: yard.id });
        recomputeBuildingPartGroups(world, buildingDefs, TILE);
        const lowBefore = shipLow.getComponent(HealthComponent).currentHealth;
        const highBefore = shipHigh.getComponent(HealthComponent).currentHealth;
        repairs.step(world, { tileMap: map, rules: { repair: { vehicleSeconds: 20 } }, unitDefs, buildingDefs, dt: 1 });
        expect(shipLow.getComponent(HealthComponent).currentHealth).toBeGreaterThan(lowBefore);
        expect(shipHigh.getComponent(HealthComponent).currentHealth).toBeGreaterThan(highBefore); // simultaneous berth!

        // Pier berth extension expands mooring capacity from 2 to 4 and crane boosts boarding speed
        const pier = addBuilding(world, map, "pier", 26, 20, "factionA", { facing: 2 });
        addBuilding(world, map, "pier-berth", 26, 26, "factionA", { facing: 2, attachedToId: pier.id });
        addBuilding(world, map, "harbour-crane", 28, 20, "factionA", { attachedToId: pier.id });
        recomputeBuildingPartGroups(world, buildingDefs, TILE);
        expect(getPierExpansionSummary(world, pier, buildingDefs).maxBerths).toBe(4);
        expect(getPierBerthSpots(pier, TILE, world, buildingDefs)).toHaveLength(4);

        const pierSys = new PierSystem(world, { buildingDefs, tileSize: TILE });
        world.addSystem(pierSys);
        const s1 = addShip(world, "gunboat", 25, 24);
        const s2 = addShip(world, "gunboat", 28, 24);
        const s3 = addShip(world, "gunboat", 25, 27);
        const s4 = addShip(world, "gunboat", 28, 27);
        expect([s1, s2, s3, s4].map((s) => pierSys.requestMoor(pier, s).status)).toEqual(["moored", "moored", "moored", "moored"]);
        expect(pierSys.getBoardingSpeedMultiplier(world, s1)).toBeCloseTo(4.5, 4);

        // SaveLoad round-trip preserves attachedToId & coastFacing
        const saved = serializeMatch({ world, match: { factions: {}, players: [] }, seed: 42 });
        const loadedWorld = new World();
        deserializeMatch(saved, { world: loadedWorld });
        const restoredYard = [...loadedWorld.entities].find((e) => e.getComponent(BuildingComponent)?.buildingType === "naval-yard");
        const restoredSlip = [...loadedWorld.entities].find((e) => e.getComponent(BuildingComponent)?.buildingType === "slipway-piece");
        expect(restoredYard.getComponent(BuildingComponent).coastFacing).toBe(2);
        expect(restoredSlip.getComponent(BuildingComponent).attachedToId).toBe(restoredYard.id);
    });

    test("CommandSystem forwards facing and multi-piece placements to BaseBuildingSystem", () => {
        const rawRules = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "rules.json"), "utf8"));
        const match = createMatchState({ startingResources: { concrete: 200, steel: 200, copper: 200, fuel: 200, cash: 5000 } });
        const world = new World();
        const tileMap = makeMap(48, 48, 22);
        const gameData = {
            buildings: buildingDefs,
            units: unitDefs,
            getBuildingInfo: (id) => buildingDefs.get(id),
            getUnitInfo: (id) => unitDefs.get(id),
            getPlaceholderTexture: () => PIXI.Texture.EMPTY,
            getTileSize: () => TILE,
            getFactionColor: () => 0xffffff
        };
        const entityFactory = new EntityFactory(world, gameData);
        const refused = [];
        const base = new BaseBuildingSystem(world, { match, tileMap, entityFactory, buildingDefs, unitDefs, rules: rawRules, onRefused: (_, msg) => refused.push(msg) });
        world.addSystem(base);
        const commands = new CommandSystem();
        const runTick = () => {
            commands.processTick(world.tick + 1, { world, match, onEvent: (event) => base.handleCommand(event) });
            world.update(1 / 15);
        };

        // Standing HQ, Tier 3 tech chain (refinery, factory, radar), coastal naval yard, and airfield
        base.putUp("hq", "factionA", { tx: 4, ty: 10, width: 4, height: 3 });
        base.markTierResearched("factionA", 2);
        base.markTierResearched("factionA", 3);
        base.putUp("refinery", "factionA", { tx: 4, ty: 14, width: 3, height: 3 });
        base.putUp("factory", "factionA", { tx: 8, ty: 10, width: 3, height: 3 });
        base.putUp("radar", "factionA", { tx: 16, ty: 10, width: 2, height: 2 });
        const yard = base.putUp("naval-yard", "factionA", { tx: 10, ty: 20, width: 6, height: 4, facing: 2 });
        const af = base.putUp("airfield", "factionA", { tx: 20, ty: 10, width: 5, height: 3 });

        // 1. Single coastal part placement preserves facing through CommandSystem
        const yEntry = base.yardOf("factionA");
        yEntry.ready.push("slipway-piece");
        yEntry.readyEntries.push({ itemId: "slipway-piece", payer: yard.id, paid: {} });
        const slipCmd = commands.enqueue(COMMAND_TYPES.PLACE_BUILDING, {
            buildingType: "slipway-piece",
            x: 13 * TILE,
            y: 25 * TILE,
            tileX: 12,
            tileY: 24,
            facing: 2
        }, { tick: world.tick + 1, playerId: "factionA" });
        expect(slipCmd.payload.facing).toBe(2);
        runTick();
        const placedSlip = [...world.entities].find((e) => e.getComponent(BuildingComponent)?.buildingType === "slipway-piece");
        expect(placedSlip).toBeDefined();
        expect(placedSlip.getComponent(BuildingComponent).coastFacing).toBe(2);

        // 2. Multi-piece drag placement places ready pieces and queues extra dragged pieces
        yEntry.ready.push("runway-piece");
        yEntry.readyEntries.push({ itemId: "runway-piece", payer: af.id, paid: {} });
        const dragCmd = commands.enqueue(COMMAND_TYPES.PLACE_BUILDING, {
            buildingType: "runway-piece",
            x: 26 * TILE,
            y: 11 * TILE,
            tileX: 25,
            tileY: 10,
            placements: [
                { tileX: 25, tileY: 10 },
                { tileX: 28, tileY: 10 }
            ]
        }, { tick: world.tick + 1, playerId: "factionA" });
        expect(dragCmd.payload.placements).toHaveLength(2);
        runTick();
        const placedRunways = [...world.entities].filter((e) => e.getComponent(BuildingComponent)?.buildingType === "runway-piece");
        expect(placedRunways).toHaveLength(1);
        expect(refused).toEqual([]);
        expect(base.evaluate("factionA", "runway-piece", 28, 10, null, null)).toMatchObject({ valid: true });
        expect(yEntry.queue.items.filter((i) => i.itemId === "runway-piece")).toHaveLength(1);
    });
});
