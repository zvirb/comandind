/**
 * The ore on board a mine truck and in a mine's store (M54):
 * a heap of stones in the colour of the ore, in four sizes. Plain rock while the
 * mine still digs through what lies on top.
 */

import * as PIXI from "pixi.js";
import { CARGO_LOAD_COLORS, computeFillLevel } from "../ecs/economy/cargoSteps.js";

const SIZE = 64;
const STEPS = 4;
/** Floor of the bed or store: how far behind the middle of the vehicle and above the ground, in px, and the scale of a full heap. */
const PLACES = Object.freeze({ truck: { behind: 28, up: 26, scale: 0.62 }, mine: { behind: 26, up: 21, scale: 0.5 } });
/** The green shows in the stone cores only; what a shovel digs up of copper ore is brown with some green in it. */
const ORES = Object.freeze({
    steel: { stone: CARGO_LOAD_COLORS.steel, fleck: "#C4703F" },
    copper: { stone: "#8A6A48", fleck: CARGO_LOAD_COLORS.copper },
    concrete: { stone: CARGO_LOAD_COLORS.concrete, fleck: "#E6E1D5" },
    rock: { stone: CARGO_LOAD_COLORS.rock, fleck: "#7C756B" }
});
const textures = new Map();

const shade = (hex, by) => `rgb(${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * by)))).join(",")})`;
/** The same heap in every match: 0 to 1, by number. */
const spread = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

function paint(ctx, kind, step) {
    const { stone, fleck } = ORES[kind];
    const reach = 11 + step * 4.5;
    ctx.translate(SIZE / 2, SIZE / 2);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(2, 3, reach + 2, reach * 0.9 + 2, 0, 0, Math.PI * 2);
    ctx.fill();
    const count = 14 + step * 9;
    for (let i = 0; i < count; i++) {
        const far = 1 - i / count; // from the rim to the top of the heap
        const angle = spread(i + 1) * Math.PI * 2;
        const x = Math.cos(angle) * reach * far;
        const y = Math.sin(angle) * reach * 0.9 * far - (1 - far) * 2;
        const r = 3.2 + spread(i + 50) * 2.6;
        const light = 0.62 + (1 - far) * 0.35 + (-x - y) / reach * 0.14;
        ctx.fillStyle = shade(spread(i + 90) > 0.72 ? fleck : stone, light);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + spread(i + 130);
            const edge = r * (0.75 + spread(i * 7 + k) * 0.35);
            ctx.lineTo(x + Math.cos(a) * edge, y + Math.sin(a) * edge);
        }
        ctx.closePath();
        ctx.fill();
    }
}

function heapTexture(kind, step) {
    const key = `${kind}:${step}`;
    if (!textures.has(key) || textures.get(key).destroyed) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = SIZE;
        const ctx = canvas.getContext("2d");
        if (ctx) paint(ctx, kind, step);
        textures.set(key, PIXI.Texture.from(canvas));
    }
    return textures.get(key);
}

/** A `load` layer for a vehicle (see attachWorkLayer); it follows what the vehicle has on board. */
export class OreHeap extends PIXI.Sprite {
    /** @param {"truck"|"mine"} place */
    constructor(place) {
        super(PIXI.Texture.EMPTY);
        this.place = PLACES[place];
        this.anchor.set(0.5);
        this.scale.set(this.place.scale);
        this.visible = false;
        this.shown = null;
    }

    onWorkState({ cargoType, loadShare, heading = 0 }) {
        const step = ORES[cargoType] ? Math.min(STEPS, computeFillLevel(loadShare, 1)) : 0;
        this.visible = step > 0;
        if (!this.visible) return;
        const key = `${cargoType}:${step}`;
        if (this.shown !== key) {
            this.texture = heapTexture(cargoType, step);
            this.shown = key;
        }
        this.position.set(-Math.cos(heading) * this.place.behind, -Math.sin(heading) * this.place.behind - this.place.up);
    }
}
