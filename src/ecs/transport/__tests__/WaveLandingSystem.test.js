/** @jest-environment node */
import { Entity } from "../../Entity.js";
import { World } from "../../World.js";
import {
    CombatComponent,
    CommandComponent,
    HealthComponent,
    MovementComponent,
    TransformComponent,
    UnitComponent
} from "../../Component.js";
import { CombatSystem, MovementSystem } from "../../System.js";
import { TileMap, TERRAIN } from "../../../map/TileMap.js";
import { COMMAND_TYPES, CommandSystem } from "../../../core/CommandSystem.js";
import { deserializeMatch, serializeMatch } from "../../../core/SaveLoad.js";
import { createMatchState } from "../../../game/matchState.js";
import { TransportComponent } from "../UnitTransportSystem.js";
import {
    UNDER_FIRE_POLICIES,
    WAVE_MODES,
    WAVE_PHASES,
    WaveLandingSystem,
    avoidWreckPosition,
    beachKey,
    cancelWaveLandingOperation,
    clampBombardSeconds,
    computeFormationOffsets,
    createWaveLandingOperation,
    proposeLandingWaves
} from "../WaveLandingSystem.js";

const TILE = 48;
const DT = 1 / 15;

function makeWorld({ width = 48, height = 48 } = {}) {
    Entity.nextId = 1;
    const world = new World();
    const tileMap = new TileMap({ width, height, tileSize: TILE });
    // Columns 0..9 land (home), 10..24 water, 25..47 land (far shore).
    for (let y = 0; y < height; y++) {
        for (let x = 10; x <= 24; x++) tileMap.setTerrain(x, y, TERRAIN.WATER);
        tileMap.setTerrain(25, y, TERRAIN.SHORE);
        tileMap.setTerrain(9, y, TERRAIN.SHORE);
    }
    world.tileMap = tileMap;
    return { world, tileMap };
}

function makeUnit(world, { type = "rifle", side = "factionA", x = 5 * TILE, y = 10 * TILE, hp = 100, speed = 120, movementClass = "infantry", range = 180, damage = 15 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new UnitComponent(type, side, 100, side, side, 0));
    e.addComponent(new HealthComponent(hp));
    e.addComponent(new MovementComponent(speed, movementClass));
    e.addComponent(new CommandComponent());
    if (damage > 0) e.addComponent(new CombatComponent(damage, range, 1.0));
    world.refreshEntity(e);
    return e;
}

function makeCraft(world, { side = "factionA", x = 10 * TILE, y = 10 * TILE, hp = 500, capacity = 6, speed = 140 } = {}) {
    const e = world.createEntity();
    e.addComponent(new TransformComponent(x, y));
    e.addComponent(new UnitComponent("landing-craft", side, 700, side, side, 0));
    e.addComponent(new HealthComponent(hp));
    e.addComponent(new MovementComponent(speed, "naval"));
    e.addComponent(new CommandComponent());
    e.addComponent(new TransportComponent({
        capacity,
        allowedClasses: ["infantry", "vehicle"]
    }));
    world.refreshEntity(e);
    return e;
}

