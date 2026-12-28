/** What a computer player sees, and who of its army shoots at a building (AI42). */

import { SkirmishMatchAI } from "../SkirmishMatchAI.js";

const TILE = 48;
const { _isInSight, _chooseWreckers } = SkirmishMatchAI.prototype;

test("one tile of a building in sight is enough to know it, and none is not", () => {
    const seen = (tiles) => _isInSight(
        { playerId: "player2", visibilityGrid: { isTileVisible: (id, tx, ty) => id === "player2" && tiles.includes(`${tx},${ty}`) } },
        { x: 20.5 * TILE, y: 20.5 * TILE },
        { footprintWidth: 5 * TILE, footprintHeight: 5 * TILE },
        TILE
    );
    expect(seen(["18,18"])).toBe(true);
    expect(seen(["22,22"])).toBe(true);
    expect(seen(["17,20", "23,20"])).toBe(false);
});

test("all go for the building when few resist, every other one in a hard fight, and the shaken ones never", () => {
    const wave = [1, 2, 3, 4, 5].map((id) => ({ id, x: id * TILE, y: 0, strength: 2, panicking: id === 5 }));
    const target = { id: 90, x: 0, y: 0 };
    const wreckers = (enemies) => {
        const ctrl = { wreckers: new Set() };
        _chooseWreckers.call({ tileMap: { tileSize: TILE } }, ctrl, [...wave, { id: 6, x: 60 * TILE, y: 0, strength: 2 }], target, enemies);
        return [...ctrl.wreckers];
    };
    const enemy = (strength, x = 0) => ({ id: 70, x, y: 0, strength, canAttack: true });
    expect(wreckers([enemy(3)])).toEqual([1, 2, 3, 4]);
    expect(wreckers([enemy(9)])).toEqual([1, 2]);
    expect(wreckers([enemy(9, 60 * TILE)])).toEqual([1, 2, 3, 4]);
});
