/**
 * Visual tinting and night-time lighting effects for M16:
 * - Cool blue tint on terrain chunks at night (twilight tint at dusk/dawn)
 * - Gentler tint on units and buildings so silhouettes and team colours stay clear
 * - Single-atlas pooled additive glow pools for bases, towns, fires, searchlights,
 *   flares, and compact shaded headlamps ahead of ground vehicles
 *
 * Read-only visual layer: never alters simulation state and is not saved.
 * Runs at priority 9.2 (before BuildingLookSystem at 9.5 and RenderingSystem at 10)
 * so crossfading construction stages inherit the active tint.
 */

import * as PIXI from "pixi.js";
import { System } from "../ecs/System.js";
import {
    BuildingComponent,
    HealthComponent,
    MovementComponent,
    SpriteComponent,
    TransformComponent,
    UnitComponent
} from "../ecs/Component.js";
import {
    LIGHT_KIND_IDS,
    LAMP_LIGHT,
    computeSourceLightAtTile,
    entityTintAt,
    groundTintAt,
    isBlockingLightCliffStep,
    isShadedLampVehicle,
    lampShareAt,
    lerpColor,
    multiplyTint,
    terrainHeightLevelAt,
    terrainTintAt
} from "../game/dayNight.js";
import { sicknessOf } from "../ecs/selectionMath.js";
import { GroundLight } from "./GroundLight.js";
import { castFan, searchLamp, standingOnTiles } from "./lightRays.js";
import { traceGridRay } from "../ecs/combat/lineOfFire.js";
import { AnimalComponent, FarmComponent } from "../ecs/ResourceComponents.js";
import { TrainCarComponent, TrainComponent } from "../ecs/economy/TransportSystem.js";

const LIGHT_TEX_W = 128;
const LIGHT_TEX_H = 64;
const UNPOWERED_TINT = 0x7a8290;
const SICK_TINT = 0xbdf2e2;
const MARGIN = 240;

const LIGHT_COLORS = Object.freeze({
    base: 0xffb968,
    town: 0xffc478,
    fire: 0xff8a30,
    searchlight: 0xdceeff,
    flare: 0xffe099,
    headlamp: 0xffe6a8
});

const KIND_ID_COLORS = Object.freeze({
    [LIGHT_KIND_IDS.base]: LIGHT_COLORS.base,
    [LIGHT_KIND_IDS.town]: LIGHT_COLORS.town,
    [LIGHT_KIND_IDS.fire]: LIGHT_COLORS.fire,
    [LIGHT_KIND_IDS.searchlight]: LIGHT_COLORS.searchlight,
    [LIGHT_KIND_IDS.flare]: LIGHT_COLORS.flare
});

/** The same lamps as the light that the ground is multiplied with (M98): nearly white, or grass would not be green. */
const LAMP_LIGHTS = Object.freeze({
    [LIGHT_KIND_IDS.base]: LAMP_LIGHT,
    [LIGHT_KIND_IDS.town]: 0xffecd0,
    [LIGHT_KIND_IDS.fire]: 0xffcf9a,
    [LIGHT_KIND_IDS.searchlight]: LAMP_LIGHT,
    [LIGHT_KIND_IDS.flare]: 0xfff0cc
});
/** The ring that a searchlight watches is lit this much; the beam in it is brighter. */
const WATCHED_RING = 0.3;
/** How much of a beam shows in the air itself, where the ground is lit too. */
const HEADLAMP_SHAFT = 0.1;
const SEARCH_SHAFT = 0.2;
const SEARCH_SPREAD = 0.52;
const SEARCH_RAYS = 24;
const HEADLAMP_SPREAD = 0.62;
const HEADLAMP_RAYS = 9;
/** Height of headlamps, and of a building without a height of its own, in tiles. */
const HEADLAMP_HEIGHT = 0.45;
const PLAIN_HEIGHT = 1.4;

/**
 * Compute top-of-tower lamp coordinates and slanting beam geometry targeting
 * the ray-clipped ground endpoint at `(angle, groundReachPx)`.
 */
export function resolveSourceLampGeometry(src, angle, groundReachPx, tileSize = 48) {
    const lampX = src.x + (Number.isFinite(src.lampDx) ? src.lampDx : 0);
    const lampY = src.y + (Number.isFinite(src.lampDy) ? src.lampDy : 0);
    const isElevatedLamp = (lampY - src.y) < -tileSize * 0.25;
    const groundEndX = src.x + Math.cos(angle) * groundReachPx;
    const groundEndY = src.y + Math.sin(angle) * groundReachPx;
    const beamDx = groundEndX - lampX;
    const beamDy = groundEndY - lampY;
    const beamLenPx = Math.max(tileSize * 0.4, Math.hypot(beamDx, beamDy));
    const beamAngle = Math.atan2(beamDy, beamDx);
    return { lampX, lampY, isElevatedLamp, groundEndX, groundEndY, beamLenPx, beamAngle };
}

/**
 * Ray-clip a headlamp or searchlight beam in tiles so it stops cleanly against
 * higher cliff faces, pit walls, or steep terrain ahead of the beam.
 */
