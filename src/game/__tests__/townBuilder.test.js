import fs from "node:fs";
import path from "node:path";
import { checkTown } from "../../mapgen/townRules.js";
import {
    MAX_FOUNDED_VILLAGES,
    MAX_SITES_ON_MAP,
    chooseNextBuildingNeed,
    findValidBuildSite,
    initTownBuilder,
    restoreTownBuilder,
    serializeTownBuilder,
    stepAllTownBuilders,
    stepTownBuilder,
    tryFoundRefugeeVillage,
    wouldCloseThreeTileWay
} from "../townBuilder.js";
import { restoreNeutralTowns, serializeNeutralTowns } from "../neutralTowns.js";

const townRules = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/town-rules.json"), "utf8")
);

function makeSeedVillage(seed = 1) {
    const ox = 50 + seed * 4;
    const oy = 50;
    const town = {
        id: `town-${seed}`,
        x: ox,
        y: oy,
        squarePos: { x: ox, y: oy },
        size: "village",
        food: 80,
        lit: true,
        trust: {},
        stationPad: { x: ox, y: oy },
        substationPad: { x: ox + 2, y: oy },
        streets: { mainRoadWidthTiles: 3, sideStreetWidthTiles: 2 },
        buildingIds: [],
        layout: {
            buildings: [
                { id: `h1-${seed}`, role: "home", category: "homes", x: ox - 5, y: oy - 4, w: 2, h: 2, health: 100 },
                { id: `h2-${seed}`, role: "home", category: "homes", x: ox + 3, y: oy - 4, w: 2, h: 2, health: 100 },
                { id: `h3-${seed}`, role: "home", category: "homes", x: ox - 5, y: oy + 3, w: 2, h: 2, health: 100 },
                { id: `h4-${seed}`, role: "home", category: "homes", x: ox + 3, y: oy + 3, w: 2, h: 2, health: 100 },
                { id: `h5-${seed}`, role: "home", category: "homes", x: ox - 8, y: oy - 4, w: 2, h: 2, health: 100 },
                { id: `h6-${seed}`, role: "home", category: "homes", x: ox + 6, y: oy - 4, w: 2, h: 2, health: 100 },
                { id: `hall-${seed}`, role: "town-hall", category: "publicAndFaith", x: ox, y: oy - 1, w: 2, h: 2, health: 100 },
                { id: `faith-${seed}`, role: "faith", category: "publicAndFaith", x: ox - 2, y: oy + 1, w: 2, h: 2, health: 100 },
                { id: `well-${seed}`, role: "well", category: "publicAndFaith", x: ox + 1, y: oy + 2, w: 2, h: 2, health: 100 },
                { id: `shop-${seed}`, role: "shop", category: "shopsAndInns", x: ox - 2, y: oy - 3, w: 2, h: 2, health: 100 },
                { id: `farm-${seed}`, role: "farm", category: "workFarmsAndStores", x: ox + 6, y: oy + 3, w: 2, h: 2, health: 100 }
            ]
        }
    };
    initTownBuilder(town, { sizeTier: "village" });
    return town;
}

