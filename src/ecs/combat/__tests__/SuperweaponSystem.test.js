/**
 * @jest-environment node
 *
 * Gate tests for C10: Asymmetric 1950s superweapons (Q14, Q77).
 * - Charging, low-power pause/resume, reset on losing buildings, Q14 skirmish toggle.
 * - UNCC Atomic Bomber: full detonation with crater/burn marks AND shot down mid-flight
 *   by AA defences or intercepting fighters (bomb lost, zero detonation damage).
 * - NALF Crystal Gas Rocket: raising pad telegraph (abort if site destroyed mid-raise),
 *   leaves buildings mostly standing, pale blue-grey cloud drifts with M31 wind,
 *   rain washes out 2x faster, hurts soldiers (own troops included, 1/3 after 2s mask,
 *   AB20 crystal sickness) & open-top crews, 0 damage to closed vehicles/sealed hazmat.
 * - GEC Splinter Missile: un-interceptable, exact 24-dart priority (up to 6 buildings ->
 *   vehicles -> soldiers -> empty ground avoiding friends), 0 friendly fire, exclusions
 *   (unseen/stealthed/embarked/tunnel/air/revealed decoys), targets unrevealed decoys,
 *   AB22 ground mark + dart log hook, and identical dart targets across replays & SaveLoad.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
    BuildingComponent,
    CombatComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import { CombatSystem } from "../../System.js";
import { ProjectileSystem } from "../ProjectileSystem.js";
import { AirUnitSystem, AircraftComponent, AIR_STATES } from "../../air/AirUnits.js";
import { WindSystem } from "../../WindSystem.js";
import { StealthSystem } from "../../StealthSystem.js";
import { VisibilityGrid } from "../../../fog/VisibilityGrid.js";
import { TileMap, TERRAIN } from "../../../map/TileMap.js";
import { createMatchState } from "../../../game/matchState.js";
import { CommandSystem, COMMAND_TYPES } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { AnimalComponent } from "../../ResourceComponents.js";
import {
    SUPERWEAPON_KINDS,
    SuperweaponSystem,
    computeSplinterDartAssignments,
    predictGasDrift
} from "../SuperweaponSystem.js";
import { BaseBuildingSystem } from "../../building/BaseBuildingSystem.js";
import { normalizeDefinitions } from "../../../data/gameData.js";

const TILE = 48;

function loadTestGameData() {
    const read = (name) => JSON.parse(readFileSync(resolve(process.cwd(), "public/assets/data", `${name}.json`), "utf8"));
    return {
        buildings: normalizeDefinitions(read("buildings")),
        units: normalizeDefinitions(read("units")),
        rules: read("rules")
    };
}

function makeTileMap(size = 48) {
    const map = new TileMap({ width: size, height: size, tileSize: TILE, biome: "temperate" });
    map.terrain.fill(TERRAIN.GROUND);
    return map;
}

function addBuilding(world, side, buildingType, tx, ty, {
    health = 1000,
    widthTiles = 3,
    heightTiles = 3,
    constructing = false,
    weapon = null,
    isDecoy = false,
    decoyRevealed = false,
    faction = side
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    const b = new BuildingComponent(buildingType, faction, widthTiles * TILE, heightTiles * TILE);
    b.playerId = side;
    b.constructing = constructing;
    if (isDecoy) b.isDecoy = true;
    if (decoyRevealed) b.decoyRevealed = true;
    e.addComponent(b);
    e.addComponent(new HealthComponent(health));
    if (weapon) {
        const c = new CombatComponent(weapon.damage, weapon.rangePx, weapon.cooldown);
        c.weapon = weapon;
        c.canAttackAir = Boolean(weapon.targets?.includes("air"));
        c.canAttackGround = Boolean(weapon.targets?.includes("ground"));
        e.addComponent(c);
    }
    world.refreshEntity(e);
    return e;
}

function addUnit(world, side, unitType, tx, ty, {
    unitClass = "vehicle",
    movementClass = "tracked",
    health = 200,
    armorType = "heavy",
    openTop = false,
    crystalImmune = false,
    embarkedInId = null,
    inTunnel = false,
    isDecoy = false,
    decoyRevealed = false,
    weapon = null,
    faction = side
} = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent((tx + 0.5) * TILE, (ty + 0.5) * TILE));
    const u = new UnitComponent(unitType, faction, 0, side);
    u.unitClass = unitClass;
    u.openTop = openTop;
    u.crystalImmune = crystalImmune;
    u.embarkedInId = embarkedInId;
    u.inTunnel = inTunnel;
    if (isDecoy) u.isDecoy = true;
    if (decoyRevealed) u.decoyRevealed = true;
    e.addComponent(u);
    const hp = new HealthComponent(health);
    hp.armorType = armorType;
    e.addComponent(hp);
    const mv = new MovementComponent(60);
    mv.movementClass = movementClass;
    e.addComponent(mv);
    if (weapon) {
        const c = new CombatComponent(weapon.damage, weapon.rangePx, weapon.cooldown);
        c.weapon = weapon;
        c.canAttackAir = Boolean(weapon.targets?.includes("air"));
        c.canAttackGround = Boolean(weapon.targets?.includes("ground"));
        e.addComponent(c);
    }
    world.refreshEntity(e);
    return e;
}

function makeHarness({
    seed = 42,
    size = 48,
    superweapons = true,
    rainIntensity = 0,
    lowPowerSides = new Set(),
    rules = null,
    windOverride = null
} = {}) {
    const tileMap = makeTileMap(size);
    const match = createMatchState({
        factions: ["factionA", "factionB", "factionC"],
        superweapons
    });
    match.windOverride = windOverride;
    const world = new World(seed);
    world.tileMap = tileMap;
    const windSystem = new WindSystem(world, { getSeed: () => seed, match });
    world.addSystem(windSystem);

    const events = { ready: [], launch: [], intercepted: [], detonate: [], aborted: [], dartImpact: [] };
    const powerSystem = { isLowPower: (s) => lowPowerSides.has(s) };
    const projectiles = new ProjectileSystem(world, { tileMap, tileSize: TILE });
    const combat = new CombatSystem(world, projectiles, { tileMap });
    const airUnitSystem = new AirUnitSystem(world);
    const sw = new SuperweaponSystem(world, {
        match,
        tileMap,
        powerSystem,
        rules: rules ?? { chargeSeconds: 10 },
        getRainIntensity: () => rainIntensity,
        onReady: (ev) => events.ready.push(ev),
        onLaunch: (ev) => events.launch.push(ev),
        onIntercepted: (ev) => events.intercepted.push(ev),
        onDetonate: (ev) => events.detonate.push(ev),
        onAborted: (ev) => events.aborted.push(ev),
        onDartImpact: (ev) => events.dartImpact.push(ev)
    });
    world.addSystem(combat);
    world.addSystem(projectiles);
    world.addSystem(airUnitSystem);
    world.addSystem(sw);

    const cmd = new CommandSystem({ defaultPlayerId: "factionA" });
    const step = (seconds, dt = 0.2) => {
        const ticks = Math.max(1, Math.round(seconds / dt));
        for (let i = 0; i < ticks; i++) {
            cmd.processTick(world.tick + 1, { world, match });
            world.update(dt);
        }
    };

    return { world, tileMap, match, sw, windSystem, airUnitSystem, cmd, events, lowPowerSides, step };
}

describe("C10: 1950s per-faction superweapons", () => {
    test("charging pauses under low power, resets when site lost, and Q14 toggle disables build/charge/fire", () => {
        const data = loadTestGameData();
        const h = makeHarness({ rules: { chargeSeconds: 4 } });
        const site = addBuilding(h.world, "factionA", "atomic-bomber-field", 8, 8, { widthTiles: 6, heightTiles: 4 });

        h.step(2);
        expect(h.sw.getSlot("factionA").chargeMs).toBeCloseTo(2000, -1);

        // Low power pauses charging.
        h.lowPowerSides.add("factionA");
        h.step(3);
        expect(h.sw.getSlot("factionA").chargeMs).toBeCloseTo(2000, -1);
        expect(h.sw.getSlot("factionA").pausedLowPower).toBe(true);

        // Restoring power finishes charging and emits onReady once.
        h.lowPowerSides.delete("factionA");
        h.step(2.4);
        expect(h.sw.getSlot("factionA").ready).toBe(true);
        expect(h.events.ready).toHaveLength(1);

        // Losing all superweapon sites resets/removes charge slot.
        site.active = false;
        h.step(0.4);
        expect(h.sw.getSlot("factionA")).toBeNull();

        // Q14 toggle: match.superweapons = false hides superweapon buildings & blocks charging/firing.
        const offMatch = createMatchState({ factions: ["factionA", "factionB"], superweapons: false });
        const offWorld = new World(7);
        const offBase = new BaseBuildingSystem(offWorld, {
            match: offMatch,
            tileMap: makeTileMap(48),
            entityFactory: { gameData: data },
            buildingDefs: data.buildings,
            unitDefs: data.units,
            rules: data.rules
        });
        const names = offBase.optionsOf("factionA").map((o) => o.id);
        expect(names).not.toContain("atomic-bomber-field");
        expect(names).not.toContain("superweapon");

        const offSw = new SuperweaponSystem(offWorld, { match: offMatch, tileMap: makeTileMap(48), rules: { chargeSeconds: 2 } });
        addBuilding(offWorld, "factionA", "atomic-bomber-field", 6, 6);
        offSw.update(5);
        expect(offSw.getSlot("factionA")).toBeNull();
        expect(offSw.fire("factionA", { x: 200, y: 200, force: true }).ok).toBe(false);
    });

    test("UNCC Atomic Bomber delivers massive blast and crater marks when unopposed, via CommandSystem", () => {
        const h = makeHarness({ size: 48, rules: { chargeSeconds: 1 } });
        addBuilding(h.world, "factionA", "atomic-bomber-field", 6, 20, { widthTiles: 6, heightTiles: 4 });
        const targetBldg = addBuilding(h.world, "factionB", "barracks", 32, 20, { health: 900 });
        const targetTank = addUnit(h.world, "factionB", "main-tank", 33, 20, { health: 300 });
        const farTank = addUnit(h.world, "factionB", "main-tank", 45, 45, { health: 300 });

        h.step(1.4);
        expect(h.sw.getSlot("factionA").ready).toBe(true);

        const tx = (32 + 0.5) * TILE;
        const ty = (20 + 0.5) * TILE;
        h.cmd.enqueue(COMMAND_TYPES.SUPERWEAPON, {
            weaponId: SUPERWEAPON_KINDS.ATOMIC_BOMBER,
            x: tx,
            y: ty
        }, { tick: h.world.tick + 1, playerId: "factionA" });

        h.step(20, 0.2);
        const isEntityDead = (e) => !e.active || e.destroyed || Boolean(e.getComponent(HealthComponent)?.isDead);
        expect(h.events.launch).toHaveLength(1);
        expect(h.events.detonate).toHaveLength(1);
        expect(h.events.intercepted).toHaveLength(0);
        expect(isEntityDead(targetBldg)).toBe(true);
        expect(isEntityDead(targetTank)).toBe(true);
        expect(farTank.getComponent(HealthComponent).currentHealth).toBe(300);
        expect(h.tileMap.ground.getShelled(32, 20)).toBeGreaterThan(0);
        expect(h.tileMap.ground.getBurnt(32, 20)).toBeGreaterThan(0);
    });

    test("GATE: UNCC Atomic Bomber shot down mid-flight by AA loses the bomb with zero blast", () => {
        const h = makeHarness({ size: 48, rules: { chargeSeconds: 1, atomicBomber: { bomberHealth: 120, speedPxPerSec: 120 } } });
        addBuilding(h.world, "factionA", "atomic-bomber-field", 4, 24, { widthTiles: 6, heightTiles: 4 });
        const targetH = addBuilding(h.world, "factionB", "hq", 36, 24, { health: 2000 });

        const aaWeapon = {
            id: "test-flak",
            damage: 90,
            warhead: "ap",
            versus: { none: 1, light: 1, heavy: 1, aircraft: 1 },
            targets: ["air"],
            projectile: "instant"
        };
        addBuilding(h.world, "factionB", "aa-site", 20, 24, { health: 500, weapon: aaWeapon });
        // Place heavy flak battery directly along bomber path (20,24) and give instant AA range
        const flak2 = addBuilding(h.world, "factionB", "aa-site", 22, 22, { health: 500, weapon: aaWeapon });
        flak2.getComponent(CombatComponent).range = 420;
        flak2.getComponent(CombatComponent).cooldown = 0.2;

        h.sw.setReady("factionA");
        const res = h.sw.fire("factionA", {
            weaponId: SUPERWEAPON_KINDS.ATOMIC_BOMBER,
            x: (36 + 0.5) * TILE,
            y: (24 + 0.5) * TILE
        });
        expect(res.ok).toBe(true);

        h.step(20, 0.1);
        expect(h.events.intercepted).toHaveLength(1);
        expect(h.events.detonate).toHaveLength(0);
        expect(targetH.getComponent(HealthComponent).currentHealth).toBe(2000);
        expect(h.tileMap.ground.getShelled(36, 24)).toBe(0);
    });

    test("UNCC Atomic Bomber intercepted by enemy fighter loses the bomb", () => {
        const h = makeHarness({ size: 48, rules: { atomicBomber: { bomberHealth: 90, speedPxPerSec: 110 } } });
        addBuilding(h.world, "factionA", "atomic-bomber-field", 4, 24, { widthTiles: 6, heightTiles: 4 });
        const target = addBuilding(h.world, "factionB", "hq", 36, 24, { health: 2000 });
        const fighter = h.world.createEntity();
        fighter.addComponent(new TransformComponent(18 * TILE, 24 * TILE));
        fighter.addComponent(new UnitComponent("jet-fighter", "factionB", 0, "factionB"));
        fighter.addComponent(new HealthComponent(200));
        fighter.addComponent(new AircraftComponent("jet-fighter", {
            faction: "factionB",
            state: AIR_STATES.FLYING,
            canInterceptAir: true,
            interceptRange: 500,
            airWeaponDamage: 120,
            airWeaponCooldown: 0.4,
            maxAmmo: 6,
            ammo: 6
        }));
        h.world.refreshEntity(fighter);

        h.sw.setReady("factionA");
        h.sw.fire("factionA", { x: 36.5 * TILE, y: 24.5 * TILE });
        h.step(18, 0.1);

        expect(h.events.intercepted).toHaveLength(1);
        expect(h.events.detonate).toHaveLength(0);
        expect(target.getComponent(HealthComponent).currentHealth).toBe(2000);
    });

    test("NALF Crystal Gas Rocket: raise telegraph/abort, drifts with M31 wind, rain 2x wash, masks & immunities", () => {
        // 1. Destroying site during raise phase aborts the launch.
        const hAbort = makeHarness({
            rules: { crystalGasRocket: { raiseSeconds: 5, flightSeconds: 2 } }
        });
        const siteA = addBuilding(hAbort.world, "factionB", "gas-rocket-site", 10, 10, { widthTiles: 5, heightTiles: 3 });
        hAbort.sw.setReady("factionB");
        hAbort.sw.fire("factionB", { x: 24.5 * TILE, y: 24.5 * TILE });
        expect(hAbort.events.launch).toHaveLength(1);
        hAbort.step(2);
        siteA.active = false;
        hAbort.step(5);
        expect(hAbort.events.aborted).toHaveLength(1);
        expect(hAbort.events.detonate).toHaveLength(0);

        // 2. Full strike under strong East wind: drifts east, leaves buildings mostly standing,
        //    hurts soldiers (own included, reduced after 2s mask delay) & open-top crews, spares closed tanks/hazmat.
        const h = makeHarness({
            windOverride: { direction: "E", strength: "strong" },
            rules: {
                crystalGasRocket: {
                    raiseSeconds: 1,
                    flightSeconds: 1,
                    cloudRadiusTiles: 4.0,
                    cloudDurationSeconds: 20,
                    baseDamagePerSecond: 15,
                    maskDelaySeconds: 2,
                    maskedDamageShare: 0.34,
                    rainWashMultiplier: 2.0
                }
            }
        });
        addBuilding(h.world, "factionB", "gas-rocket-site", 6, 20, { widthTiles: 5, heightTiles: 3 });
        const bldg = addBuilding(h.world, "factionA", "barracks", 24, 24, { health: 1000 });
        const rifle = addUnit(h.world, "factionA", "rifle", 24, 24, { unitClass: "infantry", movementClass: "infantry", health: 200, armorType: "none" });
        const ownRifle = addUnit(h.world, "factionB", "rifle", 24, 23, { unitClass: "infantry", movementClass: "infantry", health: 200, armorType: "none" });
        const openTruck = addUnit(h.world, "factionA", "gun-truck", 25, 24, { unitClass: "vehicle", movementClass: "wheeled", health: 200, armorType: "light", openTop: true });
        const closedTank = addUnit(h.world, "factionA", "main-tank", 24, 25, { unitClass: "vehicle", movementClass: "tracked", health: 300, armorType: "heavy" });
        const hazmat = addUnit(h.world, "factionC", "hazmat-trooper", 25, 25, { unitClass: "infantry", movementClass: "infantry", health: 150, armorType: "none", crystalImmune: true });
        const cow = h.world.createEntity();
        cow.addComponent(new TransformComponent(24.5 * TILE, 24.8 * TILE));
        cow.addComponent(new AnimalComponent("cow"));
        cow.addComponent(new HealthComponent(100));
        h.world.refreshEntity(cow);

        h.sw.setReady("factionB");
        h.sw.fire("factionB", { x: 24.5 * TILE, y: 24.5 * TILE });
        h.step(2.2, 0.2); // impact!
        expect(h.events.detonate).toHaveLength(1);
        expect(bldg.getComponent(HealthComponent).currentHealth).toBeGreaterThan(850); // leaves buildings mostly standing
        expect(h.tileMap.ground.getCrystal(24, 24)).toBeGreaterThan(0);

        const closedHpAfterImpact = closedTank.getComponent(HealthComponent).currentHealth;
        const hazmatHpAfterImpact = hazmat.getComponent(HealthComponent).currentHealth;
        const rifleHpAfterImpact = rifle.getComponent(HealthComponent).currentHealth;
        const ownRifleHpAfterImpact = ownRifle.getComponent(HealthComponent).currentHealth;
        const openTruckHpAfterImpact = openTruck.getComponent(HealthComponent).currentHealth;

        const x0 = h.sw.activeClouds[0].x;
        const pred = predictGasDrift(x0, 24.5 * TILE, h.world.getWind(), 20, TILE);
        expect(pred.dx).toBeGreaterThan(0);

        // First 2 seconds unmasked
        h.step(2.0, 0.2);
        const dmgFirst2s = rifleHpAfterImpact - rifle.getComponent(HealthComponent).currentHealth;
        // Next 2 seconds masked (~1/3 damage rate)
        const hpAt2s = rifle.getComponent(HealthComponent).currentHealth;
        h.step(2.0, 0.2);
        const dmgNext2s = hpAt2s - rifle.getComponent(HealthComponent).currentHealth;

        expect(dmgFirst2s).toBeGreaterThan(20);
        expect(dmgNext2s).toBeLessThan(dmgFirst2s * 0.55);
        expect(rifle.getComponent(UnitComponent).wearingGasMask).toBe(true);
        expect(rifle.getComponent(HealthComponent).crystalSickHp).toBeGreaterThan(0);
        expect(ownRifle.getComponent(HealthComponent).currentHealth).toBeLessThan(ownRifleHpAfterImpact); // hurts own troops too!
        expect(openTruck.getComponent(HealthComponent).currentHealth).toBeLessThan(openTruckHpAfterImpact);
        expect(!cow.active || cow.destroyed || cow.getComponent(HealthComponent).currentHealth < 100).toBe(true);
        expect(closedTank.getComponent(HealthComponent).currentHealth).toBe(closedHpAfterImpact); // 0 gas damage
        expect(hazmat.getComponent(HealthComponent).currentHealth).toBe(hazmatHpAfterImpact); // 0 gas damage
        expect(h.sw.activeClouds[0].x).toBeGreaterThan(x0 + TILE * 2); // drifted east with wind
        expect(h.sw.getGasZonesInTiles()).toHaveLength(1);

        // Rain washes out gas 2x faster
        const hRain = makeHarness({ rainIntensity: 1.0, rules: { crystalGasRocket: { raiseSeconds: 0, flightSeconds: 0.2, cloudDurationSeconds: 10 } } });
        hRain.sw.setReady("factionB");
        hRain.sw.fire("factionB", { x: 20 * TILE, y: 20 * TILE });
        hRain.step(5.4, 0.2);
        expect(hRain.sw.activeClouds).toHaveLength(0);
    });

    test("GEC Splinter Missile: 24-dart exact priority, zero friendly fire, exclusions, decoys & AB22 log", () => {
        const h = makeHarness({ size: 64, rules: { splinterMissile: { flightSeconds: 0.6, dartFallSeconds: 0.2, dartStaggerSeconds: 0.01, dartCount: 24, maxBuildingDarts: 6, buildingDamage: 650 } } });
        const vis = new VisibilityGrid(64, 64);
        vis.getPlayerLayer("factionC").stampCircle(30, 30, 10, 1);
        h.sw.visibilityGrid = vis;
        const stealth = new StealthSystem(h.world, { tileSize: TILE });
        h.world.addSystem(stealth);

        // 7 enemy buildings (only 6 should take darts, leaving 18 darts for vehicles + soldiers)
        const bldgs = [];
        for (let i = 0; i < 6; i++) {
            bldgs.push(addBuilding(h.world, "factionA", "barracks", 28 + (i % 3) * 2, 28 + Math.floor(i / 3) * 2, { widthTiles: 2, heightTiles: 2, health: 1000 }));
        }
        const decoySite = addBuilding(h.world, "factionB", "decoy-site", 33, 30, { widthTiles: 2, heightTiles: 2, health: 500, isDecoy: true });
        const revealedDecoy = addUnit(h.world, "factionB", "decoy-truck", 29, 31, { unitClass: "vehicle", movementClass: "wheeled", health: 200, isDecoy: true, decoyRevealed: true });
        const decoyTruck = addUnit(h.world, "factionB", "decoy-truck", 30, 31, { unitClass: "vehicle", movementClass: "wheeled", health: 200, isDecoy: true });

        // 5 vehicles + 6 visible soldiers
        const tanks = [];
        for (let i = 0; i < 5; i++) {
            tanks.push(addUnit(h.world, "factionA", "main-tank", 27 + i, 29, { health: 400 }));
        }
        const soldiers = [];
        for (let i = 0; i < 6; i++) {
            soldiers.push(addUnit(h.world, "factionA", "rifle", 27 + i, 32, { unitClass: "infantry", movementClass: "infantry", health: 90, armorType: "none" }));
        }

        // Exclusions: friend inside circle, embarked soldier, tunnel soldier, unseen soldier outside visibility
        const friend = addUnit(h.world, "factionC", "main-tank", 30, 30, { health: 300 });
        const embarked = addUnit(h.world, "factionA", "rifle", 30, 30, { unitClass: "infantry", movementClass: "infantry", health: 90, armorType: "none", embarkedInId: tanks[0].id });
        const tunneled = addUnit(h.world, "factionB", "saboteur", 31, 30, { unitClass: "infantry", movementClass: "infantry", health: 90, armorType: "none", inTunnel: true });
        const unseen = addUnit(h.world, "factionA", "main-tank", 45, 45, { health: 400 }); // outside circle
        const mirage = addUnit(h.world, "factionB", "mirage-raider", 30, 29, { health: 200 }); // stealthed by StealthSystem!
        // Put mirage out of visibility via StealthSystem (no detector near)
        h.world.tick++;
        const hiddenTank = addUnit(h.world, "factionA", "main-tank", 34, 34, { health: 400 });
        vis.getPlayerLayer("factionC").stampCircle(34, 34, 1, -1); // ensure unseen tile if stamped

        // Make tile (34,34) explicitly outside the visibility circle by using a spotter outside range
        const assignments = computeSplinterDartAssignments({
            sideId: "factionC",
            targetX: 30.5 * TILE,
            targetY: 30.5 * TILE,
            strikeId: 1,
            world: h.world,
            visibilityGrid: vis,
            match: h.match,
            rules: { splinterMissile: { circleRadiusTiles: 6, dartCount: 24, maxBuildingDarts: 6 } },
            tileSize: TILE
        });

        expect(assignments).toHaveLength(24);
        const byKind = assignments.reduce((acc, a) => ((acc[a.hitKind] = (acc[a.hitKind] || 0) + 1), acc), {});
        expect(byKind.building).toBe(6);
        expect(byKind.vehicle).toBe(6); // 5 tanks + 1 unrevealed decoyTruck (excludes revealedDecoy & stealthed mirage)
        expect(byKind.soldier).toBe(6); // 6 visible soldiers (excludes embarked & tunneled)
        expect(byKind.ground).toBe(6); // remaining 6 darts fall on empty ground

        const targetedIds = new Set(assignments.map((a) => a.targetEntityId).filter((id) => id != null));
        expect(targetedIds.has(decoyTruck.id)).toBe(true);
        expect(targetedIds.has(revealedDecoy.id)).toBe(false);
        expect(targetedIds.has(friend.id)).toBe(false);
        expect(targetedIds.has(embarked.id)).toBe(false);
        expect(targetedIds.has(tunneled.id)).toBe(false);
        expect(targetedIds.has(mirage.id)).toBe(false);
        expect(targetedIds.has(unseen.id)).toBe(false);
        expect(targetedIds.has(hiddenTank.id)).toBe(false);

        // Fire live strike and verify exact impacts + AB22 ground marks + 0 friendly fire
        addBuilding(h.world, "factionC", "splinter-missile-site", 10, 10, { widthTiles: 3, heightTiles: 3 });
        h.sw.setReady("factionC");
        h.sw.fire("factionC", { x: 30.5 * TILE, y: 30.5 * TILE });
        h.step(2.0, 0.1);

        expect(h.events.dartImpact).toHaveLength(24);
        expect(friend.getComponent(HealthComponent).currentHealth).toBe(300);
        expect(embarked.getComponent(HealthComponent).currentHealth).toBe(90);
        expect(tunneled.getComponent(HealthComponent).currentHealth).toBe(90);
        expect(revealedDecoy.getComponent(HealthComponent).currentHealth).toBe(200);
        const isDead = (e) => !e.active || e.destroyed || Boolean(e.getComponent(HealthComponent)?.isDead);
        expect(decoyTruck).toBeTruthy();
        expect(isDead(decoyTruck)).toBe(true);
        for (const t of tanks) expect(isDead(t)).toBe(true);
        for (const s of soldiers) expect(isDead(s)).toBe(true);
        const damagedBldgs = [...bldgs, decoySite].filter((b) => isDead(b) || b.getComponent(HealthComponent).currentHealth < b.getComponent(HealthComponent).maxHealth);
        expect(damagedBldgs).toHaveLength(6);
        expect(h.tileMap.ground.getCrystal(30, 31)).toBeGreaterThan(0);
    });

    test("GATE: Splinter Missile selects identical dart targets across replays and mid-flight SaveLoad", () => {
        const buildScenario = () => {
            Entity.nextId = 1;
            const h = makeHarness({ size: 48, seed: 1337, rules: { splinterMissile: { flightSeconds: 1.0, dartFallSeconds: 0.25, dartStaggerSeconds: 0.01 } } });
            addBuilding(h.world, "factionC", "splinter-missile-site", 8, 8, { widthTiles: 3, heightTiles: 3 });
            for (let i = 0; i < 4; i++) addBuilding(h.world, "factionA", "barracks", 26 + i * 2, 26, { widthTiles: 2, heightTiles: 2, health: 1000 });
            for (let i = 0; i < 5; i++) addUnit(h.world, "factionA", "main-tank", 25 + i, 29, { health: 300 });
            for (let i = 0; i < 5; i++) addUnit(h.world, "factionA", "rifle", 25 + i, 31, { unitClass: "infantry", movementClass: "infantry", health: 90, armorType: "none" });
            h.sw.setReady("factionC");
            h.sw.fire("factionC", { x: 28.5 * TILE, y: 29.5 * TILE });
            return h;
        };

        const run1 = buildScenario();
        run1.step(2.5, 0.1);
        const snap1 = run1.events.dartImpact.map((d) => ({ i: d.dartIndex, id: d.targetEntityId, x: d.x, y: d.y, kind: d.hitKind }));

        const run2 = buildScenario();
        run2.step(2.5, 0.1);
        const snap2 = run2.events.dartImpact.map((d) => ({ i: d.dartIndex, id: d.targetEntityId, x: d.x, y: d.y, kind: d.hitKind }));
        expect(snap2).toEqual(snap1);

        // Save mid-flight before missile splits, restore into fresh world, continue to impact
        const mid = buildScenario();
        mid.step(0.4, 0.1);
        const savedJson = serializeMatch({ world: mid.world, match: mid.match, commandSystem: mid.cmd, tileMap: mid.tileMap, seed: 1337 });

        const restored = makeHarness({ size: 48, seed: 1337, rules: { splinterMissile: { flightSeconds: 1.0, dartFallSeconds: 0.25, dartStaggerSeconds: 0.01 } } });
        deserializeMatch(savedJson, { world: restored.world, commandSystem: restored.cmd });
        restored.step(2.5, 0.1);
        const snap3 = restored.events.dartImpact.map((d) => ({ i: d.dartIndex, id: d.targetEntityId, x: d.x, y: d.y, kind: d.hitKind }));
        expect(snap3).toEqual(snap1);
    });
});
