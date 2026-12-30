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
    MovementComponent,
    SpriteComponent,
    TransformComponent,
    UnitComponent
} from "../ecs/Component.js";
import {
    entityTintAt,
    isShadedLampVehicle,
    multiplyTint,
    terrainTintAt
} from "../game/dayNight.js";
import { AnimalComponent, FarmComponent } from "../ecs/ResourceComponents.js";
import { TrainCarComponent, TrainComponent } from "../ecs/economy/TransportSystem.js";

const LIGHT_TEX_W = 128;
const LIGHT_TEX_H = 64;
const UNPOWERED_TINT = 0x7a8290;
const MARGIN = 240;

const LIGHT_COLORS = Object.freeze({
    base: 0xffb968,
    town: 0xffc478,
    fire: 0xff8a30,
    searchlight: 0xdceeff,
    flare: 0xffe099,
    headlamp: 0xffe6a8
});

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
        reducedMotion = false
    }) {
        super(world);
        // Before BuildingLookSystem (9.5) and RenderingSystem (10).
        this.priority = 9.2;
        this.requiredComponents = [TransformComponent, SpriteComponent];
        Object.assign(this, { camera, dayNight, terrainRenderer, tileSize, reducedMotion });

        this.container = new PIXI.Container();
        this.container.label = "night-lights";
        this.container.eventMode = "none";
        application?.addToLayer?.(this.container, "effects");

        const created = createLightTextures(textures);
        this.glowTexture = created.glowTexture;
        this.coneTexture = created.coneTexture;
        this.ownedSource = created.ownedSource;

        this.sprites = [];
        this.used = 0;
        this.lastTerrainTint = -1;
    }

    matchesEntity(entity) {
        return entity.hasComponent(TransformComponent)
            && entity.hasComponent(SpriteComponent)
            && (entity.hasComponent(UnitComponent) || entity.hasComponent(BuildingComponent) || entity.hasComponent(AnimalComponent));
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
            this.terrainRenderer?.setTint?.(terrainTint);
        }

        const isDark = clock.sunlight < 1;
        const darkness = 1 - clock.sunlight;
        this.used = 0;

        for (const entity of this.entities) {
            if (!entity.active) continue;
            const spriteComp = entity.getComponent(SpriteComponent);
            const transform = entity.getComponent(TransformComponent);
            const building = entity.getComponent(BuildingComponent);
            const baseTint = building?.powered === false ? UNPOWERED_TINT : spriteComp.baseTint ?? 0xffffff;

            if (!isDark) {
                spriteComp.tint = baseTint;
                continue;
            }

            const tx = Math.floor(transform.x / this.tileSize);
            const ty = Math.floor(transform.y / this.tileSize);
            const tileLight = this.dayNight.getTileLight(tx, ty);
            spriteComp.tint = multiplyTint(baseTint, entityTintAt(clock, tileLight));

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
                    // Warm white locomotive headlamp cone ahead in direction of travel
                    this.nextSprite(
                        this.coneTexture,
                        pos.x + Math.cos(travelAngle) * carHalfPx,
                        pos.y + Math.sin(travelAngle) * carHalfPx,
                        this.tileSize * 2.1,
                        this.tileSize * 0.85,
                        {
                            rotation: travelAngle,
                            tint: LIGHT_COLORS.headlamp,
                            alpha: 0.42 * darkness,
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
                this.nextSprite(
                    this.coneTexture,
                    lx,
                    ly,
                    this.tileSize * (1.25 + navWidth * 0.25),
                    this.tileSize * (0.58 + navWidth * 0.14),
                    {
                        rotation: heading,
                        tint: LIGHT_COLORS.headlamp,
                        alpha: 0.34 * darkness,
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
                    this.nextSprite(
                        this.coneTexture,
                        src.x,
                        src.y,
                        radiusPx * 1.15,
                        radiusPx * 0.55,
                        {
                            rotation: angle,
                            tint,
                            alpha: 0.34 * darkness,
                            anchorX: 0.05,
                            anchorY: 0.5
                        }
                    );
                }

                this.nextSprite(
                    this.glowTexture,
                    src.x,
                    src.y,
                    radiusPx * 1.85,
                    radiusPx * 1.35,
                    { tint, alpha }
                );
            }
        }

        for (let i = this.used; i < this.sprites.length; i++) {
            this.sprites[i].visible = false;
        }
    }

    destroy() {
        this.terrainRenderer?.setTint?.(0xffffff);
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
        super.destroy();
    }
}