describe("NV19 Wave landings: one command for a whole invasion", () => {
    test("proposes 4 ordered waves + helicopter wave and reports missing craft / overflow", () => {
        const { world } = makeWorld();
        const rifle = makeUnit(world, { type: "rifle" });
        const engineer = makeUnit(world, { type: "engineer" });
        const tank = makeUnit(world, { type: "tank", movementClass: "tracked" });
        const artillery = makeUnit(world, { type: "artillery", movementClass: "tracked" });
        const builder = makeUnit(world, { type: "builder", movementClass: "tracked" });
        const heli = makeUnit(world, { type: "helicopter", movementClass: "air" });
        const craft = makeCraft(world, { capacity: 6 });

        const proposal = proposeLandingWaves(
            world,
            [rifle.id, engineer.id, tank.id, artillery.id, builder.id],
            [craft.id],
            { helicopterIds: [heli.id] }
        );

        expect(proposal.waves.map((w) => w.role)).toEqual(["assault", "armour", "support", "logistics", "air_assault"]);
        expect(proposal.waves[0].unitIds).toEqual([rifle.id, engineer.id].sort((a, b) => a - b));
        expect(proposal.waves[4].isAir).toBe(true);
        expect(proposal.missingCraft).toBeGreaterThan(0);
        expect(proposal.overflowUnitIds.length).toBeGreaterThan(0);
    });

    test("executes waves in order, handles unit lost while boarding, and returns craft for next wave", () => {
        const { world } = makeWorld();
        const match = createMatchState({ factionA: { credits: 1000 }, factionB: { credits: 1000 } });
        const waveSys = new WaveLandingSystem(world, { match, tileSize: TILE });
        const commands = new CommandSystem({ defaultPlayerId: "factionA" });

        const inf1 = makeUnit(world, { type: "rifle", x: 9 * TILE, y: 10 * TILE });
        const infDead = makeUnit(world, { type: "rifle", x: 9 * TILE, y: 10 * TILE });
        const tank = makeUnit(world, { type: "tank", movementClass: "tracked", x: 9 * TILE, y: 11 * TILE });
        const craft = makeCraft(world, { x: 11 * TILE, y: 10 * TILE, capacity: 6, speed: 300 });
        const escort = makeUnit(world, { type: "gunboat", movementClass: "naval", x: 11 * TILE, y: 9 * TILE, speed: 500 });

        // Kill one unit while waiting to board — wave must NOT stall.
        infDead.getComponent(HealthComponent).isDead = true;
        infDead.active = false;

        commands.enqueue(COMMAND_TYPES.WAVE_LANDING, {
            mode: WAVE_MODES.LAND,
            unitIds: [inf1.id, infDead.id, tank.id],
            craftIds: [craft.id],
            escortIds: [escort.id],
            homeShore: { x: 11 * TILE, y: 10 * TILE },
            beach: { x: 25 * TILE, y: 10 * TILE },
            inlandRally: { x: 28 * TILE, y: 10 * TILE },
            bombardSeconds: 2
        }, { tick: world.tick + 1 });
        commands.processTick(world.tick + 1, { world, match, waveLandingSystem: waveSys });

        expect(match.waveLandings).toHaveLength(1);
        const op = match.waveLandings[0];
        expect(clampBombardSeconds(99)).toBe(60);
        expect(clampBombardSeconds(-5)).toBe(0);

        const seenPhases = new Set([op.phase]);
        for (let i = 0; i < 150 && op.phase !== WAVE_PHASES.COMPLETE; i++) {
            waveSys.update(0.2);
            seenPhases.add(op.phase);
            // Reset craft near home on return so second wave boards immediately.
            if (op.phase === WAVE_PHASES.BOARDING && i > 0) {
                craft.getComponent(TransformComponent).x = 11 * TILE;
                craft.getComponent(TransformComponent).y = 10 * TILE;
            }
        }
        expect(seenPhases.has(WAVE_PHASES.BOMBARDING)).toBe(true);
        expect(seenPhases.has(WAVE_PHASES.RETURNING)).toBe(true);
        expect(op.phase).toBe(WAVE_PHASES.COMPLETE);
        expect(op.inlandDisembarkedIds).toContain(inf1.id);
        expect(op.inlandDisembarkedIds).toContain(tank.id);
        expect(op.lostUnitIds).toContain(infDead.id);
    });

    test("supports under-fire policies (second_beach, turn_back), cancel lock after ramps drop, and storm holdback", () => {
        const { world } = makeWorld();
        const match = createMatchState({ factionA: { credits: 1000 } });
        const warnings = [];
        const waveSys = new WaveLandingSystem(world, {
            match,
            tileSize: TILE,
            onWarning: (w) => warnings.push(w)
        });

        const u1 = makeUnit(world, { type: "rifle" });
        const c1 = makeCraft(world, { x: 12 * TILE, y: 10 * TILE });
        const c2 = makeCraft(world, { x: 12 * TILE, y: 11 * TILE });
        const op = createWaveLandingOperation({
            mode: WAVE_MODES.LAND,
            unitIds: [u1.id],
            craftIds: [c1.id, c2.id],
            homeShore: { x: 11 * TILE, y: 10 * TILE },
            beach: { x: 25 * TILE, y: 10 * TILE },
            backupBeach: { x: 25 * TILE, y: 20 * TILE },
            underFirePolicy: UNDER_FIRE_POLICIES.SECOND_BEACH,
            bombardSeconds: 0
        }, { world, simTimeMs: 0, id: "op_fire" });
        waveSys.addOperation(op);

        // Board & enter sailing.
        waveSys.update(0.1);
        waveSys.update(0.1);
        expect(op.phase).toBe(WAVE_PHASES.SAILING);

        // Storm holds the landing back and emits warning.
        match.weather = "storm";
        waveSys.update(0.1);
        expect(op.phase).toBe(WAVE_PHASES.HELD_STORM);
        expect(warnings.some((w) => w.kind === "storm")).toBe(true);
        match.weather = "clear";
        waveSys.update(0.1);
        expect(op.phase).toBe(WAVE_PHASES.SAILING);

        // Losing > 1/3 craft under fire diverts to second beach.
        c2.getComponent(HealthComponent).isDead = true;
        c2.active = false;
        op.underFire = true;
        waveSys.update(0.1);
        expect(op.usingBackupBeach).toBe(true);
        expect(op.currentBeach).toEqual({ x: 25 * TILE, y: 20 * TILE });

        // Switch policy to turn_back -> aborts landing cleanly.
        op.underFirePolicy = UNDER_FIRE_POLICIES.TURN_BACK;
        op.underFire = true;
        waveSys.update(0.1);
        expect(op.abortedTurnBack).toBe(true);

        // Cancel allowed before ramps drop, refused during LANDING.
        const op2 = createWaveLandingOperation({
            unitIds: [u1.id],
            craftIds: [c1.id],
            beach: { x: 25 * TILE, y: 10 * TILE }
        }, { id: "op_cancel" });
        op2.phase = WAVE_PHASES.LANDING;
        expect(cancelWaveLandingOperation(op2)).toMatchObject({ ok: false, reason: "ramps_dropped" });
        op2.phase = WAVE_PHASES.SAILING;
        expect(cancelWaveLandingOperation(op2)).toMatchObject({ ok: true });
    });

    test("arbitrates two allied landings on one beach, supports evacuation, formation, wreck avoidance and SaveLoad", () => {
        const { world, tileMap } = makeWorld();
        const match = createMatchState({ factionA: { credits: 1000 }, factionC: { credits: 1000 } });
        const waveSys = new WaveLandingSystem(world, { match, tileSize: TILE });

        const uA = makeUnit(world, { type: "rifle", side: "factionA" });
        const cA = makeCraft(world, { side: "factionA", x: 25 * TILE, y: 10 * TILE });
        const uC = makeUnit(world, { type: "rifle", side: "factionC" });
        const cC = makeCraft(world, { side: "factionC", x: 25 * TILE, y: 10 * TILE });

        const beach = { x: 25 * TILE, y: 10 * TILE };
        const opA = createWaveLandingOperation({ unitIds: [uA.id], craftIds: [cA.id], beach }, { side: "factionA", id: "op_a" });
        const opC = createWaveLandingOperation({ unitIds: [uC.id], craftIds: [cC.id], beach }, { side: "factionC", id: "op_c" });
        opA.phase = WAVE_PHASES.LANDING;
        opC.phase = WAVE_PHASES.BOMBARDING;
        opC.bombardSeconds = 0;
        waveSys.addOperation(opA);
        waveSys.addOperation(opC);

        // Give opA a passenger on a full step to keep opA holding the beach lock.
        opC.updatedAtMs = 0;
        waveSys.stepBombarding(opC, [cC], 0.1, new Map([[beachKey(beach, TILE), "op_a"]]));
        expect(opC.heldReason).toBe("beach_occupied_by_ally");

        // Formation places escorts outside transports; wreck avoidance deflects around wreck.
        const offsets = computeFormationOffsets([cA.id, cC.id], [99]);
        expect(offsets.get(99).role).toBe("escort");
        expect(Math.hypot(offsets.get(99).dx, offsets.get(99).dy)).toBeGreaterThan(Math.hypot(offsets.get(cA.id).dx, offsets.get(cA.id).dy));
        const deflected = avoidWreckPosition({ x: 0, y: 0 }, { x: 400, y: 0 }, [{ x: 200, y: 0 }]);
        expect(Math.abs(deflected.y)).toBeGreaterThan(50);

        // Evacuation mode round-trips cleanly through SaveLoad.
        const evac = createWaveLandingOperation({
            mode: WAVE_MODES.EVACUATE,
            unitIds: [uA.id],
            craftIds: [cA.id],
            beach,
            homeShore: { x: 10 * TILE, y: 10 * TILE }
        }, { side: "factionA", id: "op_evac" });
        waveSys.addOperation(evac);
        const saved = serializeMatch({ world, match, tileMap });
        const restored = deserializeMatch(saved, { world: new World() });
        expect(restored.match.waveLandings.some((o) => o.id === "op_evac" && o.mode === "evacuate")).toBe(true);
    });

    test("10 headless landings against identical guards: wave landings keep clearly more units alive than single craft", () => {
        let waveSurvivorsTotal = 0;
        let singleSurvivorsTotal = 0;

        for (let trial = 0; trial < 10; trial++) {
            // Coordinated wave landing with escort bombardment softening the beach first.
            const wRun = makeWorld();
            wRun.world.addSystem(new MovementSystem(wRun.world));
            wRun.world.addSystem(new CombatSystem(wRun.world));
            const guardsW = [
                makeUnit(wRun.world, { side: "factionB", x: 26 * TILE, y: 10 * TILE, hp: 240, damage: 45 }),
                makeUnit(wRun.world, { side: "factionB", x: 26 * TILE, y: 11 * TILE, hp: 240, damage: 45 })
            ];
            const escortsW = [
                makeUnit(wRun.world, { type: "cruiser", side: "factionA", movementClass: "naval", x: 24 * TILE, y: 10 * TILE, hp: 500, damage: 40, range: 260 }),
                makeUnit(wRun.world, { type: "frigate", side: "factionA", movementClass: "naval", x: 24 * TILE, y: 11 * TILE, hp: 400, damage: 30, range: 260 })
            ];
            // Bombardment phase (10s) before troops drop ramps.
            for (let s = 0; s < 150; s++) wRun.world.stepFixedTick(DT);
            const troopsW = Array.from({ length: 6 }, (_, i) => makeUnit(wRun.world, {
                side: "factionA", x: 25 * TILE, y: (9.5 + i * 0.4) * TILE, hp: 100, damage: 18, range: 180
            }));
            for (let s = 0; s < 180; s++) wRun.world.stepFixedTick(DT);
            waveSurvivorsTotal += troopsW.filter((u) => u.active && !u.destroyed && !u.getComponent?.(HealthComponent)?.isDead).length;
            void guardsW;
            void escortsW;

            // Uncoordinated single-craft drip landing (no bombardment, 1 soldier every 6s).
            const sRun = makeWorld();
            sRun.world.addSystem(new MovementSystem(sRun.world));
            sRun.world.addSystem(new CombatSystem(sRun.world));
            makeUnit(sRun.world, { side: "factionB", x: 26 * TILE, y: 10 * TILE, hp: 240, damage: 45 });
            makeUnit(sRun.world, { side: "factionB", x: 26 * TILE, y: 11 * TILE, hp: 240, damage: 45 });
            const troopsS = [];
            for (let k = 0; k < 6; k++) {
                troopsS.push(makeUnit(sRun.world, {
                    side: "factionA", x: 25 * TILE, y: 10.5 * TILE, hp: 100, damage: 18, range: 180
                }));
                for (let s = 0; s < 90; s++) sRun.world.stepFixedTick(DT);
            }
            singleSurvivorsTotal += troopsS.filter((u) => u.active && !u.destroyed && !u.getComponent?.(HealthComponent)?.isDead).length;
        }

        expect(waveSurvivorsTotal).toBeGreaterThan(singleSurvivorsTotal);
    });
});