export function computeClippedConeReachTiles(tileMap, originX, originY, originElev, angle, maxReachTiles, tileSize = 48) {
    if (!tileMap || maxReachTiles <= 0) return Math.max(0, maxReachTiles);
    const gx0 = originX / tileSize;
    const gy0 = originY / tileSize;
    const gx1 = gx0 + Math.cos(angle) * maxReachTiles;
    const gy1 = gy0 + Math.sin(angle) * maxReachTiles;
    const hitT = traceGridRay(gx0, gy0, gx1, gy1, (px, py, nx, ny, tCross) => {
        if (nx < 0 || ny < 0 || nx >= tileMap.width || ny >= tileMap.height) {
            return Math.max(0, tCross);
        }
        const nLevel = terrainHeightLevelAt(tileMap, nx, ny);
        if (nLevel > originElev && isBlockingLightCliffStep(tileMap, px, py, nx, ny)) {
            return Math.max(0, tCross);
        }
        if (nLevel > originElev + 0.6) {
            return Math.max(0, tCross);
        }
        return null;
    });
    if (hitT === null) return maxReachTiles;
    return Math.max(0.35, Math.min(maxReachTiles, hitT * maxReachTiles));
}

/** Build one shared 128x64 canvas texture (left: radial pool, right: hooded headlamp cone). */
function createLightTextures(fallbackTextures) {
    if (typeof document !== "undefined") {
        const canvas = document.createElement("canvas");
        canvas.width = LIGHT_TEX_W;
        canvas.height = LIGHT_TEX_H;
        let ctx = null;
        try {
            ctx = canvas.getContext("2d");
        } catch {
            ctx = null;
        }
        if (ctx && typeof ctx.createRadialGradient === "function" && typeof ctx.createLinearGradient === "function") {
            ctx.clearRect(0, 0, LIGHT_TEX_W, LIGHT_TEX_H);

            // Left 64x64: soft radial glow pool
            const radial = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
            radial.addColorStop(0, "rgba(255, 255, 255, 0.95)");
            radial.addColorStop(0.45, "rgba(255, 255, 255, 0.5)");
            radial.addColorStop(0.8, "rgba(255, 255, 255, 0.14)");
            radial.addColorStop(1, "rgba(255, 255, 255, 0)");
            ctx.fillStyle = radial;
            ctx.fillRect(0, 0, 64, 64);

            // Right 64x64: narrow shaded headlamp / searchlight cone pointing +X
            const coneGrad = ctx.createLinearGradient(66, 32, 126, 32);
            coneGrad.addColorStop(0, "rgba(255, 255, 255, 0.92)");
            coneGrad.addColorStop(0.4, "rgba(255, 255, 255, 0.45)");
            coneGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(66, 26);
            ctx.lineTo(126, 6);
            ctx.lineTo(126, 58);
            ctx.lineTo(66, 38);
            ctx.closePath();
            ctx.fillStyle = coneGrad;
            ctx.fill();
            ctx.restore();

            const source = new PIXI.CanvasSource({ resource: canvas, scaleMode: "linear" });
            const glowTexture = new PIXI.Texture({ source, frame: new PIXI.Rectangle(0, 0, 64, 64) });
            const coneTexture = new PIXI.Texture({ source, frame: new PIXI.Rectangle(64, 0, 64, 64) });
            return { glowTexture, coneTexture, ownedSource: source };
        }
    }

    const fallback = fallbackTextures?.getFrameTexture?.("fx-explosions", "glow", 0, 0) ?? PIXI.Texture.WHITE;
    return { glowTexture: fallback, coneTexture: fallback, ownedSource: null };
}

export class NightLookSystem extends System {
    constructor(world, {
        application,
        camera = null,
        textures = null,
        dayNight,
        terrainRenderer = null,
        tileSize = 48,
        reducedMotion = false,
        lookOf = (entity) => entity.getComponent(BuildingComponent),
        heightOf = () => PLAIN_HEIGHT
    }) {
        super(world);
        // Before BuildingLookSystem (9.5) and RenderingSystem (10).
        this.priority = 9.2;
        this.requiredComponents = [TransformComponent, SpriteComponent];
        Object.assign(this, { camera, dayNight, terrainRenderer, tileSize, reducedMotion, lookOf, heightOf });

        this.container = new PIXI.Container();
        this.container.label = "night-lights";
        this.container.eventMode = "none";
        application?.addToLayer?.(this.container, "effects");

        const created = createLightTextures(textures);
        this.glowTexture = created.glowTexture;
        this.coneTexture = created.coneTexture;
        this.ownedSource = created.ownedSource;

        // Draws the night over the ground; without a graphics card the terrain takes one tint as before
        this.groundLight = camera && GroundLight.canRun(application)
            ? new GroundLight({ application, camera, tileSize, beamColors: [0xf4f8ff, 0xfff0cf] })
            : null;
        this.standing = new Map(); // tile -> height of the building on it
        this.standingSig = null;

        this.sprites = [];
        this.used = 0;
        this.lastTerrainTint = -1;

        this.lightMapRawCanvas = null;
        this.lightMapRawCtx = null;
        this.lightMapCanvas = null;
        this.lightMapCtx = null;
        this.lightMapImageData = null;
        this.lightMapSource = null;
        this.lightMapTexture = null;
        this.lightMapSprite = null;
        this.lightMapUnavailable = false;
        this.lastLightMapKey = null;
    }

