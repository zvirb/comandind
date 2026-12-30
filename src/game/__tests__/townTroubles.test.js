import fs from "node:fs";
import path from "node:path";
import {
    TOWN_TROUBLES_DATA,
    attemptResolveTrouble,
    deserializeTownTroubles,
    evaluateAiTroubleHelp,
    initTownTroublesState,
    serializeTownTroubles,
    spawnTownTrouble,
    stepTownTroubles
} from "../townTroubles.js";

const troublesJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/town-troubles.json"), "utf8")
);

describe("TW09 town troubles", () => {
    test("TOWN_TROUBLES_DATA mirrors public/assets/data/town-troubles.json exactly", () => {
        const { _note, ...rest } = troublesJson;
        expect(_note).toBeTruthy();
        expect(TOWN_TROUBLES_DATA).toEqual(rest);
        expect(TOWN_TROUBLES_DATA.troubles).toHaveLength(14);
    });

    test("every trouble can be solved, ignored harmlessly, and scooped by a rival side", () => {
        for (const def of TOWN_TROUBLES_DATA.troubles) {
            const st = initTownTroublesState({ players: ["a", "b"], seed: 10 });
            const sp = spawnTownTrouble(st, { playerId: "a", troubleId: def.id, ignoreCooldown: true });
            expect(sp.ok).toBe(true);
            expect(sp.trouble.hintSentence.length).toBeGreaterThan(10);

            // Wrong unit rejected
            expect(attemptResolveTrouble(st, sp.trouble.uid, "a", ["balloon"]).ok).toBe(false);

            // Rival side b solves first and gets the reward
            const solved = attemptResolveTrouble(st, sp.trouble.uid, "b", def.acceptedUnits);
            expect(solved.ok).toBe(true);
            expect(solved.solvedBySide).toBe("b");
            expect(st.trustBySide.b).toBe(def.trustReward);

            // Ignoring another copy expires with zero penalty
            const sp2 = spawnTownTrouble(st, { playerId: "a", troubleId: def.id, ignoreCooldown: true });
            expect(sp2.ok).toBe(true);
            const exp = stepTownTroubles(st, def.timeLimitSec);
            expect(exp.expired).toHaveLength(1);
            expect(exp.expired[0].ignorePenalty).toBe(0);
            if (def.id === "unexploded-shell") {
                expect(exp.expired[0].fallbackAction).toBe("town-fenced-off");
            }
        }
    });

    test("enforces max 1 active, 10m cooldown, base-under-attack suppression, equal offers on 5 seeds, AI help and saves", () => {
        for (const seed of [1, 2, 3, 4, 5]) {
            const st = initTownTroublesState({ players: ["a", "b"], seed });
            expect(spawnTownTrouble(st, { playerId: "a", baseUnderAttack: true }).ok).toBe(false);

            const tA = spawnTownTrouble(st, { playerId: "a" });
            const tB = spawnTownTrouble(st, { playerId: "b" });
            expect(tA.ok).toBe(true);
            expect(tB.ok).toBe(true);
            expect(spawnTownTrouble(st, { playerId: "a", ignoreCooldown: true }).ok).toBe(false);
            expect(st.offersByPlayer.a).toBe(st.offersByPlayer.b);

            // AI helps when matching unit is near
            const restored = deserializeTownTroubles(serializeTownTroubles(st));
            expect(restored).toEqual(st);

            const aiHelped = evaluateAiTroubleHelp(
                restored,
                "b",
                restored.activeTroubles[0].acceptedUnits.map((type) => ({ type, x: 21, y: 20 }))
            );
            expect(aiHelped.length).toBeGreaterThanOrEqual(1);
        }
    });
});
