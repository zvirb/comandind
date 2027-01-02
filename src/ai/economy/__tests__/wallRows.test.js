/** Walls of computer players stand in rows that close something off (AI62). */

import { MIN_ROW_TILES, planWallRow } from "../wallRows.js";

/** A map in letters: `.` free, `G` gun, `B` another building, `~` rock or water, `w` a way that vehicles use. */
function read(lines) {
    const at = (tx, ty) => lines[ty]?.[tx] ?? "~";
    const guns = [];
    lines.forEach((line, ty) => [...line].forEach((letter, tx) => {
        if (letter === "G") guns.push({ tx, ty, width: 1, height: 1 });
    }));
    return {
        guns,
        ground: {
            canStand: (tx, ty) => at(tx, ty) === ".",
            isWay: (tx, ty) => at(tx, ty) === "w",
            isClosed: (tx, ty, nx, ny) => "GB~".includes(at(nx, ny))
        }
    };
}
const plan = (lines, options = {}) => planWallRow({ ...read(lines), dir: { x: 0, y: -1 }, home: { tx: 5, ty: 9 }, ...options });
const draw = (lines, row) => lines.map((line, ty) => [...line].map((letter, tx) => (row?.some((tile) => tile.tx === tx && tile.ty === ty) ? "#" : letter)).join(""));
const joins = (row) => row.every((tile, i) => i === 0 || Math.abs(tile.tx - row[i - 1].tx) + Math.abs(tile.ty - row[i - 1].ty) === 1);

test("a row stands in front of the gun, from rock to rock", () => {
    const lines = [
        "~~......~~",
        "~~......~~",
        "~~......~~",
        "~~......~~",
        "~~..G...~~",
        "~~......~~"
    ];
    const row = plan(lines);
    expect(draw(lines, row)[2]).toBe("~~######~~");
    expect(row).toHaveLength(6);
    expect(joins(row)).toBe(true);
});

test("on open ground both ends turn back to the gun", () => {
    const open = Array.from({ length: 12 }, (_, y) => (y === 7 ? "......G......" : "............."));
    const row = plan(open, { home: { tx: 6, ty: 11 } });
    expect(row.length).toBeGreaterThanOrEqual(MIN_ROW_TILES);
    expect(joins(row)).toBe(true);
    expect(row.every(({ ty }) => ty <= 7)).toBe(true);
    expect(row.some(({ tx, ty }) => ty === 7 && Math.abs(tx - 6) === 1)).toBe(true);
});

test("the way of the trucks stays open, and the row ends beside it", () => {
    const lines = [
        "~~....wwwww...",
        "~~....wwwww...",
        "~~....wwwww...",
        "~~..G.wwwww...",
        "~~....wwwww..."
    ];
    const row = plan(lines);
    expect(row.every(({ tx }) => tx < 6)).toBe(true);
    expect(row.length).toBeGreaterThanOrEqual(MIN_ROW_TILES);
    expect(draw(lines, row).some((line) => line.startsWith("~~####w"))).toBe(true);
});

test("no row at all where none makes sense: too narrow, no guns, or a gun behind the headquarters", () => {
    expect(plan(["~~..~~", "~~..~~", "~~.G~~"])).toBeNull();
    expect(plan(["......", "......"])).toBeNull();
    expect(plan(["..........", "..........", "....G....."], { home: { tx: 5, ty: 0 }, dir: { x: 0, y: -1 } })).toBeNull();
});

test("the base pays for no more pieces than it may still have", () => {
    const lines = ["~........~", "~........~", "~...G....~"];
    const row = plan(lines, { room: 5 });
    expect(row === null || row.length <= 5).toBe(true);
});

test("no row stands behind one of the guns: it goes in front of the foremost", () => {
    const lines = ["~......~", "~......~", "~......~", "~...G..~", "~......~", "~......~", "~..G...~", "~......~"];
    expect(plan(lines).every(({ ty }) => ty < 3)).toBe(true);
});

test("a gun beside the way out gets its row next to the way", () => {
    const lines = ["~....wwwww....", "~....wwwww....", "~....wwwww....", "~....wGwww....", "~....wwwww...."];
    const row = plan(lines, { home: { tx: 6, ty: 9 } });
    expect(row).toHaveLength(MIN_ROW_TILES);
    expect(row.every(({ tx }) => tx < 5)).toBe(true);
});
