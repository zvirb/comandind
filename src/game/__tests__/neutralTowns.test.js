/**
 * @jest-environment node
 */
import { NEUTRAL_FACTION } from "../../data/gameData.js";
import { World } from "../../ecs/World.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { areEnemies } from "../../ecs/combat/targeting.js";
import { createMatchState } from "../matchState.js";
import {
    deliverTownFood,
    deliverTownPower,
    describeTownPanel,
    placeNeutralTowns,
    recordTownAttack,
    stepNeutralTowns,
    townCountForPlayers
} from "../neutralTowns.js";
import { serializeMatch, deserializeMatch } from "../../core/SaveLoad.js";
import { describeSelectedTown, selectCardMode } from "../../ui/selectionPanelModel.js";

describe("GM05 neutral towns that can be fed and lit", () => {
    test("places 5..11 towns by player count with equal player distances across 5 seeds and clear pads", () => {
        expect(townCountForPlayers(2)).toBe(5);
        expect(townCountForPlayers(3)).toBe(7);
        expect(townCountForPlayers(4)).toBe(9);
        expect(townCountForPlayers(8)).toBe(11);

        const seeds = [101, 202, 303, 404, 505];
        for (const seed of seeds) {
            const width = 128;
            const height = 128;
            const cx = 64;
            const cy = 64;
            const startPositions = [
                { x: cx - 40, y: cy },
                { x: cx + 40, y: cy },
                { x: cx, y: cy - 40 },
                { x: cx, y: cy + 40 }
            ];
            const towns = placeNeutralTowns({ width, height, startPositions, seed, climate: "desert" });
            expect(towns.length).toBeGreaterThanOrEqual(5);
            expect(towns.length).toBeLessThanOrEqual(11);

            // Average distance from each player start to the full town set must be balanced (<= 5%)
            const totals = startPositions.map((s) =>
                towns.reduce((sum, t) => sum + Math.hypot(t.x - s.x, t.y - s.y), 0) / towns.length
            );
            const avg = totals.reduce((a, b) => a + b, 0) / totals.length;
            const diffPct = ((Math.max(...totals) - Math.min(...totals)) / avg) * 100;
            expect(diffPct).toBeLessThanOrEqual(5);

            // Every town reserves a stationPad (4x3) and substationPad (3x3) inside bounds
            for (const t of towns) {
                expect(t.stationPad.w).toBe(4);
                expect(t.stationPad.h).toBe(3);
                expect(t.substationPad.w).toBe(3);
                expect(t.substationPad.h).toBe(3);
                expect(t.stationPad.x).toBeGreaterThanOrEqual(1);
                expect(t.substationPad.x + t.stationPad.w).toBeLessThan(width);
                expect(t.substationPad.x).toBeGreaterThanOrEqual(1);
                expect(t.substationPad.x + t.substationPad.w).toBeLessThan(width);
            }
        }
    });

    test("consumes food and power, accepts supply, updates trust, and formats town panel readout", () => {
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        match.neutralTowns = placeNeutralTowns({
            width: 128,
            height: 128,
            startPositions: [{ x: 24, y: 64 }, { x: 104, y: 64 }],
            seed: 42
        });
        const t = match.neutralTowns[0];
        const f0 = t.food;
        const p0 = t.power;

        stepNeutralTowns(match, 10);
        expect(t.food).toBeLessThan(f0);
        expect(t.power).toBeLessThan(p0);

        const df = deliverTownFood(match, t.id, "factionA", 20);
        expect(df.delivered).toBeGreaterThan(0);
        expect(t.trust.factionA).toBeGreaterThan(0);

        const dp = deliverTownPower(match, t.id, "factionA", 20);
        expect(dp.delivered).toBeGreaterThan(0);
        expect(t.powered).toBe(true);
        expect(t.poweredBy).toBe("factionA");

        const panel = describeTownPanel(t, { viewerSide: "factionA" });
        expect(panel.foodText).toMatch(/\d+\/\d+ \(\d+m \d{2}s\)/);
        expect(panel.powerText).toMatch(/\d+\/\d+ \(\d+m \d{2}s\)/);
        expect(panel.lit).toBe(true);
        expect(panel.trust).toBeGreaterThan(0);

        // Starving & darkening a town slowly lowers positive trust
        const trustBefore = t.trust.factionA;
        t.food = 0;
        t.power = 0;
        t.powered = false;
        stepNeutralTowns(match, 20);
        expect(t.trust.factionA).toBeLessThan(trustBefore);
        expect(t.lit).toBe(false);
        expect(describeTownPanel(t, { viewerSide: "factionA" }).status).toBe("hungry & dark");
    });

    test("shelling one town lowers the attacker's trust in every town on the map at once", () => {
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        match.neutralTowns = placeNeutralTowns({
            width: 128,
            height: 128,
            startPositions: [{ x: 24, y: 64 }, { x: 104, y: 64 }],
            seed: 77
        });
        for (const town of match.neutralTowns) {
            deliverTownFood(match, town.id, "factionB", 30);
        }
        const before = match.neutralTowns.map((t) => t.trust.factionB);
        expect(before.every((v) => v > 0)).toBe(true);

        recordTownAttack(match, match.neutralTowns[0].id, "factionB", 60);
        for (let i = 0; i < match.neutralTowns.length; i++) {
            expect(match.neutralTowns[i].trust.factionB).toBeLessThan(before[i]);
        }
        // Directly attacked town drops more than distant towns
        const directDrop = before[0] - match.neutralTowns[0].trust.factionB;
        const otherDrop = before[1] - match.neutralTowns[1].trust.factionB;
        expect(directDrop).toBeGreaterThan(otherDrop);
    });

    test("townspeople cannot be commanded or auto-targeted, while town houses take damage and show town panel", () => {
        const world = new World();
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        match.neutralTowns = placeNeutralTowns({
            width: 128,
            height: 128,
            startPositions: [{ x: 24, y: 64 }, { x: 104, y: 64 }],
            seed: 9
        });

        const tank = world.createEntity();
        tank.addComponent(new UnitComponent("tank", "factionA"));
        tank.addComponent(new TransformComponent(100, 100));

        const person = world.createEntity();
        person.addComponent(new UnitComponent("civilian", NEUTRAL_FACTION));
        person.addComponent(new TransformComponent(120, 100));

        const house = world.createEntity();
        const b = new BuildingComponent("house", NEUTRAL_FACTION, 48, 48);
        b.townId = match.neutralTowns[0].id;
        house.addComponent(b);
        house.addComponent(new HealthComponent(200));
        house.addComponent(new TransformComponent(160, 100));

        expect(areEnemies(tank, person)).toBe(false);
        expect(selectCardMode([person], "factionA").kind).toBe("none");

        const hp = house.getComponent(HealthComponent);
        hp.takeDamage(50);
        expect(hp.currentHealth).toBe(150);

        const panel = describeSelectedTown(house, match, "factionA");
        expect(panel).not.toBeNull();
        expect(panel.id).toBe(match.neutralTowns[0].id);
    });

    test("save and load preserves neutral town food, power, trust, and pads identically", () => {
        const world = new World();
        const match = createMatchState({ factions: ["factionA", "factionB"] });
        match.neutralTowns = placeNeutralTowns({
            width: 128,
            height: 128,
            startPositions: [{ x: 24, y: 64 }, { x: 104, y: 64 }],
            seed: 55
        });
        deliverTownFood(match, match.neutralTowns[0].id, "factionA", 25);
        deliverTownPower(match, match.neutralTowns[1].id, "factionB", 15);
        recordTownAttack(match, match.neutralTowns[2].id, "factionB", 40);

        const json = serializeMatch({ world, match, seed: 55 });
        const targetWorld = new World();
        const restored = deserializeMatch(json, { world: targetWorld });
        expect(restored.match.neutralTowns).toEqual(match.neutralTowns);
    });
});
