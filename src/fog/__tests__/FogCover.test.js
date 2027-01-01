/** FW02: black where nobody has been, grey where nobody looks now, clear in sight, with round edges that fade (Q41). */

jest.mock("pixi.js", () => {
    class Container {
        constructor() { this.children = []; this.visible = true; }
        addChild(child) { child.parent = this; this.children.push(child); return child; }
        removeChild(child) { this.children = this.children.filter((other) => other !== child); }
        destroy() { this.destroyed = true; }
    }
    class Sprite {
        constructor({ texture }) {
            this.texture = texture;
            this.position = { set: (x, y) => Object.assign(this, { x, y }) };
        }
        setSize(width, height) { Object.assign(this, { width, height }); }
        destroy() { this.parent?.removeChild(this); }
    }
    class Texture {
        constructor({ source }) { this.source = source; }
        destroy() { this.destroyed = true; }
    }
    class BufferImageSource {
        constructor(options) { Object.assign(this, options, { uploads: 0 }); }
        update() { this.uploads++; }
    }
    return { Container, Sprite, Texture, BufferImageSource };
});

import { FogCover } from "../FogCover.js";
import { VisibilityGrid } from "../VisibilityGrid.js";

const TILE = 48;
const BLACK = 255;
const GREY = 133; // 52 % of it
const SCREEN = { width: 20 * TILE, height: 12 * TILE };

function make({ size = 64, viewerSides = ["a"], wholeMap = false, ...options } = {}) {
    const grid = new VisibilityGrid(size, size);
    const sight = { wholeMap, viewerSides };
    const fog = new FogCover({ getGrid: () => grid, getSight: () => sight, tileSize: TILE, ...options });
    const look = (x, y, ms = 0) => fog.update({ x: x * TILE, y: y * TILE, ...SCREEN }, ms);
    /** How covered the picture is at the corner to the right of and below this tile. */
    const at = (tx, ty) => {
        const sprite = fog.container.children[0];
        const column = tx - (sprite.x / TILE - 0.5);
        const row = ty - (sprite.y / TILE - 0.5);
        return sprite.texture.source.resource[(row * sprite.texture.source.width + column) * 4 + 3];
    };
    const uploads = () => fog.container.children[0].texture.source.uploads;
    return { grid, sight, fog, look, at, uploads };
}

test("solid black where nobody has been, grey where nobody looks now, clear in sight", () => {
    const { grid, look, at } = make();
    grid.addSource(1, "a", 10, 6, 3);
    grid.addSource(2, "a", 16, 6, 3);
    grid.removeSource(2);
    look(0, 0);
    expect(at(10, 6)).toBe(0);
    expect(at(16, 6)).toBe(GREY);
    expect(at(2, 2)).toBe(BLACK);
});

test("an edge is soft: halfway between covered and clear on the border of two tiles", () => {
    const { grid, look, at } = make();
    grid.addSource(1, "a", 10, 6, 3);
    look(0, 0);
    expect(at(11, 6)).toBe(0);
    const border = at(13, 6);
    expect(border).toBeGreaterThan(0);
    expect(border).toBeLessThan(BLACK);
    expect(at(14, 6)).toBe(BLACK);
});

test("a change of sight fades in 260 ms, and then the work stops", () => {
    const { grid, look, at, uploads } = make();
    grid.addSource(1, "a", 10, 6, 3);
    look(0, 0, 16);
    grid.removeSource(1);
    look(0, 0, 130);
    expect(at(10, 6)).toBeGreaterThan(50);
    expect(at(10, 6)).toBeLessThan(80);
    look(0, 0, 130);
    look(0, 0, 130);
    expect(at(10, 6)).toBe(GREY);
    const before = uploads();
    look(0, 0, 130);
    look(0.5, 0.5, 130); // moves, but shows the same tiles
    expect(uploads()).toBe(before);
});

test("without a fade for players who asked for less motion", () => {
    const { grid, look, at } = make({ reducedMotion: true });
    look(0, 0, 16);
    grid.addSource(1, "a", 10, 6, 3);
    look(0, 0, 1);
    expect(at(10, 6)).toBe(0);
});

test.each([[3, 2], [-3, -2], [5, -1], [-1, 4], [40, 0]])("moving the view by %i, %i shows the right cover at once", (dx, dy) => {
    const { grid, look, at } = make();
    grid.addSource(1, "a", 30, 30, 9);
    grid.addSource(2, "a", 40, 26, 6);
    grid.removeSource(2);
    look(20, 24, 1);
    look(20 + dx, 24 + dy, 1);
    const moved = [];
    const fresh = [];
    const other = make();
    Object.assign(other.grid, { layers: grid.layers });
    other.look(20 + dx, 24 + dy, 1);
    for (let y = 24 + dy; y < 36 + dy; y++) {
        for (let x = 20 + dx; x < 40 + dx; x++) {
            moved.push(at(x, y));
            fresh.push(other.at(x, y));
        }
    }
    expect(moved).toEqual(fresh);
});

test("moving the view does not cut a fade short", () => {
    const { grid, look, at } = make();
    grid.addSource(1, "a", 10, 6, 3);
    look(0, 0, 16);
    grid.removeSource(1);
    look(0, 0, 65);
    look(2, 1, 65);
    expect(at(10, 6)).toBeGreaterThan(50);
    expect(at(10, 6)).toBeLessThan(80);
});

test("allies share what they see, and enemies' sight shows nothing", () => {
    const { grid, sight, look, at } = make({ viewerSides: ["a", "b"] });
    grid.addSource(1, "b", 10, 6, 3);
    grid.addSource(2, "enemy", 4, 3, 2);
    look(0, 0);
    expect(at(10, 6)).toBe(0);
    expect(at(4, 3)).toBe(BLACK);
    sight.viewerSides = ["a"];
    look(0, 0, 1000);
    expect(at(10, 6)).toBe(BLACK);
});

test("hidden when the whole map shows, and back at once when it no longer does", () => {
    const { sight, fog, look, at } = make({ wholeMap: true });
    look(0, 0);
    expect(fog.container.visible).toBe(false);
    sight.wholeMap = false;
    look(0, 0, 1);
    expect(fog.container.visible).toBe(true);
    expect(at(5, 5)).toBe(BLACK);
});

test("the picture is as large as the screen needs, whatever the size of the map, and comes back after a lost card", () => {
    const { fog, grid, look, at } = make({ size: 512 });
    grid.addSource(1, "a", 10, 6, 3);
    look(0, 0);
    const { source } = fog.container.children[0].texture;
    expect(source.width * source.height).toBeLessThanOrEqual(32 * 16);
    fog.restoreAfterContextLoss();
    look(0, 0, 1);
    expect(fog.container.children).toHaveLength(1);
    expect(at(10, 6)).toBe(0);
    fog.destroy();
    expect(fog.container.destroyed).toBe(true);
});

test("a map that grows to the left shows its new cover at once", () => {
    const { grid, look, at } = make();
    grid.addSource(1, "a", 10, 6, 3);
    look(0, 0, 16);
    grid.resize(80, 64, 16, 0);
    look(16, 0, 1);
    expect(at(26, 6)).toBe(0);
    expect(at(18, 6)).toBe(BLACK);
});
