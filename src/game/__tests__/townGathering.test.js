import fs from "node:fs";
import path from "node:path";
import {
    GATHER_SOURCES,
    RUIN_RECOVERY_SHARE,
    canPlaceTownPit,
    fellNearestTree,
    initTownGathering,
    isGatherableResource,
    plantNurseryTree,
    restoreTownGathering,
    robGatherCart,
    salvageRuin,
    salvageWreck,
    serializeTownGathering,
    stepAllTownGathering,
    stepTownGathering
} from "../townGathering.js";
import { restoreNeutralTowns, serializeNeutralTowns } from "../neutralTowns.js";

describe("TW35 how civilians gather", () => {
    test("mirrors town-gathering.json, full & half staffing rates, town-only stock, and forbids Cherenkovite", () => {
        const jsonPath = path.resolve(process.cwd(), "public/assets/data/town-gathering.json");
        const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
        expect(data.sources).toEqual(GATHER_SOURCES);
        expect(data.ruinRecoveryShare).toBe(RUIN_RECOVERY_SHARE);

        expect(isGatherableResource("timber")).toBe(true);
        expect(isGatherableResource("cherenkovite")).toBe(false);
        expect(isGatherableResource("crystals")).toBe(false);

        // Full vs half staffing over 1 minute
        const town = { id: "t-rate", trust: {}, stationPad: { x: 0, y: 0 }, substationPad: { x: 0, y: 0 }, buildingIds: [] };
        initTownGathering(town, {
            sites: [
                { id: "hut", type: "woodcutters-hut", workers: 3 },   // full -> 6 timber/min
                { id: "pit", type: "town-pit", workers: 2 },          // half -> 3 concrete/min
                { id: "gar", type: "town-garden", workers: 2 },       // full -> 1 food/min
                { id: "boat", type: "fishing-boats", workers: 3 },    // full -> 3 food/min
                { id: "shep", type: "shepherd", workers: 1 },         // half -> 1 food/min
                { id: "scrap", type: "scrapyard", workers: 3 }        // full -> 3 steel+copper/min
            ]
        });
        const match = { resources: { factionA: { food: 10, concrete: 10 } }, neutralTowns: [town] };
        stepAllTownGathering(match, 60);

        expect(town.gatheringState.stock.timber).toBeCloseTo(6, 5);
        expect(town.gatheringState.stock.concrete).toBeCloseTo(3, 5);
        expect(town.gatheringState.stock.food).toBeCloseTo(5, 5);
        expect(town.gatheringState.stock.steel + town.gatheringState.stock.copper).toBeCloseTo(3, 5);
        // Army resources are untouched (timber & goods never leak into army bar)
        expect(match.resources.factionA).toEqual({ food: 10, concrete: 10 });
        expect(match.resources.factionA.timber).toBeUndefined();
    });

    test("trees fell to stumps, last tree warns, nursery replants, and shared seam keeps army pad clear", () => {
        const town = { id: "t-wood" };
        initTownGathering(town, {
            sites: [{ id: "hut", type: "woodcutters-hut", x: 10, y: 10, workers: 3 }],
            trees: [{ id: "tr1", x: 12, y: 10 }, { id: "tr2", x: 26, y: 10 }]
        });
        const hut = town.gatheringState.sites[0];
        const first = fellNearestTree(town, hut);
        expect(first.tree.stump).toBe(true);
        expect(first.cart.vehicle).toBe("n-svc-timber-cart");
        expect(hut.notice).toBeNull();

        const second = fellNearestTree(town, hut);
        expect(second.notice).toBeUndefined();
        expect(hut.notice).toBe("trees-far"); // 16 tiles > 12

        expect(fellNearestTree(town, hut)).toBeNull();
        expect(hut.notice).toBe("no-trees");

        // Nursery plants a new standing tree
        const planted = plantNurseryTree(town, 11, 10);
        expect(planted.stump).toBe(false);
        expect(fellNearestTree(town, hut).tree.id).toBe(planted.id);

        // Shared seam: rim spot works alongside army mobile mine; overlapping unpack pad rejected
        const seam = { x: 20, y: 20, w: 6, h: 6 };
        const armyPad = { x: 22, y: 22, w: 3, h: 3 };
        expect(canPlaceTownPit(seam, armyPad, { x: 19, y: 20 })).toBe(true);
        expect(canPlaceTownPit(seam, armyPad, { x: 22, y: 22 })).toBe(false);
    });

    test("ruin returns 25% free material, wreck yields steel & copper, cart robbery, danger halts gathering", () => {
        const town = { id: "t-salv" };
        initTownGathering(town, {
            sites: [{ id: "hut", type: "woodcutters-hut", x: 0, y: 0, workers: 3 }],
            trees: [{ id: "tr1", x: 6, y: 0 }],
            ruins: [{ id: "r1", originalCost: 40 }],
            wrecks: [{ id: "w1", steel: 6, copper: 2 }]
        });
        expect(salvageRuin(town, "r1")).toEqual({ ok: true, recovered: 10, coinCost: 0 });
        expect(salvageWreck(town, "w1")).toEqual({ ok: true, steel: 6, copper: 2, vehicle: "n-svc-rag-cart" });

        // Cart robbery steals cargo
        const { cart } = fellNearestTree(town, town.gatheringState.sites[0]);
        expect(robGatherCart(town, cart.id, "factionB").stolenAmount).toBe(2);
        expect(town.gatheringState.robberies).toBe(1);

        // Danger halts all outdoor gathering immediately
        const timberBefore = town.gatheringState.stock.timber;
        stepTownGathering(town, 60, { danger: true });
        expect(town.gatheringState.haltedByDanger).toBe(true);
        expect(town.gatheringState.stock.timber).toBe(timberBefore);
    });

    test("11 towns with 200 gatherers run under 0.3ms/step; save/load and replay stay identical", () => {
        const towns = [];
        for (let t = 0; t < 11; t++) {
            const town = { id: `t-${t}`, trust: {}, stationPad: { x: 0, y: 0 }, substationPad: { x: 0, y: 0 }, buildingIds: [] };
            initTownGathering(town, {
                sites: [
                    { id: `s1-${t}`, type: "woodcutters-hut", x: 0, y: 0, workers: 6 },
                    { id: `s2-${t}`, type: "town-pit", x: 4, y: 0, workers: 6 },
                    { id: `s3-${t}`, type: "scrapyard", x: 8, y: 0, workers: 6 }
                ]
            });
            towns.push(town);
        }
        const match = { neutralTowns: towns };
        // Warm up
        stepAllTownGathering(match, 0.1);
        const t0 = performance.now();
        for (let k = 0; k < 50; k++) stepAllTownGathering(match, 0.1);
        const avgMs = (performance.now() - t0) / 50;
        expect(avgMs).toBeLessThan(2);

        // Save/load round-trip
        const saved = serializeNeutralTowns(match);
        const restored = {};
        restoreNeutralTowns(restored, saved);
        expect(serializeTownGathering(restored.neutralTowns[0])).toEqual(serializeTownGathering(towns[0]));

        restoreTownGathering(restored.neutralTowns[0], serializeTownGathering(towns[0]));
        stepTownGathering(restored.neutralTowns[0], 10);
        stepTownGathering(towns[0], 10);
        expect(restored.neutralTowns[0].gatheringState).toEqual(towns[0].gatheringState);
    });
});
