/** @jest-environment node */
import fs from "node:fs";
import { aliveOf, at, field, lossOf, rollOf, T } from "../../../dev/teamFight.js";
import { CombatComponent, HealthComponent, MovementComponent, UnitComponent } from "../../Component.js";
import { stanceOf } from "../../combat/stances.js";
import { coverOf, isFlak } from "../Umbrella.js";
import { isStepping } from "../teamSteps.js";

const [A, B] = ["factionA", "factionB"];
const tiles = (entity) => [at(entity).x / T, at(entity).y / T];
const apart = (a, b) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y) / T;
const healthOf = (entity) => entity.getComponent(HealthComponent).currentHealth;

/** A column of tanks, its guns side by side at one end, and aircraft that come from the other. */
function column({ guns = ["aa", "aa"], tanks = 8, covers = [A], seed = 1, unit = "main-tank", gap = 2, x = 6, height = 30 } = {}) {
    const f = field({ covers, acts: [], width: 90, height, seed });
    const flak = guns.map((type, i) => f.unit(type, x, 13 + (i % 2) * 4 + Math.floor(i / 2) * 2));
    const others = Array.from({ length: tanks }, (_, i) => f.unit(unit, x + 2 + i * gap, 15));
    f.team([...flak, ...others]);
    return { ...f, flak, others };
}

/** Aircraft that are sent against somebody, or only fly there. */
function raid(f, { types = ["heavy-bomber"], from = [[62, 15]], target }) {
    const planes = types.map((type, i) => f.unit(type, from[i % from.length][0], from[i % from.length][1] + Math.floor(i / from.length) * 2, B));
    f.order("attack", planes, { targetId: target.id }, B);
    return planes;
}

/** How many of them stand no further than `reach` tiles from a gun. */
const covered = (flak, others, reach) => others.filter((entity) => flak.some((gun) => apart(gun, entity) <= reach)).length;
const BOMBER = 5.1; // the gun's 9.6 tiles less the 4.5 of a bomber

describe("where the guns go", () => {
    test("everybody counts once, and the valuable ones half again with a second gun", () => {
        const members = [{ x: 0, y: 0, worth: 10, isValuable: true }, { x: 100, y: 0, worth: 4, isValuable: false }, { x: 900, y: 0, worth: 1, isValuable: false }];
        expect(coverOf([{ x: 0, y: 50, cover: 60 }], members)).toBe(10);
        expect(coverOf([{ x: 50, y: 0, cover: 60 }], members)).toBe(14);
        expect(coverOf([{ x: 50, y: 0, cover: 60 }, { x: 40, y: 0, cover: 70 }], members)).toBe(19);
        expect(coverOf([], members)).toBe(0);
    });

    test("only what is made against aircraft drives about, not every soldier with rockets", () => {
        const f = field();
        expect(["aa", "twin-flak-tank", "quad-gun-truck", "aa-gunner"].map((type) => isFlak(f.unit(type, 5, 5)))).toEqual([true, true, true, true]);
        expect(["rocket", "main-tank", "harvester"].map((type) => isFlak(f.unit(type, 8, 8)))).toEqual([false, false, false]);
    });

    test.each([["one gun", 1, 4], ["two guns", 2, 8], ["four guns", 4, 8]])("%s from the end of a column", (_, count, least) => {
        const f = column({ guns: Array(count).fill("aa") });
        const before = covered(f.flak, f.others, BOMBER);
        raid(f, { target: f.others[7] });
        f.run(18);
        expect(before).toBeLessThan(4);
        expect(covered(f.flak, f.others, BOMBER)).toBeGreaterThanOrEqual(least);
    });

    test("a long column gets its four guns at four places", () => {
        const f = column({ guns: ["aa", "aa", "aa", "aa"], tanks: 14, x: 4 });
        raid(f, { target: f.others[13] });
        f.run(24);
        expect(covered(f.flak, f.others, BOMBER)).toBeGreaterThanOrEqual(12);
        const xs = f.flak.map((gun) => tiles(gun)[0]).sort((a, b) => a - b);
        expect(xs[3] - xs[0]).toBeGreaterThan(8);
    });

    test("without the behaviour they stay side by side", () => {
        const f = column({ covers: [] });
        raid(f, { target: f.others[7] });
        f.run(18);
        expect(covered(f.flak, f.others, BOMBER)).toBeLessThan(4);
    });
});

