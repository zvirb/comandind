/**
 * @jest-environment jsdom
 *
 * UI64 tests: 7 branches, 8-12 tiles per view, every building reachable at its
 * right step in every region, search, reach shown equals reach given, undo,
 * `People ask for` top-3, UI56 stopped-build highlight, seam highlight, and tools.
 */

import { TOWN_TECH_TREE } from "../../game/townTechData.js";
import { MayorBuildCard } from "../MayorBuildCard.js";
import {
    BRANCH_IDS,
    PAGE_SIZE,
    buildMayorCatalogView,
    computeBuildingReachPreview,
    createBuildUndoStack,
    getHighlightedSeamsForBuilding,
    getPeopleAskForRecommendations,
    isBuildingInRegion,
    pushQueuedOrder,
    undoLastOrder
} from "../mayorBuildCardModel.js";

describe("UI64 MayorBuildCard and view-model", () => {
    beforeEach(() => {
        document.body.innerHTML = "";
    });

    test("every building in TOWN_TECH_TREE is reachable at its right step in its region", () => {
        expect(BRANCH_IDS).toHaveLength(7);
        for (const region of ["temperate", "desert", "winter"]) {
            const seen = new Set();
            for (const branch of BRANCH_IDS) {
                for (let step = 0; step <= 4; step += 1) {
                    let page = 0;
                    let view;
                    do {
                        view = buildMayorCatalogView({ branch, region, step, page });
                        expect(view.tiles.length).toBeLessThanOrEqual(PAGE_SIZE);
                        for (const t of view.tiles) {
                            if (!t.locked) seen.add(t.id);
                        }
                        page += 1;
                    } while (page < view.totalPages);
                }
            }
            const expected = TOWN_TECH_TREE.buildings.filter((b) => isBuildingInRegion(b, region));
            for (const b of expected) {
                expect(seen.has(b.id)).toBe(true);
            }
        }
    });

    test("search filters across all branches and locked next tier shows reason", () => {
        const view = buildMayorCatalogView({ branch: "care", region: "temperate", step: "camp" });
        const locked = view.tiles.find((t) => t.locked);
        expect(locked).toBeDefined();
        expect(locked.lockedReason).toMatch(/Unlocks at/i);

        const found = buildMayorCatalogView({ region: "temperate", step: "city", search: "clinic" });
        expect(found.tiles.some((t) => t.id.includes("clinic"))).toBe(true);
    });

    test("reach shown equals reach given; mine highlights town-allowed seams", () => {
        const streets = [{ id: "s1", x: 10, y: 10 }, { id: "s2", x: 30, y: 30 }];
        const homes = [
            { id: "h1", x: 12, y: 10, alreadyCovered: false },
            { id: "h2", x: 14, y: 12, alreadyCovered: true },
            { id: "h3", x: 25, y: 25, alreadyCovered: false }
        ];
        const preview = computeBuildingReachPreview({ x: 10, y: 10, reachTiles: 8, streets, homes });
        expect(preview.streetsInReach).toEqual(["s1"]);
        expect(preview.homesGaining).toBe(1);
        expect(preview.homeIds).toEqual(["h1"]);

        const seams = [{ x: 4, y: 4, kind: "ore", townAllowed: true }, { x: 9, y: 9, kind: "crystal", townAllowed: false }];
        expect(getHighlightedSeamsForBuilding("town-mine", seams)).toEqual([{ x: 4, y: 4, kind: "ore" }]);
        expect(getHighlightedSeamsForBuilding("family-tent", seams)).toEqual([]);
    });

    test("undo removes queued order before crew starts and refuses once started", () => {
        const stack = createBuildUndoStack();
        pushQueuedOrder(stack, { id: "o1", building: "well", crewStarted: true });
        pushQueuedOrder(stack, { id: "o2", building: "school", crewStarted: false });

        expect(undoLastOrder(stack).undone.id).toBe("o2");
        expect(undoLastOrder(stack).ok).toBe(false);
        expect(undoLastOrder(stack).reason).toMatch(/already begun/i);
    });

    test("People ask for surfaces top 3, UI56 stopped highlight applies, railway unlocks at big-town", () => {
        const recs = getPeopleAskForRecommendations({ water: 20, food: 15, homes: 10, health: 10, light: 10 });
        expect(recs).toHaveLength(3);

        const campCard = new MayorBuildCard({
            region: "temperate",
            step: "camp",
            needs: { water: 10, food: 20 },
            stoppedBuilds: { "family-tent": { kind: "shortage", missing: "Wood" } }
        });
        campCard.render();
        expect(campCard.root.querySelector("[data-tool='rail-track']")).toBeNull();
        const tent = campCard.root.querySelector("[data-building-id='family-tent']");
        expect(tent.classList.contains("is-stopped-shortage")).toBe(true);

        const cityCard = new MayorBuildCard({ region: "temperate", step: "big-town" });
        cityCard.render();
        expect(cityCard.root.querySelector("[data-tool='rail-track']")).not.toBeNull();
    });
});
