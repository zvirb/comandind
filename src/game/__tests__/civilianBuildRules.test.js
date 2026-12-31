/** @jest-environment node */
import { TileMap } from "../../map/TileMap.js";
import {
    CIVILIAN_REASONS,
    evaluateCivilianBuildingPlacement,
    resolveCivilianBuildingSpec
} from "../civilianBuildRules.js";

const own = (tx, ty, w = 2, h = 2) => ({ tx, ty, width: w, height: h });

describe("civilian build rules", () => {
    test("refuses without a spawn point or own building", () => {
        const r = evaluateCivilianBuildingPlacement({ tx: 10, ty: 10 });
        expect(r.valid).toBe(false);
        expect(r.reason).toBe(CIVILIAN_REASONS.NO_SPAWN_POINT);
    });

    test("first building is confined to the spawn radius", () => {
        const spawnPoint = { x: 20, y: 20 };
        expect(evaluateCivilianBuildingPlacement({ tx: 24, ty: 20, spawnPoint }).valid).toBe(true);
        const far = evaluateCivilianBuildingPlacement({ tx: 40, ty: 40, spawnPoint });
        expect(far.valid).toBe(false);
        expect(far.reason).toBe("too-far-from-base");
    });

    test("later buildings chain from own buildings only", () => {
        const friendly = [own(20, 20)];
        expect(evaluateCivilianBuildingPlacement({ tx: 27, ty: 20, friendlyBuildings: friendly }).valid).toBe(true);
        expect(evaluateCivilianBuildingPlacement({ tx: 32, ty: 20, friendlyBuildings: friendly }).valid).toBe(false);
        // A neutral town nearby grants no radius
        const neutral = [{ ...own(40, 40), owner: "neutral" }];
        expect(evaluateCivilianBuildingPlacement({
            tx: 38, ty: 40, friendlyBuildings: friendly, otherBuildings: neutral
        }).valid).toBe(false);
    });

    test("refuses overlap, rival keep-out and army ground", () => {
        const friendly = [own(20, 20)];
        expect(evaluateCivilianBuildingPlacement({ tx: 21, ty: 21, friendlyBuildings: friendly }).reason).toBe("occupied-building");
        const rival = [{ ...own(26, 20), owner: "player2" }];
        expect(evaluateCivilianBuildingPlacement({
            tx: 23, ty: 20, friendlyBuildings: friendly, otherBuildings: rival
        }).reason).toBe(CIVILIAN_REASONS.TOO_CLOSE_TO_OTHER_PLAYER);
        expect(evaluateCivilianBuildingPlacement({
            tx: 23, ty: 20, friendlyBuildings: friendly, armyGrounds: [{ x: 25, y: 21, radius: 6 }]
        }).reason).toBe(CIVILIAN_REASONS.TOO_CLOSE_TO_OTHER_PLAYER);
    });

    test("checks terrain on a compact 64x64 map", () => {
        const tileMap = new TileMap({ width: 64, height: 64 });
        const spawnPoint = { x: 20, y: 20 };
        expect(evaluateCivilianBuildingPlacement({ tileMap, tx: 22, ty: 20, spawnPoint }).valid).toBe(true);
        expect(evaluateCivilianBuildingPlacement({ tileMap, tx: 62, ty: 62, width: 4, height: 4, spawnPoint }).valid).toBe(false);
    });

    test("resolves role names and catalog ids", () => {
        expect(resolveCivilianBuildingSpec("house").role).toBe("home");
        expect(resolveCivilianBuildingSpec("n-1950-chalet").spriteId).toBe("n-1950-chalet");
    });
});
