/**
 * Rain, snow and blowing sand over the whole picture (M15). It only watches
 * the weather: two repeating layers of drops or flakes drift across the view
 * at different speeds, above a thin veil of colour. Drifting follows the match
 * clock, so it stands still while the match is paused.
 */

import * as PIXI from "pixi.js";

const TILE_PX = 512;
const FADE_SECONDS = 4;

/** Speeds in screen pixels a second; `blown` is how far the wind carries it sideways. */
export const WEATHER_LOOKS = Object.freeze({
    rain: Object.freeze({ veil: 0x2c3a4c, veilAlpha: 0.2, marks: 150, color: "#cfe0f2", alpha: 0.5, length: 20, width: 1.3, fall: 780, blown: 240 }),
    snow: Object.freeze({ veil: 0xe6eef8, veilAlpha: 0.13, marks: 130, color: "#ffffff", alpha: 0.85, length: 0, width: 2.1, fall: 75, blown: 65 }),
    sandstorm: Object.freeze({ veil: 0xc08a48, veilAlpha: 0.36, marks: 170, color: "#f3d6a0", alpha: 0.4, length: 46, width: 1.5, fall: 25, blown: 900 }),
    overcast: Object.freeze({ veil: 0x3a4452, veilAlpha: 0.12, marks: 0 })
});

/** Where a layer has drifted to after `seconds`, in pixels within one tile. */
export function driftOf(look, windX, seconds, layer) {
    const speed = layer === 0 ? 1 : 0.68;
    const wrap = (value) => ((value % TILE_PX) + TILE_PX) % TILE_PX;
    return { x: wrap(look.blown * windX * speed * seconds), y: wrap(look.fall * speed * seconds) };
}

/** Which way things blow across the picture, -1 to 1. A storm without sideways wind still has to go somewhere. */
function sidewaysWind(wind) {
    const dx = wind?.dx ?? 0;
    return Math.abs(dx) < 0.3 ? 0.5 : dx;
}

function drawMarks(look, windX) {
    const resource = document.createElement("canvas");
    resource.width = resource.height = TILE_PX;
    const context = resource.getContext("2d");
    context.strokeStyle = context.fillStyle = look.color;
    context.lineCap = "round";
    const [vx, vy] = [look.blown * windX, look.fall];
    const reach = look.length / Math.max(1, Math.hypot(vx, vy));
    for (let i = 0; i < look.marks; i++) {
        // Spread evenly without a random number, so that every picture of a match is alike
        const x = (i * 0.754877666 % 1) * TILE_PX;
        const y = (i * 0.569840296 % 1) * TILE_PX;
        const size = look.width * (0.6 + 0.8 * (i * 0.618034 % 1));
        context.globalAlpha = 0.45 + 0.55 * (i * 0.414214 % 1);
        // Once more over each edge, so that the tile repeats without a seam
        for (const ox of [-TILE_PX, 0, TILE_PX]) {
            for (const oy of [-TILE_PX, 0, TILE_PX]) {
                context.beginPath();
                if (look.length > 0) {
                    context.lineWidth = size;
                    context.moveTo(x + ox, y + oy);
                    context.lineTo(x + ox + vx * reach, y + oy + vy * reach);
                    context.stroke();
                } else {
                    context.arc(x + ox, y + oy, size, 0, Math.PI * 2);
                    context.fill();
                }
            }
        }
    }
    const source = new PIXI.CanvasSource({ resource, addressMode: "repeat", scaleMode: "linear" });
    return new PIXI.Texture({ source });
}

export class WeatherLook {
    constructor({ application, camera, reducedMotion = false }) {
        this.camera = camera;
        this.reducedMotion = reducedMotion;
        this.container = new PIXI.Container();
        this.container.label = "weather";
        this.container.eventMode = "none";
        this.container.visible = false;
        application.addToLayer(this.container, "effects");
        this.shown = null; // { kind, look, windX, texture, veil, layers, strength }
    }

    show(kind, windX) {
        this.clear();
        const look = WEATHER_LOOKS[kind];
        if (!look) return;
        const veil = new PIXI.Sprite({ texture: PIXI.Texture.WHITE, tint: look.veil });
        this.container.addChild(veil);
        const texture = look.marks > 0 ? drawMarks(look, windX) : null;
        const layers = texture ? [1, 1.45].map((scale) => new PIXI.TilingSprite({ texture, tileScale: { x: scale, y: scale } })) : [];
        for (const sprite of layers) this.container.addChild(sprite);
        this.shown = { kind, look, windX, texture, veil, layers, strength: 0 };
    }

    clear() {
        if (!this.shown) return;
        for (const child of this.container.removeChildren()) child.destroy();
        this.shown.texture?.destroy(true);
        this.shown = null;
        this.container.visible = false;
    }

    render({ weather, wind, simTimeMs, deltaSeconds }) {
        const kind = weather?.kind ?? "clear";
        if (this.shown?.kind !== kind && (!this.shown || this.shown.strength <= 0)) this.show(kind, sidewaysWind(wind));
        const { shown, camera } = this;
        if (!shown) return;
        const change = deltaSeconds / FADE_SECONDS;
        shown.strength = Math.max(0, Math.min(1, shown.strength + (shown.kind === kind ? change : -change)));
        this.container.visible = shown.strength > 0;
        this.container.position.set(camera.x, camera.y);
        this.container.scale.set(1 / camera.scale);
        const { screenWidth: width, screenHeight: height } = camera;
        shown.veil.setSize(width, height);
        shown.veil.alpha = shown.look.veilAlpha * shown.strength;
        const seconds = this.reducedMotion ? 0 : simTimeMs / 1000;
        shown.layers.forEach((sprite, i) => {
            const { x, y } = driftOf(shown.look, shown.windX, seconds, i);
            const scale = sprite.tileScale.x;
            sprite.setSize(width, height);
            sprite.alpha = shown.look.alpha * shown.strength * (i === 0 ? 1 : 0.6);
            sprite.tilePosition.set(x * scale - camera.x * camera.scale, y * scale - camera.y * camera.scale);
        });
    }

    destroy() {
        this.clear();
        this.container.destroy();
    }
}
