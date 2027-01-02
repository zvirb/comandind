import * as PIXI from "pixi.js";
import { AtlasSprite } from "../AtlasSprite.js";
import { gateRow, showGate } from "../gateLook.js";
import { WALL_SHAPES } from "../../data/wallShapes.js";

const T = 48;
const frames = (rows, count = 1, from = 0) => ({ fps: 6, loop: true, frames: Array.from({ length: rows }, (_, r) => Array.from({ length: count }, (_, i) => from + r * count + i)) });

function gateOf(facings, animations, building = {}) {
    const textures = new Map(Array.from({ length: 200 }, (_, i) => [i, new PIXI.Texture({ source: PIXI.Texture.EMPTY.source, orig: new PIXI.Rectangle(0, 0, 192, 192) })]));
    const sprite = new AtlasSprite({ facings, anchor: [0.5, 0.5], displayScale: 0.5, animations }, textures);
    const component = { sprite, anchor: { x: 0.5, y: 0.5 }, alpha: 1 };
    const state = { footprintWidth: 3 * T, footprintHeight: T, damageState: "healthy", constructing: false, gateOpen: 0, ...building };
    const show = (change = {}) => showGate(component, Object.assign(state, change), { constructionProgress: 1, tileSize: T });
    return { sprite, component, show };
}

test("the ground plan tells which way a gate stands", () => {
    expect([gateRow({ footprintWidth: 144, footprintHeight: 48 }), gateRow({ footprintWidth: 48, footprintHeight: 144 })]).toEqual([0, 1]);
});

test("a gate with its own sheet turns with the wall and opens step by step", () => {
    const { sprite, component, show } = gateOf(2, { idle: frames(2), opening: frames(2, 8, 10) }, { footprintWidth: T, footprintHeight: 3 * T });
    expect(show()).toBe(true);
    expect([sprite.facing, sprite.animation, sprite.children.length]).toEqual([1, "idle", 0]);
    show({ gateOpen: 0.5 });
    expect([sprite.animation, sprite.currentFrame]).toEqual(["opening", 4]);
    show({ gateOpen: 1 });
    expect([sprite.currentFrame, component.alpha]).toEqual([7, 1]);
    show({ gateOpen: 0 });
    expect(sprite.animation).toBe("idle");
});

test.each([[0, { footprintWidth: 3 * T, footprintHeight: T }], [1, { footprintWidth: T, footprintHeight: 3 * T }]])("without one, three pieces of its wall fill all three tiles, way %i", (row, plan) => {
    const { sprite, component, show } = gateOf(WALL_SHAPES.length, { idle: frames(WALL_SHAPES.length) }, plan);
    show();
    show();
    // Where the middle of each piece lies from the middle of the gate, in tiles
    const axis = row ? "y" : "x";
    const first = (0.5 - component.anchor[axis]) * 192 * 0.5 / T;
    const places = [first, ...sprite.gatePieces.map((piece) => piece.position[axis] * 0.5 / T)];
    expect(places).toEqual([-1, 0, 1]);
    expect(WALL_SHAPES[sprite.facing].links).toEqual(row ? ["N", "S"] : ["E", "W"]);
    expect(sprite.gatePieces.every(({ facing }) => facing === sprite.facing)).toBe(true);
    show({ gateOpen: 1 });
    expect(component.alpha).toBeCloseTo(0.12);
});
