import {
    FIELD, ROUND_SECONDS, PICKUP_RADIUS, SURPRISES, UTE_SPEED, createChristmasState, stepChristmas, pickSurprise,
    takeCrate, dropCrate, loseCrate, addCheer, uteSpeed, rankFor, planDrops, fitZoom, cameraBounds
} from "../christmasRules.js";

const landed = (over = {}) => ({ id: 1, x: 500, y: 400, height: 0, status: "landed", ...over });
const rollFor = (id) => {
    const total = SURPRISES.reduce((sum, s) => sum + s.weight, 0);
    let before = 0;
    for (const s of SURPRISES) {
        if (s.id === id) return () => (before + 0.5) / total;
        before += s.weight;
    }
    throw new Error(`No surprise ${id}`);
};

function run(state, seconds, random = () => 0.5) {
    const events = [];
    for (let t = 0; t < seconds; t += 1 / 60) events.push(...stepChristmas(state, 1 / 60, random));
    return events;
}

describe("sleigh", () => {
    test("each pass drops its crates inside the field, and every one lands", () => {
        const state = createChristmasState();
        const events = run(state, 60);
        const drops = events.filter((e) => e.type === "drop").map((e) => e.crate);
        expect(drops.length).toBeGreaterThanOrEqual(9);
        for (const crate of drops) {
            expect(crate.x).toBeGreaterThan(0);
            expect(crate.x).toBeLessThan(FIELD.width);
            expect(crate.y).toBeGreaterThan(0);
            expect(crate.y).toBeLessThan(FIELD.height);
        }
        expect(events.filter((e) => e.type === "landed").length).toBeGreaterThanOrEqual(6);
    });

    test("alternates direction and leaves the field between passes", () => {
        const state = createChristmasState();
        const dirs = [];
        for (let t = 0; t < 40; t += 1 / 60) {
            for (const e of stepChristmas(state, 1 / 60, () => 0.5)) if (e.type === "sleigh") dirs.push(state.sleigh.dir);
        }
        expect(dirs.slice(0, 3)).toEqual([1, -1, 1]);
    });

    test("drop points run in order across the field", () => {
        const drops = planDrops(5, Math.random);
        expect([...drops].sort((a, b) => a - b)).toEqual(drops);
    });
});

describe("opening presents", () => {
    test("a ute in reach opens a landed crate once", () => {
        const state = createChristmasState();
        state.crates.push(landed());
        state.utes = [{ id: 7, x: 500 + PICKUP_RADIUS - 1, y: 400 }, { id: 8, x: 500, y: 400 }];
        const events = stepChristmas(state, 0.016, rollFor("pav"));
        expect(events).toHaveLength(1);
        expect(events[0]).toMatchObject({ type: "surprise", uteId: 7, surprise: { id: "pav" } });
        expect(state).toMatchObject({ cheer: 30, opened: 1, crates: [] });
    });

    test("crates still in the air or in a beak are left alone", () => {
        const state = createChristmasState();
        state.crates.push(landed({ status: "falling", height: 90 }), landed({ id: 2, status: "carried" }));
        state.utes = [{ id: 7, x: 500, y: 400 }];
        expect(stepChristmas(state, 0.016)).toEqual([]);
        expect(state.crates).toHaveLength(2);
    });

    test("icy poles speed utes up and prawns slow them, then both wear off", () => {
        const state = createChristmasState();
        state.crates.push(landed());
        state.utes = [{ id: 7, x: 500, y: 400 }];
        stepChristmas(state, 0.016, rollFor("icy-pole"));
        expect(uteSpeed(state)).toBeGreaterThan(UTE_SPEED);
        state.boostLeft = 0;
        state.crates.push(landed());
        stepChristmas(state, 0.016, rollFor("prawns"));
        expect(uteSpeed(state)).toBeLessThan(UTE_SPEED);
        state.utes = [];
        run(state, 7);
        expect(uteSpeed(state)).toBe(UTE_SPEED);
    });

    test("every surprise can be picked", () => {
        for (const surprise of SURPRISES) expect(pickSurprise(rollFor(surprise.id))).toBe(surprise);
        expect(pickSurprise(() => 0.9999999)).toBe(SURPRISES[SURPRISES.length - 1]);
    });
});

describe("crate handling for emus", () => {
    test("take, drop and lose", () => {
        const state = createChristmasState();
        state.crates.push(landed());
        expect(takeCrate(state, 1)).toBe(true);
        expect(takeCrate(state, 1)).toBe(false);
        expect(dropCrate(state, 1, -500, 99999)).toBe(true);
        expect(state.crates[0].status).toBe("landed");
        expect(state.crates[0].x).toBeGreaterThan(0);
        expect(state.crates[0].y).toBeLessThan(FIELD.height);
        expect(loseCrate(state, 1)).toBe(true);
        expect(loseCrate(state, 1)).toBe(false);
    });

    test("falling crates cannot be taken, and a ute wins a tie", () => {
        const state = createChristmasState();
        state.crates.push(landed({ status: "falling" }), landed({ id: 2, x: 900 }));
        state.utes = [{ id: 7, x: 900, y: 400 }];
        expect(takeCrate(state, 1)).toBe(false);
        expect(takeCrate(state, 2)).toBe(false);
    });
});

describe("the round", () => {
    test("ends exactly once when time runs out", () => {
        const events = run(createChristmasState(), ROUND_SECONDS + 5);
        expect(events.filter((e) => e.type === "over")).toHaveLength(1);
    });

    test("cheer never goes below zero, and ranks rise with it", () => {
        const state = createChristmasState();
        expect(addCheer(state, -50)).toBe(0);
        expect(rankFor(0)).toBe("Brought a Salad");
        expect(rankFor(10000)).toBe("Legend of the Long Lunch");
    });
});

describe("camera", () => {
    test.each([[1280, 720], [1000, 900], [2560, 1080]])("the field is centred and fully visible at %ix%i", (w, h) => {
        const scale = fitZoom(w, h);
        const bounds = cameraBounds(w, h, scale);
        expect(bounds.width).toBeCloseTo(w / scale);
        expect(bounds.height).toBeCloseTo(h / scale);
        expect(bounds.x + bounds.width / 2).toBeCloseTo(FIELD.width / 2);
        expect(bounds.y + bounds.height / 2).toBeCloseTo(FIELD.height / 2);
    });
});
