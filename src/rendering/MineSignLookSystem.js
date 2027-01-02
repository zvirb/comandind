/**
 * The signs where something blew up on a mine, and the small flags on both sides of a cleared lane (U59). It only reads
 * what the player's side knows, so nobody sees a mine that they haven't found.
 */

import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import { STANDING_LAYER } from "./StandingLayerSystem.js";

const SIGN = { width: 44, height: 60 };
const FLAG = { width: 16, height: 28 };
const FLAG_EVERY_TILES = 1.2;
const DETAIL = 3; // pixels of the picture for one on the map

function paint({ width, height }, draw) {
    const canvas = document.createElement("canvas");
    canvas.width = width * DETAIL;
    canvas.height = height * DETAIL;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.scale(DETAIL, DETAIL);
    draw(context);
    return PIXI.Texture.from(canvas);
}

function shadow(context, x, y, rx, ry) {
    context.fillStyle = "rgba(0,0,0,0.35)";
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
}

/** A board on a post: a red triangle with a skull. */
function drawSign(context) {
    shadow(context, 26, 57, 10, 2.5);
    context.fillStyle = "#5c4630";
    context.fillRect(20, 30, 4, 27);
    context.fillStyle = "#8a6c48";
    context.fillRect(20, 30, 1.5, 27);
    const triangle = (inset) => {
        context.beginPath();
        context.moveTo(22, 2 + inset * 1.9);
        context.lineTo(42 - inset * 1.7, 38 - inset);
        context.lineTo(2 + inset * 1.7, 38 - inset);
        context.closePath();
        context.fill();
    };
    context.fillStyle = "#1d1512";
    triangle(0);
    context.fillStyle = "#c8281e";
    triangle(1.2);
    context.fillStyle = "#f1e8d2";
    triangle(4.6);
    context.fillStyle = "#1d1512";
    context.beginPath();
    context.arc(22, 23, 5.6, 0, Math.PI * 2);
    context.fill();
    context.fillRect(19, 26, 6, 5.5);
    context.fillStyle = "#f1e8d2";
    for (const x of [19.7, 24.3]) {
        context.beginPath();
        context.arc(x, 23.4, 1.5, 0, Math.PI * 2);
        context.fill();
    }
    context.fillRect(20.7, 28.2, 0.8, 3.3);
    context.fillRect(22.6, 28.2, 0.8, 3.3);
}

/** A small flag on a stick, as engineers put them along a lane. */
function drawFlag(context) {
    shadow(context, 5, 26.5, 4, 1.3);
    context.fillStyle = "#d8d2c0";
    context.fillRect(3, 3, 1.4, 23.5);
    context.fillStyle = "#1d1512";
    context.fillRect(4.2, 2.6, 11.2, 8.2);
    context.fillStyle = "#f4f1e6";
    context.fillRect(4.4, 3.2, 10.2, 7);
    context.fillStyle = "#c8281e";
    context.fillRect(4.4, 5.6, 10.2, 2.4);
}

/** Where the flags of a lane stand: in pairs, half a lane's width to both sides. */
export function flagsOf({ ax, ay, bx, by }, widthPx, tileSize) {
    const length = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2) || 1;
    const count = Math.max(1, Math.round(length / (FLAG_EVERY_TILES * tileSize)));
    const [nx, ny] = [-(by - ay) / length * widthPx / 2, (bx - ax) / length * widthPx / 2];
    const flags = [];
    for (let i = 0; i <= count; i++) {
        const [x, y] = [ax + (bx - ax) * i / count, ay + (by - ay) * i / count];
        flags.push({ x: x + nx, y: y + ny }, { x: x - nx, y: y - ny });
    }
    return flags;
}

export class MineSignLookSystem extends System {
    constructor(world, { application, getSide }) {
        super(world);
        this.priority = 10.34;
        Object.assign(this, { application, getSide });
        this.art = null;
        this.sprites = [];
        this.shown = "";
    }

    matchesEntity() {
        return false;
    }

    update() {}

    put(texture, { width, height }, footX, x, y) {
        if (!texture) return;
        const sprite = new PIXI.Sprite({ texture, eventMode: "none" });
        sprite.anchor.set(footX / width, (height - 3) / height);
        sprite.scale.set(1 / DETAIL);
        sprite.position.set(x, y);
        sprite.zIndex = y;
        this.application.addToLayer(sprite, STANDING_LAYER);
        this.sprites.push(sprite);
    }

    render(interpolation = 1) {
        super.render(interpolation);
        const { mineSystem, tileMap } = this.world;
        if (this.destroyed || !mineSystem) return;
        const signs = mineSystem.signsOf(this.getSide());
        const now = signs.map(({ x, y, lane }) => [x, y, ...(lane ? [lane.ax, lane.ay, lane.bx, lane.by] : [])].map(Math.round).join()).join("|");
        if (now === this.shown) return;
        this.shown = now;
        this.clear();
        this.art ??= { sign: paint(SIGN, drawSign), flag: paint(FLAG, drawFlag) };
        const size = tileMap?.tileSize ?? mineSystem.tileSize;
        const lanes = new Set(); // one lane can lead through several signs
        for (const { x, y, lane } of signs) {
            const key = lane && [lane.ax, lane.ay, lane.bx, lane.by].map(Math.round).join();
            if (key && lanes.has(key)) continue;
            lanes.add(key);
            const flags = lane ? flagsOf(lane, mineSystem.rules.laneTiles * size, size) : [];
            // With a lane through it the sign stands beside the way in
            if (lane) this.put(this.art.sign, SIGN, 22, flags[0].x - (lane.bx - lane.ax) * 0.06, flags[0].y - (lane.by - lane.ay) * 0.06);
            else this.put(this.art.sign, SIGN, 22, x, y);
            for (const flag of flags) this.put(this.art.flag, FLAG, 4, flag.x, flag.y);
        }
    }

    clear() {
        for (const sprite of this.sprites) sprite.destroy();
        this.sprites = [];
    }

    destroy() {
        this.clear();
        for (const texture of Object.values(this.art ?? {})) texture?.destroy(true);
        super.destroy();
    }
}
