/** @jest-environment node */
import fs from "fs";
import path from "path";
import {
    LIVING_IDS,
    TOWN_LIVINGS_DATA,
    changeTownLiving,
    chooseTownLiving,
    createTownLivingsState,
    ensureStartLivings,
    foundSecondTown,
    restoreTownLivings,
    serializeTownLivings,
    shareBetweenTowns,
    simulateLiving2HourOutput,
    tickTownLivings
} from "../townLivings.js";

const livingsJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/town-livings.json"), "utf8")
);

describe("TW41 what a town is known for, and towns that help each other", () => {
    test("data JSON mirrors TOWN_LIVINGS_DATA and all 7 livings are balanced within 15% after 2 hours", () => {
        expect(livingsJson).toEqual(TOWN_LIVINGS_DATA);
        expect(LIVING_IDS).toHaveLength(7);

        const outputs = LIVING_IDS.map((id) => simulateLiving2HourOutput(id));
        const minOut = Math.min(...outputs);
        const maxOut = Math.max(...outputs);
        expect((maxOut - minOut) / minOut).toBeLessThanOrEqual(0.15);
    });

    test("picking and changing living enforces map need, +25% bonus, 1h cooldown, transition, and cost", () => {
        const s = createTownLivingsState();
        const picked = chooseTownLiving(s, "town-1", "farms");
        expect(picked.ok).toBe(true);
        expect(picked.bonusMult).toBe(1.25);
        expect(picked.landmark).toBe("grand-granary");

        // Missing map feature refused
        expect(chooseTownLiving(s, "town-1", "holidays").ok).toBe(false);

        // Cannot change again within 1 hour
        expect(changeTownLiving(s, "town-1", "harbour").ok).toBe(false);

        // After 1 hour -> slow transition (180s) for 120 coin
        tickTownLivings(s, 3600);
        const ch = changeTownLiving(s, "town-1", "harbour");
        expect(ch.ok).toBe(true);
        expect(s.towns[0].coin).toBe(130);
        tickTownLivings(s, 180);
        expect(s.towns[0].living).toBe("harbour");
    });

    test("founds a second town at >= 25 tiles with 10 settlers, shares plans & spare goods, blocks cut road", () => {
        const s = createTownLivingsState();
        s.towns[0].step = "big-town";

        expect(foundSecondTown(s, { fromTownId: "town-1", x: 30, y: 20, settlers: 10 }).ok).toBe(false);
        expect(foundSecondTown(s, { fromTownId: "town-1", x: 60, y: 20, settlers: 5 }).ok).toBe(false);

        const founded = foundSecondTown(s, { fromTownId: "town-1", x: 60, y: 20, settlers: 10 });
        expect(founded.ok).toBe(true);
        expect(founded.cartSprite).toBe("n-build-settler-cart");
        expect(founded.town.plans).toEqual(s.towns[0].plans);

        // Cut road blocks delivery
        expect(shareBetweenTowns(s, { fromId: "town-1", toId: founded.town.id, resource: "food", amount: 15, routeConnected: false }).ok).toBe(false);

        // Connected road delivers spare food
        const ok = shareBetweenTowns(s, { fromId: "town-1", toId: founded.town.id, resource: "food", amount: 15, mode: "road", routeConnected: true });
        expect(ok.ok).toBe(true);
        expect(ok.shipment.amount).toBe(15);
    });

    test("every civilian start gets at least 3 livings on 5 seeds, and save/load matches identically", () => {
        for (let seed = 1; seed <= 5; seed += 1) {
            expect(ensureStartLivings(seed, ["green-land"]).length).toBeGreaterThanOrEqual(3);
        }
        const s = createTownLivingsState();
        chooseTownLiving(s, "town-1", "mine");
        expect(restoreTownLivings(serializeTownLivings(s))).toEqual(s);
    });
});