    updateLightMapTexture(lighting, darkness) {
        if (this.lightMapUnavailable) return false;
        const { width, height, lightBytes, lightKindBytes, clock, tileMap } = lighting || {};
        if (!tileMap || !lightBytes || width <= 0 || height <= 0 || !clock) {
            if (this.lightMapSprite) this.lightMapSprite.visible = false;
            return false;
        }
        const scaledW = width * 2;
        const scaledH = height * 2;
        if (!this.lightMapSprite) {
            if (typeof document === "undefined") {
                this.lightMapUnavailable = true;
                return false;
            }
            const rawCanvas = document.createElement("canvas");
            rawCanvas.width = width;
            rawCanvas.height = height;
            const canvas = document.createElement("canvas");
            canvas.width = scaledW;
            canvas.height = scaledH;
            let rawCtx = null;
            let ctx = null;
            try {
                rawCtx = rawCanvas.getContext("2d");
                ctx = canvas.getContext("2d");
            } catch {
                rawCtx = null;
                ctx = null;
            }
            if (!rawCtx || !ctx || typeof rawCtx.createImageData !== "function" || typeof rawCtx.putImageData !== "function" || typeof ctx.drawImage !== "function") {
                this.lightMapUnavailable = true;
                return false;
            }
            this.lightMapRawCanvas = rawCanvas;
            this.lightMapRawCtx = rawCtx;
            this.lightMapCanvas = canvas;
            this.lightMapCtx = ctx;
            this.lightMapImageData = rawCtx.createImageData(width, height);
            this.lightMapSource = new PIXI.CanvasSource({ resource: canvas, scaleMode: "linear" });
            this.lightMapTexture = new PIXI.Texture({ source: this.lightMapSource });
            this.lightMapSprite = new PIXI.Sprite(this.lightMapTexture);
            this.lightMapSprite.eventMode = "none";
            if (this.groundLight) {
                this.groundLight.scene.addChildAt(this.lightMapSprite, 0);
            } else {
                this.lightMapSprite.blendMode = "add";
                this.container.addChildAt(this.lightMapSprite, 0);
            }
        } else if (this.lightMapRawCanvas.width !== width || this.lightMapRawCanvas.height !== height) {
            this.lightMapRawCanvas.width = width;
            this.lightMapRawCanvas.height = height;
            this.lightMapCanvas.width = scaledW;
            this.lightMapCanvas.height = scaledH;
            this.lightMapImageData = this.lightMapRawCtx.createImageData(width, height);
            this.lastLightMapKey = null;
        }

        const sigKey = `${width}x${height}:${this.dayNight?.lastLightSig ?? ""}`;
        if (sigKey !== this.lastLightMapKey) {
            const data = this.lightMapImageData.data;
            const ambientByte = Math.round(clock.ambientLight * 255);
            const denom = Math.max(25, 255 - ambientByte);
            const total = width * height;
            // Raw normalized intensity per tile (height-aware smoothing keeps cliff edges sharp while feathering open ground).
            const rawExcess = new Float32Array(total);
            for (let i = 0; i < total; i++) {
                const raw = lightBytes[i];
                if (raw <= ambientByte) continue;
                rawExcess[i] = this.groundLight && lightKindBytes?.[i] === LIGHT_KIND_IDS.searchlight
                    ? Math.max(0, (this.lightForPicture(i % width, Math.floor(i / width)) * 255 - ambientByte) / denom)
                    : (raw - ambientByte) / denom;
            }
            for (let y = 0; y < height; y++) {
                const rowBase = y * width;
                for (let x = 0; x < width; x++) {
                    const i = rowBase + x;
                    const own = rawExcess[i];
                    const o = i * 4;
                    let kindId = lightKindBytes ? lightKindBytes[i] : LIGHT_KIND_IDS.base;
                    const myH = terrainHeightLevelAt(tileMap, x, y);
                    let sum = own * 4;
                    let wSum = 4;
                    let bestN = own;
                    if (x > 0 && terrainHeightLevelAt(tileMap, x - 1, y) === myH) {
                        const v = rawExcess[i - 1];
                        sum += v; wSum += 1;
                        if (v > bestN && kindId === LIGHT_KIND_IDS.none && lightKindBytes) { bestN = v; kindId = lightKindBytes[i - 1]; }
                    }
                    if (x + 1 < width && terrainHeightLevelAt(tileMap, x + 1, y) === myH) {
                        const v = rawExcess[i + 1];
                        sum += v; wSum += 1;
                        if (v > bestN && kindId === LIGHT_KIND_IDS.none && lightKindBytes) { bestN = v; kindId = lightKindBytes[i + 1]; }
                    }
                    if (y > 0 && terrainHeightLevelAt(tileMap, x, y - 1) === myH) {
                        const v = rawExcess[i - width];
                        sum += v; wSum += 1;
                        if (v > bestN && kindId === LIGHT_KIND_IDS.none && lightKindBytes) { bestN = v; kindId = lightKindBytes[i - width]; }
                    }
                    if (y + 1 < height && terrainHeightLevelAt(tileMap, x, y + 1) === myH) {
                        const v = rawExcess[i + width];
                        sum += v; wSum += 1;
                        if (v > bestN && kindId === LIGHT_KIND_IDS.none && lightKindBytes) { bestN = v; kindId = lightKindBytes[i + width]; }
                    }
                    const smooth = sum / wSum;
                    if (smooth <= 0.008) {
                        data[o] = 0;
                        data[o + 1] = 0;
                        data[o + 2] = 0;
                        data[o + 3] = 0;
                        continue;
                    }
                    const color = (this.groundLight ? LAMP_LIGHTS[kindId] : KIND_ID_COLORS[kindId]) ?? LIGHT_COLORS.base;
                    data[o] = (color >> 16) & 255;
                    data[o + 1] = (color >> 8) & 255;
                    data[o + 2] = color & 255;
                    if (this.groundLight) {
                        const share = lampShareAt(clock, clock.ambientLight + smooth * (1 - clock.ambientLight));
                        data[o + 3] = Math.round(share * 255);
                    } else {
                        data[o + 3] = Math.min(255, Math.round(Math.pow(smooth, 1.15) * 86));
                    }
                }
            }
            this.lightMapRawCtx.putImageData(this.lightMapImageData, 0, 0);
            this.lightMapCtx.clearRect(0, 0, scaledW, scaledH);
            this.lightMapCtx.imageSmoothingEnabled = true;
            try { this.lightMapCtx.filter = "blur(1.35px)"; } catch { /* ignore */ }
            this.lightMapCtx.drawImage(this.lightMapRawCanvas, 0, 0, scaledW, scaledH);
            try { this.lightMapCtx.filter = "none"; } catch { /* ignore */ }

            // Re-mask elevated dark rims so sub-tile blur never bleeds across pit walls or cliff rims.
            const sources = lighting.sources || [];
            for (let s = 0; s < sources.length; s++) {
                const src = sources[s];
                const srcElev = src.elevation ?? 0;
                const pad = Math.ceil((src.radius || 0) + 6) + 2;
                const minY = Math.max(0, src.ty - pad);
                const maxY = Math.min(height - 1, src.ty + pad);
                const minX = Math.max(0, src.tx - pad);
                const maxX = Math.min(width - 1, src.tx + pad);
                for (let y = minY; y <= maxY; y++) {
                    const rowBase = y * width;
                    for (let x = minX; x <= maxX; x++) {
                        if (lightBytes[rowBase + x] <= ambientByte && terrainHeightLevelAt(tileMap, x, y) > srcElev) {
                            this.lightMapCtx.clearRect(x * 2, y * 2, 2, 2);
                        }
                    }
                }
            }

            this.lightMapSource.update();
            this.lastLightMapKey = sigKey;
        }

        this.lightMapSprite.position.set(0, 0);
        this.lightMapSprite.width = width * this.tileSize;
        this.lightMapSprite.height = height * this.tileSize;
        this.lightMapSprite.alpha = darkness;
        this.lightMapSprite.visible = true;
        return true;
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent)
            && entity.hasComponent(SpriteComponent)
            && (entity.hasComponent(UnitComponent) || entity.hasComponent(BuildingComponent) || entity.hasComponent(AnimalComponent));
    }

    /** A soldier with crystal sickness looks a little green (UI97). */
    healthyTint(entity, baseTint) {
        return sicknessOf(entity.getComponent(HealthComponent)) > 0 ? multiplyTint(baseTint, SICK_TINT) : baseTint;
    }

    /**
     * Light on a tile for the picture, 0 to 1. The rules light the whole ring that a searchlight watches; the picture shows
     * it faintly, with the lamps of the base in it as bright as elsewhere and the beam brighter.
     */
    lightForPicture(tx, ty) {
        const { lighting } = this.dayNight;
        const light = this.dayNight.getTileLight(tx, ty);
        const { width, height, lightKindBytes, sources, clock, tileMap, rules } = lighting;
        if (!this.groundLight || !lightKindBytes || tx < 0 || ty < 0 || tx >= width || ty >= height
            || lightKindBytes[ty * width + tx] !== LIGHT_KIND_IDS.searchlight) return light;
        let best = clock.ambientLight + (light - clock.ambientLight) * WATCHED_RING;
        for (const source of sources) {
            if (source.kind !== "searchlight") best = Math.max(best, computeSourceLightAtTile(source, tx, ty, tileMap, rules));
        }
        return best;
    }

    /** What stands on the ground, like a building or a tree, is as dark as the ground around it (M98). */
    groundTintAt({ x, y }, baseTint = 0xffffff) {
        const clock = this.dayNight.lighting?.clock;
        if (!clock || clock.sunlight >= 1) return baseTint;
        return multiplyTint(baseTint, groundTintAt(clock, this.lightForPicture(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize))));
    }

    /** A building takes the light in its middle and near its corners, so a lamp at one side does not light all of it. */
    buildingTintAt({ x, y }, building, baseTint) {
        const clock = this.dayNight.lighting?.clock;
        if (!clock || clock.sunlight >= 1) return baseTint;
        const [w, h] = [(building.footprintWidth || this.tileSize) * 0.4, (building.footprintHeight || this.tileSize) * 0.4];
        let light = 0;
        for (const [dx, dy] of [[0, 0], [-w, -h], [w, -h], [-w, h], [w, h]]) {
            light += this.lightForPicture(Math.floor((x + dx) / this.tileSize), Math.floor((y + dy) / this.tileSize)) / 5;
        }
        // The picture of a building without power is dark already: both together would make a black shape
        const own = baseTint === UNPOWERED_TINT ? lerpColor(UNPOWERED_TINT, 0xffffff, (1 - clock.sunlight) * 0.75) : baseTint;
        return multiplyTint(own, groundTintAt(clock, light));
    }

    /** Which tiles buildings stand on and how tall they are, for the shadows of beams. Hidden ones throw none (FW03). */
    lookAtBuildings() {
        const tick = Math.floor((this.world?.simTimeMs ?? 0) / 500);
        if (tick === this.standingSig) return;
        this.standingSig = tick;
        standingOnTiles(this.entities, this.tileSize, this.heightOf, this.standing);
    }

    /** Lay a beam on the ground. Returns how far it gets on average, in tiles, for the shaft in the air. */
    addBeam({ x, y, angle, reach, lamp, spread, rays, kind, near, id, tileMap }) {
        const { standing, tileSize } = this;
        const heightAt = (tx, ty) => {
            const found = standing.get(ty * 65536 + tx);
            return found && found.id !== id ? found.height : 0;
        };
        const fan = castFan({ tileMap, heightAt, x: x / tileSize, y: y / tileSize, lamp, reach }, angle, spread, rays);
        this.groundLight.addBeam(x, y, fan, reach, kind, near);
        return fan.reduce((sum, { lit, isStopped }) => sum + (isStopped ? lit.at(-1)?.[1] ?? 0 : reach), 0) / rays;
    }

    /** The colour that a unit takes on from the time of day and the lamps around it. */
    tintAt({ x, y }, baseTint = 0xffffff) {
        const clock = this.dayNight.lighting?.clock;
        if (!clock || clock.sunlight >= 1) return baseTint;
        const tileLight = this.dayNight.getTileLight(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize));
        return multiplyTint(baseTint, entityTintAt(clock, tileLight));
    }

    /** What stood somewhere and is gone, as it would look now (FW03). */
    tintOfRemembered(seen, baseTint) {
        return this.buildingTintAt(seen, seen, seen.look.powered === false ? UNPOWERED_TINT : baseTint);
    }

    isOnScreen(x, y, extraMargin = 0) {
        if (!this.camera) return true;
        const { camera } = this;
        const m = MARGIN + extraMargin;
        const scale = camera.scale || 1;
        return x > camera.x - m
            && y > camera.y - m
            && x < camera.x + camera.screenWidth / scale + m
            && y < camera.y + camera.screenHeight / scale + m;
    }

    nextSprite(texture, x, y, width, height, { rotation = 0, tint = 0xffffff, alpha = 1, anchorX = 0.5, anchorY = 0.5 } = {}) {
        let sprite = this.sprites[this.used];
        if (!sprite) {
            sprite = new PIXI.Sprite(texture);
            sprite.blendMode = "add";
            sprite.eventMode = "none";
            this.sprites.push(this.container.addChild(sprite));
        }
        this.used++;
        sprite.texture = texture;
        sprite.anchor.set(anchorX, anchorY);
        sprite.position.set(x, y);
        sprite.width = width;
        sprite.height = height;
        sprite.rotation = rotation;
        sprite.tint = tint;
        sprite.alpha = alpha;
        sprite.visible = true;
        return sprite;
    }

    render(interpolation = 1) {
        super.render(interpolation);
        if (this.destroyed || !this.dayNight) return;

        const { lighting } = this.dayNight;
        const clock = lighting?.clock;
        if (!clock) return;

        const terrainTint = terrainTintAt(clock);
        if (terrainTint !== this.lastTerrainTint) {
            this.lastTerrainTint = terrainTint;
            if (!this.groundLight) this.terrainRenderer?.setTint?.(terrainTint);
        }
        this.groundTint = terrainTint;

        const isDark = clock.sunlight < 1;
        const darkness = 1 - clock.sunlight;
        this.terrainRenderer?.setNightDarkness?.(darkness);
        const tileMap = lighting?.tileMap ?? this.dayNight?.tileMap ?? null;
        const lightMapActive = isDark
            ? this.updateLightMapTexture({ ...lighting, tileMap }, darkness)
            : false;
        if (!isDark && this.lightMapSprite) this.lightMapSprite.visible = false;
        const { groundLight } = this;
        this.dayNight.isGroundLit = Boolean(groundLight);
        if (this.terrainRenderer && groundLight) {
            this.terrainRenderer.lightAt = isDark ? (x, y) => this.groundTintAt({ x, y }) : null;
            this.terrainRenderer.lightKey = isDark ? `${terrainTint}:${this.dayNight.lastLightSig}` : "";
        }
        if (isDark && groundLight) {
            groundLight.startBeams();
            this.lookAtBuildings();
        }
        this.used = 0;

        for (const entity of this.entities) {
            if (!entity.active) continue;
            const spriteComp = entity.getComponent(SpriteComponent);
            const transform = entity.getComponent(TransformComponent);
            const building = entity.getComponent(BuildingComponent);
            const baseTint = (building && this.lookOf(entity))?.powered === false ? UNPOWERED_TINT : this.healthyTint(entity, spriteComp.baseTint ?? 0xffffff);

            if (!isDark) {
                spriteComp.tint = baseTint;
                continue;
            }

            if (!building) spriteComp.tint = this.tintAt(transform, baseTint);
            else if (groundLight && spriteComp.layer === "buildings") spriteComp.tint = baseTint; // lies under the night of the ground
            else spriteComp.tint = this.buildingTintAt(transform, building, baseTint);
            if (spriteComp.sprite?.visible === false) continue; // its lamps would give away what the fog hides (FW03)

            // Warm homestead hearth/lantern glow tightly around active finished farmsteads (RA13)
            if (building && entity.hasComponent(FarmComponent) && !building.constructing && !building.selling && building.lightsOn !== false && this.isOnScreen(transform.x, transform.y, this.tileSize * 2)) {
                const fw = building.footprintWidth || this.tileSize * 3;
                const fh = building.footprintHeight || this.tileSize * 3;
                this.nextSprite(
                    this.glowTexture,
                    transform.x,
                    transform.y - fh * 0.06,
                    fw * 1.95,
                    fh * 1.65,
                    { tint: 0xffb962, alpha: 0.22 * darkness }
                );
            } else if (building && !building.constructing && !building.selling && building.powered !== false && this.isOnScreen(transform.x, transform.y, this.tileSize * 3)) {
                const bt = building.buildingType;
                const fw = building.footprintWidth || this.tileSize * 2;
                const fh = building.footprintHeight || this.tileSize * 2;
                if (bt === "runway-piece" || bt === "helipad") {
                    // Amber/green runway & touchdown edge lamps along the extended strip
                    const sx = bt === "helipad" ? fw * 0.32 : fw * 0.36;
                    const sy = bt === "helipad" ? fh * 0.32 : fh * 0.38;
                    for (const ox of [-sx, 0, sx]) {
                        for (const oy of [-sy, sy]) {
                            this.nextSprite(this.glowTexture, transform.x + ox, transform.y + oy, this.tileSize * 0.72, this.tileSize * 0.72, {
                                tint: ox === 0 && bt === "helipad" ? 0x6dff9a : 0xffbd58,
                                alpha: 0.34 * darkness
                            });
                        }
                    }
                } else if (bt === "platform-piece" || bt === "rail-siding" || bt === "rail-ramp" || bt === "rail-station") {
                    this.nextSprite(this.glowTexture, transform.x, transform.y - fh * 0.14, fw * 1.25, fh * 1.15, {
                        tint: 0xffc66e,
                        alpha: 0.24 * darkness
                    });
                } else if (bt === "slipway-piece" || bt === "dry-dock" || bt === "pier-berth" || bt === "naval-yard" || bt === "pier") {
                    this.nextSprite(this.glowTexture, transform.x, transform.y, fw * 1.1, fh * 1.0, {
                        tint: 0xffca7a,
                        alpha: 0.18 * darkness
                    });
                    // Harbour port/starboard navigation beacons (red west/left, green east/right)
                    this.nextSprite(this.glowTexture, transform.x - fw * 0.44, transform.y + fh * 0.38, this.tileSize * 0.56, this.tileSize * 0.56, {
                        tint: 0xff4c3c,
                        alpha: 0.36 * darkness
                    });
                    this.nextSprite(this.glowTexture, transform.x + fw * 0.44, transform.y + fh * 0.38, this.tileSize * 0.56, this.tileSize * 0.56, {
                        tint: 0x4dff8a,
                        alpha: 0.36 * darkness
                    });
                }
            }

            const trainComp = entity.getComponent(TrainComponent);
            const carComp = entity.getComponent(TrainCarComponent);
            if (trainComp || carComp) {
                const pos = transform.getInterpolated(interpolation);
                if (!this.isOnScreen(pos.x, pos.y)) continue;
                const isMultiCar = Boolean(carComp) || (Array.isArray(trainComp?.carriageIds) && trainComp.carriageIds.length > 0);
                const meta = trainComp ?? carComp;
                const travelAngle = Number.isFinite(meta.travelAngle) && isMultiCar
                    ? meta.travelAngle
                    : (Number.isFinite(pos.rotation) ? pos.rotation : (spriteComp.heading ?? 0));
                const showHeadlamp = !isMultiCar || Boolean(meta.isLeading);
                const showTailLamp = !isMultiCar || Boolean(meta.isTrailing);
                const carHalfPx = this.tileSize * (isMultiCar ? ((meta.lengthTiles || 1.42) * 0.5) : 0.92);

                if (showHeadlamp) {
                    const lx = pos.x + Math.cos(travelAngle) * carHalfPx;
                    const ly = pos.y + Math.sin(travelAngle) * carHalfPx;
                    const originElev = tileMap ? terrainHeightLevelAt(tileMap, Math.floor(pos.x / this.tileSize), Math.floor(pos.y / this.tileSize)) : 0;
                    const coneTiles = computeClippedConeReachTiles(tileMap, lx, ly, originElev, travelAngle, groundLight ? 3.2 : 2.1, this.tileSize);
                    if (groundLight) {
                        this.addBeam({
                            x: lx, y: ly, angle: travelAngle, reach: 5, lamp: HEADLAMP_HEIGHT * 2, spread: 0.42, rays: HEADLAMP_RAYS,
                            kind: 1, near: this.tileSize * 0.4, id: entity.id, tileMap
                        });
                    }
                    // Warm white locomotive headlamp cone ahead in direction of travel
                    this.nextSprite(
                        this.coneTexture,
                        lx,
                        ly,
                        this.tileSize * coneTiles,
                        this.tileSize * 0.85,
                        {
                            rotation: travelAngle,
                            tint: LIGHT_COLORS.headlamp,
                            alpha: (groundLight ? HEADLAMP_SHAFT : 0.42) * darkness,
                            anchorX: 0.05,
                            anchorY: 0.5
                        }
                    );
                }
                if (showTailLamp) {
                    // Red tail-lamp glow behind the active trailing car
                    this.nextSprite(
                        this.glowTexture,
                        pos.x - Math.cos(travelAngle) * (isMultiCar ? carHalfPx : this.tileSize * 0.95),
                        pos.y - Math.sin(travelAngle) * (isMultiCar ? carHalfPx : this.tileSize * 0.95),
                        this.tileSize * 0.34,
                        this.tileSize * 0.34,
                        {
                            tint: 0xff4a36,
                            alpha: 0.30 * darkness
                        }
                    );
                }
            } else if (isShadedLampVehicle(entity)) {
                const pos = transform.getInterpolated(interpolation);
                if (!this.isOnScreen(pos.x, pos.y)) continue;
                const heading = spriteComp.heading ?? pos.rotation ?? 0;
                const navWidth = entity.getComponent(MovementComponent)?.navWidth ?? 1;
                const noseDist = navWidth * this.tileSize * 0.36;
                const lx = pos.x + Math.cos(heading) * noseDist;
                const ly = pos.y + Math.sin(heading) * noseDist;
                const originElev = tileMap ? terrainHeightLevelAt(tileMap, Math.floor(pos.x / this.tileSize), Math.floor(pos.y / this.tileSize)) : 0;
                const maxConeTiles = 1.25 + navWidth * 0.25;
                if (groundLight) {
                    this.addBeam({
                        x: lx, y: ly, angle: heading, reach: 3 + navWidth * 0.5, lamp: HEADLAMP_HEIGHT, spread: HEADLAMP_SPREAD, rays: HEADLAMP_RAYS,
                        kind: 1, near: navWidth * this.tileSize * 0.45, id: entity.id, tileMap
                    });
                }
                const coneTiles = computeClippedConeReachTiles(tileMap, lx, ly, originElev, heading, maxConeTiles, this.tileSize);
                this.nextSprite(
                    this.coneTexture,
                    lx,
                    ly,
                    this.tileSize * coneTiles,
                    this.tileSize * (0.58 + navWidth * 0.14),
                    {
                        rotation: heading,
                        tint: LIGHT_COLORS.headlamp,
                        alpha: (groundLight ? HEADLAMP_SHAFT : 0.34) * darkness,
                        anchorX: 0.05,
                        anchorY: 0.5
                    }
                );
            }
        }

        if (isDark && lighting.sources) {
            const simMs = this.world?.simTimeMs ?? 0;
            for (let i = 0; i < lighting.sources.length; i++) {
                const src = lighting.sources[i];
                const radiusPx = src.radius * this.tileSize;
                if (!this.isOnScreen(src.x, src.y, radiusPx)) continue;

                const tint = LIGHT_COLORS[src.kind] ?? LIGHT_COLORS.base;
                const lampX = src.x + (Number.isFinite(src.lampDx) ? src.lampDx : 0);
                const lampY = src.y + (Number.isFinite(src.lampDy) ? src.lampDy : 0);
                const isElevatedLamp = (lampY - src.y) < -this.tileSize * 0.25;
                let alpha = 0.24 * darkness;
                if (src.kind === "fire") {
                    const flicker = this.reducedMotion ? 1 : 0.86 + 0.14 * Math.sin(simMs * 0.013 + (src.entityId || i) * 2.1);
                    alpha = 0.38 * darkness * flicker;
                } else if (src.kind === "town") {
                    alpha = 0.22 * darkness;
                } else if (src.kind === "flare") {
                    alpha = 0.34 * darkness;
                } else if (src.kind === "searchlight") {
                    alpha = 0.26 * darkness;
                    const angle = this.reducedMotion ? -0.6 : (simMs / 1600 + (src.entityId || i));
                    const srcElev = Number.isFinite(src.elevation)
                        ? src.elevation
                        : (tileMap ? terrainHeightLevelAt(tileMap, src.tx, src.ty) : 0);
                    const { lamp, reach: coneMaxTiles } = searchLamp(src.radius, null, (src.y - lampY) / this.tileSize);
                    let coneTiles = computeClippedConeReachTiles(tileMap, src.x, src.y, srcElev, angle, coneMaxTiles, this.tileSize);
                    if (groundLight) {
                        coneTiles = Math.min(coneTiles, this.addBeam({
                            x: src.x, y: src.y, angle, reach: coneMaxTiles, lamp,
                            spread: SEARCH_SPREAD, rays: SEARCH_RAYS, kind: 0, near: this.tileSize * 0.5, id: src.entityId, tileMap
                        }));
                    }
                    const geom = resolveSourceLampGeometry(src, angle, coneTiles * this.tileSize, this.tileSize);
                    this.nextSprite(
                        this.coneTexture,
                        geom.lampX,
                        geom.lampY,
                        geom.beamLenPx,
                        Math.min(radiusPx * 0.5, geom.beamLenPx * 0.52),
                        {
                            rotation: geom.beamAngle,
                            tint,
                            alpha: (groundLight ? SEARCH_SHAFT : 0.34) * darkness,
                            anchorX: 0.03,
                            anchorY: 0.5
                        }
                    );
                    if (!groundLight && geom.isElevatedLamp && coneTiles >= 1.4) {
                        const poolDist = coneTiles * this.tileSize * 0.62;
                        this.nextSprite(
                            this.glowTexture,
                            src.x + Math.cos(angle) * poolDist,
                            src.y + Math.sin(angle) * poolDist,
                            this.tileSize * 2.5,
                            this.tileSize * 1.9,
                            { tint, alpha: 0.14 * darkness }
                        );
                    }
                }

                if (lightMapActive) {
                    if (isElevatedLamp) {
                        const lensPx = this.tileSize * 0.58;
                        this.nextSprite(
                            this.glowTexture,
                            lampX,
                            lampY,
                            lensPx,
                            lensPx,
                            { tint: 0xf4f9ff, alpha: 0.52 * darkness }
                        );
                    } else {
                        const hotspotPx = Math.min(this.tileSize * 2.2, radiusPx * 0.5);
                        this.nextSprite(
                            this.glowTexture,
                            src.x,
                            src.y,
                            hotspotPx,
                            hotspotPx * 0.85,
                            { tint, alpha: alpha * (groundLight && src.kind !== "fire" ? 0.3 : 0.65) }
                        );
                    }
                } else {
                    this.nextSprite(
                        this.glowTexture,
                        src.x,
                        src.y,
                        radiusPx * 1.85,
                        radiusPx * 1.35,
                        { tint, alpha }
                    );
                    if (isElevatedLamp) {
                        const lensPx = this.tileSize * 0.58;
                        this.nextSprite(
                            this.glowTexture,
                            lampX,
                            lampY,
                            lensPx,
                            lensPx,
                            { tint: 0xf4f9ff, alpha: 0.52 * darkness }
                        );
                    }
                }
            }
        }

        for (let i = this.used; i < this.sprites.length; i++) {
            this.sprites[i].visible = false;
        }
        if (isDark) groundLight?.show(terrainTint, darkness);
        else groundLight?.hide();
    }

    destroy() {
        this.terrainRenderer?.setTint?.(0xffffff);
        this.terrainRenderer?.setNightDarkness?.(0);
        if (this.terrainRenderer && this.groundLight) this.terrainRenderer.lightAt = null;
        this.sprites.length = 0;
        if (this.container) {
            if (this.container.parent) this.container.parent.removeChild(this.container);
            this.container.destroy({ children: true });
            this.container = null;
        }
        if (this.ownedSource) {
            this.glowTexture?.destroy(false);
            this.coneTexture?.destroy(false);
            this.ownedSource.destroy();
            this.ownedSource = null;
        }
        if (this.lightMapSprite) {
            this.lightMapSprite.destroy();
            this.lightMapSprite = null;
        }
        if (this.lightMapTexture) {
            this.lightMapTexture.destroy(false);
            this.lightMapTexture = null;
        }
        if (this.lightMapSource) {
            this.lightMapSource.destroy();
            this.lightMapSource = null;
        }
        this.lightMapRawCanvas = null;
        this.lightMapRawCtx = null;
        this.lightMapCanvas = null;
        this.lightMapCtx = null;
        this.lightMapImageData = null;
        this.lastLightMapKey = null;
        this.groundLight?.destroy();
        this.groundLight = null;
        super.destroy();
    }
}
