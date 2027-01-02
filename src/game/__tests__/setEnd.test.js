/** GM35: a match with a set end. */
import { readFileSync } from "node:fs";
import { createMatchState } from "../matchState.js";
import { deliverAt } from "../baseStocks.js";
import { setInGameAlliance } from "../alliances.js";
import { evaluateMatchOutcome } from "../winConditions.js";
import {
    DEFAULT_SET_END_RULES, POINT_PARTS, SET_END_MINUTES, finalOrderOf, groupsOf, noteAlliances, normalizeSetEndMinutes,
    pointsTable, recordEnemyLoss, standingsOf, stepSetEnd
} from "../setEnd.js";
import { SetEndSystem } from "../../ecs/SetEndSystem.js";
import { World } from "../../ecs/World.js";
import { BuildingComponent, HealthComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { BaseBuildingSystem } from "../../ecs/building/BaseBuildingSystem.js";

const MINUTE = 60_000;
const shippedRules = JSON.parse(readFileSync("public/assets/data/rules.json", "utf8"));

const makeMatch = (minutes, count = 2, teams = []) => createMatchState({
    setEndMinutes: minutes,
    players: Array.from({ length: count }, (_, i) => ({
        id: `player${i + 1}`, faction: ["factionA", "factionB", "factionC"][i % 3], team: teams[i] ?? "none", isHuman: i === 0
    }))
});
const sidesOf = (match) => match.players.map(({ id }) => id);

/** Let the clock run from minute to minute, a look each second, and collect the news with its time. */
const run = (match, from, to, landAt, sides = sidesOf(match)) => {
    const news = [];
    for (let second = from * 60; second <= to * 60; second++) {
        const now = second * 1000;
        noteAlliances(match, sides, now);
        for (const item of stepSetEnd(match, pointsTable(match, sides, landAt(second / 60), now), now)) news.push([item, second / 60]);
    }
    return news;
};

/** A world with a base of `buildings` power stations for each side, far apart. */
const makeWorld = (match, buildings) => {
    const world = new World({ seed: 1 });
    world.match = match;
    const add = (side, index, x, y) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(x, y));
        entity.addComponent(new BuildingComponent("power-plant", match.players[index].faction, 100, side));
        entity.addComponent(new HealthComponent(100));
        return entity;
    };
    const made = sidesOf(match).map((side, index) => (
        Array.from({ length: buildings[index] ?? 0 }, (_, i) => add(side, index, 100 + i * 400, 100 + index * 2000))
    ));
    world.addSystem(new SetEndSystem(world, { match }));
    return { world, made, add };
};
/** The last ten minutes of half an hour, with one look a minute. */
const finish = (world) => {
    for (let minute = 20; minute <= 30; minute++) {
        world.simTimeMs = minute * MINUTE;
        world.tick = 14;
        world.update(1 / 15);
    }
};
const verdictOf = (world, match, playerId = "player1") => evaluateMatchOutcome({
    world, match, players: match.players, playerId, knownSides: new Set(sidesOf(match))
});

describe("the clock", () => {
    test.each(SET_END_MINUTES.filter(Boolean))("a match of %i minutes ends then, and everybody is told before", (minutes) => {
        const match = makeMatch(minutes);
        const news = run(match, 0, minutes, () => ({ player1: 12, player2: 6 }));
        expect(news).toEqual([
            ["start", 0], ["half", minutes / 2], ["counting", minutes - 10], ["five-minutes", minutes - 5], ["last-minute", minutes - 1], ["over", minutes]
        ]);
        expect(match.setEnd.counts).toHaveLength(10);
        expect(match.setEnd.winners).toEqual(["player1"]);
    });

    test("no end is the default, and other lengths are not taken", () => {
        expect(createMatchState().setEnd).toBeNull();
        expect([undefined, "abc", 7, -30, 60, "60"].map(normalizeSetEndMinutes)).toEqual([0, 0, 0, 0, 60, 60]);
    });

    test("the average of the last ten minutes decides, not the last second", () => {
        const match = makeMatch(30);
        run(match, 0, 30, (minute) => (minute >= 29.5 ? { player2: 20 } : { player1: 20 }));
        expect(match.setEnd.table[0].sides).toEqual(["player2"]); // ahead when the clock stops
        expect(match.setEnd.winners).toEqual(["player1"]);
    });
});