describe("TW19 towns build new buildings", () => {
    test("chooseNextBuildingNeed picks the right building for every need (ruins first)", () => {
        const t = makeSeedVillage(1);
        t.builderState.ruins.push({ id: "r1", role: "bakery", x: 54, y: 50 });
        expect(chooseNextBuildingNeed(t).role).toBe("bakery");

        t.builderState.ruins = [];
        expect(chooseNextBuildingNeed(t, { homeless: 5, stock: { concrete: 50, coin: 50 } }).role).toBe("home");
        expect(chooseNextBuildingNeed(t, { homeless: 5, stock: { concrete: 4, coin: 4 } }).role).toBe("tent");

        t.food = 10;
        expect(["farm", "bakery"]).toContain(chooseNextBuildingNeed(t).role);
        t.food = 80;

        t.layout.buildings = t.layout.buildings.filter((b) => b.role !== "well");
        expect(chooseNextBuildingNeed(t).role).toBe("well");

        t.layout.buildings.push({ id: "w", role: "well", category: "publicAndFaith", x: 55, y: 52, w: 2, h: 2, health: 100 });
        t.lit = false;
        expect(chooseNextBuildingNeed(t).role).toBe("town-power-plant");
        t.lit = true;

        expect(chooseNextBuildingNeed(t, { sick: 3 }).role).toBe("clinic");
        expect(chooseNextBuildingNeed(t, { fireRisk: true }).role).toBe("fire-station");
        expect(chooseNextBuildingNeed(t, { crimeRisk: true }).role).toBe("police-station");
    });

    test("layout rules (checkTown) hold after 20 new buildings across 5 seeds", () => {
        for (let seed = 1; seed <= 5; seed++) {
            const town = makeSeedVillage(seed);
            const stock = { concrete: 5000, coin: 5000 };
            for (let k = 0; k < 20; k++) {
                const start = stepTownBuilder(town, 1, { stock });
                expect(start.status).toBe("started");
                const finish = stepTownBuilder(town, 400, { stock });
                expect(finish.status).toBe("completed");
            }
            expect(town.layout.buildings.length).toBe(31);
            expect(town.size).toBe("big-town");
            const check = checkTown({
                size: town.size,
                squarePos: town.squarePos,
                streets: town.streets,
                buildings: town.layout.buildings
            }, townRules);
            expect(check.missing).toEqual([]);
            expect(check.tooMuch).toEqual([]);
            expect(check.placementViolations).toEqual([]);
        }
    });

    test("exclusions: 12-tile base buffer, seams/seeps/crystals/main roads, 3-tile way, player priority, site caps", () => {
        const town = makeSeedVillage(2);
        expect(findValidBuildSite(town, "home", { playerBases: [{ x: 58, y: 50 }] }, { x: 58, y: 50 })).not.toEqual({ x: 58, y: 50, w: 2, h: 2 });

        // Seam blocks normal building, allowed for town-mine
        const seamCtx = { seams: [{ x: 70, y: 56, w: 2, h: 2 }] };
        expect(findValidBuildSite(town, "home", seamCtx, { x: 70, y: 56 })).not.toEqual({ x: 70, y: 56, w: 2, h: 2 });
        expect(findValidBuildSite(town, "town-mine", seamCtx, { x: 70, y: 56 })).toEqual({ x: 70, y: 56, w: 2, h: 2 });

        // Closed 3-tile corridor rejected
        expect(wouldCloseThreeTileWay(60, 60, 2, { corridors: [{ x: 59, y: 59, w: 3, h: 3 }] })).toBe(true);

        // Player site takes priority within 4 tiles
        const psCtx = { playerSites: [{ x: 70, y: 56 }] };
        expect(findValidBuildSite(town, "home", psCtx, { x: 70, y: 56 })).not.toEqual({ x: 70, y: 56, w: 2, h: 2 });

        // Max 3 active sites on map across 5 towns
        const match = {
            neutralTowns: [1, 2, 3, 4, 5].map((i) => makeSeedVillage(i * 10))
        };
        stepAllTownBuilders(match, 1, { stock: { concrete: 500, coin: 500 } });
        const activeCount = match.neutralTowns.filter((t) => t.builderState.activeSite).length;
        expect(activeCount).toBe(MAX_SITES_ON_MAP);
    });

    test("lifecycle (cart->scaffolding->hammering), pause in danger/no-materials, refugee village cap, save/load", () => {
        const town = makeSeedVillage(3);
        const stock = { concrete: 50, coin: 50 };
        const started = stepTownBuilder(town, 1, { stock });
        expect(started.status).toBe("started");
        expect(town.builderState.activeSite.phase).toBe("cart-delivering");

        // Danger pauses site cleanly
        const paused = stepTownBuilder(town, 30, { stock, danger: true });
        expect(paused.status).toBe("paused");
        expect(paused.reason).toBe("danger");

        // Resume through scaffolding -> hammering -> complete
        stepTownBuilder(town, 30, { stock });
        expect(town.builderState.activeSite.phase).toBe("scaffolding");
        stepTownBuilder(town, 30, { stock });
        expect(town.builderState.activeSite.phase).toBe("hammering");

        // Save/load mid-build
        const match = { neutralTowns: [town] };
        const saved = serializeNeutralTowns(match);
        const restored = {};
        restoreNeutralTowns(restored, saved);
        expect(serializeTownBuilder(restored.neutralTowns[0])).toEqual(serializeTownBuilder(town));

        restoreTownBuilder(restored.neutralTowns[0], serializeTownBuilder(town));
        const done = stepTownBuilder(restored.neutralTowns[0], 40, { stock });
        expect(done.status).toBe("completed");

        // Refugee villages capped at 2
        const rMatch = { neutralTowns: [] };
        expect(tryFoundRefugeeVillage(rMatch, { x: 40, y: 40 }).founded).toBe(true);
        expect(tryFoundRefugeeVillage(rMatch, { x: 80, y: 40 }).founded).toBe(true);
        expect(tryFoundRefugeeVillage(rMatch, { x: 120, y: 40 }).founded).toBe(false);
        expect(rMatch.foundedVillagesCount).toBe(MAX_FOUNDED_VILLAGES);
    });
});
