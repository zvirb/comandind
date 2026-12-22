import { EmuFlock, EMU_SPEED, FIELD, SCARE_RADIUS } from "../emuFlock.js";

const STEP = 1 / 60;

/** A stand-in for the Christmas round: same calls, no rendering. */
function createMode({ crates = [], utes = [], timeLeft = 180 } = {}) {
    let seed = 7;
    const mode = {
        state: { crates, utes, timeLeft },
        cheer: 0,
        lines: [],
        lost: [],
        random: () => {
            seed = (seed * 16807) % 2147483647;
            return seed / 2147483647;
        },
        addCheer: (n) => { mode.cheer += n; },
        say: (line) => mode.lines.push(line),
        takeCrate: (id) => {
            const crate = crates.find((c) => c.id === id && c.status === "landed");
            if (crate) crate.status = "carried";
            return Boolean(crate);
        },
        dropCrate: (id, x, y) => Object.assign(crates.find((c) => c.id === id), { x, y, status: "landed" }),
        loseCrate: (id) => {
            mode.lost.push(id);
            crates.splice(crates.findIndex((c) => c.id === id), 1);
        }
    };
    return mode;
}

const landed = (id, x, y) => ({ id, x, y, status: "landed" });
const at = (x, y) => ({ x, y, alongX: 1, alongY: 0 });

/** A flock with no scheduled waves, so a test controls every emu. */
function createQuietFlock(mode) {
    const flock = new EmuFlock(mode);
    flock.sendWaves = () => {};
    return flock;
}

function run(flock, seconds, until = () => false) {
    for (let t = 0; t < seconds && !until(); t += STEP) flock.update(STEP);
}

describe("EmuFlock", () => {
    test("an undisturbed emu pinches a present and escapes with it", () => {
        const mode = createMode({ crates: [landed("a", 300, 400)] });
        const flock = createQuietFlock(mode);
        flock.spawn("emu", at(-30, 400));
        run(flock, 5, () => flock.emus[0].state === "loaded");
        expect(mode.state.crates[0].status).toBe("carried");
        run(flock, 10);
        expect(mode.lost).toEqual(["a"]);
        expect(flock.emus).toHaveLength(0);
    });

    test("an emu waits under a falling present and only takes it once it lands", () => {
        const mode = createMode({ crates: [{ ...landed("a", 300, 400), status: "falling" }] });
        const flock = createQuietFlock(mode);
        const emu = flock.spawn("emu", at(200, 400));
        run(flock, 3);
        expect(Math.abs(emu.x - 300)).toBeLessThan(20);
        expect(emu.crateId).toBeNull();
        mode.state.crates[0].status = "landed";
        run(flock, 1);
        expect(emu.crateId).toBe("a");
    });

    test("a ute in scare range makes an emu drop its present and bolt", () => {
        const mode = createMode({ crates: [landed("a", 800, 450)] });
        const flock = createQuietFlock(mode);
        const emu = flock.spawn("emu", at(800, 450));
        run(flock, 3, () => emu.state === "loaded");
        mode.state.utes.push({ id: 1, x: emu.x + SCARE_RADIUS - 5, y: emu.y });
        flock.update(STEP);
        expect(emu.state).toBe("panic");
        expect(mode.state.crates[0].status).toBe("landed");
        expect(mode.cheer).toBeGreaterThan(0);
        run(flock, 10);
        expect(mode.lost).toEqual([]);
        expect(flock.emus).toHaveLength(0);
    });

    test("a present dropped at the edge lands back inside the field", () => {
        const mode = createMode({ crates: [{ ...landed("a", 0, 0), status: "carried" }] });
        const flock = createQuietFlock(mode);
        const emu = flock.spawn("emu", at(-20, 450));
        emu.state = "loaded";
        emu.crateId = "a";
        flock.scareAll();
        expect(mode.state.crates[0].x).toBeGreaterThan(0);
        expect(mode.state.crates[0].x).toBeLessThan(FIELD.width);
    });

    test("Big Kev shrugs off the first scare", () => {
        const mode = createMode({ utes: [{ id: 1, x: 820, y: 450 }] });
        const flock = createQuietFlock(mode);
        const kev = flock.spawn("kev", at(800, 450));
        flock.update(STEP);
        expect(kev.state).not.toBe("panic");
        run(flock, 4, () => {
            mode.state.utes[0].x = kev.x + 20;
            mode.state.utes[0].y = kev.y;
            return kev.state === "panic";
        });
        expect(kev.state).toBe("panic");
    });

    test("two emus never chase the same present", () => {
        const mode = createMode({ crates: [landed("a", 700, 400), landed("b", 900, 400)] });
        const flock = createQuietFlock(mode);
        flock.spawn("emu", at(100, 400));
        flock.spawn("emu", at(110, 400));
        flock.update(STEP);
        expect(new Set(flock.emus.map((emu) => emu.targetId))).toEqual(new Set(["a", "b"]));
    });

    test("an emu moves on when a ute collects its present first", () => {
        const mode = createMode({ crates: [landed("a", 400, 400), landed("b", 900, 400)] });
        const flock = createQuietFlock(mode);
        const emu = flock.spawn("emu", at(400, 400));
        flock.update(STEP);
        expect(emu.state).toBe("peck");
        mode.state.crates.shift();
        run(flock, 0.1);
        expect(emu.targetId).toBe("b");
    });

    test("the boomerang clears everyone, Big Kev included", () => {
        const flock = createQuietFlock(createMode());
        flock.spawn("emu", at(400, 400));
        flock.spawn("kev", at(800, 400));
        flock.scareAll();
        expect(flock.emus.every((emu) => emu.state === "panic")).toBe(true);
    });

    test("waves arrive, bring Big Kev, and stop when time is up", () => {
        const mode = createMode();
        const flock = new EmuFlock(mode);
        let sawKev = false;
        for (let t = 0; t < 180; t += STEP) {
            mode.state.timeLeft = Math.max(0, 180 - t);
            flock.update(STEP);
            sawKev = sawKev || flock.emus.some((emu) => emu.kind === "kev");
            expect(flock.emus.length).toBeLessThanOrEqual(18);
        }
        expect(flock.waves).toBeGreaterThan(8);
        expect(sawKev).toBe(true);
        const { waves } = flock;
        mode.state.timeLeft = 0;
        run(flock, 60);
        expect(flock.waves).toBe(waves);
    });

    test("a loaded emu is slower than an empty-beaked one", () => {
        expect(EMU_SPEED.loaded).toBeLessThan(EMU_SPEED.dash);
    });
});