describe("the raid", () => {
    test("from two sides the guns still cover both ends", () => {
        const f = column({ guns: ["aa", "aa", "aa"], tanks: 10, x: 30 });
        raid(f, { types: ["heavy-bomber", "heavy-bomber"], from: [[2, 15], [86, 15]], target: f.others[5] });
        f.run(18);
        expect(covered(f.flak, f.others, BOMBER)).toBeGreaterThanOrEqual(9);
    });

    test("against aircraft that shoot from afar the guns stand nearer to those that they cover", () => {
        const f = column({ guns: ["aa", "aa"] });
        raid(f, { types: ["ground-attack-plane"], target: f.others[7] });
        f.run(18);
        expect(covered(f.flak, f.others, 4.2)).toBeGreaterThanOrEqual(6);
    });

    test("without a gun nobody runs about, until bombs fall: then they scatter and come back", () => {
        const f = column({ guns: [], tanks: 5, gap: 1.2, covers: [A] });
        const before = f.others.map(tiles);
        const [plane] = raid(f, { target: f.others[2] });
        f.run(12);
        expect(f.others.map(tiles)).toEqual(before);
        let widest = 0;
        f.run(35, () => {
            const alive = f.others.filter(({ active }) => active);
            for (const a of alive) a.getComponent(HealthComponent).currentHealth = 450;
            widest = Math.max(widest, Math.min(...alive.map((a) => Math.min(...alive.filter((b) => b !== a).map((b) => apart(a, b))))));
            return false;
        });
        expect(widest).toBeGreaterThan(1.9);
        f.world.removeEntity(plane);
        f.run(40);
        f.others.forEach((entity, i) => expect(Math.hypot(tiles(entity)[0] - before[i][0], tiles(entity)[1] - before[i][1])).toBeLessThan(1));
    });

    test("two guns take two aircraft, and both the same one when there is only one", () => {
        const f = column({ guns: ["aa", "aa"], tanks: 2 });
        const planes = ["armed-trainer", "armed-trainer"].map((type, i) => f.unit(type, 10, 11 + i * 3, B));
        const aims = (flak) => flak.map((gun) => gun.getComponent(CombatComponent).target?.id).sort((a, b) => a - b);
        f.run(2);
        expect(aims(f.flak)).toEqual(planes.map(({ id }) => id));
        const one = column({ guns: ["aa", "aa"], tanks: 2 });
        const bomber = one.unit("heavy-bomber", 10, 12, B);
        one.run(2);
        expect(aims(one.flak)).toEqual([bomber.id, bomber.id]);
    });

    test("fifteen seconds after the last aircraft all go back to their places", () => {
        const f = column();
        const before = f.flak.map(tiles);
        const [plane] = raid(f, { target: f.others[7] });
        f.run(15);
        expect(tiles(f.flak[0])[0]).toBeGreaterThan(before[0][0] + 2);
        f.world.removeEntity(plane);
        const there = f.flak.map(tiles);
        f.run(13);
        expect(f.flak.some((gun, i) => Math.abs(tiles(gun)[0] - there[i][0]) > 1 && Math.abs(tiles(gun)[0] - before[i][0]) < 1)).toBe(false);
        f.run(25);
        f.flak.forEach((gun, i) => expect(Math.hypot(tiles(gun)[0] - before[i][0], tiles(gun)[1] - before[i][1])).toBeLessThan(1));
        f.run(3);
        expect([...f.flak, ...f.others].some(isStepping)).toBe(false);
        expect(f.teamwork.actionOf(f.flak[0])).toBeNull();
    });
});