describe("a tie", () => {
    test("goes on until somebody leads for a whole minute", () => {
        const match = makeMatch(30);
        const land = (minute) => {
            if (minute >= 32 && minute < 32.5) return { player1: 12, player2: 10 }; // ahead, but too short
            return minute >= 33 ? { player1: 10, player2: 11 } : { player1: 10, player2: 10 };
        };
        expect(run(match, 0, 40, land).slice(-2)).toEqual([["overtime", 30], ["over", 34]]);
        expect(match.setEnd.winners).toEqual(["player2"]);
    });
});

describe("the points", () => {
    test("add up from the list, and no part gives more than a third", () => {
        const match = makeMatch(60, 3);
        deliverAt(match, "player1", 0, 0, "steel", 900);
        deliverAt(match, "player2", 0, 0, "steel", 3000);
        recordEnemyLoss(match, "player3", 5000);
        recordEnemyLoss(match, "player1", 1234);
        match.neutralTowns = [
            { trust: { player1: 80, player2: 60 } },
            { trust: { player2: 90, player3: 90 } }, // trusts two the same: nobody's town
            { trust: { player3: 40 } },
            { trust: {}, requestState: { requests: [{ side: "player3", status: "kept" }, { side: "player2", status: "broken" }] } }
        ];
        const table = pointsTable(match, sidesOf(match), { player1: 20, player2: 5 }, 0);
        const byId = Object.fromEntries(table.map((row) => [row.sides[0], row]));
        expect(byId.player1.points).toEqual({ land: 33, goods: 5, losses: 5, towns: 20, promises: 0 });
        expect(byId.player2.points).toEqual({ land: 8, goods: 15, losses: 0, towns: 0, promises: 0 });
        expect(byId.player3.points).toEqual({ land: 0, goods: 0, losses: 20, towns: 0, promises: 12 });
        for (const row of table) expect(row.total).toBe(POINT_PARTS.reduce((sum, { id }) => sum + row.points[id], 0));
        const worth = Object.values(shippedRules.setEnd.points);
        expect(Math.max(...worth)).toBeLessThanOrEqual(worth.reduce((a, b) => a + b) / 3);
        expect(shippedRules.setEnd).toEqual(DEFAULT_SET_END_RULES);
    });

    test("a first small thing doesn't bring all the points of its part", () => {
        const match = makeMatch(60);
        const [first] = pointsTable(match, sidesOf(match), { player1: 1 }, 0);
        expect(first.total).toBe(3);
    });
});

describe("alliances", () => {
    test("a team of the setup counts as one side and wins together", () => {
        const match = makeMatch(30, 3, ["1", "1", "none"]);
        run(match, 0, 30, () => ({ player1: 6, player2: 6, player3: 9 }));
        expect(match.setEnd.winners).toEqual(["player1", "player2"]);
    });

    test("one made in the match counts once it is ten minutes old", () => {
        const match = makeMatch(60, 3);
        run(match, 0, 20, () => ({}));
        setInGameAlliance(match, "player1", "player2", true);
        run(match, 20, 29, () => ({}));
        expect(groupsOf(match, sidesOf(match), 29 * MINUTE)).toHaveLength(3);
        run(match, 29, 30, () => ({}));
        expect(groupsOf(match, sidesOf(match), 30 * MINUTE)).toEqual([["player1", "player2"], ["player3"]]);
        setInGameAlliance(match, "player1", "player2", false);
        run(match, 30, 31, () => ({}));
        setInGameAlliance(match, "player1", "player2", true);
        run(match, 31, 32, () => ({}));
        expect(groupsOf(match, sidesOf(match), 32 * MINUTE)).toHaveLength(3); // broken once: it starts again
    });
});

