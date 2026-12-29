import fs from "node:fs";
import path from "node:path";
import {
    GENEVA_CONTRACT_DEFAULTS,
    formatContractPanelStatus,
    initGenevaContract,
    setGenevaTownPower,
    stepGenevaPowerContracts
} from "../powerContracts.js";
import { restoreNeutralTowns, serializeNeutralTowns } from "../../../game/neutralTowns.js";

function makeMatch(winTowns = false) {
    const town = {
        id: "town-1",
        trust: { factionC: 50, factionA: 50 },
        stationPad: { x: 0, y: 0 },
        substationPad: { x: 2, y: 0 },
        buildingIds: []
    };
    initGenevaContract(town);
    return {
        winTowns,
        resources: { factionC: { food: 0, copper: 0 } },
        neutralTowns: [town]
    };
}

describe("EC24 Geneva power contracts", () => {
    test("rules.json matches defaults; free period charges 0, raises trust, shows countdown, then bills food & copper", () => {
        const rules = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/rules.json"), "utf8"));
        expect(rules.genevaPowerContract).toEqual(GENEVA_CONTRACT_DEFAULTS);

        const match = makeMatch(false);
        const town = match.neutralTowns[0];
        const feed = { "town-1": { providerSide: "factionC", cleanPowerDelivered: true, lineIntact: true } };

        stepGenevaPowerContracts(match, 90, { powerFeeds: feed });
        expect(match.resources.factionC.food).toBe(0);
        expect(match.resources.factionC.copper).toBe(0);
        expect(town.trust.factionC).toBeGreaterThan(50);
        expect(formatContractPanelStatus(town).label).toBe("Light free for 1m 30s");
        expect(town.powerContract.streetLightsPowered).toBe(true);

        // Finish free period + bill for 60s
        stepGenevaPowerContracts(match, 150, { powerFeeds: feed });
        expect(town.powerContract.billingActive).toBe(true);
        expect(match.resources.factionC.food).toBe(3);
        expect(match.resources.factionC.copper).toBe(2);
    });

    test("switching off stops billing, drops Geneva trust, darkens street lights, and lets rivals win trust", () => {
        const match = makeMatch(true);
        const town = match.neutralTowns[0];
        town.powerContract.freeRemainingSec = 0;

        setGenevaTownPower(town, false);
        expect(town.powerContract.switchedOff).toBe(true);
        expect(town.powerContract.streetLightsPowered).toBe(false);
        expect(town.trust.factionC).toBe(50 - GENEVA_CONTRACT_DEFAULTS.cutoffTrustPenalty);

        const rivalFeed = { "town-1": { providerSide: "factionA", cleanPowerDelivered: true, lineIntact: true } };
        stepGenevaPowerContracts(match, 60, { powerFeeds: rivalFeed });
        expect(match.resources.factionC.food).toBe(0);
        expect(town.trust.factionA).toBeGreaterThan(50);

        setGenevaTownPower(town, true);
        expect(town.powerContract.switchedOff).toBe(false);
    });

    test("dirty power never counts and cut line stops billing immediately", () => {
        const match = makeMatch(false);
        const town = match.neutralTowns[0];
        town.powerContract.freeRemainingSec = 0;

        stepGenevaPowerContracts(match, 60, {
            powerFeeds: { "town-1": { providerSide: "factionC", cleanPowerDelivered: false, lineIntact: true } }
        });
        expect(match.resources.factionC.food).toBe(0);
        expect(town.powerContract.delivering).toBe(false);

        stepGenevaPowerContracts(match, 60, {
            powerFeeds: { "town-1": { providerSide: "factionC", cleanPowerDelivered: true, lineIntact: false } }
        });
        expect(match.resources.factionC.copper).toBe(0);
        expect(formatContractPanelStatus(town).state).toBe("no-power");
    });

    test("save/load round-trip preserves powerContract identically and replays deterministically", () => {
        const m1 = makeMatch(true);
        const m2 = makeMatch(true);
        const feed = { "town-1": { providerSide: "factionC", cleanPowerDelivered: true, lineIntact: true } };

        stepGenevaPowerContracts(m1, 200, { powerFeeds: feed });
        stepGenevaPowerContracts(m2, 200, { powerFeeds: feed });

        const saved = serializeNeutralTowns(m1);
        const restored = { resources: JSON.parse(JSON.stringify(m1.resources)) };
        restoreNeutralTowns(restored, saved);
        expect(restored.neutralTowns[0].powerContract).toEqual(m1.neutralTowns[0].powerContract);

        stepGenevaPowerContracts(restored, 60, { powerFeeds: feed });
        stepGenevaPowerContracts(m2, 60, { powerFeeds: feed });
        expect(restored.neutralTowns[0].powerContract).toEqual(m2.neutralTowns[0].powerContract);
    });
});