describe("orders and the way", () => {
    test("hold position stays, and a new order ends it", () => {
        const f = column();
        f.order("stance", [f.flak[0]], { stance: "hold" });
        raid(f, { target: f.others[7] });
        f.run(14);
        expect(tiles(f.flak[0])).toEqual([6.5, 13.5]);
        expect(isStepping(f.flak[1])).toBe(true);
        f.order("move", f.flak, { x: 3.5 * T, y: 25.5 * T });
        f.run(0.2);
        expect(f.flak.some(isStepping)).toBe(false);
    });

    test("on the march the guns spread along the column, with and without aircraft", () => {
        const spread = (covers, withPlane) => {
            const f = column({ guns: ["aa", "aa"], tanks: 10, gap: 1.2, covers, height: 30 });
            f.order("move", [...f.flak, ...f.others], { x: 70 * T, y: 15 * T });
            if (withPlane) f.unit("spotter-plane", 40, 4, B);
            f.run(40);
            return f.flak.map((gun) => f.others.filter((entity) => tiles(entity)[0] < tiles(gun)[0]).length).sort((a, b) => a - b);
        };
        expect(spread([], false)).toEqual([0, 0]); // both at the end, where they began
        for (const withPlane of [false, true]) {
            const [last, first] = spread([A], withPlane);
            expect(last).toBeGreaterThanOrEqual(1);
            expect(first).toBeGreaterThanOrEqual(4);
            expect(first).toBeLessThan(9);
        }
    });

    test("the same raid is the same again", () => {
        const play = () => {
            const f = column({ seed: 5 });
            raid(f, { target: f.others[4] });
            f.run(40);
            return [...f.flak, ...f.others].map((entity) => (entity.active ? [...tiles(entity), healthOf(entity)] : null));
        };
        expect(play()).toEqual(play());
    });
});

/** 20 raids of four kinds with the same dice, with and without it: TABLE=file SEEDS=n writes the numbers. */
describe("twenty staged raids", () => {
    const KINDS = {
        "2 guns, 8 tanks, heavy bomber": { guns: ["aa", "aa"], types: ["heavy-bomber"], aim: 7 },
        "2 flak tanks, 8 tanks, 2 attack planes": { guns: ["twin-flak-tank", "twin-flak-tank"], types: ["ground-attack-plane", "ground-attack-plane"], aim: 6 },
        "4 guns, 12 tanks, 2 bombers from two sides": { guns: ["aa", "aa", "aa", "aa"], tanks: 12, x: 20, types: ["bomber", "heavy-bomber"], from: [[2, 12], [86, 15]], aim: 9 },
        "1 gun truck, 8 troop carriers, 2 trainers": { guns: ["quad-gun-truck"], unit: "troop-carrier", types: ["armed-trainer", "armed-trainer"], aim: 7 }
    };
    const play = (kind, covers, seed) => {
        const f = column({ ...kind, covers, seed });
        const all = [...f.flak, ...f.others];
        const roll = rollOf(all);
        const reach = (BOMBER);
        const planes = raid(f, { types: kind.types, from: kind.from, target: f.others[kind.aim] });
        const ids = planes.map(({ id }) => id);
        f.run(18);
        const share = covered(f.flak.filter(({ active }) => active), f.others.filter(({ active }) => active), reach) / f.others.length;
        for (let i = 0; i < 24 && ids.some((id) => f.world.getEntityById(id)?.active); i++) {
            const target = aliveOf(f.world, roll)[aliveOf(f.world, roll).length - 1];
            if (!target) break;
            for (const plane of planes) if (plane.active && !plane.getComponent(CombatComponent).target?.active) f.order("attack", [plane], { targetId: target.id }, B);
            f.run(5);
        }
        return { loss: lossOf(f.world, roll), share, left: ids.filter((id) => f.world.getEntityById(id)?.active).length };
    };

    test("more of them are covered and less is lost", () => {
        const seeds = Number(process.env.SEEDS) || 2;
        const table = {};
        for (const [name, kind] of Object.entries(KINDS)) {
            table[name] = [[A], []].map((covers) => {
                const runs = Array.from({ length: seeds }, (_, i) => play(kind, covers, i + 1));
                const mean = (of) => Number((runs.reduce((sum, run) => sum + of(run), 0) / seeds).toFixed(2));
                return { loss: mean(({ loss }) => loss), covered: mean(({ share }) => share), planesLeft: mean(({ left }) => left) };
            });
        }
        if (process.env.TABLE) fs.writeFileSync(process.env.TABLE, JSON.stringify(table, null, 1));
        const rows = Object.values(table);
        for (const [withIt, without] of rows) expect(withIt.covered).toBeGreaterThan(without.covered);
        const total = (k) => rows.reduce((sum, row) => sum + row[k].loss, 0);
        expect(total(0)).toBeLessThan(total(1));
    });
});
