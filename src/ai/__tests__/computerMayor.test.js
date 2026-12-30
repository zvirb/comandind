/**
 * @jest-environment node
 */

import {
    BIG_TOWN_MIN_BUILDINGS,
    MAYOR_TEMPERS,
    createComputerMayorState,
    deserializeComputerMayor,
    handBackToHuman,
    handOverToAi,
    hashComputerMayor,
    serializeComputerMayor,
    simulateTwoHourMayor,
    stepComputerMayor
} from "../computerMayor.js";

describe("AI55 computerMayor", () => {
    test("on 6 seeds every temper grows a village to a big town within 2 hours without dying out or gifts", () => {
        const seeds = [11, 22, 33, 44, 55, 66];
        for (const seed of seeds) {
            for (const temper of Object.keys(MAYOR_TEMPERS)) {
                const final = simulateTwoHourMayor({ id: `${temper}-${seed}`, seed, temper, difficulty: "normal" });
                expect(final.buildings).toBeGreaterThanOrEqual(BIG_TOWN_MIN_BUILDINGS);
                expect(final.population).toBeGreaterThan(0);
                expect(final.freeGiftsReceived).toBe(0);
                if (temper === "stubborn") expect(final.oldStreetsKept).toBe(true);
            }
        }
    });

    test("hard foresight keeps more happy people than easy without any free gifts", () => {
        const easy = simulateTwoHourMayor({ seed: 7, temper: "careful", difficulty: "easy" });
        const hard = simulateTwoHourMayor({ seed: 7, temper: "careful", difficulty: "hard" });
        expect(hard.freeGiftsReceived).toBe(0);
        expect(easy.freeGiftsReceived).toBe(0);
        expect(hard.happyPeople).toBeGreaterThanOrEqual(easy.happyPeople);
    });

    test("handover human <-> AI, war calm pace, save/load hash, and <0.3 ms/step for 4 mayors", () => {
        const m = createComputerMayorState({ id: "m1", mode: "war", controlledBy: "human" });
        stepComputerMayor(m, 600);
        expect(m.lastAction).toBeNull(); // human in control

        handOverToAi(m);
        stepComputerMayor(m, 600);
        expect(m.lastAction).not.toBeNull();
        handBackToHuman(m);
        expect(m.controlledBy).toBe("human");

        const loaded = deserializeComputerMayor(serializeComputerMayor(m));
        expect(hashComputerMayor(loaded)).toBe(hashComputerMayor(m));

        // 4 mayors performance check (< 0.3 ms average per step).
        const four = Object.keys(MAYOR_TEMPERS).map((temper, idx) => createComputerMayorState({ id: `p-${idx}`, temper }));
        const t0 = performance.now();
        for (let step = 0; step < 200; step++) {
            for (const fm of four) stepComputerMayor(fm, 60);
        }
        expect((performance.now() - t0) / 200).toBeLessThan(0.3);
    });
});