describe("in a world", () => {
    test.each([2, 3, 4, 5, 6, 7, 8])("%i sides: the one with the most wins, and all get a place", (count) => {
        const match = makeMatch(30, count);
        const { world } = makeWorld(match, Array.from({ length: count }, (_, i) => i + 1));
        finish(world);
        const verdict = verdictOf(world, match);
        expect(verdict).toMatchObject({ over: true, reason: "set-end", winner: `player${count}`, outcome: "lost" });
        expect(verdict.standings.map(({ place }) => place)).toEqual(Array.from({ length: count }, (_, i) => i + 1));
        expect(verdictOf(world, match, `player${count}`).outcome).toBe("won");
    });

    test("what is shot down counts once for the side that did it, and not among allies", () => {
        const match = makeMatch(30, 3, ["1", "none", "1"]);
        const { world, made } = makeWorld(match, [2, 3, 2]);
        const kill = (entity, side) => {
            Object.assign(entity.getComponent(HealthComponent), { isDead: true, currentHealth: 0, killedBy: side });
        };
        kill(made[1][0], "player1"); // lies there for some steps
        kill(made[0][0], "player3");
        for (let i = 0; i < 5; i++) world.update(1 / 15);
        made[1][0].active = false;
        world.update(1 / 15);
        expect(match.setEnd.losses).toEqual({ player1: 100 });
    });

    test("a side that is beaten before the end is out of the list, and its partner can still win for both", () => {
        const match = makeMatch(30, 3, ["1", "1", "none"]);
        const { world, made } = makeWorld(match, [1, 6, 2]);
        world.update(1 / 15);
        expect(verdictOf(world, match).over).toBe(false);
        made[0][0].destroy();
        world.update(1 / 15);
        expect(verdictOf(world, match).defeatedSides).toEqual(["player1"]);
        match.setEnd.table = [];
        world.update(1 / 15);
        expect(match.setEnd.table.map(({ sides }) => sides)).toEqual([["player2"], ["player3"]]);
        finish(world);
        expect(verdictOf(world, match)).toMatchObject({ over: true, outcome: "won", winningSides: ["player2"] });
    });

    test("without a set end nothing is counted", () => {
        const match = makeMatch(0);
        const { world } = makeWorld(match, [1, 1]);
        deliverAt(match, "player1", 0, 0, "steel", 10);
        world.update(1 / 15);
        expect(match.setEnd).toBeNull();
        expect(verdictOf(world, match).over).toBe(false);
    });

    test("the last one standing still wins earlier", () => {
        const match = makeMatch(120);
        const { world, made } = makeWorld(match, [1, 1]);
        world.update(1 / 15);
        made[1][0].destroy();
        world.update(1 / 15);
        expect(verdictOf(world, match)).toMatchObject({ over: true, outcome: "won", reason: "destroy-buildings" });
    });
});

test("saved in the last minute and in the overtime, it goes on the same", () => {
    const land = (minute) => (minute >= 31 ? { player1: 10, player2: 11 } : { player1: 10, player2: 10 });
    const whole = makeMatch(30);
    run(whole, 0, 33, land);
    let parts = makeMatch(30);
    for (const [from, to] of [[0, 29.5], [29.5 + 1 / 60, 31.5], [31.5 + 1 / 60, 33]]) {
        run(parts, from, to, land);
        parts = JSON.parse(JSON.stringify(parts));
    }
    expect(parts.setEnd).toEqual(whole.setEnd);
    expect(parts.setEnd.winners).toEqual(["player2"]);
    expect(finalOrderOf(parts.setEnd)[0]).toMatchObject(standingsOf(parts.setEnd)[0]);
});

test("the tiers come faster in a short match", () => {
    const secondsIn = (minutes) => BaseBuildingSystem.prototype.nextResearchOf.call({
        match: makeMatch(minutes), rules: shippedRules, entities: [], buildingDefs: new Map(),
        resolveSide: (side) => side, researchedTiersOf: () => new Set([1])
    }, "player1").seconds;
    const usual = secondsIn(0);
    expect([30, 60, 90, 120].map(secondsIn)).toEqual([0.25, 0.5, 0.75, 1].map((time) => Math.round(usual * time)));
});
